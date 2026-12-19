"use client";

import { ArrowLeft, ArrowRight, Banknote, ChevronDown, ChevronLeft, ChevronRight, CircleCheck, Download, FileArchive, LoaderCircle, Minus, Plus, Smartphone, UtensilsCrossed, X } from "lucide-react";
import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { adminApi, ApiError, type Issued as Ticket } from "@/lib/adminApi";
import { CheckoutClosed, loadCheckout, payAtDesk } from "@/lib/checkout";
import { cleanMobile, indianMobileOk, inr, methodLabel } from "@/lib/format";
import type { BookingRecord, DeskCheckout, FoodItem, IssuedPass, PassTierConfig, TicketMethod } from "@/lib/types";
import { zip } from "@/lib/zip";
import { toast } from "./Toaster";
import { CopyButton, Flash, Thumb, useFlash, VegMark } from "./ui";

type Form = {
  guestName: string;
  whatsapp: string;
  email: string;
  seats: number;
  food: Record<string, number>;
  method: TicketMethod;
  /** A cash note. */
  ref: string;
  sendEmail: boolean;
};
const BLANK: Form = { guestName: "", whatsapp: "", email: "", seats: 1, food: {}, method: "cash", ref: "", sendEmail: true };
type Typed = "guestName" | "whatsapp" | "email";

const emailOk = (s: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s.trim());
const seatsLeft = (t: PassTierConfig) => (t.active ? Math.max(0, t.seatCap - t.seatsTaken) : 0);
const stockLeft = (f: FoodItem) => (f.stockCap === null ? Infinity : Math.max(0, f.stockCap - f.stockTaken));
const foodLimit = (f: FoodItem) => Math.min(f.maxPerBooking, stockLeft(f));
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const focus = (root: HTMLElement | null, selector: string) => requestAnimationFrame(() => root?.querySelector<HTMLElement>(selector)?.focus());
/** A step change after a server call, rendered now so `focus` finds the new step (React would render it a moment later). */
const show = (update: () => void) => flushSync(update);

type Issued = { booking: BookingRecord; passes: IssuedPass[]; link?: string; emailed: boolean };
/**
 * A UPI ticket waiting on its Razorpay order. `phase`: Checkout is open over the dashboard, its answer is being
 * verified, or Checkout was closed unpaid (open it again, or release the seats).
 */
type Waiting = { booking: BookingRecord; checkout: DeskCheckout; phase: "checkout" | "confirming" | "closed" };

/**
 * "+ Create Pass": staff issue passes for walk-ins and phone bookings. Details first, then the guest proves their
 * email with a code (cash and UPI alike), then cash is issued at once, or UPI opens Razorpay Checkout on an order
 * for the exact total, verified on the server. The server holds the seats and food exactly as a public booking does and prices it from the database;
 * this form only shows the sums. Its state is its own (typing never re-renders the bookings table), and seat and
 * stock counts refetch in place whenever `reload` changes (the page bumps it on every live update), leaving what's
 * typed alone. A proved email stays proved while the dialog is open, so going back to change seats or the method
 * needs no second code.
 */
export function CreateTicket({ open, onClose, reload }: { open: boolean; onClose: () => void; reload: number }) {
  const ref = useRef<HTMLDialogElement>(null);
  const sending = useRef(false); // set at once: a double click lands twice before `busy` renders
  // While Razorpay Checkout is open the dialog steps aside: a modal dialog leaves the rest of the page (Checkout
  // too) unclickable. Its close event then isn't the staff closing the form.
  const away = useRef(false);
  const [form, setForm] = useState<Form>(BLANK);
  const [tiers, setTiers] = useState<PassTierConfig[] | null>(null);
  const [menu, setMenu] = useState<FoodItem[] | null>(null);
  const [loadError, setLoadError] = useState("");
  const [touched, setTouched] = useState<Partial<Record<Typed, boolean>>>({});
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [refused, setRefused] = useState(0);
  const [issued, setIssued] = useState<Issued | null>(null);
  const [stage, setStage] = useState<"details" | "otp">("details");
  const [proof, setProof] = useState<{ email: string; token: string } | null>(null);
  const [resendAt, setResendAt] = useState(0);
  const [waiting, setWaiting] = useState<Waiting | null>(null);

  useEffect(() => {
    const d = ref.current;
    if (open && !d?.open) {
      d?.showModal();
      focus(d, "#ticket-guestName");
    }
    if (!open && d?.open) d.close();
  }, [open]);

  useEffect(() => {
    if (!open) return;
    let stale = false;
    Promise.all([adminApi.passes(), adminApi.food()]).then(
      ([p, f]) => {
        if (stale) return;
        setTiers(p.passes);
        setMenu(f.food.filter((i) => i.isActive));
        setLoadError("");
      },
      (e: Error) => !stale && setLoadError(e.message),
    );
    return () => {
      stale = true;
    };
  }, [open, reload, refused]);

  const set = <K extends keyof Form>(k: K, v: Form[K]) => setForm((f) => ({ ...f, [k]: v }));
  const stepFood = useCallback((id: string, by: number) => setForm((f) => ({ ...f, food: { ...f.food, [id]: Math.max(0, (f.food[id] ?? 0) + by) } })), []);
  const leave = (k: Typed) => () => setTouched((t) => (t[k] ? t : { ...t, [k]: true }));

  // The one ticket (Ticket Settings), while it's on sale. Staff never see or pick a tier.
  const ticket = tiers?.find((t) => t.isTicket);
  const tier = ticket?.active ? ticket : undefined;
  const left = tier ? seatsLeft(tier) : 0;
  const maxSeats = tier ? Math.min(left, tier.maxSeatsPerBooking) : 0;
  const upi = form.method === "upi";
  const email = form.email.trim().toLowerCase();
  const proved = proof?.email === email;
  const { lines, foodTotal, foodCount, short } = useMemo(() => {
    const lines = (menu ?? []).filter((f) => (form.food[f._id] ?? 0) > 0);
    return {
      lines,
      foodTotal: lines.reduce((n, f) => n + f.priceInr * form.food[f._id], 0),
      foodCount: lines.reduce((n, f) => n + form.food[f._id], 0),
      short: lines.find((f) => form.food[f._id] > foodLimit(f)),
    };
  }, [menu, form.food]);
  const seatTotal = tier ? tier.priceInr * form.seats : 0;

  const errors = {
    guestName: form.guestName.trim().length < 2 && "Enter the guest's name.",
    whatsapp: !indianMobileOk(form.whatsapp) && "10 digits, like 98765 43210.",
    email: !emailOk(form.email) && "Enter a valid email address.",
    seats: !tiers
      ? "Loading passes…"
      : !tier
        ? "Sales are paused. Switch them on under Ticket Settings."
        : left === 0
            ? "Sold out."
          : form.seats > maxSeats && `Only ${plural(maxSeats, "seat")} can go on one pass now.`,
    food: short && (stockLeft(short) === 0 ? `${short.name} just sold out.` : `Only ${foodLimit(short)} × ${short.name} can be added now.`),
  };
  const invalid = Object.values(errors).some(Boolean);
  // Typed fields speak up once left (or on submit); seat and stock limits, which move live, at once.
  const shown = (k: keyof typeof errors) => ((tried || (k === "seats" ? !!tier : k === "food" || touched[k])) && errors[k]) || "";
  const aria = (k: keyof typeof errors) => ({ "aria-invalid": !!shown(k), "aria-describedby": `ticket-${k}-help` });

  function reset() {
    setForm(BLANK);
    setIssued(null);
    setTried(false);
    setTouched({});
    setError("");
    setStage("details");
    setProof(null);
  }

  /** One server step at a time: a double click, or a code typed while the last one is checking, does nothing. */
  async function run(job: () => Promise<void>) {
    if (sending.current) return;
    sending.current = true;
    setBusy(true);
    setError("");
    try {
      await job();
    } catch (err) {
      setError(err instanceof Error ? err.message : "That didn't go through. Try again.");
    } finally {
      sending.current = false;
      setBusy(false);
    }
  }

  // Step A: "Send OTP & Continue", or straight on when this email is already proved.
  function submit(e: React.FormEvent) {
    e.preventDefault();
    setTried(true);
    if (invalid || !tier) return focus(ref.current, "[aria-invalid=true]");
    if (proof && proved) return void run(() => create(proof.token));
    void run(async () => {
      await sendCode();
      show(() => setStage("otp"));
      focus(ref.current, "#ticket-otp");
    });
  }

  async function sendCode() {
    try {
      setResendAt(Date.now() + (await adminApi.sendOtp(email)).resendAfter * 1000);
    } catch (e) {
      // A code went to this email under a minute ago: it still works, so carry on to it.
      if (!(e instanceof ApiError && e.status === 429 && stage === "details")) throw e;
      setResendAt(Date.now() + Number(e.data.retryAfter ?? 60) * 1000);
    }
  }

  // Step B: the code proves the email, then the ticket is made.
  function verify(code: string) {
    void run(async () => {
      let token;
      try {
        token = (await adminApi.verifyOtp(email, code)).emailVerificationToken;
      } catch (e) {
        requestAnimationFrame(() => ref.current?.querySelector<HTMLInputElement>("#ticket-otp")?.select());
        throw e;
      }
      setProof({ email, token });
      await create(token);
    });
  }

  async function create(token: string) {
    let ordered = false;
    try {
      if (!tier) throw new Error("Sales are paused. Switch them on under Ticket Settings.");
      const { checkout, ...ticket } = await adminApi.createTicket({
        guestName: form.guestName.trim(),
        whatsapp: form.whatsapp,
        email,
        emailVerificationToken: token,
        passTierId: tier.tierId,
        seats: form.seats,
        foodItems: lines.map((f) => ({ foodItemId: f._id, quantity: form.food[f._id] })),
        paymentMethod: form.method,
        paymentRef: upi ? "" : form.ref.trim(),
        sendEmail: form.sendEmail,
      });
      setStage("details");
      if (checkout) {
        ordered = true;
        return await pay({ booking: ticket.booking, checkout, phase: "checkout" });
      }
      show(() => setIssued({ ...ticket, emailed: form.sendEmail && ticket.passes.length > 0 }));
      focus(ref.current, "#ticket-title");
    } catch (e) {
      if (ordered) throw e; // the order exists: the payment step says what went wrong
      if (e instanceof ApiError && e.data.emailUnverified) setProof(null); // the proof lapsed (30 minutes): a new code
      setStage("details");
      setRefused((n) => n + 1); // a 409 means the counts moved: show the fresh ones
      throw e;
    }
  }

  /** The dialog back over the page, after Checkout. */
  function comeBack() {
    if (!ref.current?.open) ref.current?.showModal();
    away.current = false;
  }

  /**
   * Step C, UPI: Razorpay Checkout over the dashboard. Its signed answer is verified on the server, which mints and
   * emails the passes as for cash. Closed unpaid, the dialog offers it again or releases the seats.
   */
  async function pay(w: Waiting) {
    const code = w.booking.bookingCode;
    setWaiting({ ...w, phase: "checkout" });
    away.current = true;
    ref.current?.close();
    let answer;
    try {
      answer = await payAtDesk(w.checkout, w.booking);
    } catch (e) {
      comeBack();
      show(() => setWaiting({ ...w, phase: "closed" }));
      focus(ref.current, "#ticket-title");
      if (e instanceof CheckoutClosed) return;
      throw e; // checkout.js didn't load: said on the payment step
    }
    comeBack();
    show(() => setWaiting({ ...w, phase: "confirming" }));
    try {
      landed(await adminApi.verifyDeskPayment(code, answer));
    } catch (e) {
      // Refused, or the answer didn't reach the server: the payment step asks Razorpay from here on.
      show(() => setWaiting({ ...w, phase: "closed" }));
      throw e;
    }
  }

  // Paid shows the passes, as cash does.
  function landed(t: Ticket) {
    show(() => {
      setWaiting(null);
      setIssued({ ...t, emailed: t.passes.length > 0 });
    });
    focus(ref.current, "#ticket-title");
  }

  // Checkout closed unpaid: a UPI request approved on the guest's phone later still lands. A check on every live
  // signal (`reload`: the webhook's broadcast) and every 3s besides; the server asks Razorpay, as its webhook can't
  // reach a laptop in development.
  const asking = waiting?.phase === "closed" ? waiting.booking.bookingCode : null;
  useEffect(() => {
    if (!asking) return;
    const ctrl = new AbortController();
    const check = () =>
      adminApi.deskPayment(asking, ctrl.signal).then(
        (t) => t.booking.paymentStatus === "paid" && landed(t),
        () => {}, // missed: the next check tries again
      );
    check();
    const every = setInterval(check, 3000);
    return () => {
      ctrl.abort();
      clearInterval(every);
    };
  }, [asking, reload]); // eslint-disable-line react-hooks/exhaustive-deps -- landed only sets state

  /** Frees the order's seats, to change the method or stop. If the payment beat it, its passes show instead. */
  function release({ close = false } = {}) {
    if (!waiting) return;
    const code = waiting.booking.bookingCode;
    void run(async () => {
      try {
        await adminApi.releaseDeskPayment(code);
      } catch (e) {
        if (!(e instanceof ApiError && e.status === 409)) throw e;
        const t = await adminApi.deskPayment(code);
        if (t.booking.paymentStatus !== "paid") throw e;
        return landed(t);
      }
      show(() => setWaiting(null));
      setRefused((n) => n + 1); // its seats are free again: fresh counts
      if (close) ref.current?.close();
      else focus(ref.current, "#ticket-title");
    });
  }

  return (
    <dialog
      ref={ref}
      aria-labelledby="ticket-title"
      onCancel={(e) => (sending.current || waiting) && e.preventDefault()} // no Esc mid-issue, or with seats held for UPI
      onClose={() => {
        if (away.current) return; // stepped aside for Checkout
        if (issued) reset();
        else setStage("details"); // what's typed stays; a code is asked for again only if the email changed
        onClose();
      }}
      // A ring, not a border: it takes no room, so the 94dvh form fits exactly and the footer's last pixel isn't clipped.
      className="ticket-modal m-auto max-h-[94dvh] w-[calc(100%-1.5rem)] max-w-2xl overflow-hidden rounded-2xl bg-surface p-0 text-ink shadow-xl ring-1 ring-line backdrop:backdrop-blur-xs"
    >
      {issued ? (
        <Success
          issued={issued}
          onAnother={() => {
            reset();
            focus(ref.current, "#ticket-guestName");
          }}
          onDone={() => ref.current?.close()}
        />
      ) : waiting ? (
        <PayStep waiting={waiting} busy={busy} error={error} onRetry={() => void run(() => pay(waiting))} onRelease={() => release()} onClose={() => release({ close: true })} />
      ) : stage === "otp" ? (
        <OtpStep
          email={email}
          upi={upi}
          total={seatTotal + foodTotal}
          resendAt={resendAt}
          busy={busy}
          error={error}
          onVerify={verify}
          onResend={() => void run(async () => {
            await sendCode();
            toast(`New code sent to ${email}`);
          })}
          onBack={() => {
            setError("");
            setStage("details");
            focus(ref.current, "#ticket-email");
          }}
          onClose={() => ref.current?.close()}
        />
      ) : (
        <form onSubmit={submit} noValidate className="flex max-h-[94dvh] flex-col">
          <header className="flex shrink-0 items-center justify-between gap-3 border-b border-line py-3 pl-5 pr-3">
            <div>
              <h2 id="ticket-title" tabIndex={-1} className="font-serif text-xl font-semibold outline-none">
                Create pass
              </h2>
              <p className="text-sm text-muted">For walk-ins and phone bookings, paid in cash or UPI.</p>
            </div>
            <CloseButton disabled={busy} onClick={() => ref.current?.close()} />
          </header>

          <div className="max-h-[75vh] min-h-0 flex-1 space-y-6 overflow-y-auto overscroll-contain px-5 py-5">
            {loadError && (
              <p role="alert" className="rounded-lg bg-vermilion/5 px-3 py-2 text-sm text-vermilion-dark">
                Couldn&apos;t load passes and menu. {loadError}
              </p>
            )}

            <Section n={1} title="Guest details">
              <div className="grid items-end gap-x-4 gap-y-1 sm:grid-cols-2">
                <Field id="ticket-guestName" label="Full name" error={shown("guestName")} className="sm:col-span-2">
                  <input
                    id="ticket-guestName"
                    {...aria("guestName")}
                    maxLength={100}
                    autoComplete="off"
                    value={form.guestName}
                    onChange={(e) => set("guestName", e.target.value)}
                    onBlur={leave("guestName")}
                    className="field h-11"
                  />
                </Field>
                <Field id="ticket-whatsapp" label="WhatsApp number" error={shown("whatsapp")} help="+91, spaces and dashes drop off.">
                  <div className="relative">
                    <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-muted">+91</span>
                    <input
                      id="ticket-whatsapp"
                      {...aria("whatsapp")}
                      type="tel"
                      inputMode="numeric"
                      autoComplete="off"
                      placeholder="98765 43210"
                      value={form.whatsapp}
                      onChange={(e) => set("whatsapp", cleanMobile(e.target.value))}
                      onBlur={leave("whatsapp")}
                      className="field h-11 pl-11 tracking-wide tabular-nums"
                    />
                  </div>
                </Field>
                <Field id="ticket-email" label="Email address" error={shown("email")} help="The QR passes go here.">
                  <input
                    id="ticket-email"
                    {...aria("email")}
                    type="email"
                    maxLength={254}
                    autoComplete="off"
                    spellCheck={false}
                    value={form.email}
                    onChange={(e) => set("email", e.target.value)}
                    onBlur={leave("email")}
                    className="field h-11"
                  />
                </Field>
              </div>
            </Section>

            <Section n={2} title="Seats & food" aside={tier && <SeatsLeft left={left} price={tier.priceInr} />}>
              <Field id="ticket-seats" group label="Seats" error={shown("seats")} help={tier ? `${plural(form.seats, "QR pass", "QR passes")}, one per guest · up to ${tier.maxSeatsPerBooking} per booking` : ""}>
                <Stepper labelledBy="ticket-seats-label" describedBy="ticket-seats-help" what="seat" value={form.seats} min={1} max={maxSeats} onStep={(by) => set("seats", form.seats + by)} />
              </Field>

              <details className="group mt-3 rounded-lg border border-line bg-white">
                <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 rounded-lg px-3 text-sm font-medium [&::-webkit-details-marker]:hidden">
                  <UtensilsCrossed className="size-4 text-muted" aria-hidden />
                  Food & drinks <span className="font-normal text-muted">(optional)</span>
                  <span className="ml-auto text-xs font-normal text-muted tabular-nums">
                    {foodCount ? `${plural(foodCount, "item")} · ${inr(foodTotal)}` : menu ? `${menu.length} on the menu` : "Loading…"}
                  </span>
                  <ChevronDown className="size-4 shrink-0 text-muted transition-transform group-open:rotate-180" aria-hidden />
                </summary>
                {menu && !menu.length ? (
                  <p className="border-t border-line px-3 py-3 text-sm text-muted">Nothing on the menu right now.</p>
                ) : (
                  <ul className="divide-y divide-line border-t border-line">
                    {menu?.map((f) => <FoodRow key={f._id} item={f} qty={form.food[f._id] ?? 0} onStep={stepFood} />)}
                  </ul>
                )}
              </details>
              {shown("food") && (
                <p id="ticket-food-help" role="alert" className="mt-1 text-xs text-vermilion-dark">
                  {shown("food")}
                </p>
              )}
            </Section>

            <Section n={3} title="Payment & issue">
              <fieldset>
                <legend className="sr-only">Payment method</legend>
                <div className="grid grid-cols-2 gap-2">
                  <Method value="cash" checked={!upi} onChange={() => setForm((f) => ({ ...f, method: "cash" }))} icon={Banknote} title="Cash" note="Received at the desk" />
                  <Method
                    value="upi"
                    checked={upi}
                    onChange={() => {
                      setForm((f) => ({ ...f, method: "upi", ref: "" }));
                      loadCheckout().catch(() => {}); // ready by the time the code is in; a failure is said then
                    }}
                    icon={Smartphone}
                    title="UPI"
                    note="QR code or UPI ID"
                  />
                </div>
              </fieldset>
              {upi ? (
                <p className="mt-3 text-sm text-muted">After the code, Razorpay opens for the exact total: the guest scans its QR or approves a request on their UPI app. It confirms itself.</p>
              ) : (
                <Field id="ticket-ref" className="mt-4" label={<>Reference note <span className="font-normal text-muted">(optional)</span></>} help="Who took it, or a receipt number.">
                  <input
                    id="ticket-ref"
                    aria-describedby="ticket-ref-help"
                    maxLength={100}
                    autoComplete="off"
                    spellCheck={false}
                    placeholder="e.g. Received by Rahul"
                    value={form.ref}
                    onChange={(e) => set("ref", e.target.value)}
                    className="field h-11"
                  />
                </Field>
              )}
              <button
                type="button"
                role="switch"
                aria-checked={upi || form.sendEmail}
                disabled={upi}
                onClick={() => set("sendEmail", !form.sendEmail)}
                className="mt-2 flex min-h-11 w-full items-center gap-3 rounded-lg text-left text-sm disabled:cursor-not-allowed"
              >
                <span className={`relative h-6 w-10 shrink-0 rounded-full transition-colors ${upi || form.sendEmail ? "bg-ink" : "bg-line-strong"} ${upi ? "opacity-50" : ""}`}>
                  <span className={`absolute left-0.5 top-0.5 size-5 rounded-full bg-white shadow-[0_1px_2px_rgb(28_27_26/0.3)] transition-transform ${upi || form.sendEmail ? "translate-x-4" : ""}`} />
                </span>
                <span>
                  Send QR passes to email immediately
                  <span className="block text-xs text-muted">{upi ? "Always, the moment the UPI payment lands." : emailOk(form.email) ? `To ${email}` : "To the guest's email above."}</span>
                </span>
              </button>
            </Section>
          </div>

          <footer className="shrink-0 border-t border-line bg-surface px-5 py-3">
            {error && (
              <p role="alert" className="mb-3 rounded-lg bg-vermilion/5 px-3 py-2 text-sm text-vermilion-dark">
                {error}
              </p>
            )}
            <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
              <p aria-live="polite" className="text-sm tabular-nums">
                <span className="text-muted">
                  Seats: {inr(seatTotal)} • Food: {inr(foodTotal)} |{" "}
                </span>
                <span className="font-semibold">Total: {inr(seatTotal + foodTotal)}</span>
              </p>
              <button type="submit" disabled={busy} aria-busy={busy} className="btn btn-primary h-11 max-sm:w-full">
                {busy ? (
                  <>
                    <LoaderCircle className="size-4 animate-spin" aria-hidden /> {!proved ? "Sending code…" : upi ? "Opening Razorpay…" : "Issuing…"}
                  </>
                ) : (
                  <>
                    {!proved ? "Send OTP & Continue" : upi ? "Pay with UPI" : "Create & Issue Pass"} <ArrowRight className="size-4" aria-hidden />
                  </>
                )}
              </button>
            </div>
          </footer>
        </form>
      )}
    </dialog>
  );
}

function Section({ n, title, aside, children }: { n: number; title: string; aside?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section aria-labelledby={`ticket-s${n}`}>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h3 id={`ticket-s${n}`} className="flex items-center gap-2 text-sm font-semibold">
          <span className="grid size-5 place-items-center rounded-full bg-ink text-[11px] text-white">{n}</span>
          {title}
        </h3>
        {aside}
      </div>
      {children}
    </section>
  );
}

/**
 * Label, control, and one line under it for a hint or the error. Every field keeps that line, so fields side by
 * side line up on their bottom edges. `group`: the control is a set of buttons, labelled by `${id}-label`.
 */
function Field({ id, label, help, error, group, className = "", children }: {
  id: string;
  label: React.ReactNode;
  help?: React.ReactNode;
  error?: string;
  group?: boolean;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div className={className}>
      {group ? (
        <p id={`${id}-label`} className="text-sm font-medium">
          {label}
        </p>
      ) : (
        <label htmlFor={id} className="text-sm font-medium">
          {label}
        </label>
      )}
      <div className="mt-1.5">{children}</div>
      <p id={`${id}-help`} className={`mt-1 min-h-4 text-xs leading-4 ${error ? "text-vermilion-dark" : "text-muted"}`}>
        {error || help}
      </p>
    </div>
  );
}

/** − n +, 44px tall, 40px buttons. A count above `max` (the limit fell live) shows red until it's brought down. */
function Stepper({ what, value, min = 0, max, onStep, labelledBy, describedBy }: {
  what: string;
  value: number;
  min?: number;
  max: number;
  onStep: (by: number) => void;
  labelledBy?: string;
  describedBy?: string;
}) {
  return (
    <div role="group" aria-labelledby={labelledBy} aria-label={labelledBy ? undefined : `${what} quantity`} aria-describedby={describedBy} className="inline-flex h-11 shrink-0 items-center rounded-lg border border-line-strong bg-white">
      <button type="button" aria-label={`One fewer ${what}`} disabled={value <= min} onClick={() => onStep(-1)} className="grid h-full min-w-10 place-items-center rounded-l-lg text-muted transition-colors hover:bg-washi hover:text-ink disabled:opacity-35 disabled:hover:bg-transparent">
        <Minus className="size-4" aria-hidden />
      </button>
      <output aria-live="polite" className={`w-8 text-center text-sm font-semibold tabular-nums ${value > max ? "text-vermilion-dark" : ""}`}>
        {value}
      </output>
      <button type="button" aria-label={`One more ${what}`} disabled={value >= max} onClick={() => onStep(1)} className="grid h-full min-w-10 place-items-center rounded-r-lg text-muted transition-colors hover:bg-washi hover:text-ink disabled:opacity-35 disabled:hover:bg-transparent">
        <Plus className="size-4" aria-hidden />
      </button>
    </div>
  );
}

/** "● 37 seats left · ₹999 per seat": green, amber at 5 or fewer, red when none; washes gold when it moves live. */
function SeatsLeft({ left, price }: { left: number; price: number }) {
  const tone = !left ? "bg-vermilion/5 text-vermilion-dark" : left <= 5 ? "bg-amber-wash text-amber-ink" : "bg-emerald-wash text-emerald-dark";
  const dot = !left ? "bg-vermilion" : left <= 5 ? "bg-amber-ink" : "bg-emerald";
  return (
    <p aria-live="polite" className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold tabular-nums ${tone}`}>
      <span aria-hidden className={`size-1.5 rounded-full ${dot}`} />
      <Flash value={left}>{left ? `${plural(left, "seat")} left` : "Sold out"}</Flash>
      <span className="font-normal opacity-80">· {inr(price)} per seat</span>
    </p>
  );
}

/** Memoised: a tap on one item's stepper re-renders that row only. */
const FoodRow = memo(function FoodRow({ item: f, qty, onStep }: { item: FoodItem; qty: number; onStep: (id: string, by: number) => void }) {
  const stock = stockLeft(f);
  const badge = useFlash<HTMLSpanElement>(stock);
  return (
    <li className="flex items-center gap-3 px-3 py-2">
      <Thumb url={f.imageUrl} size="size-11" />
      <div className="min-w-0 flex-1">
        <p className="flex items-center gap-1.5 text-sm font-medium">
          <VegMark veg={f.isVeg} />
          <span className="truncate">{f.name}</span>
        </p>
        <p className="mt-0.5 flex items-center gap-2 text-xs text-muted tabular-nums">
          {inr(f.priceInr)}
          {stock !== Infinity && (
            <span ref={badge} className={`rounded px-1.5 py-0.5 font-medium ${stock ? "bg-amber-wash text-amber-ink" : "bg-vermilion/10 text-vermilion-dark"}`}>
              {stock ? `${stock} left` : "Sold out"}
            </span>
          )}
        </p>
      </div>
      <Stepper what={f.name} value={qty} max={foodLimit(f)} onStep={(by) => onStep(f._id, by)} />
    </li>
  );
});

function Method({ value, checked, onChange, icon: Icon, title, note }: { value: TicketMethod; checked: boolean; onChange: () => void; icon: typeof Banknote; title: string; note: string }) {
  return (
    <label className="flex min-h-14 cursor-pointer items-center gap-3 rounded-xl border border-line-strong bg-white px-3.5 py-2.5 transition-colors hover:border-ink has-[:checked]:border-ink has-[:checked]:bg-ink has-[:checked]:text-white has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-ink">
      <input type="radio" name="ticket-method" value={value} checked={checked} onChange={onChange} className="sr-only" />
      <Icon className="size-5 shrink-0" aria-hidden />
      <span className="min-w-0">
        <span className="block text-sm font-semibold">{title}</span>
        <span className="block text-xs opacity-75">{note}</span>
      </span>
    </label>
  );
}

/** Seconds left until `until`, ticking. Used only by steps that mount when shown, so it never starts stale. */
function useSecondsLeft(until: number) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const tick = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(tick);
  }, []);
  return Math.max(0, Math.ceil((until - now) / 1000));
}

function StepHeader({ title, note, busy, onClose }: { title: React.ReactNode; note: React.ReactNode; busy: boolean; onClose: () => void }) {
  return (
    <header className="flex shrink-0 items-center justify-between gap-3 border-b border-line py-3 pl-5 pr-3">
      <div className="min-w-0">
        <h2 id="ticket-title" tabIndex={-1} className="flex items-center gap-2 font-serif text-xl font-semibold outline-none">
          {title}
        </h2>
        <p className="text-sm text-muted">{note}</p>
      </div>
      <CloseButton disabled={busy} onClick={onClose} />
    </header>
  );
}

/** Step B, for cash and UPI alike: the code emailed to the guest. Six digits check themselves. */
function OtpStep({ email, upi, total, resendAt, busy, error, onVerify, onResend, onBack, onClose }: {
  email: string;
  upi: boolean;
  total: number;
  resendAt: number;
  busy: boolean;
  error: string;
  onVerify: (code: string) => void;
  onResend: () => void;
  onBack: () => void;
  onClose: () => void;
}) {
  const [code, setCode] = useState("");
  const wait = useSecondsLeft(resendAt);
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (code.length === 6) onVerify(code);
      }}
      noValidate
      className="flex max-h-[94dvh] flex-col transition-[opacity,translate] duration-300 ease-out starting:translate-y-2 starting:opacity-0"
    >
      <StepHeader title="Verify the guest's email" note={<>Code sent to <span className="font-medium text-ink">{email}</span></>} busy={busy} onClose={onClose} />
      <div className="px-5 py-5">
        <Field id="ticket-otp" label="6-digit code" error={error} help="The guest reads it from their inbox. It can land in spam.">
          <input
            id="ticket-otp"
            aria-invalid={!!error}
            aria-describedby="ticket-otp-help"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            value={code}
            onChange={(e) => {
              const c = e.target.value.replace(/\D/g, "").slice(0, 6);
              setCode(c);
              if (c.length === 6) onVerify(c);
            }}
            className="field h-11 text-center font-mono text-lg tracking-[0.4em] tabular-nums"
          />
        </Field>
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
          <button type="button" disabled={busy} onClick={onBack} className="btn btn-quiet h-11">
            <ArrowLeft className="size-4" aria-hidden /> Back / Edit details
          </button>
          <button type="button" disabled={busy || wait > 0} onClick={onResend} className="btn btn-quiet h-11 tabular-nums">
            {wait ? `Resend OTP in ${wait}s` : "Resend OTP"}
          </button>
        </div>
      </div>
      <footer className="flex shrink-0 flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t border-line px-5 py-3">
        <p className="text-sm font-semibold tabular-nums">Total: {inr(total)}</p>
        <button type="submit" disabled={busy || code.length < 6} aria-busy={busy} className="btn btn-primary h-11 max-sm:w-full">
          {busy ? (
            <>
              <LoaderCircle className="size-4 animate-spin" aria-hidden /> Checking…
            </>
          ) : (
            <>
              {upi ? "Verify & Pay with UPI" : "Verify & Issue Pass"} <ArrowRight className="size-4" aria-hidden />
            </>
          )}
        </button>
      </footer>
    </form>
  );
}

/**
 * Step C, UPI, with Checkout closed: verifying its answer, or closed unpaid. Then the seats stay held while staff
 * open it again or release them; a payment approved meanwhile lands here by itself (the parent keeps asking).
 */
function PayStep({ waiting: { booking: b, phase }, busy, error, onRetry, onRelease, onClose }: {
  waiting: Waiting;
  busy: boolean;
  error: string;
  onRetry: () => void;
  onRelease: () => void;
  onClose: () => void;
}) {
  const confirming = phase !== "closed";
  return (
    <div className="flex max-h-[94dvh] flex-col transition-[opacity,translate] duration-300 ease-out starting:translate-y-2 starting:opacity-0">
      <StepHeader
        title={
          confirming ? (
            <>
              <LoaderCircle className="size-5 shrink-0 animate-spin text-muted" aria-hidden /> Confirming the payment…
            </>
          ) : (
            "UPI payment not finished"
          )
        }
        note={
          <>
            Booking <span className="font-mono text-ink">{b.bookingCode}</span> · {inr(b.totalAmountInr)}
          </>
        }
        busy={busy || confirming}
        onClose={onClose}
      />
      <div aria-live="polite" className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-5">
        <p className="text-sm">
          {b.fullName} · {plural(b.seats, "seat")}
          {b.foodTotalInr ? " + food" : ""}
        </p>
        <p className="mt-2 text-sm text-muted">
          {confirming
            ? "Razorpay says it's paid. Checking it with the server, then the passes are made and emailed."
            : `The seats stay held while the guest pays. If they approved the UPI request on their phone, this updates by itself; the passes go to ${b.email} the moment it's paid.`}
        </p>
        {error && (
          <p role="alert" className="mt-3 rounded-lg bg-vermilion/5 px-3 py-2 text-sm text-vermilion-dark">
            {error}
          </p>
        )}
      </div>
      {!confirming && (
        <footer className="flex shrink-0 flex-col-reverse gap-2 border-t border-line px-5 py-3 sm:flex-row sm:justify-between">
          <button type="button" disabled={busy} onClick={onRelease} className="btn btn-quiet h-11">
            <X className="size-4" aria-hidden /> Release Seats & Change Method
          </button>
          <button type="button" disabled={busy} onClick={onRetry} className="btn btn-primary h-11">
            {busy ? <LoaderCircle className="size-4 animate-spin" aria-hidden /> : <Smartphone className="size-4" aria-hidden />} Open UPI Payment Again
          </button>
        </footer>
      )}
    </div>
  );
}

function CloseButton({ onClick, disabled }: { onClick: () => void; disabled?: boolean }) {
  return (
    <button type="button" onClick={onClick} disabled={disabled} aria-label="Close" className="grid size-11 shrink-0 place-items-center rounded-md text-muted transition-colors hover:bg-washi hover:text-ink disabled:opacity-40">
      <X className="size-5" aria-hidden />
    </button>
  );
}

/** A pass as a PNG to forward: its QR at the server's whole-pixel scale (never resampled), with who and which seat. */
async function passImage(p: IssuedPass, of: number, b: BookingRecord): Promise<Blob> {
  const qr = new Image();
  qr.src = p.qrPng;
  await qr.decode();
  const w = Math.max(440, qr.width + 80);
  const c = Object.assign(document.createElement("canvas"), { width: w, height: qr.height + 210 });
  const g = c.getContext("2d")!;
  g.fillStyle = "#fff";
  g.fillRect(0, 0, c.width, c.height);
  g.fillStyle = "#1C1B1A";
  g.textAlign = "center";
  const text = (s: string, font: string, y: number) => {
    g.font = font;
    g.fillText(s, w / 2, y, w - 40);
  };
  text("WABI-SABI WORKSHOP", "600 15px system-ui, sans-serif", 40);
  text(`PASS ${p.seatIndex} OF ${of}`, "700 26px system-ui, sans-serif", 76);
  g.drawImage(qr, Math.round((w - qr.width) / 2), 96);
  text(b.fullName, "600 18px system-ui, sans-serif", qr.height + 136);
  text(p.passCode, "15px ui-monospace, monospace", qr.height + 164);
  text("Show this at the entrance. One QR per guest.", "13px system-ui, sans-serif", qr.height + 190);
  return new Promise((ok, fail) => c.toBlob((blob) => (blob ? ok(blob) : fail(new Error("Couldn't draw the pass"))), "image/png"));
}

function save(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  Object.assign(document.createElement("a"), { href: url, download: name }).click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const whatsappMessage = (b: BookingRecord, passes: number, link: string) =>
  [
    `Hi ${b.fullName.split(" ")[0]}, your Wabi-Sabi workshop booking is confirmed.`,
    `Booking ${b.bookingCode}, ${plural(b.seats, "seat")}.`,
    `${passes > 1 ? `Your ${passes} passes, one QR per guest` : "Your pass"}: ${link}`,
    "Thursday, Dec 24 · Sirus Art Cafe. Show the QR at the entrance.",
  ].join("\n");

function Success({ issued, onAnother, onDone }: { issued: Issued; onAnother: () => void; onDone: () => void }) {
  const { booking: b, passes, link, emailed } = issued;
  const [at, setAt] = useState(0);
  const [zipping, setZipping] = useState(false);
  const n = passes.length;
  const p = passes[at];
  const via = methodLabel(b); // Razorpay's own method once paid online, "Cash" at the desk
  const download = (x: IssuedPass) => passImage(x, n, b).then((blob) => save(blob, `wabi-sabi-${x.passCode}.png`));

  async function downloadAll() {
    setZipping(true);
    try {
      const files = await Promise.all(passes.map(async (x) => ({ name: `wabi-sabi-${x.passCode}.png`, data: new Uint8Array(await (await passImage(x, n, b)).arrayBuffer()) })));
      save(zip(files), `wabi-sabi-${b.bookingCode}.zip`);
    } catch {
      toast("Couldn't build the ZIP. Download the passes one by one.", "error");
    } finally {
      setZipping(false);
    }
  }

  return (
    <div className="flex max-h-[94dvh] flex-col transition-[opacity,translate] duration-300 ease-out starting:translate-y-2 starting:opacity-0">
      <header className="flex shrink-0 items-start justify-between gap-3 border-b border-line py-3 pl-5 pr-3">
        <div className="min-w-0 pt-1">
          <p className="inline-flex items-center gap-1.5 rounded-full bg-emerald-wash px-2.5 py-1 text-xs font-semibold text-emerald-dark">
            <CircleCheck className="size-3.5" aria-hidden /> Paid via {via}
          </p>
          <h2 id="ticket-title" tabIndex={-1} className="mt-2 font-serif text-xl font-semibold outline-none">
            {via === "Cash" ? `Booking created · ${n > 1 ? `${n} passes` : "1 pass"}` : `Payment received via ${via}`}
          </h2>
          <p className="mt-1 text-sm text-muted">
            <span className="font-medium text-ink">{b.fullName}</span> · {plural(b.seats, "seat")} · {inr(b.totalAmountInr)} paid
            {b.paymentRef && <> · {b.paymentRef}</>}
          </p>
          <p className="mt-0.5 inline-flex items-center gap-1 text-sm">
            <span className="font-mono">{b.bookingCode}</span>
            <CopyButton value={b.bookingCode} label="booking code" />
          </p>
        </div>
        <CloseButton onClick={onDone} />
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-5">
        <p className="text-center text-sm text-muted">{emailed ? `QR passes emailed to ${b.email}.` : "Not emailed: download them, or WhatsApp the link."}</p>
        <div className="mt-4 flex items-center justify-center gap-2 sm:gap-4">
          {n > 1 && <Arrow back disabled={at === 0} onClick={() => setAt(at - 1)} />}
          <figure aria-live="polite" className="flex w-full max-w-64 flex-col items-center rounded-xl border border-line bg-white p-4">
            <figcaption className="text-xs font-bold uppercase tracking-wider text-muted">
              Pass {p.seatIndex} of {n}
            </figcaption>
            {/* eslint-disable-next-line @next/next/no-img-element -- a data URL from the server, nothing to optimise */}
            <img key={p.passCode} src={p.qrPng} alt={`QR code for pass ${p.seatIndex} of ${n}`} className="mt-2 size-48 transition-opacity duration-200 starting:opacity-0" />
            <p className="mt-2 inline-flex items-center gap-1">
              <span className="font-mono text-[13px]">{p.passCode}</span>
              <CopyButton value={p.passCode} label="pass code" />
            </p>
            <button type="button" onClick={() => download(p)} className="btn btn-quiet mt-2 h-10 w-full text-xs">
              <Download className="size-3.5" aria-hidden /> Download QR
            </button>
          </figure>
          {n > 1 && <Arrow disabled={at === n - 1} onClick={() => setAt(at + 1)} />}
        </div>
        {n > 1 && (
          <div className="mt-2 flex justify-center">
            {passes.map((x, i) => (
              <button key={x.passCode} type="button" aria-label={`Pass ${i + 1} of ${n}`} aria-current={i === at} onClick={() => setAt(i)} className="grid size-7 place-items-center rounded-full">
                <span className={`size-2 rounded-full transition-colors ${i === at ? "bg-ink" : "bg-line-strong"}`} />
              </button>
            ))}
          </div>
        )}
      </div>

      <footer className="grid shrink-0 grid-cols-2 gap-2 border-t border-line px-5 py-3 sm:flex sm:flex-wrap sm:items-center">
        {n > 1 && (
          <button type="button" disabled={zipping} onClick={downloadAll} className="btn btn-quiet h-11 max-sm:px-2">
            {zipping ? <LoaderCircle className="size-4 animate-spin" aria-hidden /> : <FileArchive className="size-4" aria-hidden />} Download All (ZIP)
          </button>
        )}
        {link && (
          <CopyButton value={whatsappMessage(b, n, link)} label="WhatsApp message" className={`btn btn-quiet h-11 max-sm:px-2 ${n > 1 ? "" : "col-span-2"}`}>
            Copy WhatsApp message
          </CopyButton>
        )}
        <button type="button" onClick={onAnother} className="btn btn-primary col-span-2 h-11 sm:ml-auto">
          <Plus className="size-4" aria-hidden /> Create Another Pass
        </button>
      </footer>
    </div>
  );
}

function Arrow({ back, disabled, onClick }: { back?: boolean; disabled: boolean; onClick: () => void }) {
  const Icon = back ? ChevronLeft : ChevronRight;
  return (
    <button type="button" aria-label={back ? "Previous pass" : "Next pass"} disabled={disabled} onClick={onClick} className="grid size-11 shrink-0 place-items-center rounded-full border border-line-strong bg-white text-ink transition-colors hover:border-ink disabled:opacity-30">
      <Icon className="size-5" aria-hidden />
    </button>
  );
}
