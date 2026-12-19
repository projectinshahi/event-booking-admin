"use client";

import { Download, LoaderCircle, Plus, ReceiptText, RotateCw, Search, SearchX, UserCheck, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { BookingDrawer, ResendEmail } from "@/components/BookingDrawer";
import { CreateTicket } from "@/components/CreateTicket";
import { useShowLive } from "@/components/Shell";
import { toast } from "@/components/Toaster";
import { CheckInToggle, ContactLinks, CopyButton, FoodBadges, Skeleton, PaymentPill, SourceBadge, useFlash } from "@/components/ui";
import { adminApi, bookingActions, LIVE_URL } from "@/lib/adminApi";
import { useLiveUpdates } from "@/hooks/useLiveUpdates";
import { STATUS_LABEL, downloadCsv, guestsIn, inr, phoneDisplay, shortDate } from "@/lib/format";
import type { BookingPass, BookingRecord, PaymentStatus } from "@/lib/types";
import { useDebounced } from "@/lib/useDebounced";

const REFRESH_MS = 30_000;
const PAGE = 100; // rows per page: a busy event's ledger never loads whole
const STATUS_FILTERS: PaymentStatus[] = ["paid", "pending", "failed"];
// food:updated keeps the Create Pass form's stock counts live.
const LIVE_EVENTS = ["bookings:updated", "passes:updated", "food:updated", "checkin:updated"];

/** Every booking, a page at a time: search, filter, export, check in, mark paid. The dashboard shows the latest few. */
export default function BookingsPage() {
  const [bookings, setBookings] = useState<BookingRecord[] | null>(null);
  const [total, setTotal] = useState(0);
  const [busy, setBusy] = useState<"" | "more" | "export">("");
  // The filters the list is for, and its oldest row: a refresh reloads every row from that one on (and any new
  // ones), so nothing on screen drops off the end, an open drawer included.
  const shown = useRef({ key: "", oldest: "" });
  const [error, setError] = useState("");
  const [updatedAt, setUpdatedAt] = useState<Date | null>(null);
  const [status, setStatus] = useState<PaymentStatus | "">("");
  const [search, setSearch] = useState("");
  const query = useDebounced(search.trim(), 300);
  const [reload, setReload] = useState(0);
  const [openCode, setOpenCode] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  // The newest booking in the first list: anything later arrived live, and its row washes gold as it appears.
  const newest = useRef<string | null>(null);

  // Any booking or door change on any device reloads the list in place (no skeleton).
  useShowLive(useLiveUpdates(LIVE_URL, LIVE_EVENTS, () => setReload((n) => n + 1)));

  // New filters: the first page. Otherwise (a live signal, every 30s as a fallback) the rows shown, refreshed.
  useEffect(() => {
    const ctrl = new AbortController();
    const key = `${status}|${query}`;
    const load = () => {
      const from = shown.current.key === key ? shown.current.oldest : "";
      return adminApi
        .bookings({ status, search: query, ...(from ? { since: from } : { limit: PAGE }) }, ctrl.signal)
        .then((b) => {
          if (from && shown.current.oldest !== from) return; // "Show more" landed meanwhile: the next refresh has it
          shown.current = { key, oldest: b.bookings.at(-1)?.createdAt ?? "" };
          newest.current ??= b.bookings.reduce((m, x) => (x.createdAt > m ? x.createdAt : m), "");
          setBookings(b.bookings);
          setTotal(b.total);
          setUpdatedAt(new Date());
          setError("");
        })
        .catch((e: Error) => {
          if (!ctrl.signal.aborted) setError(e.message);
        });
    };
    load();
    const id = setInterval(load, REFRESH_MS);
    return () => {
      ctrl.abort();
      clearInterval(id);
    };
  }, [status, query, reload]);

  const { togglePass, markPaid } = bookingActions(setBookings, () => {});
  const open = bookings?.find((b) => b.bookingCode === openCode) ?? null;
  const filtered = Boolean(status || query);

  async function showMore() {
    const { key, oldest } = shown.current;
    setBusy("more");
    try {
      const b = await adminApi.bookings({ status, search: query, limit: PAGE, before: oldest });
      if (shown.current.key !== key || shown.current.oldest !== oldest) return; // the filters changed meanwhile
      shown.current.oldest = b.bookings.at(-1)?.createdAt ?? oldest;
      setBookings((rows) => [...(rows ?? []), ...b.bookings.filter((x) => !rows?.some((r) => r.bookingCode === x.bookingCode))]);
      setTotal(b.total);
    } catch (e) {
      toast((e as Error).message, "error");
    } finally {
      setBusy("");
    }
  }

  // Every booking these filters match, not just the pages loaded.
  async function exportCsv() {
    setBusy("export");
    try {
      downloadCsv((await adminApi.bookings({ status, search: query })).bookings, status || "all");
    } catch (e) {
      toast((e as Error).message, "error");
    } finally {
      setBusy("");
    }
  }

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
        <div>
          <h1 className="font-serif text-2xl font-semibold sm:text-3xl">Bookings</h1>
          <p className="mt-1 text-sm text-muted">Wabi-Sabi workshop · Thursday, Dec 24 · Sirus Art Cafe · M Noushad</p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setReload((n) => n + 1)}
            className="inline-flex min-h-9 items-center gap-1.5 rounded-md px-2 text-xs text-muted hover:text-ink"
          >
            <RotateCw className="size-3.5" aria-hidden />
            {updatedAt ? `Updated ${updatedAt.toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" })}` : "Refresh"}
          </button>
          <button type="button" onClick={() => setCreating(true)} className="btn btn-primary">
            <Plus className="size-4" aria-hidden /> Create Pass
          </button>
        </div>
      </header>

      <section aria-label="Bookings" className="card overflow-hidden">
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
                label="Payment status"
                value={status}
                onChange={setStatus}
                options={[{ value: "", label: "All" }, ...STATUS_FILTERS.map((s) => ({ value: s, label: STATUS_LABEL[s] }))]}
              />
            </div>
            <button type="button" onClick={exportCsv} disabled={!bookings?.length || busy === "export"} className="btn btn-quiet">
              {busy === "export" ? <LoaderCircle className="size-4 animate-spin" aria-hidden /> : <Download className="size-4" aria-hidden />} Export CSV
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
              setStatus("");
            }}
          />
        ) : (
          <>
            <BookingTable bookings={bookings} since={newest.current ?? ""} onOpen={setOpenCode} onToggle={togglePass} />
            <BookingCards bookings={bookings} since={newest.current ?? ""} onOpen={setOpenCode} onToggle={togglePass} />
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line px-4 py-3">
              <p className="text-xs text-muted">
                {bookings.length < total ? `Showing ${bookings.length} of ${total} bookings` : `${total} ${total === 1 ? "booking" : "bookings"}`}
                {filtered ? " matching these filters" : ", newest first"} · Export CSV saves all {total}.
              </p>
              {bookings.length < total && (
                <button type="button" onClick={showMore} disabled={busy === "more"} className="btn btn-quiet min-h-9">
                  {busy === "more" && <LoaderCircle className="size-4 animate-spin" aria-hidden />} Show {Math.min(PAGE, total - bookings.length)} more
                </button>
              )}
            </div>
          </>
        )}
      </section>

      <BookingDrawer booking={open} onClose={() => setOpenCode(null)} onTogglePass={togglePass} onMarkPaid={markPaid} />
      <CreateTicket open={creating} onClose={() => setCreating(false)} reload={reload} />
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

type ListProps = {
  bookings: BookingRecord[];
  /** createdAt of the newest booking when the page loaded: later ones arrived live. */
  since: string;
  onOpen: (code: string) => void;
  onToggle: (b: BookingRecord, pass: BookingPass) => void;
};
type ItemProps = Omit<ListProps, "bookings"> & { b: BookingRecord };
/** Washes a row gold when it arrives live or anything on it changes (payment, a guest checked in). */
const useRowFlash = <T extends HTMLElement>({ b, since }: ItemProps) => useFlash<T>(b.updatedAt, b.createdAt > since, 2000);

/** One seat: check in right here. A group: "2 / 5 in", opening the receipt to check in each guest. */
function RowCheckIn({ b, onOpen, onToggle, className = "" }: { b: BookingRecord; onOpen: (code: string) => void; onToggle: ListProps["onToggle"]; className?: string }) {
  const n = b.passes?.length ?? 0;
  if (n === 1) return <CheckInToggle checkedIn={b.passes[0].checkedIn} what={`${b.fullName}'s pass`} onToggle={() => onToggle(b, b.passes[0])} className={className} />;
  const k = guestsIn(b);
  return (
    <button
      type="button"
      disabled={!n}
      title={n ? "Check in each guest" : "Passes are issued once paid"}
      aria-label={n ? `${k} of ${n} guests checked in for ${b.fullName}: open passes` : "Check in (not paid yet)"}
      onClick={(e) => {
        e.stopPropagation();
        onOpen(b.bookingCode);
      }}
      className={`btn tabular-nums ${n && k === n ? "border border-emerald/40 bg-emerald-wash text-emerald-dark hover:border-emerald" : "btn-quiet"} ${className}`}
    >
      <UserCheck className="size-4" aria-hidden />
      {n ? `${k} / ${n} in` : "Check in"}
    </button>
  );
}

function PaymentId({ b }: { b: BookingRecord }) {
  return b.razorpayPaymentId ? (
    <span className="inline-flex min-w-0 items-center">
      <span className="truncate font-mono text-xs">{b.razorpayPaymentId}</span>
      <CopyButton value={b.razorpayPaymentId} label="payment ID" />
    </span>
  ) : null;
}

function BookingTable({ bookings, since, onOpen, onToggle }: ListProps) {
  return (
    <div className="hidden xl:block">
      <table className="w-full text-sm">
        <thead className="border-b border-line text-left text-xs text-muted">
          <tr>
            <th scope="col" className="py-2.5 pl-4 pr-3 font-medium">Booking</th>
            <th scope="col" className="px-3 py-2.5 font-medium">Attendee</th>
            <th scope="col" className="px-3 py-2.5 font-medium">Seats & food</th>
            <th scope="col" className="px-3 py-2.5 font-medium">Payment</th>
            <th scope="col" className="py-2.5 pl-3 pr-4 text-right font-medium">Actions</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {bookings.map((b) => (
            <TableRow key={b.bookingCode} b={b} since={since} onOpen={onOpen} onToggle={onToggle} />
          ))}
        </tbody>
      </table>
    </div>
  );
}

function TableRow(props: ItemProps) {
  const { b, onOpen, onToggle } = props;
  const ref = useRowFlash<HTMLTableRowElement>(props);
  return (
    <tr ref={ref} onClick={() => onOpen(b.bookingCode)} className="cursor-pointer align-top transition-colors hover:bg-washi/70">
      <td className="whitespace-nowrap py-3 pl-4 pr-3">
        <span className="block font-mono text-[13px]">{b.bookingCode}</span>
        <span className="text-xs text-muted">{shortDate(b.createdAt)}</span>
        <span className="mt-1 block empty:hidden">
          <SourceBadge b={b} />
        </span>
      </td>
      <td className="px-3 py-3">
        <span className="block font-medium">{b.fullName}</span>
        <span className="mt-0.5 flex items-center gap-2 whitespace-nowrap text-xs text-muted">
          {phoneDisplay(b.phone)}
          <ContactLinks phone={b.phone} name={b.fullName} compact />
        </span>
      </td>
      <td className="px-3 py-3">
        <span className="block">
          {b.seats} {b.seats === 1 ? "seat" : "seats"}
        </span>
        <div className="mt-1.5 max-w-64">
          <FoodBadges items={b.foodItems} />
        </div>
      </td>
      <td className="px-3 py-3">
        <div className="flex items-center gap-2">
          <span className="font-medium">{inr(b.totalAmountInr)}</span>
          <PaymentPill b={b} />
        </div>
        <div className="mt-0.5 flex max-w-56 items-center gap-1.5 text-xs text-muted">
          <PaymentId b={b} />
        </div>
      </td>
      <td className="py-3 pl-3 pr-4">
        <div className="flex justify-end gap-2">
          <ResendEmail b={b} className="btn btn-quiet w-10 px-0" />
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
          <RowCheckIn b={b} onOpen={onOpen} onToggle={onToggle} className="w-[7.75rem] px-3" />
        </div>
      </td>
    </tr>
  );
}

function BookingCards({ bookings, since, onOpen, onToggle }: ListProps) {
  return (
    <ul className="grid gap-3 p-3 sm:p-4 md:grid-cols-2 xl:hidden">
      {bookings.map((b) => (
        <CardItem key={b.bookingCode} b={b} since={since} onOpen={onOpen} onToggle={onToggle} />
      ))}
    </ul>
  );
}

function CardItem(props: ItemProps) {
  const { b, onOpen, onToggle } = props;
  const ref = useRowFlash<HTMLLIElement>(props);
  return (
    <li ref={ref} className="flex flex-col rounded-lg border border-line bg-surface p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate font-medium">{b.fullName}</p>
          <p className="text-xs text-muted">
            <span className="font-mono">{b.bookingCode}</span> · <span className="whitespace-nowrap">{shortDate(b.createdAt)}</span>
          </p>
        </div>
        <PaymentPill b={b} />
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
        <span className="text-muted">
          {b.seats} {b.seats === 1 ? "seat" : "seats"}
        </span>
        <SourceBadge b={b} />
      </div>
      {!!b.foodItems?.length && (
        <div className="mt-2">
          <FoodBadges items={b.foodItems} />
        </div>
      )}
      <div className="mt-2 flex min-w-0 items-center gap-1.5 text-sm">
        <span className="font-medium">{inr(b.totalAmountInr)}</span>
        <span className="min-w-0 text-muted">
          <PaymentId b={b} />
        </span>
      </div>
      <div className="mt-auto flex items-center justify-between gap-2 pt-4">
        <div className="flex gap-1.5">
          <ContactLinks phone={b.phone} name={b.fullName} />
          <ResendEmail b={b} className="inline-grid size-9 place-items-center rounded-md border border-line bg-surface hover:border-ink disabled:opacity-50" />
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
        <RowCheckIn b={b} onOpen={onOpen} onToggle={onToggle} />
      </div>
    </li>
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
          : "Bookings appear here the moment someone books on the public page or at the desk."}
      </p>
      {filtered && (
        <button type="button" onClick={onClear} className="btn btn-quiet mt-4">
          Clear filters
        </button>
      )}
    </div>
  );
}
