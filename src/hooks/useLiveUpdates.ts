"use client";

import { useEffect, useRef, useState } from "react";

// Same file in event-booking-frontend and event-booking-admin: `npm run check` in either fails if they differ.

const BURST_MS = 250; // signals this close together share one trailing refetch
const RETRY_FIRST_MS = 1_000;
const RETRY_MAX_MS = 30_000;

/** "connecting" only until the first answer; after that the stream is either open or being retried. */
export type LiveStatus = "connecting" | "live" | "reconnecting";

/**
 * Follows the Server-Sent Events stream at `url`. One of `events` that carries data (the visitors' pass list) is
 * handed straight to `onChange(data)`, to patch state in place: no refetch. A bare signal (the organizers'
 * stream) calls `onChange()` for a quiet refetch at once, and a burst of them one more time at its end; so does
 * a stream that comes back after a drop, as signals may have been missed meanwhile. A tab shown again, or a
 * device back online, reconnects at once, so a phone that slept on a dead connection catches up (the server
 * sends the pass list to every new connection). The browser
 * retries plain network drops itself, but an error answer (a 502 while the server redeploys, a 401) closes the
 * stream for good, so that case retries here. Returns the stream's state, for a "Live" badge.
 */
export function useLiveUpdates(url: string, events: readonly string[], onChange: (data?: unknown) => void): LiveStatus {
  const [status, setStatus] = useState<LiveStatus>("connecting");
  const latest = useRef(onChange);
  useEffect(() => {
    latest.current = onChange;
  });
  const names = events.join(",");

  useEffect(() => {
    let source: EventSource | null = null;
    let retry: ReturnType<typeof setTimeout> | undefined;
    let trailing: ReturnType<typeof setTimeout> | undefined;
    let last = 0;
    let delay = RETRY_FIRST_MS;
    let missed = false;
    const refetch = () => {
      if (trailing) return; // already coming
      const run = () => {
        trailing = undefined;
        last = Date.now();
        latest.current();
      };
      const wait = last + BURST_MS - Date.now();
      if (wait <= 0) run();
      else trailing = setTimeout(run, wait);
    };
    const onEvent = (e: Event) => {
      const data: unknown = JSON.parse((e as MessageEvent<string>).data);
      if (data === null) refetch();
      else latest.current(data);
    };

    const connect = () => {
      source = new EventSource(url);
      source.onopen = () => {
        setStatus("live");
        delay = RETRY_FIRST_MS;
        if (missed) refetch();
        missed = false;
      };
      source.onerror = () => {
        setStatus("reconnecting");
        missed = true;
        if (source?.readyState !== EventSource.CLOSED) return; // the browser is already reconnecting
        retry = setTimeout(connect, delay);
        delay = Math.min(delay * 2, RETRY_MAX_MS);
      };
      for (const name of names.split(",")) source.addEventListener(name, onEvent);
    };
    const reconnect = () => {
      clearTimeout(retry);
      source?.close();
      missed = true;
      connect();
    };
    const onVisible = () => document.visibilityState === "visible" && reconnect();

    connect();
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("online", reconnect);
    return () => {
      clearTimeout(retry);
      clearTimeout(trailing);
      source?.close();
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("online", reconnect);
    };
  }, [url, names]);

  return status;
}
