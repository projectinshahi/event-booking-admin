"use client";

import { useEffect, useRef, useState } from "react";

// Same file in event-booking-frontend and event-booking-admin: `npm run check` in either fails if they differ.

const SETTLE_MS = 300; // a payment sends two events: refetch once
const RETRY_FIRST_MS = 1_000;
const RETRY_MAX_MS = 30_000;

/** "connecting" only until the first answer; after that the stream is either open or being retried. */
export type LiveStatus = "connecting" | "live" | "reconnecting";

/**
 * Calls `onChange`, a quiet background refetch, when the Server-Sent Events stream at `url` sends one of
 * `events`; when a dropped stream comes back (events may have been missed meanwhile); and when a tab that
 * slept in the background is shown again. The browser retries plain network drops itself, but an error
 * answer (a 502 while the server redeploys, a 401) closes the stream for good, so that case retries here.
 * Returns the stream's state, for a "Live" badge.
 */
export function useLiveUpdates(url: string, events: readonly string[], onChange: () => void): LiveStatus {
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
    const fire = () => {
      clearTimeout(settle);
      settle = setTimeout(() => latest.current(), SETTLE_MS);
    };

    const connect = () => {
      source = new EventSource(url);
      source.onopen = () => {
        setStatus("live");
        delay = RETRY_FIRST_MS;
        if (missed) fire();
        missed = false;
      };
      source.onerror = () => {
        setStatus("reconnecting");
        missed = true;
        if (source?.readyState !== EventSource.CLOSED) return; // the browser is already reconnecting
        retry = setTimeout(connect, delay);
        delay = Math.min(delay * 2, RETRY_MAX_MS);
      };
      for (const name of names.split(",")) source.addEventListener(name, fire);
    };
    const onVisible = () => {
      if (document.visibilityState === "visible") fire();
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
