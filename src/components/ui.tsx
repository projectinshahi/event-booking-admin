"use client";

import { Check, Copy, MessageCircle, Phone, RotateCcw, UserCheck, UtensilsCrossed } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { LiveStatus } from "@/hooks/useLiveUpdates";
import { STATUS_LABEL, methodLabel, telLink, whatsappLink } from "@/lib/format";
import type { BookingRecord, FoodLine, PaymentStatus } from "@/lib/types";
import { confirm } from "./ConfirmModal";
import { toast } from "./Toaster";

/** Pre-ordered food, one chip per item ("2× Masala Chai"), for staff handing it out. Nothing when none. */
export function FoodBadges({ items, large = false }: { items?: FoodLine[]; large?: boolean }) {
  if (!items?.length) return null;
  return (
    // spans, not ul/li: these also sit inside buttons (the door screen's recent list)
    <span role="list" aria-label="Food pre-order" className="flex flex-wrap gap-1">
      {items.map((f) => (
        <span
          role="listitem"
          key={f.foodItemId}
          className={`inline-flex items-center rounded-md border border-gold/45 bg-gold-wash font-medium text-gold-ink ${large ? "px-2.5 py-1 text-sm" : "px-1.5 py-0.5 text-[11px]"}`}
        >
          {f.quantity}× {f.name}
        </span>
      ))}
    </span>
  );
}

/** A menu item's photo, or a plate when it has none. */
export function Thumb({ url, size = "size-16" }: { url: string; size?: string }) {
  return url ? (
    // eslint-disable-next-line @next/next/no-img-element -- any image host the organizer uses
    <img src={url} alt="" loading="lazy" className={`${size} shrink-0 rounded-lg bg-washi object-cover`} />
  ) : (
    <span aria-hidden="true" className={`${size} grid shrink-0 place-items-center rounded-lg bg-washi text-gold/80`}>
      <UtensilsCrossed className="size-6" strokeWidth={1.5} />
    </span>
  );
}

/** The Indian veg / non-veg mark: a dot in a square, green or red. */
export function VegMark({ veg }: { veg: boolean }) {
  const color = veg ? "var(--color-emerald)" : "var(--color-vermilion)";
  return (
    <span role="img" aria-label={veg ? "Veg" : "Non-veg"} style={{ borderColor: color }} className="grid size-3.5 shrink-0 place-items-center rounded-[3px] border-[1.5px]">
      <span style={{ background: color }} className="size-1.5 rounded-full" />
    </span>
  );
}

/** On tickets staff issued from the dashboard: "Complimentary" for free ones, "Manual" for the rest. */
export function SourceBadge({ b }: { b: Pick<BookingRecord, "source" | "isComplimentary" | "createdBy"> }) {
  if (b.source !== "admin_manual") return null;
  return (
    <span
      title={b.createdBy ? `Issued by ${b.createdBy}` : undefined}
      className={`inline-flex items-center rounded-md border px-1.5 py-0.5 text-[11px] font-medium ${
        b.isComplimentary ? "border-dashed border-gold text-gold-ink" : "border-line-strong text-muted"
      }`}
    >
      {b.isComplimentary ? "Complimentary" : "Manual"}
    </span>
  );
}

const STATUS_STYLE: Record<PaymentStatus, string> = {
  paid: "bg-emerald-wash text-emerald-dark",
  pending: "bg-amber-wash text-amber-ink",
  failed: "bg-vermilion/10 text-vermilion-dark",
  refunded: "bg-line/70 text-muted",
};

/**
 * The status and how the money comes: "Paid • UPI" green, "Paid • Cash" charcoal (taken at the desk), "Pending • UPI"
 * amber, "Expired • UPI" red (an unpaid checkout whose hold ran out: its seats are free again).
 */
export function PaymentPill({ b }: { b: Pick<BookingRecord, "paymentStatus" | "paymentMethod" | "paymentMode" | "holdExpired"> }) {
  const tone = b.holdExpired ? STATUS_STYLE.failed : b.paymentStatus === "paid" && b.paymentMethod === "cash" ? "bg-ink/[0.07] text-ink" : STATUS_STYLE[b.paymentStatus];
  return (
    <span className={`inline-flex whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold ${tone}`}>
      {b.holdExpired ? "Expired" : (STATUS_LABEL[b.paymentStatus] ?? b.paymentStatus)} • {methodLabel(b)}
    </span>
  );
}

/** The live-updates stream, on the dark sidebar: a pulsing green "Live", amber "Reconnecting…", nothing until the first answer. */
export function LiveIndicator({ status, className = "" }: { status: LiveStatus; className?: string }) {
  if (status === "connecting") return null;
  const live = status === "live";
  return (
    <p role="status" className={`flex items-center gap-2 whitespace-nowrap text-xs font-medium ${live ? "text-emerald-300" : "text-amber-300"} ${className}`}>
      <span aria-hidden="true" className="relative flex size-2">
        {live && <span className="absolute inset-0 rounded-full bg-emerald-400 opacity-75 motion-safe:animate-ping" />}
        <span className={`relative size-2 rounded-full ${live ? "bg-emerald-400" : "bg-amber-400"}`} />
      </span>
      {live ? "Live" : "Reconnecting…"}
    </p>
  );
}

/** Copies `value`. Icon-only unless given children, which then label it (and `className` styles it). */
export function CopyButton({ value, label, children, className = "inline-grid size-7 shrink-0 place-items-center rounded-md text-muted transition-colors hover:bg-line/60 hover:text-ink" }: {
  value: string;
  label: string;
  children?: React.ReactNode;
  className?: string;
}) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      aria-label={children ? undefined : `Copy ${label}`}
      title={children ? undefined : `Copy ${label}`}
      onClick={(e) => {
        e.stopPropagation();
        navigator.clipboard.writeText(value).then(
          () => {
            toast(`${label[0].toUpperCase()}${label.slice(1)} copied`);
            setCopied(true);
            setTimeout(() => setCopied(false), 1500);
          },
          () => toast("Couldn't copy. Select the text instead.", "error"),
        );
      }}
      className={className}
    >
      {copied ? <Check className="size-3.5 text-emerald" aria-hidden /> : <Copy className="size-3.5" aria-hidden />}
      {children}
    </button>
  );
}

/** WhatsApp + call, for follow-up on unpaid or unsure bookings. */
export function ContactLinks({ phone, name, compact = false }: { phone: string; name: string; compact?: boolean }) {
  const cls = `inline-grid ${compact ? "size-7" : "size-9"} place-items-center rounded-md border border-line bg-surface transition-colors hover:border-ink`;
  return (
    <span className={`inline-flex ${compact ? "gap-1" : "gap-1.5"}`} onClick={(e) => e.stopPropagation()}>
      <a href={whatsappLink(phone)} target="_blank" rel="noopener noreferrer" aria-label={`WhatsApp ${name}`} title="WhatsApp" className={`${cls} text-emerald`}>
        <MessageCircle className="size-4" aria-hidden />
      </a>
      <a href={telLink(phone)} aria-label={`Call ${name}`} title="Call" className={`${cls} text-ink`}>
        <Phone className="size-4" aria-hidden />
      </a>
    </span>
  );
}

/** Checks one pass in, or (after a confirm) undoes it. `what` names it: "Asha's pass", "pass 2 of 5". */
export function CheckInToggle({ checkedIn, what, onToggle, className = "" }: {
  checkedIn: boolean;
  what: string;
  onToggle: () => void;
  className?: string;
}) {
  return (
    <button
      type="button"
      aria-pressed={checkedIn}
      aria-label={`Check in ${what}`}
      title={checkedIn ? "Undo check-in" : "Check in at the door"}
      onClick={async (e) => {
        e.stopPropagation();
        const ok =
          !checkedIn ||
          (await confirm({
            tone: "danger",
            icon: RotateCcw,
            title: "Undo check-in?",
            message: `This will mark ${what} as not checked in, so it can be scanned again at the entrance.`,
            confirmLabel: "Undo check-in",
          }));
        if (ok) onToggle();
      }}
      className={`btn ${checkedIn ? "border border-emerald/40 bg-emerald-wash text-emerald-dark hover:border-emerald" : "btn-quiet"} ${className}`}
    >
      {checkedIn ? <Check className="size-4" aria-hidden /> : <UserCheck className="size-4" aria-hidden />}
      {checkedIn ? "Checked in" : "Check in"}
    </button>
  );
}

const ARRIVED = Symbol("arrived");
const WASH = { backgroundColor: ["rgb(200 162 74 / 0.35)", "rgb(200 162 74 / 0)"] }; // gold, as on the public seat counts

/**
 * A soft gold wash, fading over `duration` ms (a second), on the element given the returned ref whenever `value` changes: a count
 * or a row updated live gets noticed. Not on first render, unless `arrived` (a row that just came in). The
 * element isn't re-mounted, so a button in it keeps focus.
 */
export function useFlash<T extends HTMLElement>(value: unknown, arrived = false, duration = 1000) {
  const ref = useRef<T>(null);
  const seen = useRef<unknown>(arrived ? ARRIVED : value);
  useEffect(() => {
    if (Object.is(seen.current, value)) return;
    seen.current = value;
    ref.current?.animate(WASH, { duration, easing: "ease-out" });
  }, [value, duration]);
  return ref;
}

/** A count that washes gold when it changes live (see useFlash). */
export function Flash({ value, children }: { value: unknown; children?: React.ReactNode }) {
  const ref = useFlash<HTMLSpanElement>(value);
  return (
    <span ref={ref} className="-mx-1 rounded px-1">
      {children ?? String(value)}
    </span>
  );
}

export function Skeleton({ className = "" }: { className?: string }) {
  return <div aria-hidden className={`animate-pulse rounded-md bg-line/70 ${className}`} />;
}

export function Meter({ value, max, tone, label }: { value: number; max: number; tone: string; label: string }) {
  const pct = max > 0 ? Math.min(100, (value / max) * 100) : 0;
  return (
    <div role="img" aria-label={`${label}: ${value} of ${max}`} className="h-1.5 overflow-hidden rounded-full bg-line">
      <div className={`h-full rounded-full ${tone} transition-[width] duration-500`} style={{ width: `${pct}%` }} />
    </div>
  );
}
