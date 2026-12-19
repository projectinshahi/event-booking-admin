"use client";

import { Banknote, Mail, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { adminApi } from "@/lib/adminApi";
import { guestsIn, inr, longDate, methodLabel, phoneDisplay } from "@/lib/format";
import type { BookingPass, BookingRecord, ManualPaymentMethod } from "@/lib/types";
import { confirm } from "./ConfirmModal";
import { CheckInToggle, ContactLinks, CopyButton, FoodBadges, PaymentPill } from "./ui";

const HELPLINE = "98986 75423";
const RECEIVED_BY: Record<ManualPaymentMethod, string> = { cash: "Cash", upi_direct: "UPI (direct)", bank_transfer: "Bank transfer" };
/** A ticket issued as "pending" says how the money is expected: start "Mark paid" there. */
const expectedBy = (m?: string): ManualPaymentMethod => (m === "bank_transfer" ? m : m === "upi" ? "upi_direct" : "cash");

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

/** Sends a paid booking's QR passes again, after a confirm. Nothing until it's paid. Icon-only without children. */
export function ResendEmail({ b, className, children }: { b: BookingRecord; className: string; children?: React.ReactNode }) {
  const [busy, setBusy] = useState(false);
  if (b.paymentStatus !== "paid" || !b.passes?.length) return null;
  const n = b.passes.length;
  return (
    <button
      type="button"
      disabled={busy}
      aria-label={children ? undefined : `Resend passes email to ${b.fullName}`}
      title={children ? undefined : "Resend email"}
      onClick={async (e) => {
        e.stopPropagation();
        const ok = await confirm({
          tone: "neutral",
          icon: Mail,
          title: "Email the passes again?",
          message: `${n === 1 ? "1 QR pass" : `${n} QR passes`} for ${b.fullName} go to ${b.email}.`,
          confirmLabel: "Send email",
        });
        if (!ok) return;
        setBusy(true);
        adminApi
          .resendEmail(b.bookingCode)
          .catch(() => {}) // the toast said why
          .finally(() => setBusy(false));
      }}
      className={className}
    >
      <Mail className="size-4" aria-hidden />
      {children && (busy ? "Sending…" : children)}
    </button>
  );
}

/** Right-hand receipt inspector. Native <dialog>: focus trap, Esc and backdrop come free. */
export function BookingDrawer({ booking, onClose, onTogglePass, onMarkPaid }: {
  booking: BookingRecord | null;
  onClose: () => void;
  onTogglePass: (b: BookingRecord, pass: BookingPass) => void;
  onMarkPaid: (b: BookingRecord, method: ManualPaymentMethod) => Promise<void>;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [method, setMethod] = useState<ManualPaymentMethod>("cash");
  const [paying, setPaying] = useState(false);
  const open = booking !== null;
  const code = booking?.bookingCode;
  const expected = expectedBy(booking?.paymentMethod);
  useEffect(() => setMethod(expected), [code, expected]);

  useEffect(() => {
    const d = ref.current;
    if (open && !d?.open) d?.showModal();
    if (!open && d?.open) d.close();
  }, [open]);

  async function markPaid(b: BookingRecord) {
    const how = RECEIVED_BY[method].toLowerCase();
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
            {!!b.passes?.length && (
              <section aria-labelledby="passes-h">
                <div className="flex items-baseline justify-between gap-3">
                  <h3 id="passes-h" className="text-sm font-medium">
                    Passes
                  </h3>
                  <span className="text-sm tabular-nums text-muted">
                    {guestsIn(b)} / {b.passes.length} checked in
                  </span>
                </div>
                <ul className="mt-1 divide-y divide-line">
                  {b.passes.map((p) => (
                    <li key={p.passCode} className="flex items-center justify-between gap-3 py-2.5">
                      <div className="min-w-0">
                        <p className="text-sm font-medium">
                          Pass {p.seatIndex} of {b.passes.length} <span className="ml-1 font-mono text-xs font-normal text-muted">{p.passCode}</span>
                        </p>
                        <p className={`text-xs ${p.checkedIn ? "text-emerald-dark" : "text-muted"}`}>
                          {p.checkedIn ? `Checked in ${p.checkedInAt ? longDate(p.checkedInAt) : ""}${p.checkedInBy ? ` by ${p.checkedInBy}` : ""}` : "Pending"}
                        </p>
                      </div>
                      <CheckInToggle
                        checkedIn={p.checkedIn}
                        what={`pass ${p.seatIndex} of ${b.passes.length} for ${b.fullName}`}
                        onToggle={() => onTogglePass(b, p)}
                        className="shrink-0"
                      />
                    </li>
                  ))}
                </ul>
                <ResendEmail b={b} className="btn btn-quiet mt-2 w-full">
                  Resend passes email
                </ResendEmail>
              </section>
            )}

            <section aria-labelledby="order-h">
              <h3 id="order-h" className="text-sm font-medium">Order</h3>
              <dl className="mt-1 divide-y divide-line">
                <Row label="Seats">
                  {b.seats} {b.seats === 1 ? "seat" : "seats"}
                </Row>
                {!!b.foodItems?.length && (
                  <Row label="Food">
                    <FoodBadges items={b.foodItems} />
                  </Row>
                )}
                <Row label="Booked">{longDate(b.createdAt)}</Row>
              </dl>
              <div className="mt-3 flex items-baseline justify-between gap-3 rounded-lg border border-line bg-washi/60 px-4 py-3">
                <span className="text-sm text-muted">
                  {b.isComplimentary && "Complimentary: "}
                  {inr(b.unitPriceInr)} × {b.seats} {b.seats === 1 ? "seat" : "seats"}
                  {!!b.foodTotalInr && ` + ${inr(b.foodTotalInr)} food`}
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
                  For cash, direct UPI or a bank transfer collected at the door or over the helpline ({HELPLINE}).
                </p>
                <fieldset className="mt-3 flex gap-2">
                  <legend className="sr-only">Received by</legend>
                  {(Object.keys(RECEIVED_BY) as ManualPaymentMethod[]).map((m) => (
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
                      {RECEIVED_BY[m]}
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
                  <PaymentPill b={b} />
                </Row>
                <Row label="Booked via">
                  {b.source === "admin_manual" ? `Dashboard${b.createdBy ? `, by ${b.createdBy}` : ""}` : b.paymentMode === "pay_at_venue" ? "Pay at venue" : "Razorpay checkout"}
                </Row>
                {b.notes && <Row label="Notes">{b.notes}</Row>}
                <Row label="Method">{b.paymentMethod ? methodLabel(b) : "—"}</Row>
                {b.paymentRef && <Row label={b.paymentMethod === "cash" ? "Cash note" : "UTR / ref"}>{b.paymentRef}</Row>}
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
        </div>
      )}
    </dialog>
  );
}
