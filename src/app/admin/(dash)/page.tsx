"use client";

import { Download, ReceiptText, RotateCw, Search, SearchX, X } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { BookingDrawer } from "@/components/BookingDrawer";
import { CheckInToggle, ContactLinks, CopyButton, LivePill, Meter, Skeleton, StatusBadge, TierBadge } from "@/components/ui";
import { adminApi, bookingActions, LIVE_URL } from "@/lib/adminApi";
import { useLiveUpdates } from "@/hooks/useLiveUpdates";
import { STATUS_LABEL, TIER_LABEL, inr, methodLabel, phoneDisplay, shortDate, toCsv } from "@/lib/format";
import { PASS_TIERS, type AdminSummaryStats, type BookingRecord, type PassTierId, type PaymentStatus } from "@/lib/types";
import { useDebounced } from "@/lib/useDebounced";

const REFRESH_MS = 30_000;
const STATUS_FILTERS: PaymentStatus[] = ["paid", "pending", "failed"];
const LIVE_EVENTS = ["bookings:updated", "passes:updated", "checkin:updated"];

export default function OverviewPage() {
  const [summary, setSummary] = useState<AdminSummaryStats | null>(null);
  const [bookings, setBookings] = useState<BookingRecord[] | null>(null);
  const [error, setError] = useState("");
  const [updatedAt, setUpdatedAt] = useState<Date | null>(null);
  const [tier, setTier] = useState<PassTierId | "">("");
  const [status, setStatus] = useState<PaymentStatus | "">("");
  const [search, setSearch] = useState("");
  const query = useDebounced(search.trim(), 300);
  const [reload, setReload] = useState(0);
  const [openCode, setOpenCode] = useState<string | null>(null);

  // Any booking, tier or door change on any device reloads the cards and table in place (no skeleton).
  const live = useLiveUpdates(LIVE_URL, LIVE_EVENTS, () => setReload((n) => n + 1));

  // Refetch on filter change and every 30s as a fallback while the page is open.
  useEffect(() => {
    const ctrl = new AbortController();
    const load = () =>
      Promise.all([adminApi.summary(ctrl.signal), adminApi.bookings({ tier, status, search: query }, ctrl.signal)])
        .then(([s, b]) => {
          setSummary(s);
          setBookings(b.bookings);
          setUpdatedAt(new Date());
          setError("");
        })
        .catch((e: Error) => {
          if (!ctrl.signal.aborted) setError(e.message);
        });
    load();
    const id = setInterval(load, REFRESH_MS);
    return () => {
      ctrl.abort();
      clearInterval(id);
    };
  }, [tier, status, query, reload]);

  const refreshSummary = useCallback(() => {
    adminApi.summary().then(setSummary, () => {});
  }, []);
  const { toggleCheckIn, markPaid } = bookingActions(setBookings, refreshSummary);
  const open = bookings?.find((b) => b.bookingCode === openCode) ?? null;
  const filtered = Boolean(tier || status || query);

  function exportCsv() {
    if (!bookings) return;
    const day = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
    const tag = [tier, status].filter(Boolean).join("-") || "all";
    const url = URL.createObjectURL(new Blob(["﻿" + toCsv(bookings)], { type: "text/csv;charset=utf-8" }));
    Object.assign(document.createElement("a"), { href: url, download: `wabi-sabi-bookings-${tag}-${day}.csv` }).click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
        <div>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <h1 className="font-serif text-2xl font-semibold sm:text-3xl">Overview & Bookings</h1>
            <LivePill status={live} />
          </div>
          <p className="mt-1 text-sm text-muted">Wabi-Sabi workshop · Thursday, Dec 24 · Sirus Art Cafe · M Noushad</p>
        </div>
        <button
          type="button"
          onClick={() => setReload((n) => n + 1)}
          className="inline-flex min-h-9 items-center gap-1.5 rounded-md px-2 text-xs text-muted hover:text-ink"
        >
          <RotateCw className="size-3.5" aria-hidden />
          {updatedAt ? `Updated ${updatedAt.toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" })}` : "Refresh"}
        </button>
      </header>

      {summary ? <Kpis s={summary} /> : !error && <KpiSkeleton />}

      <section aria-label="Bookings" className="rounded-xl border border-line bg-surface">
        <div className="flex flex-col gap-3 border-b border-line p-3 sm:p-4 2xl:flex-row 2xl:items-center">
          <label className="relative block 2xl:w-80">
            <span className="sr-only">Search by name, phone or booking code</span>
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Name, phone or WS-DEC24-…"
              maxLength={50}
              autoComplete="off"
              spellCheck={false}
              className="field pl-9 pr-10"
            />
            {search && (
              <button
                type="button"
                aria-label="Clear search"
                onClick={() => setSearch("")}
                className="absolute right-1 top-1/2 grid size-9 -translate-y-1/2 place-items-center rounded-md text-muted hover:text-ink"
              >
                <X className="size-4" aria-hidden />
              </button>
            )}
          </label>
          <div className="flex flex-wrap items-center justify-between gap-3 2xl:flex-1">
            <div className="flex flex-wrap gap-x-4 gap-y-2">
              <Segmented
                label="Pass tier"
                value={tier}
                onChange={setTier}
                options={[
                  { value: "", label: "All" },
                  ...PASS_TIERS.map((t) => ({ value: t, label: summary?.byTier[t]?.name ?? TIER_LABEL[t], hint: summary?.byTier[t] && inr(summary.byTier[t].priceInr) })),
                ]}
              />
              <Segmented
                label="Payment status"
                value={status}
                onChange={setStatus}
                options={[{ value: "", label: "All" }, ...STATUS_FILTERS.map((s) => ({ value: s, label: STATUS_LABEL[s] }))]}
              />
            </div>
            <button type="button" onClick={exportCsv} disabled={!bookings?.length} className="btn btn-quiet">
              <Download className="size-4" aria-hidden /> Export CSV
            </button>
          </div>
        </div>

        {error && (
          <div role="alert" className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-vermilion/5 px-4 py-3 text-sm text-vermilion-dark">
            <span>
              {bookings ? "Couldn't refresh, showing the last loaded list. " : "Couldn't load bookings. "}
              {error}
            </span>
            <button type="button" onClick={() => setReload((n) => n + 1)} className="btn btn-quiet min-h-9">
              Try again
            </button>
          </div>
        )}

        {!bookings ? (
          !error && <LedgerSkeleton />
        ) : bookings.length === 0 ? (
          <Empty
            filtered={filtered}
            onClear={() => {
              setSearch("");
              setTier("");
              setStatus("");
            }}
          />
        ) : (
          <>
            <BookingTable bookings={bookings} onOpen={setOpenCode} onToggle={toggleCheckIn} />
            <BookingCards bookings={bookings} onOpen={setOpenCode} onToggle={toggleCheckIn} />
            <p className="border-t border-line px-4 py-3 text-xs text-muted">
              {bookings.length} {bookings.length === 1 ? "booking" : "bookings"}
              {filtered ? " match these filters" : ", newest first"} · Export CSV saves exactly this list.
            </p>
          </>
        )}
      </section>

      <BookingDrawer booking={open} onClose={() => setOpenCode(null)} onToggleCheckIn={toggleCheckIn} onMarkPaid={markPaid} />
    </div>
  );
}

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

function Stat({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="text-xs text-muted">{label}</dt>
      <dd className="mt-0.5 text-lg font-semibold">{children}</dd>
    </div>
  );
}

const of = (n: number | string) => <span className="text-sm font-normal text-muted"> / {n}</span>;

/** Per tier: paid seats against capacity, guests admitted, money in. Seats, not bookings: a 3-seat booking is 3 guests. */
function TierCard({ tier, s }: { tier: PassTierId; s: AdminSummaryStats }) {
  const t = s.byTier[tier];
  const paid = t?.byStatus.paid;
  const sold = paid?.seats ?? 0;
  const cap = t?.seatCap ?? 0;
  const inside = paid?.checkedInSeats ?? 0;
  const name = t?.name ?? TIER_LABEL[tier];
  return (
    <article aria-label={name} className="flex flex-col rounded-xl border border-line bg-surface p-4 sm:p-5">
      <div className="flex items-center justify-between gap-2">
        <TierBadge tier={tier} name={name} />
        {t && <span className="text-xs text-muted">{inr(t.priceInr)} a seat</span>}
      </div>
      <p className="mt-3 text-3xl font-bold tracking-tight">
        {sold}
        {of(`${cap} sold`)}
      </p>
      <div className="mt-2">
        <Meter value={sold} max={cap} tone="bg-gold" label={`${name} seats sold of capacity`} />
      </div>
      <dl className="mt-4 grid grid-cols-2 gap-3 border-t border-line pt-3">
        <Stat label="Checked in">
          {inside}
          {of(sold)}
        </Stat>
        <Stat label="Revenue">{inr(paid?.amountInr ?? 0)}</Stat>
      </dl>
    </article>
  );
}

function TotalCard({ s }: { s: AdminSummaryStats }) {
  const capacity = PASS_TIERS.reduce((n, t) => n + (s.byTier[t]?.seatCap ?? 0), 0);
  const expected = Math.max(0, s.paidSeats - s.checkedInSeats);
  const pending = s.byStatus.pending;
  return (
    <article aria-label="All passes" className="order-first flex flex-col rounded-xl border-2 border-ink bg-surface p-4 sm:p-5 xl:order-none">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-sm font-bold uppercase tracking-wider">Total</h2>
        <span className="text-xs text-muted">{inr(s.totalCollectedInr)} collected</span>
      </div>
      <p className="mt-3 text-3xl font-bold tracking-tight">
        {s.paidSeats}
        {of(`${capacity} sold`)}
      </p>
      <div className="mt-2">
        <Meter value={s.checkedInSeats} max={s.paidSeats} tone="bg-emerald" label="Guests checked in of seats sold" />
      </div>
      <dl className="mt-4 grid grid-cols-2 gap-3 border-t border-line pt-3">
        <Stat label="Checked in">{s.checkedInSeats}</Stat>
        <Stat label="Still expected">{expected}</Stat>
      </dl>
      {(pending?.bookings ?? 0) > 0 && (
        <p className="mt-3 text-xs text-muted">
          {plural(pending!.bookings, "unpaid booking")} · {inr(pending!.amountInr)} not collected
        </p>
      )}
    </article>
  );
}

function Kpis({ s }: { s: AdminSummaryStats }) {
  return (
    <section aria-label="Passes sold and checked in" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      {PASS_TIERS.map((t) => (
        <TierCard key={t} tier={t} s={s} />
      ))}
      <TotalCard s={s} />
    </section>
  );
}

function KpiSkeleton() {
  return (
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4" aria-busy="true" aria-label="Loading summary">
      {[0, 1, 2, 3].map((i) => (
        <div key={i} className="rounded-xl border border-line bg-surface p-3.5 sm:p-5">
          <Skeleton className="h-4 w-24" />
          <Skeleton className="mt-3 h-8 w-28" />
          <Skeleton className="mt-5 h-3 w-full" />
          <Skeleton className="mt-2 h-3 w-2/3" />
        </div>
      ))}
    </div>
  );
}

function Segmented<T extends string>({ label, value, onChange, options }: {
  label: string;
  value: T;
  onChange: (v: T) => void;
  options: { value: T; label: string; hint?: string | false }[];
}) {
  return (
    <div role="group" aria-label={label} className="inline-flex rounded-lg border border-line bg-washi p-0.5">
      {options.map((o) => {
        const on = o.value === value;
        return (
          <button
            key={o.value || "all"}
            type="button"
            aria-pressed={on}
            onClick={() => onChange(o.value)}
            className={`min-h-9 rounded-md px-2.5 text-sm transition-colors sm:px-3 ${
              on
                ? "bg-surface font-medium text-vermilion-dark shadow-[0_1px_3px_rgb(28_27_26/0.1)] ring-1 ring-vermilion/35"
                : "text-muted hover:text-ink"
            }`}
          >
            {o.label}
            {o.hint && <span className={`hidden sm:inline ${on ? "" : "text-muted/80"}`}> {o.hint}</span>}
          </button>
        );
      })}
    </div>
  );
}

type ListProps = { bookings: BookingRecord[]; onOpen: (code: string) => void; onToggle: (b: BookingRecord) => void };

function PaymentId({ b }: { b: BookingRecord }) {
  return b.razorpayPaymentId ? (
    <span className="inline-flex min-w-0 items-center">
      <span className="truncate font-mono text-xs">{b.razorpayPaymentId}</span>
      <CopyButton value={b.razorpayPaymentId} label="payment ID" />
    </span>
  ) : null;
}

function BookingTable({ bookings, onOpen, onToggle }: ListProps) {
  return (
    <div className="hidden xl:block">
      <table className="w-full text-sm">
        <thead className="border-b border-line text-left text-xs text-muted">
          <tr>
            <th scope="col" className="py-2.5 pl-4 pr-3 font-medium">Booking</th>
            <th scope="col" className="px-3 py-2.5 font-medium">Attendee</th>
            <th scope="col" className="px-3 py-2.5 font-medium">Pass & seats</th>
            <th scope="col" className="px-3 py-2.5 font-medium">Payment</th>
            <th scope="col" className="py-2.5 pl-3 pr-4 text-right font-medium">Actions</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {bookings.map((b) => (
            <tr key={b.bookingCode} onClick={() => onOpen(b.bookingCode)} className="cursor-pointer align-top transition-colors hover:bg-washi/70">
              <td className="whitespace-nowrap py-3 pl-4 pr-3">
                <span className="block font-mono text-[13px]">{b.bookingCode}</span>
                <span className="text-xs text-muted">{shortDate(b.createdAt)}</span>
              </td>
              <td className="px-3 py-3">
                <span className="block font-medium">{b.fullName}</span>
                <span className="mt-0.5 flex items-center gap-2 whitespace-nowrap text-xs text-muted">
                  {phoneDisplay(b.phone)}
                  <ContactLinks phone={b.phone} name={b.fullName} compact />
                </span>
              </td>
              <td className="px-3 py-3">
                <TierBadge tier={b.passTier} name={b.passName} />
                <span className="mt-1 block text-xs text-muted">
                  {b.seats} {b.seats === 1 ? "seat" : "seats"}
                </span>
              </td>
              <td className="px-3 py-3">
                <div className="flex items-center gap-2">
                  <span className="font-medium">{inr(b.totalAmountInr)}</span>
                  <StatusBadge status={b.paymentStatus} />
                </div>
                <div className="mt-0.5 flex max-w-56 items-center gap-1.5 text-xs text-muted">
                  <span className="shrink-0">{methodLabel(b)}</span>
                  <PaymentId b={b} />
                </div>
              </td>
              <td className="py-3 pl-3 pr-4">
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    aria-label={`View receipt for ${b.fullName}`}
                    title="View receipt"
                    onClick={(e) => {
                      e.stopPropagation();
                      onOpen(b.bookingCode);
                    }}
                    className="btn btn-quiet w-10 px-0"
                  >
                    <ReceiptText className="size-4" aria-hidden />
                  </button>
                  <CheckInToggle checkedIn={b.checkedIn} name={b.fullName} onToggle={() => onToggle(b)} className="w-[7.75rem] px-3" />
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function BookingCards({ bookings, onOpen, onToggle }: ListProps) {
  return (
    <ul className="grid gap-3 p-3 sm:p-4 md:grid-cols-2 xl:hidden">
      {bookings.map((b) => (
        <li key={b.bookingCode} className="flex flex-col rounded-lg border border-line bg-surface p-4">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="truncate font-medium">{b.fullName}</p>
              <p className="text-xs text-muted">
                <span className="font-mono">{b.bookingCode}</span> · <span className="whitespace-nowrap">{shortDate(b.createdAt)}</span>
              </p>
            </div>
            <StatusBadge status={b.paymentStatus} />
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
            <TierBadge tier={b.passTier} name={b.passName} />
            <span className="text-muted">
              {b.seats} {b.seats === 1 ? "seat" : "seats"}
            </span>
          </div>
          <div className="mt-2 flex min-w-0 items-center gap-1.5 text-sm">
            <span className="font-medium">{inr(b.totalAmountInr)}</span>
            <span className="shrink-0 text-muted">· {methodLabel(b)}</span>
            <span className="min-w-0 text-muted">
              <PaymentId b={b} />
            </span>
          </div>
          <div className="mt-auto flex items-center justify-between gap-2 pt-4">
            <div className="flex gap-1.5">
              <ContactLinks phone={b.phone} name={b.fullName} />
              <button
                type="button"
                aria-label={`View receipt for ${b.fullName}`}
                title="View receipt"
                onClick={() => onOpen(b.bookingCode)}
                className="inline-grid size-9 place-items-center rounded-md border border-line bg-surface hover:border-ink"
              >
                <ReceiptText className="size-4" aria-hidden />
              </button>
            </div>
            <CheckInToggle checkedIn={b.checkedIn} name={b.fullName} onToggle={() => onToggle(b)} />
          </div>
        </li>
      ))}
    </ul>
  );
}

function LedgerSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading bookings" className="divide-y divide-line">
      {[0, 1, 2, 3, 4, 5].map((i) => (
        <div key={i} className="flex items-center gap-4 px-4 py-4">
          <Skeleton className="h-4 w-28" />
          <Skeleton className="h-4 flex-1" />
          <Skeleton className="hidden h-4 w-20 sm:block" />
          <Skeleton className="h-9 w-24" />
        </div>
      ))}
    </div>
  );
}

function Empty({ filtered, onClear }: { filtered: boolean; onClear: () => void }) {
  return (
    <div className="grid place-items-center px-6 py-14 text-center">
      <SearchX className="size-8 text-line-strong" aria-hidden />
      <p className="mt-3 font-medium">{filtered ? "No bookings match these filters" : "No bookings yet"}</p>
      <p className="mt-1 max-w-sm text-sm text-muted">
        {filtered
          ? "Try part of the name, the last digits of the phone, or the code after WS-DEC24-."
          : "Bookings appear here the moment someone reserves on the public page, paid or pay-at-venue."}
      </p>
      {filtered && (
        <button type="button" onClick={onClear} className="btn btn-quiet mt-4">
          Clear filters
        </button>
      )}
    </div>
  );
}
