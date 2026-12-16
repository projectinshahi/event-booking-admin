"use client";

import { Search, TriangleAlert, X } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { Meter, Skeleton, StatusBadge, TierBadge } from "@/components/ui";
import { adminApi, bookingActions } from "@/lib/adminApi";
import { inr, methodLabel, normalizeSearch, phoneDisplay } from "@/lib/format";
import type { AdminSummaryStats, BookingRecord, ManualPaymentMethod } from "@/lib/types";
import { useDebounced } from "@/lib/useDebounced";

const MIN_CHARS = 3;
const MAX_RESULTS = 8;

export default function CheckInPage() {
  const [text, setText] = useState("");
  const query = useDebounced(text.trim(), 300);
  const [results, setResults] = useState<BookingRecord[] | null>(null);
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState("");
  const [summary, setSummary] = useState<AdminSummaryStats | null>(null);
  const input = useRef<HTMLInputElement>(null);

  const loadSummary = useCallback(() => {
    adminApi.summary().then(setSummary, () => {});
  }, []);
  useEffect(() => {
    loadSummary();
    const id = setInterval(loadSummary, 30_000);
    return () => clearInterval(id);
  }, [loadSummary]);

  useEffect(() => {
    if (normalizeSearch(query).length < MIN_CHARS) {
      setResults(null);
      setSearching(false);
      return;
    }
    const ctrl = new AbortController();
    setSearching(true);
    adminApi
      .bookings({ search: query }, ctrl.signal)
      .then((r) => {
        setResults(r.bookings.slice(0, MAX_RESULTS));
        setError("");
      })
      .catch((e: Error) => {
        if (!ctrl.signal.aborted) setError(e.message);
      })
      .finally(() => {
        if (!ctrl.signal.aborted) setSearching(false);
      });
    return () => ctrl.abort();
  }, [query]);

  const actions = bookingActions(setResults, loadSummary);
  // Laptop at the door: ready for the next code. On a phone, leave the keyboard down so the stamp stays visible.
  const nextGuest = () => {
    if (!matchMedia("(pointer: fine)").matches) return;
    input.current?.focus();
    input.current?.select();
  };
  const tooShort = text.trim() !== "" && normalizeSearch(text).length < MIN_CHARS;

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
        <div>
          <h1 className="font-serif text-2xl font-semibold sm:text-3xl">Door Check-In</h1>
          <p className="mt-1 text-sm text-muted">Thursday, Dec 24 · Sirus Art Cafe entrance</p>
        </div>
        {summary && (
          <div className="w-full sm:w-48 sm:text-right" aria-live="polite">
            <p className="text-sm">
              <span className="text-2xl font-bold">{summary.checkedIn}</span>
              <span className="text-muted"> / {summary.paidBookings} admitted</span>
            </p>
            <div className="mt-1.5">
              <Meter value={summary.checkedIn} max={summary.paidBookings} tone="bg-emerald" label="Admitted of confirmed bookings" />
            </div>
          </div>
        )}
      </header>

      <div>
        <label htmlFor="door-search" className="text-sm font-medium">
          Booking code, name, or last 4 digits of phone
        </label>
        <div className="relative mt-2">
          <Search className="pointer-events-none absolute left-4 top-1/2 size-6 -translate-y-1/2 text-ink" aria-hidden />
          <input
            ref={input}
            id="door-search"
            type="search"
            autoFocus
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            enterKeyHint="search"
            maxLength={50}
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="WS-DEC24-… or 3210"
            className="h-16 w-full rounded-xl border-2 border-ink bg-white pl-14 pr-14 text-xl font-medium placeholder:font-normal placeholder:text-[#7a736b] focus:outline-none focus:ring-4 focus:ring-ink/15"
          />
          {text && (
            <button
              type="button"
              aria-label="Clear search"
              onClick={() => {
                setText("");
                input.current?.focus();
              }}
              className="absolute right-2 top-1/2 grid size-12 -translate-y-1/2 place-items-center rounded-lg text-muted hover:text-ink"
            >
              <X className="size-6" aria-hidden />
            </button>
          )}
        </div>
      </div>

      <div aria-live="polite" className="space-y-4">
        {error ? (
          <p role="alert" className="rounded-xl border border-vermilion/30 bg-vermilion/5 p-4 text-vermilion-dark">
            Search failed. {error}
          </p>
        ) : searching && !results ? (
          <div className="rounded-xl border border-line bg-surface p-5" aria-busy="true">
            <Skeleton className="h-7 w-48" />
            <Skeleton className="mt-3 h-4 w-64" />
            <Skeleton className="mt-6 h-16 w-full" />
          </div>
        ) : results === null ? (
          <p className="rounded-xl border border-dashed border-line-strong px-5 py-8 text-center text-muted">
            {tooShort
              ? `Keep typing: at least ${MIN_CHARS} characters.`
              : "Ask the guest for their booking code, or the last 4 digits of the phone they booked with."}
          </p>
        ) : results.length === 0 ? (
          <p className="rounded-xl border border-line bg-surface px-5 py-8 text-center">
            <span className="block text-lg font-medium">No booking for “{query}”</span>
            <span className="mt-1 block text-sm text-muted">Check the spelling, or try the phone digits or name instead.</span>
          </p>
        ) : (
          results.map((b) => (
            <GuestCard
              key={b.bookingCode}
              b={b}
              onAdmit={async () => {
                await actions.toggleCheckIn(b);
                nextGuest();
              }}
              onUndo={() => confirm(`Undo check-in for ${b.fullName}?`) && actions.toggleCheckIn(b)}
              onMarkPaid={(m) => actions.markPaid(b, m).catch(() => {})}
            />
          ))
        )}
      </div>
    </div>
  );
}

function GuestCard({ b, onAdmit, onUndo, onMarkPaid }: {
  b: BookingRecord;
  onAdmit: () => void;
  onUndo: () => void;
  onMarkPaid: (m: ManualPaymentMethod) => void;
}) {
  const unpaid = b.paymentStatus === "pending" || b.paymentStatus === "failed";
  return (
    <article
      aria-label={b.fullName}
      className={`rounded-xl border-2 bg-surface p-5 transition-colors ${b.checkedIn ? "border-emerald/60" : "border-line"}`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-2xl font-bold leading-tight">{b.fullName}</h2>
          <p className="mt-1 text-sm text-muted">
            <span className="font-mono text-ink">{b.bookingCode}</span> · {phoneDisplay(b.phone)}
          </p>
        </div>
        <StatusBadge status={b.paymentStatus} />
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2">
        <TierBadge tier={b.passTier} />
        <span className="text-lg font-semibold">
          {b.seats} {b.seats === 1 ? "seat" : "seats"}
        </span>
        <span className="text-sm text-muted">
          {inr(b.totalAmountInr)} · {methodLabel(b)}
        </span>
      </div>

      {unpaid && !b.checkedIn && (
        <div className="mt-4 rounded-lg border border-amber-ink/25 bg-amber-wash p-3">
          <p className="flex items-center gap-2 font-medium text-amber-ink">
            <TriangleAlert className="size-5 shrink-0" aria-hidden />
            Not paid yet · collect {inr(b.totalAmountInr)}
          </p>
          <div className="mt-3 grid grid-cols-2 gap-2">
            <button type="button" onClick={() => onMarkPaid("cash")} className="btn btn-quiet min-h-11">
              Paid in cash
            </button>
            <button type="button" onClick={() => onMarkPaid("upi_direct")} className="btn btn-quiet min-h-11">
              Paid by UPI
            </button>
          </div>
        </div>
      )}
      {b.paymentStatus === "refunded" && !b.checkedIn && (
        <p className="mt-4 flex items-center gap-2 rounded-lg bg-vermilion/10 p-3 font-medium text-vermilion-dark">
          <TriangleAlert className="size-5 shrink-0" aria-hidden /> This booking was refunded. Check before admitting.
        </p>
      )}

      {b.checkedIn ? (
        <div className="mt-5 flex items-center justify-between gap-4">
          <span className="stamp inline-block rounded-md border-[3px] border-emerald px-4 py-1.5 text-xl font-bold tracking-[0.18em] text-emerald">
            ADMITTED
          </span>
          <button type="button" onClick={onUndo} className="min-h-11 px-2 text-sm text-muted underline underline-offset-4 hover:text-ink">
            Undo
          </button>
        </div>
      ) : (
        <button type="button" onClick={onAdmit} className="btn btn-go mt-5 min-h-16 w-full text-lg font-bold tracking-wide">
          CONFIRM ENTRY
        </button>
      )}
    </article>
  );
}
