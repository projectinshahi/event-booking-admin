"use client";

import { Check, Copy, MessageCircle, Phone, RotateCcw, UserCheck } from "lucide-react";
import { useState } from "react";
import type { LiveStatus } from "@/hooks/useLiveUpdates";
import { STATUS_LABEL, TIER_LABEL, telLink, whatsappLink } from "@/lib/format";
import type { PassTierId, PaymentStatus } from "@/lib/types";
import { confirm } from "./ConfirmModal";
import { toast } from "./Toaster";

const TIER_STYLE: Record<PassTierId, string> = {
  normal: "border-line-strong bg-surface text-ink",
  standard: "border-gold/60 bg-gold-wash text-gold-ink",
  premium: "border-ink bg-ink text-[#ecdcad]",
};

/** Colour comes from the tier slot; the label is the organizer's name for it (passName on a booking). */
export function TierBadge({ tier, name }: { tier: PassTierId; name?: string }) {
  return (
    <span className={`inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-medium ${TIER_STYLE[tier]}`}>
      {name || TIER_LABEL[tier] || tier}
    </span>
  );
}

const STATUS_STYLE: Record<PaymentStatus, string> = {
  paid: "bg-emerald-wash text-emerald-dark",
  pending: "bg-amber-wash text-amber-ink",
  failed: "bg-vermilion/10 text-vermilion-dark",
  refunded: "bg-line/70 text-muted",
};

export function StatusBadge({ status }: { status: PaymentStatus }) {
  return (
    <span className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-bold uppercase tracking-wider ${STATUS_STYLE[status]}`}>
      {STATUS_LABEL[status] ?? status}
    </span>
  );
}

/** The live-updates stream: "Live" while open, "Reconnecting…" while retried, nothing until the first answer. */
export function LivePill({ status }: { status: LiveStatus }) {
  if (status === "connecting") return null;
  const live = status === "live";
  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-2 py-0.5 text-xs font-medium ${
        live ? "border-emerald-200 bg-emerald-50 text-emerald-700" : "border-amber-200 bg-amber-50 text-amber-700"
      }`}
    >
      <span aria-hidden="true" className={`size-1.5 rounded-full ${live ? "bg-emerald-500 motion-safe:animate-pulse" : "bg-amber-400/80"}`} />
      {live ? "Live" : "Reconnecting…"}
    </span>
  );
}

export function CopyButton({ value, label }: { value: string; label: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      aria-label={`Copy ${label}`}
      title={`Copy ${label}`}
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
      className="inline-grid size-7 shrink-0 place-items-center rounded-md text-muted transition-colors hover:bg-line/60 hover:text-ink"
    >
      {copied ? <Check className="size-3.5 text-emerald" aria-hidden /> : <Copy className="size-3.5" aria-hidden />}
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

export function CheckInToggle({ checkedIn, name, onToggle, className = "" }: {
  checkedIn: boolean;
  name: string;
  onToggle: () => void;
  className?: string;
}) {
  return (
    <button
      type="button"
      aria-pressed={checkedIn}
      title={checkedIn ? "Undo check-in" : "Check in at the door"}
      onClick={async (e) => {
        e.stopPropagation();
        const ok =
          !checkedIn ||
          (await confirm({
            tone: "danger",
            icon: RotateCcw,
            title: "Undo check-in?",
            message: `This will mark ${name}'s pass as not checked in, so it can be scanned again at the entrance.`,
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
