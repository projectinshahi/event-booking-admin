"use client";

import { ArrowRight, Check, ChartPie, Download, IndianRupee, Plus, Ticket, UserCheck, UtensilsCrossed, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { BookingDrawer } from "@/components/BookingDrawer";
import { CreateTicket } from "@/components/CreateTicket";
import { useShowLive } from "@/components/Shell";
import { toast } from "@/components/Toaster";
import { Flash, Meter, PaymentPill, Skeleton, Thumb, useFlash } from "@/components/ui";
import { adminApi, bookingActions, LIVE_URL } from "@/lib/adminApi";
import { useLiveUpdates, type LiveStatus } from "@/hooks/useLiveUpdates";
import { downloadCsv, guestsIn, inr, phoneDisplay, shortDate } from "@/lib/format";
import type { AdminSummaryStats, BookingRecord } from "@/lib/types";

const RECENT = 8;
const REFRESH_MS = 30_000; // a fallback: the live stream normally refetches within a quarter second
// Bookings made or paid, guests scanned in, the ticket's price or seats, the menu: each is one of these signals.
const LIVE_EVENTS = ["bookings:updated", "checkin:updated", "passes:updated", "food:updated"];

const plural = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString("en-IN")} ${n === 1 ? one : many}`;

export default function DashboardPage() {
  const [summary, setSummary] = useState<AdminSummaryStats | null>(null);
  const [bookings, setBookings] = useState<BookingRecord[] | null>(null);
  const [error, setError] = useState("");
  const [updatedAt, setUpdatedAt] = useState(0);
  const [now, setNow] = useState(0);
  const [reload, setReload] = useState(0);
  const [openCode, setOpenCode] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [exporting, setExporting] = useState(false);
  // The newest booking at first load: anything later arrived live, and its row washes warm as it appears.
  const newest = useRef<string | null>(null);

  const live = useLiveUpdates(LIVE_URL, LIVE_EVENTS, () => setReload((n) => n + 1));
  useShowLive(live);

  useEffect(() => {
    const ctrl = new AbortController();
    const load = () =>
      Promise.all([adminApi.summary(ctrl.signal), adminApi.bookings({ limit: RECENT }, ctrl.signal)])
        .then(([s, b]) => {
          newest.current ??= b.bookings[0]?.createdAt ?? "";
          setSummary(s);
          setBookings(b.bookings);
          setUpdatedAt(Date.now());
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
  }, [reload]);

  // "Last updated" ages while nothing new loads (the server is unreachable).
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 15_000);
    return () => clearInterval(id);
  }, []);

  const { togglePass, markPaid } = bookingActions(setBookings, () => adminApi.summary().then(setSummary, () => {}));
  const open = bookings?.find((b) => b.bookingCode === openCode) ?? null;

  async function exportCsv() {
    setExporting(true);
    try {
      downloadCsv((await adminApi.bookings({})).bookings, "all");
    } catch (e) {
      toast(e instanceof Error ? e.message : "Couldn't export the bookings", "error");
    } finally {
      setExporting(false);
    }
  }

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-serif text-2xl font-semibold sm:text-3xl">Dashboard Overview</h1>
          <p className="mt-1 text-sm text-muted">
            Live event status • Last updated {updatedAt ? ago(Math.max(now, updatedAt) - updatedAt) : "…"}
          </p>
        </div>
        <div className="flex gap-2">
          <button type="button" onClick={exportCsv} disabled={exporting} className="btn btn-quiet">
            <Download className="size-4" aria-hidden /> {exporting ? "Exporting…" : "Export CSV"}
          </button>
          <button type="button" onClick={() => setCreating(true)} className="btn btn-primary">
            <Plus className="size-4" aria-hidden /> Create Pass
          </button>
        </div>
      </header>

      {error && (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-vermilion/25 bg-vermilion/5 px-4 py-3 text-sm text-vermilion-dark">
          <span>
            {summary ? "Couldn't refresh, showing the last loaded figures. " : "Couldn't load the dashboard. "}
            {error}
          </span>
          <button type="button" onClick={() => setReload((n) => n + 1)} className="btn btn-quiet min-h-9">
            Try again
          </button>
        </div>
      )}

      {summary ? <Kpis s={summary} live={live} /> : !error && <KpiSkeleton />}

      <div className="grid gap-6 lg:grid-cols-12">
        <RecentBookings bookings={bookings} since={newest.current ?? ""} onOpen={setOpenCode} />
        <FoodSummary s={summary} />
      </div>

      <BookingDrawer booking={open} onClose={() => setOpenCode(null)} onTogglePass={togglePass} onMarkPaid={markPaid} />
      <CreateTicket open={creating} onClose={() => setCreating(false)} reload={reload} />
    </div>
  );
}

function ago(ms: number) {
  const min = Math.floor(ms / 60_000);
  return min < 1 ? "just now" : min < 60 ? `${min} min ago` : `${Math.floor(min / 60)} h ago`;
}

function Kpi({ label, icon: Icon, value, children }: {
  label: string;
  icon: LucideIcon;
  value: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <article aria-label={label} className="card flex flex-col p-4 sm:p-5">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-muted">{label}</h2>
        <span className="grid size-8 place-items-center rounded-full bg-vermilion/10 text-vermilion">
          <Icon className="size-4" aria-hidden />
        </span>
      </div>
      <p className="mt-2 text-2xl font-bold tracking-tight sm:text-3xl">{value}</p>
      <div className="mt-auto pt-2 text-xs text-muted">{children}</div>
    </article>
  );
}

const of = (n: number) => <span className="text-base font-medium text-muted"> / {n.toLocaleString("en-IN")}</span>;

/** Seats, not bookings: a 3-seat booking is 3 tickets and 3 guests at the door. */
function Kpis({ s, live }: { s: AdminSummaryStats; live: LiveStatus }) {
  const ticketRevenue = s.totalCollectedInr - s.foodCollectedInr;
  const t = s.ticket;
  // Held: mid-checkout, or a desk UPI QR still up. They come back if nobody pays.
  const held = t ? Math.max(0, s.capacity - s.paidSeats - t.seatsRemaining) : 0;
  const pct = s.paidSeats ? Math.round((s.checkedInSeats / s.paidSeats) * 100) : 0;
  return (
    <section aria-label="Event totals" className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
      <Kpi label="Tickets Sold" icon={Ticket} value={<><Flash value={s.paidSeats}>{s.paidSeats.toLocaleString("en-IN")}</Flash>{of(s.capacity)}</>}>
        <Meter value={s.paidSeats} max={s.capacity} tone="bg-vermilion" label="Seats sold" />
        <p className="mt-2">
          {t ? (
            <>
              <Flash value={t.seatsRemaining}>{plural(t.seatsRemaining, "remaining seat")}</Flash>
              {held > 0 && ` • ${held} on hold`}
              {!t.onSale && " • Sales paused"}
            </>
          ) : (
            "No ticket set up yet"
          )}
        </p>
      </Kpi>
      <Kpi label="Ticket Revenue" icon={IndianRupee} value={<Flash value={ticketRevenue}>{inr(ticketRevenue)}</Flash>}>
        {/* Seats sold at an older price don't add up to today's: then it says today's price. */}
        {t && (ticketRevenue === s.paidSeats * t.priceInr
          ? `${plural(s.paidSeats, "ticket")} @ ${inr(t.priceInr)} each`
          : `${plural(s.paidSeats, "ticket")} • ${inr(t.priceInr)} each now`)}
      </Kpi>
      <Kpi label="Food Revenue" icon={UtensilsCrossed} value={<Flash value={s.foodCollectedInr}>{inr(s.foodCollectedInr)}</Flash>}>
        {plural(s.foodItems, "pre-ordered item")}
      </Kpi>
      <Kpi label="Checked In" icon={UserCheck} value={<><Flash value={s.checkedInSeats}>{s.checkedInSeats.toLocaleString("en-IN")}</Flash>{of(s.paidSeats)}</>}>
        {pct}% of guests arrived{live === "live" && <span className="whitespace-nowrap"> • Live scanning</span>}
      </Kpi>
    </section>
  );
}

function KpiSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading totals" className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
      {[0, 1, 2, 3].map((i) => (
        <div key={i} className="card p-4 sm:p-5">
          <Skeleton className="h-3 w-24" />
          <Skeleton className="mt-4 h-8 w-28" />
          <Skeleton className="mt-4 h-3 w-full" />
        </div>
      ))}
    </div>
  );
}

function RecentBookings({ bookings, since, onOpen }: { bookings: BookingRecord[] | null; since: string; onOpen: (code: string) => void }) {
  return (
    <section aria-labelledby="recent-h" className="card min-w-0 overflow-hidden lg:col-span-8">
      <div className="flex items-center justify-between gap-3 border-b border-line px-4 py-3.5 sm:px-5">
        <h2 id="recent-h" className="font-serif text-lg font-semibold">Recent Bookings</h2>
        <Link href="/admin/bookings" className="inline-flex min-h-9 items-center gap-1 text-sm font-medium text-vermilion hover:text-vermilion-dark">
          View All Bookings <ArrowRight className="size-4" aria-hidden />
        </Link>
      </div>
      {!bookings ? (
        <div aria-busy="true" aria-label="Loading bookings" className="divide-y divide-line">
          {[0, 1, 2, 3, 4].map((i) => (
            <div key={i} className="flex items-center gap-4 px-5 py-4">
              <Skeleton className="h-4 w-28" />
              <Skeleton className="h-4 flex-1" />
              <Skeleton className="h-6 w-24" />
            </div>
          ))}
        </div>
      ) : bookings.length === 0 ? (
        <p className="px-5 py-12 text-center text-sm text-muted">No bookings yet. They appear here the moment someone books.</p>
      ) : (
        // Phones scroll the table sideways; contact details and times stay on wider screens.
        <div className="overflow-x-auto">
          <table className="w-full min-w-[34rem] text-sm">
            <thead className="border-b border-line bg-washi/60 text-left text-xs text-muted">
              <tr>
                <th scope="col" className="py-2.5 pl-4 pr-2.5 font-medium sm:pl-5">Booking ID</th>
                <th scope="col" className="px-2.5 py-2.5 font-medium">Guest</th>
                <th scope="col" className="px-2.5 py-2.5 font-medium">Seats</th>
                <th scope="col" className="px-2.5 py-2.5 font-medium">Payment</th>
                <th scope="col" className="px-2.5 py-2.5 font-medium">Check-In</th>
                <th scope="col" className="py-2.5 pl-2.5 pr-4 text-right font-medium sm:pr-5"><span className="sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {bookings.map((b) => (
                <Row key={b.bookingCode} b={b} since={since} onOpen={onOpen} />
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

/** Washes warm for 2 s when it arrives live or anything on it changes (paid, a guest checked in). */
function Row({ b, since, onOpen }: { b: BookingRecord; since: string; onOpen: (code: string) => void }) {
  const ref = useFlash<HTMLTableRowElement>(b.updatedAt, b.createdAt > since, 2000);
  return (
    <tr ref={ref} onClick={() => onOpen(b.bookingCode)} className="cursor-pointer transition-colors hover:bg-washi/70">
      <td className="whitespace-nowrap py-3 pl-4 pr-2.5 sm:pl-5">
        <span className="block font-mono text-[13px]">{b.bookingCode}</span>
        <span className="hidden text-xs text-muted sm:block">{shortDate(b.createdAt)}</span>
      </td>
      {/* The email joins the phone on wide screens; the drawer always has both. */}
      <td className="px-2.5 py-3">
        <span className="block max-w-44 truncate font-medium 2xl:max-w-64">{b.fullName}</span>
        <span className="hidden max-w-44 truncate text-xs text-muted sm:block 2xl:max-w-64">
          {phoneDisplay(b.phone)}
          {b.email && <span className="hidden 2xl:inline"> • {b.email}</span>}
        </span>
      </td>
      <td className="whitespace-nowrap px-2.5 py-3">{plural(b.seats, "Seat")}</td>
      <td className="px-2.5 py-3">
        <PaymentPill b={b} />
      </td>
      <td className="whitespace-nowrap px-2.5 py-3">
        <CheckInRatio b={b} />
      </td>
      <td className="py-3 pl-2.5 pr-4 text-right sm:pr-5">
        <button
          type="button"
          aria-label={`View ${b.fullName}'s passes`}
          onClick={(e) => {
            e.stopPropagation();
            onOpen(b.bookingCode);
          }}
          className="btn btn-quiet min-h-8 px-2.5"
        >
          View
        </button>
      </td>
    </tr>
  );
}

/** "✓ 2 / 2" all in, "◔ 1 / 3" some, "0 / 4 Pending" none yet; "—" until paid (no passes). */
function CheckInRatio({ b }: { b: BookingRecord }) {
  const n = b.passes?.length ?? 0;
  if (!n) return <span className="text-muted" title="Passes are issued once paid">—</span>;
  const k = guestsIn(b);
  if (k === n)
    return (
      <span className="inline-flex items-center gap-1 font-semibold text-emerald-dark">
        <Check className="size-4" aria-hidden /> {k} / {n}
      </span>
    );
  if (k)
    return (
      <span className="inline-flex items-center gap-1 font-semibold text-amber-ink">
        <ChartPie className="size-4" aria-hidden /> {k} / {n}
      </span>
    );
  return (
    <span className="text-muted">
      0 / {n} <span className="text-xs">Pending</span>
    </span>
  );
}

/** What the kitchen makes: every item on the menu with how many paid guests pre-ordered. */
function FoodSummary({ s }: { s: AdminSummaryStats | null }) {
  return (
    <section aria-labelledby="food-h" className="card flex flex-col p-4 sm:p-5 lg:col-span-4">
      <h2 id="food-h" className="font-serif text-lg font-semibold">Food Pre-Orders Summary</h2>
      <p className="text-sm text-muted">Pre-orders to prepare</p>
      {!s ? (
        <div aria-busy="true" aria-label="Loading food" className="mt-4 space-y-3">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-10 w-full" />
          ))}
        </div>
      ) : s.food.length === 0 ? (
        <p className="mt-6 text-sm text-muted">No food on the menu yet.</p>
      ) : (
        <ul className="mt-3 divide-y divide-line">
          {s.food.map((f) => (
            <li key={f.id} className="flex items-center gap-3 py-2.5">
              <Thumb url={f.imageUrl} size="size-10" />
              <span className="min-w-0 flex-1 truncate text-sm">{f.name}</span>
              <span className={`text-lg font-bold ${f.quantity ? "" : "text-muted/60"}`}>
                <Flash value={f.quantity} />
              </span>
            </li>
          ))}
        </ul>
      )}
      {s && (
        <p className="mt-auto pt-4">
          <span className="inline-flex rounded-full bg-gold-wash px-3 py-1.5 text-sm font-semibold text-gold-ink">
            Total: {plural(s.foodItems, "item")} pre-ordered
          </span>
        </p>
      )}
    </section>
  );
}
