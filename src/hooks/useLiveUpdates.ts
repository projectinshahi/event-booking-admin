"use client";

import { useEffect, useRef, useState } from "react";

// Same file in event-booking-frontend and event-booking-admin: `npm run check` in either fails if they differ.

const SETTLE_MS = 300; // a payment signals the organizers twice: refetch once
const RETRY_FIRST_MS = 1_000;
const RETRY_MAX_MS = 30_000;

/** "connecting" only until the first answer; after that the stream is either open or being retried. */
export type LiveStatus = "connecting" | "live" | "reconnecting";

/**
 * Follows the Server-Sent Events stream at `url`. One of `events` that carries data (the visitors' pass list) is
 * handed straight to `onChange(data)`, to patch state in place: no refetch. A bare signal (the organizers'
 * stream) calls `onChange()` for a quiet refetch, once per burst; so does a stream that comes back after a
 * drop, as signals may have been missed meanwhile. A tab shown again reconnects at once, so a phone that slept
 * on a dead connection catches up (the server sends the pass list to every new connection). The browser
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
    let settle: ReturnType<typeof setTimeout> | undefined;
    let delay = RETRY_FIRST_MS;
    let missed = false;
    const refetch = () => {
      clearTimeout(settle);
      settle = setTimeout(() => latest.current(), SETTLE_MS);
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
    const onVisible = () => {
      if (document.visibilityState !== "visible") return;
      clearTimeout(retry);
      source?.close();
      missed = true;
      connect();
    };

    connect();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearTimeout(retry);
      clearTimeout(settle);
      source?.close();
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [url, names]);

  return status;
}
