"use client";

import { Ban, Banknote, CircleCheck, LoaderCircle, ScanLine, TriangleAlert, type LucideIcon } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { confirm } from "@/components/ConfirmModal";
import { toast } from "@/components/Toaster";
import { TierBadge } from "@/components/ui";
import { ApiError, adminApi } from "@/lib/adminApi";
import { clockTime, inr, methodLabel, phoneDisplay } from "@/lib/format";
import type { BookingRecord, ManualPaymentMethod } from "@/lib/types";

export type Scan = { status: "loading" } | { status: "invalid"; message: string } | { status: "found"; booking: BookingRecord };

type Props = {
  /** null: closed. */
  scan: Scan | null;
  /** The dialog closed (a button, Escape or the backdrop): clear the scan and resume the camera. */
  onClose: () => void;
  /** The booking changed on the server: paid, checked in, or someone else checked it in first. */
  onChange: (b: BookingRecord) => void;
  onAdmitted: (b: BookingRecord) => void;
  onPaid: (b: BookingRecord) => void;
};

const BTN = "inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl px-4 font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50";
const QUIET = `${BTN} border border-[#E2D9C8] bg-white text-[#1C1B1A] hover:bg-[#F4EFE6]`;
const DARK = `${BTN} min-h-14 bg-[#1C1B1A] text-lg text-white hover:bg-black`;

/**
 * The verdict for one scanned or searched pass, over the whole screen. A native modal <dialog>: Escape, the
 * focus trap, the inert page and (with globals.css) the scroll lock come free. The server's atomic update is
 * the real one-time lock; this only shows it.
 */
export function ScanResultModal({ scan, onClose, onChange, onAdmitted, onPaid }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const d = ref.current;
    if (scan && !d?.open) d?.showModal();
    if (!scan && d?.open) d.close();
  }, [scan]);

  const close = () => {
    if (!busy) ref.current?.close(); // fires onClose
  };

  return (
    <dialog
      ref={ref}
      aria-labelledby="scan-verdict"
      onClose={onClose}
      onCancel={(e) => busy && e.preventDefault()} // Escape mid-request: wait for the answer
      onClick={(e) => e.target === e.currentTarget && close()} // the backdrop
      className="confirm-modal m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-md overflow-y-auto rounded-2xl border border-[#E2D9C8] bg-[#FAF7F2] p-0 text-[#1C1B1A] shadow-2xl backdrop:bg-black/50 backdrop:backdrop-blur-xs"
    >
      {scan?.status === "loading" ? (
        <div className="flex flex-col items-center gap-3 px-5 pb-5 pt-10 text-center">
          <LoaderCircle className="size-10 animate-spin text-[#57534E]" aria-hidden />
          <p id="scan-verdict" className="text-lg font-semibold">
            Verifying pass…
          </p>
          <button type="button" onClick={close} className={`${QUIET} mt-4`}>
            Cancel
          </button>
        </div>
      ) : scan?.status === "invalid" ? (
        <Invalid message={scan.message} close={close} />
      ) : scan ? (
        <Verdict key={scan.booking.bookingCode} b={scan.booking} {...{ busy, setBusy, close, onChange, onAdmitted, onPaid }} />
      ) : null}
    </dialog>
  );
}

function Banner({ bg, icon: Icon, title, children }: { bg: string; icon: LucideIcon; title: string; children?: React.ReactNode }) {
  return (
    <div className={`${bg} px-5 py-5 text-white`}>
      <p id="scan-verdict" className="flex items-center gap-3 text-xl font-extrabold leading-tight tracking-wide">
        <Icon className="size-9 shrink-0" strokeWidth={2.25} aria-hidden />
        {title}
      </p>
      {children && <p className="mt-2 font-semibold">{children}</p>}
    </div>
  );
}

function Invalid({ message, close }: { message: string; close: () => void }) {
  useEffect(() => signal(false), []);
  return (
    <>
      <Banner bg="bg-[#7F1D1D]" icon={Ban} title="Invalid or Unrecognized QR Code" />
      <div className="p-5">
        <p className="text-[0.9375rem] leading-relaxed text-[#57534E]">{message}</p>
        <button type="button" autoFocus onClick={close} className={`${DARK} mt-5`}>
          <ScanLine className="size-5" aria-hidden /> Try Again / Scan Next
        </button>
      </div>
    </>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-4 py-2.5">
      <dt className="shrink-0 text-[#57534E]">{label}</dt>
      <dd className="min-w-0 break-all text-right font-medium">{children}</dd>
    </div>
  );
}

function Verdict({ b, busy, setBusy, close, onChange, onAdmitted, onPaid }: Omit<Props, "scan" | "onClose"> & {
  b: BookingRecord;
  busy: boolean;
  setBusy: (busy: boolean) => void;
  close: () => void;
}) {
  const [admitted, setAdmitted] = useState(false);
  const [method, setMethod] = useState<ManualPaymentMethod>("cash");
  const view = admitted ? "admitted" : b.checkedIn ? "used" : b.paymentStatus === "paid" ? "valid" : b.paymentStatus === "refunded" ? "refunded" : "unpaid";
  const seats = `${b.seats} ${b.seats === 1 ? "Seat" : "Seats"}`;
  const total = inr(b.totalAmountInr);

  useEffect(() => {
    if (view !== "admitted") signal(view === "valid"); // the toast and the green banner say "admitted"
  }, [view]);

  async function admit(code = b.bookingCode) {
    setBusy(true);
    try {
      const { booking } = await adminApi.confirmCheckIn(code);
      setAdmitted(true);
      onChange(booking);
      onAdmitted(booking);
      toast(`Checked in: ${booking.fullName} (${booking.seats} ${booking.seats === 1 ? "seat" : "seats"})`);
    } catch (e) {
      const latest = e instanceof ApiError ? (e.data.booking as BookingRecord | undefined) : undefined;
      if (latest) onChange(latest); // someone else got there first: the verdict turns red
      else toast((e as Error).message, "error");
    } finally {
      setBusy(false);
    }
  }

  async function payAndAdmit() {
    const ok = await confirm({
      tone: "success",
      icon: Banknote,
      title: "Mark paid and check in?",
      message: `Record ${total} received by ${method === "cash" ? "cash" : "direct UPI"} from ${b.fullName}, then admit ${seats.toLowerCase()}. This can't be undone here.`,
      confirmLabel: `Mark ${total} paid & check in`,
    });
    if (!ok) return;
    setBusy(true);
    try {
      const { booking } = await adminApi.markPaid(b.bookingCode, method);
      onChange(booking);
      onPaid(booking);
    } catch {
      return setBusy(false); // the toast already said why
    }
    await admit();
  }

  return (
    <>
      {view === "valid" ? (
        <Banner bg="bg-[#15803D]" icon={CircleCheck} title="VALID PASS — READY FOR ENTRY" />
      ) : view === "admitted" ? (
        <Banner bg="bg-[#15803D]" icon={CircleCheck} title="ENTRY CONFIRMED">
          {seats} checked in{b.checkedInAt ? ` at ${clockTime(b.checkedInAt)}` : ""}. Welcome them in.
        </Banner>
      ) : view === "used" ? (
        <Banner bg="bg-[#B82925]" icon={TriangleAlert} title="ALREADY USED / CHECKED IN">
          {b.checkedInAt ? `Checked in at ${clockTime(b.checkedInAt)}` : "Checked in earlier"}
          {b.checkedInBy ? ` by ${b.checkedInBy}` : ""}. Do not admit again.
        </Banner>
      ) : view === "unpaid" ? (
        <Banner bg="bg-[#B45309]" icon={TriangleAlert} title={`PAYMENT PENDING — Collect ${total}`} />
      ) : (
        <Banner bg="bg-[#7F1D1D]" icon={Ban} title="REFUNDED — DO NOT ADMIT" />
      )}

      <div className="p-5">
        <h2 className="break-words text-2xl font-bold leading-tight">{b.fullName}</h2>
        <p className="mt-1 font-mono text-sm">{b.bookingCode}</p>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <TierBadge tier={b.passTier} name={b.passName} />
          <span className="rounded-lg bg-[#1C1B1A] px-3 py-1 font-bold text-white">{seats}</span>
        </div>

        <dl className="mt-4 divide-y divide-[#E2D9C8] border-y border-[#E2D9C8] text-sm">
          <Row label="Phone">{phoneDisplay(b.phone)}</Row>
          {view === "unpaid" ? (
            <Row label="Amount due">
              <span className="text-base font-bold text-[#B45309]">{total}</span>
            </Row>
          ) : (
            <>
              <Row label={view === "refunded" ? "Refunded" : "Amount paid"}>
                {total} <span className="font-normal text-[#57534E]">· {methodLabel(b)}</span>
              </Row>
              <Row label="Razorpay ID">
                <span className="font-mono">{b.razorpayPaymentId ?? "—"}</span>
              </Row>
            </>
          )}
        </dl>

        {view === "unpaid" && (
          <fieldset className="mt-4">
            <legend className="text-sm font-medium">Collected by</legend>
            <div className="mt-2 grid grid-cols-2 gap-2">
              {(["cash", "upi_direct"] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  aria-pressed={method === m}
                  disabled={busy}
                  onClick={() => setMethod(m)}
                  className={`min-h-[46px] rounded-xl border font-semibold transition-colors ${
                    method === m ? "border-[#B45309] bg-[#B45309]/10 text-[#B45309]" : "border-[#E2D9C8] bg-white hover:bg-[#F4EFE6]"
                  }`}
                >
                  {m === "cash" ? "Cash" : "UPI"}
                </button>
              ))}
            </div>
          </fieldset>
        )}

        <div className="mt-5 space-y-2.5">
          {view === "valid" ? (
            <>
              <button type="button" autoFocus disabled={busy} onClick={() => admit()} className={`${BTN} min-h-14 bg-[#15803D] text-lg font-bold tracking-wide text-white hover:bg-[#166534]`}>
                {busy ? "CHECKING IN…" : "CONFIRM ENTRY (CHECK IN)"}
              </button>
              <button type="button" disabled={busy} onClick={close} className={QUIET}>
                Cancel & Scan Next
              </button>
            </>
          ) : view === "unpaid" ? (
            <>
              <button type="button" autoFocus disabled={busy} onClick={payAndAdmit} className={`${BTN} bg-[#B45309] text-white hover:bg-[#92400E]`}>
                {busy ? "Saving…" : `Mark Paid (${method === "cash" ? "Cash" : "UPI"}) & Check In`}
              </button>
              <button type="button" disabled={busy} onClick={close} className={QUIET}>
                Close & Scan Next
              </button>
            </>
          ) : (
            // admitted, used, refunded: nothing left to do here but move on
            <button type="button" autoFocus onClick={close} className={DARK}>
              <ScanLine className="size-5" aria-hidden /> {view === "admitted" ? "Scan Next Guest" : "Close & Scan Next"}
            </button>
          )}
        </div>
      </div>
    </>
  );
}

let audio: AudioContext | undefined;

/** Door feedback: one high blip for a pass to admit; two low ones and a buzz for anything else. */
function signal(ok: boolean) {
  if (!ok) navigator.vibrate?.([90, 60, 90]);
  try {
    audio ??= new AudioContext();
    void audio.resume(); // allowed: staff tapped "Start camera" or a search result first
    const t = audio.currentTime;
    for (const at of ok ? [0] : [0, 0.18]) {
      const osc = audio.createOscillator();
      const gain = audio.createGain();
      osc.frequency.value = ok ? 880 : 280;
      gain.gain.setValueAtTime(0.12, t + at);
      gain.gain.exponentialRampToValueAtTime(0.001, t + at + 0.14);
      osc.connect(gain).connect(audio.destination);
      osc.start(t + at);
      osc.stop(t + at + 0.15);
    }
  } catch {
    // no Web Audio: the banner colour and the vibration still say it
  }
}
