"use client";

import { Banknote, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { inr, longDate, methodLabel, phoneDisplay } from "@/lib/format";
import type { BookingRecord, ManualPaymentMethod } from "@/lib/types";
import { confirm } from "./ConfirmModal";
import { CheckInToggle, ContactLinks, CopyButton, StatusBadge, TierBadge } from "./ui";

const HELPLINE = "98986 75423";

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-4 py-2.5">
      <dt className="shrink-0 text-sm text-muted">{label}</dt>
      <dd className="min-w-0 text-right text-sm">{children}</dd>
    </div>
  );
}

function Id({ value, label }: { value?: string; label: string }) {
  if (!value) return <span className="text-muted">—</span>;
  return (
    <span className="inline-flex items-center gap-1">
      <span className="break-all font-mono text-[13px]">{value}</span>
      <CopyButton value={value} label={label} />
    </span>
  );
}

/** Right-hand receipt inspector. Native <dialog>: focus trap, Esc and backdrop come free. */
export function BookingDrawer({ booking, onClose, onToggleCheckIn, onMarkPaid }: {
  booking: BookingRecord | null;
  onClose: () => void;
  onToggleCheckIn: (b: BookingRecord) => void;
  onMarkPaid: (b: BookingRecord, method: ManualPaymentMethod) => Promise<void>;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [method, setMethod] = useState<ManualPaymentMethod>("cash");
  const [paying, setPaying] = useState(false);
  const open = booking !== null;

  useEffect(() => {
    const d = ref.current;
    if (open && !d?.open) d?.showModal();
    if (!open && d?.open) d.close();
  }, [open]);

  async function markPaid(b: BookingRecord) {
    const how = method === "cash" ? "cash" : "direct UPI";
    const ok = await confirm({
      tone: "success",
      icon: Banknote,
      title: "Mark as paid?",
      message: `Record ${inr(b.totalAmountInr)} received by ${how} from ${b.fullName}. This can't be undone here.`,
      confirmLabel: `Mark ${inr(b.totalAmountInr)} paid`,
    });
    if (!ok) return;
    setPaying(true);
    try {
      await onMarkPaid(b, method);
    } catch {
      // toast already shown
    } finally {
      setPaying(false);
    }
  }

  const b = booking;
  const unpaid = b?.paymentStatus === "pending" || b?.paymentStatus === "failed";

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      aria-labelledby="receipt-title"
      onClick={(e) => e.target === e.currentTarget && ref.current?.close()}
      className="drawer-right sheet m-0 ml-auto h-dvh max-h-none w-full max-w-md p-0 text-ink"
    >
      {b && (
        <div className="flex h-full flex-col">
          <header className="border-b border-line px-5 pb-4 pt-4">
            <div className="flex items-center justify-between gap-3">
              <span className="inline-flex items-center gap-1 text-sm">
                <span className="font-mono">{b.bookingCode}</span>
                <CopyButton value={b.bookingCode} label="booking code" />
              </span>
              <button
                type="button"
                aria-label="Close receipt"
                onClick={() => ref.current?.close()}
                className="grid size-10 place-items-center rounded-lg hover:bg-line/60"
              >
                <X className="size-5" aria-hidden />
              </button>
            </div>
            <h2 id="receipt-title" className="mt-1 font-serif text-2xl font-semibold">
              {b.fullName}
            </h2>
            <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
              <span className="min-w-0 text-sm text-muted">
                {phoneDisplay(b.phone)}
                {b.email && <span className="block break-all">{b.email}</span>}
              </span>
              <ContactLinks phone={b.phone} name={b.fullName} />
            </div>
          </header>

          <div className="flex-1 space-y-6 overflow-y-auto px-5 py-5">
            <section aria-labelledby="order-h">
              <h3 id="order-h" className="text-sm font-medium">Order</h3>
              <dl className="mt-1 divide-y divide-line">
                <Row label="Pass">
                  <TierBadge tier={b.passTier} name={b.passName} />
                </Row>
                <Row label="Booked">{longDate(b.createdAt)}</Row>
              </dl>
              <div className="mt-3 flex items-baseline justify-between gap-3 rounded-lg border border-line bg-washi/60 px-4 py-3">
                <span className="text-sm text-muted">
                  {inr(b.unitPriceInr)} × {b.seats} {b.seats === 1 ? "seat" : "seats"}
                </span>
                <span className="text-xl font-semibold">{inr(b.totalAmountInr)}</span>
              </div>
            </section>

            {unpaid && (
              <section aria-labelledby="manual-h" className="rounded-lg border border-amber-ink/25 bg-amber-wash p-4">
                <h3 id="manual-h" className="flex items-center gap-2 text-sm font-medium text-amber-ink">
                  <Banknote className="size-4" aria-hidden /> Mark paid manually
                </h3>
                <p className="mt-1 text-sm text-ink/80">
                  For cash or direct UPI collected at the door or over the helpline ({HELPLINE}).
                </p>
                <fieldset className="mt-3 flex gap-2">
                  <legend className="sr-only">Received by</legend>
                  {(["cash", "upi_direct"] as const).map((m) => (
                    <label
                      key={m}
                      className="flex min-h-10 flex-1 cursor-pointer items-center justify-center gap-2 rounded-lg border border-line-strong bg-surface px-3 text-sm has-[:checked]:border-ink has-[:checked]:font-medium has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-ink"
                    >
                      <input
                        type="radio"
                        name="manual-method"
                        value={m}
                        checked={method === m}
                        onChange={() => setMethod(m)}
                        className="sr-only"
                      />
                      {m === "cash" ? "Cash" : "UPI (direct)"}
                    </label>
                  ))}
                </fieldset>
                <button type="button" disabled={paying} onClick={() => markPaid(b)} className="btn btn-primary mt-3 w-full">
                  {paying ? "Saving…" : `Mark ${inr(b.totalAmountInr)} paid`}
                </button>
              </section>
            )}

            <section aria-labelledby="pay-h">
              <h3 id="pay-h" className="text-sm font-medium">Payment</h3>
              <dl className="mt-1 divide-y divide-line">
                <Row label="Status">
                  <StatusBadge status={b.paymentStatus} />
                </Row>
                <Row label="Booked via">{b.paymentMode === "pay_at_venue" ? "Pay at venue" : "Razorpay checkout"}</Row>
                <Row label="Method">{b.paymentMethod ? methodLabel(b) : "—"}</Row>
                <Row label="Razorpay order">
                  <Id value={b.razorpayOrderId} label="Razorpay order ID" />
                </Row>
                <Row label="Razorpay payment">
                  <Id value={b.razorpayPaymentId} label="Razorpay payment ID" />
                </Row>
                <Row label="Paid at">{longDate(b.paidAt)}</Row>
                <Row label="Last updated">{longDate(b.updatedAt)}</Row>
              </dl>
            </section>

          </div>

          <footer className="flex items-center justify-between gap-3 border-t border-line px-5 py-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
            <span className="min-w-0 text-sm text-muted">
              {b.checkedIn ? (
                <>
                  Admitted {b.checkedInAt ? longDate(b.checkedInAt) : "at the door"}
                  {b.checkedInBy && <span className="block break-all">by {b.checkedInBy}</span>}
                </>
              ) : (
                "Not checked in yet"
              )}
            </span>
            <CheckInToggle checkedIn={b.checkedIn} name={b.fullName} onToggle={() => onToggleCheckIn(b)} />
          </footer>
        </div>
      )}
    </dialog>
  );
}
