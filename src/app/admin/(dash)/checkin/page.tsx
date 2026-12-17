"use client";

import { Ban, Banknote, Camera, CameraOff, CircleCheck, ImageUp, LoaderCircle, QrCode, RotateCcw, ScanLine, Search, TriangleAlert, X } from "lucide-react";
import type { CameraDevice, Html5Qrcode } from "html5-qrcode";
import { useCallback, useEffect, useImperativeHandle, useRef, useState } from "react";
import { confirm } from "@/components/ConfirmModal";
import { toast } from "@/components/Toaster";
import { Meter, Skeleton, StatusBadge, TierBadge } from "@/components/ui";
import { ApiError, adminApi, bookingActions } from "@/lib/adminApi";
import { inr, longDate, methodLabel, normalizeSearch, phoneDisplay } from "@/lib/format";
import type { AdminSummaryStats, BookingRecord, ManualPaymentMethod } from "@/lib/types";
import { useDebounced } from "@/lib/useDebounced";

const MIN_CHARS = 3;
const MAX_RESULTS = 8;

/** The attendee's QR holds JSON {"bookingCode","qrToken"}; only the token is trusted. */
function qrTokenFrom(text: string): string | null {
  try {
    const p = JSON.parse(text);
    return typeof p?.qrToken === "string" && /^[a-f0-9]{32}$/.test(p.qrToken) ? p.qrToken : null;
  } catch {
    return null;
  }
}

type Scan = { status: "loading" } | { status: "invalid"; message: string } | { status: "found"; booking: BookingRecord };

export default function CheckInPage() {
  const [text, setText] = useState("");
  const query = useDebounced(text.trim(), 300);
  const [results, setResults] = useState<BookingRecord[] | null>(null);
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState("");
  const [scan, setScan] = useState<Scan | null>(null);
  const [summary, setSummary] = useState<AdminSummaryStats | null>(null);
  const scanner = useRef<ScannerHandle>(null);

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

  const onScan = useCallback(async (raw: string) => {
    navigator.vibrate?.(60);
    setText("");
    const token = qrTokenFrom(raw);
    if (!token) return setScan({ status: "invalid", message: "This QR code isn't a Wabi-Sabi pass." });
    toast("QR scanned — verifying pass…");
    setScan({ status: "loading" });
    try {
      setScan({ status: "found", booking: (await adminApi.verifyPass({ token })).booking });
    } catch (e) {
      setScan({ status: "invalid", message: e instanceof ApiError && e.status === 404 ? "No pass matches this QR code. It may be fake or from another event." : (e as Error).message });
    }
  }, []);

  const nextScan = () => {
    setScan(null);
    scanner.current?.resume();
  };

  const actions = bookingActions(setResults, loadSummary);
  const putResult = (b: BookingRecord) => setResults((all) => all?.map((x) => (x.bookingCode === b.bookingCode ? b : x)) ?? all);
  const tooShort = text.trim() !== "" && normalizeSearch(text).length < MIN_CHARS;

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
        <div>
          <h1 className="font-serif text-2xl font-semibold sm:text-3xl">Door Check-In</h1>
          <p className="mt-1 text-sm text-muted">Thursday, Dec 24 · Sirus Art Cafe entrance</p>
        </div>
        {summary && (
          <div className="w-full sm:w-52 sm:text-right" aria-live="polite">
            <p className="text-sm">
              <span className="text-2xl font-bold">{summary.checkedInSeats}</span>
              <span className="text-muted"> / {summary.paidSeats} guests in</span>
            </p>
            <div className="mt-1.5">
              <Meter value={summary.checkedInSeats} max={summary.paidSeats} tone="bg-emerald" label="Guests checked in of seats sold" />
            </div>
          </div>
        )}
      </header>

      <Scanner ref={scanner} onScan={onScan} />

      <div>
        <label htmlFor="door-search" className="text-sm font-medium">
          No QR? Booking code, name, or last 4 digits of phone
        </label>
        <div className="relative mt-2">
          <Search className="pointer-events-none absolute left-4 top-1/2 size-5 -translate-y-1/2 text-ink" aria-hidden />
          <input
            id="door-search"
            type="search"
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            enterKeyHint="search"
            maxLength={50}
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              setScan(null);
            }}
            placeholder="WS-DEC24-… or 3210"
            className="h-14 w-full rounded-xl border-2 border-ink bg-white pl-12 pr-14 text-lg font-medium placeholder:font-normal placeholder:text-[#7a736b] focus:outline-none focus:ring-4 focus:ring-ink/15"
          />
          {text && (
            <button
              type="button"
              aria-label="Clear search"
              onClick={() => setText("")}
              className="absolute right-1 top-1/2 grid size-12 -translate-y-1/2 place-items-center rounded-lg text-muted hover:text-ink"
            >
              <X className="size-5" aria-hidden />
            </button>
          )}
        </div>
      </div>

      <div aria-live="polite" className="space-y-4">
        {scan ? (
          scan.status === "loading" ? (
            <CardSkeleton />
          ) : scan.status === "invalid" ? (
            <div role="alert" className="rounded-xl border-2 border-vermilion bg-vermilion/10 p-5">
              <p className="flex items-center gap-2 text-xl font-bold text-vermilion-dark">
                <Ban className="size-6 shrink-0" aria-hidden /> NOT VALID
              </p>
              <p className="mt-1 text-vermilion-dark">{scan.message}</p>
              <button type="button" onClick={nextScan} className="btn btn-quiet mt-4 min-h-11 w-full">
                Scan another pass
              </button>
            </div>
          ) : (
            <PassCard
              key={scan.booking.bookingCode}
              b={scan.booking}
              onUpdate={(b) => setScan({ status: "found", booking: b })}
              onAdmitted={loadSummary}
              onMarkPaid={async (m) => {
                const { booking } = await adminApi.markPaid(scan.booking.bookingCode, m);
                setScan({ status: "found", booking });
                loadSummary();
              }}
              onNext={nextScan}
            />
          )
        ) : error ? (
          <p role="alert" className="rounded-xl border border-vermilion/30 bg-vermilion/5 p-4 text-vermilion-dark">
            Search failed. {error}
          </p>
        ) : searching && !results ? (
          <CardSkeleton />
        ) : results === null ? (
          tooShort && <p className="px-1 text-sm text-muted">Keep typing: at least {MIN_CHARS} characters.</p>
        ) : results.length === 0 ? (
          <p className="rounded-xl border border-line bg-surface px-5 py-8 text-center">
            <span className="block text-lg font-medium">No booking for “{query}”</span>
            <span className="mt-1 block text-sm text-muted">Check the spelling, or try the phone digits or name instead.</span>
          </p>
        ) : (
          results.map((b) => (
            <PassCard
              key={b.bookingCode}
              b={b}
              onUpdate={putResult}
              onAdmitted={loadSummary}
              onMarkPaid={(m) => actions.markPaid(b, m)}
            />
          ))
        )}
      </div>
    </div>
  );
}

type ScannerHandle = { resume: () => void };
type CamState = "off" | "starting" | "on" | "paused" | "image";

const SAVED_CAMERA = "door-camera";
// Html5QrcodeScannerState values; importing the enum would load the library before "Start camera".
const NOT_STARTED = 1;
const PAUSED = 3;

function cameraError(e: unknown): string {
  const msg = String(e);
  if (/NotAllowed|Permission/i.test(msg)) return "Camera permission is blocked. Allow the camera for this site (icon in the address bar), then retry.";
  if (/NotReadable|TrackStart|Could not start|in use/i.test(msg)) return "The camera is busy in another app (Zoom, Teams, Windows Camera). Close it, then retry.";
  if (/NotFound|not found|Overconstrained/i.test(msg)) return "No camera found. Upload a photo of the pass or use the search below.";
  return `Couldn't start the camera. ${msg}`;
}

/** html5-qrcode, loaded on first use. Pauses after each read so staff can decide. */
function Scanner({ ref, onScan }: { ref: React.Ref<ScannerHandle>; onScan: (text: string) => void }) {
  const [state, setState] = useState<CamState>("off");
  const [error, setError] = useState("");
  const [cameras, setCameras] = useState<CameraDevice[]>([]);
  const [cameraId, setCameraId] = useState("");
  const instance = useRef<Html5Qrcode | null>(null);
  const isRunning = useRef(false); // a start, stop or file scan is in flight: two streams must never collide
  const mounted = useRef(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const onScanRef = useRef(onScan);
  onScanRef.current = onScan;

  useImperativeHandle(ref, () => ({
    resume() {
      if (instance.current?.getState() !== PAUSED) return;
      instance.current.resume();
      setState("on");
    },
  }), []);

  async function scanner() {
    const { Html5Qrcode } = await import("html5-qrcode");
    return (instance.current ??= new Html5Qrcode("qr-reader", { verbose: false }));
  }

  /** Stops the stream (camera light off) and empties #qr-reader. Safe to call in any state. */
  async function release() {
    const s = instance.current;
    if (!s) return;
    try {
      if (s.getState() !== NOT_STARTED) await s.stop();
      s.clear();
    } catch {
      // already stopped
    }
  }

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      void release();
    };
  }, []);

  async function start(id?: string) {
    if (isRunning.current) return;
    if (!window.isSecureContext) return setError("The camera needs HTTPS (or localhost). Upload a photo of the pass or use the search below.");
    isRunning.current = true;
    setState("starting"); // show the box before the library measures it: a hidden box gave a 0px-wide, black video
    setError("");
    try {
      await release();
      const s = await scanner();
      let pick = id;
      if (!pick) {
        const { Html5Qrcode } = await import("html5-qrcode");
        const list = await Html5Qrcode.getCameras(); // asks for permission, so labels are filled in
        setCameras(list);
        const saved = localStorage.getItem(SAVED_CAMERA);
        pick = (list.find((c) => c.id === saved) ?? list.find((c) => /back|rear|environment/i.test(c.label)) ?? list[0])?.id;
      }
      if (!pick) throw "NotFoundError";
      setCameraId(pick);
      await s.start(
        pick,
        { fps: 10, qrbox: { width: 240, height: 240 }, aspectRatio: 1 },
        (decoded) => {
          s.pause(true); // one read at a time: staff decide, then scan the next guest
          setState("paused");
          onScanRef.current(decoded);
        },
        () => {}, // "no QR in this frame" fires constantly; ignore
      );
      if (mounted.current) setState("on");
      else await release(); // left the page while the camera was opening
    } catch (e) {
      setState("off");
      setError(cameraError(e));
    } finally {
      isRunning.current = false;
    }
  }

  async function stop() {
    if (isRunning.current) return;
    isRunning.current = true;
    await release();
    isRunning.current = false;
    setState("off");
  }

  async function scanImage(file: File) {
    if (isRunning.current) return;
    isRunning.current = true;
    setError("");
    setState("image"); // the library draws the photo into the box
    try {
      await release(); // a running camera blocks file scans
      onScanRef.current(await (await scanner()).scanFile(file, true));
    } catch {
      toast("No QR code found in that image. Try a sharper, closer photo of the pass.", "error");
    } finally {
      isRunning.current = false;
    }
  }

  const live = state === "on" || state === "paused";
  return (
    <section aria-label="Scan pass QR code" className="overflow-hidden rounded-xl border border-line bg-surface">
      <div className={state === "off" && !error ? "hidden" : "px-3 pt-3"}>
        <div className="relative mx-auto aspect-square min-h-[280px] w-full max-w-sm overflow-hidden rounded-xl bg-black/5">
          <div id="qr-reader" className="size-full" />
          {state === "starting" && (
            <p className="absolute inset-0 flex items-center justify-center gap-2 text-sm text-muted">
              <LoaderCircle className="size-4 animate-spin" aria-hidden /> Starting camera…
            </p>
          )}
          {state === "off" && error && (
            <div role="alert" className="absolute inset-0 flex flex-col items-center justify-center gap-3 p-6 text-center">
              <CameraOff className="size-8 text-muted" aria-hidden />
              <p className="text-sm">{error}</p>
              <button type="button" onClick={() => start()} className="btn btn-quiet min-h-11">
                <RotateCcw className="size-4" aria-hidden /> Retry
              </button>
            </div>
          )}
        </div>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3 p-3">
        <p className="flex items-center gap-2 text-sm text-muted">
          {state === "paused" ? (
            <>
              <QrCode className="size-4" aria-hidden /> Pass read. Check the card below.
            </>
          ) : state === "on" ? (
            <>
              <ScanLine className="size-4 text-emerald" aria-hidden /> Point the camera at the guest's QR code
            </>
          ) : state === "image" ? (
            <>
              <ImageUp className="size-4" aria-hidden /> Read from the uploaded image
            </>
          ) : (
            "Scan the QR code on the guest's pass"
          )}
        </p>
        <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto sm:flex-wrap">
          {cameras.length > 1 && (
            <select
              aria-label="Camera"
              value={cameraId}
              disabled={state === "starting"}
              onChange={(e) => {
                localStorage.setItem(SAVED_CAMERA, e.target.value);
                start(e.target.value);
              }}
              className="field col-span-2 sm:w-52"
            >
              {cameras.map((c, i) => (
                <option key={c.id} value={c.id}>
                  {c.label || `Camera ${i + 1}`}
                </option>
              ))}
            </select>
          )}
          <input
            ref={fileInput}
            type="file"
            accept="image/*"
            hidden
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = ""; // picking the same photo again still fires
              if (file) scanImage(file);
            }}
          />
          <button type="button" onClick={() => fileInput.current?.click()} disabled={state === "starting"} className="btn btn-quiet min-h-11">
            <ImageUp className="size-4" aria-hidden /> Upload<span className="max-sm:hidden"> QR</span> image
          </button>
          {live ? (
            <button type="button" onClick={stop} className="btn btn-quiet min-h-11">
              <CameraOff className="size-4" aria-hidden /> Stop camera
            </button>
          ) : (
            <button type="button" onClick={() => start()} disabled={state === "starting"} className="btn btn-primary min-h-11">
              <Camera className="size-4" aria-hidden /> {state === "starting" ? "Starting…" : "Start camera"}
            </button>
          )}
        </div>
      </div>
    </section>
  );
}

function Detail({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-4 py-2">
      <dt className="shrink-0 text-sm text-muted">{label}</dt>
      <dd className="min-w-0 break-all text-right font-medium">{children}</dd>
    </div>
  );
}

/** High-contrast verdict for one pass. The server's atomic update is the real lock; this only shows it. */
function PassCard({ b, onUpdate, onAdmitted, onMarkPaid, onNext }: {
  b: BookingRecord;
  onUpdate: (b: BookingRecord) => void;
  onAdmitted: () => void;
  onMarkPaid: (m: ManualPaymentMethod) => Promise<unknown>;
  onNext?: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [admittedNow, setAdmittedNow] = useState(false);
  const paid = b.paymentStatus === "paid";
  const unpaid = b.paymentStatus === "pending" || b.paymentStatus === "failed";
  const used = b.checkedIn && !admittedNow;

  useEffect(() => {
    if (used) navigator.vibrate?.([90, 60, 90]);
  }, [used]);

  async function admit() {
    setBusy(true);
    try {
      onUpdate((await adminApi.confirmCheckIn(b.bookingCode)).booking);
      setAdmittedNow(true);
      onAdmitted();
    } catch (e) {
      const latest = e instanceof ApiError ? (e.data.booking as BookingRecord | undefined) : undefined;
      if (latest) onUpdate(latest); // someone else got there first: the card turns red
      else toast((e as Error).message, "error");
    } finally {
      setBusy(false);
    }
  }

  async function markPaid(m: ManualPaymentMethod) {
    const ok = await confirm({
      tone: "success",
      icon: Banknote,
      title: "Mark as paid?",
      message: `Record ${inr(b.totalAmountInr)} received by ${m === "cash" ? "cash" : "direct UPI"} from ${b.fullName}. This can't be undone here.`,
      confirmLabel: `Mark ${inr(b.totalAmountInr)} paid`,
    });
    if (!ok) return;
    setBusy(true);
    await onMarkPaid(m).catch(() => {}); // toast already shown
    setBusy(false);
  }

  return (
    <article
      aria-label={b.fullName}
      className={`rounded-xl border-[3px] bg-surface p-5 ${used ? "border-vermilion" : admittedNow ? "border-emerald" : paid ? "border-emerald/50" : "border-line-strong"}`}
    >
      {used && (
        <div role="alert" className="-mx-5 -mt-5 mb-5 bg-vermilion px-5 py-4 text-white">
          <p className="flex items-center gap-2 text-xl font-bold tracking-wide">
            <Ban className="size-6 shrink-0" aria-hidden /> ALREADY USED / CHECKED IN
          </p>
          <p className="mt-1 text-sm text-white/90">
            {b.checkedInAt ? longDate(b.checkedInAt) : "Earlier"}
            {b.checkedInBy ? ` · by ${b.checkedInBy}` : ""}. Do not admit again.
          </p>
        </div>
      )}

      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-2xl font-bold leading-tight">{b.fullName}</h2>
          <p className="mt-1 font-mono text-sm">{b.bookingCode}</p>
        </div>
        <StatusBadge status={b.paymentStatus} />
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
        <TierBadge tier={b.passTier} name={b.passName} />
        <span className="text-lg font-semibold">
          {b.seats} {b.seats === 1 ? "seat" : "seats"}
        </span>
      </div>

      <dl className="mt-3 divide-y divide-line border-y border-line">
        <Detail label="Email">{b.email ?? "—"}</Detail>
        <Detail label="Phone">{phoneDisplay(b.phone)}</Detail>
        <Detail label={paid ? "Total paid" : "Total"}>
          {inr(b.totalAmountInr)} <span className="font-normal text-muted">· {methodLabel(b)}</span>
        </Detail>
        <Detail label="Razorpay ID">
          <span className="font-mono text-sm">{b.razorpayPaymentId ?? "—"}</span>
        </Detail>
      </dl>

      {!b.checkedIn && unpaid && (
        <div className="mt-4 rounded-lg border border-amber-ink/25 bg-amber-wash p-3">
          <p className="flex items-center gap-2 font-medium text-amber-ink">
            <TriangleAlert className="size-5 shrink-0" aria-hidden />
            Not paid yet · collect {inr(b.totalAmountInr)} before entry
          </p>
          <div className="mt-3 grid grid-cols-2 gap-2">
            <button type="button" disabled={busy} onClick={() => markPaid("cash")} className="btn btn-quiet min-h-11">
              Paid in cash
            </button>
            <button type="button" disabled={busy} onClick={() => markPaid("upi_direct")} className="btn btn-quiet min-h-11">
              Paid by UPI
            </button>
          </div>
        </div>
      )}
      {!b.checkedIn && b.paymentStatus === "refunded" && (
        <p className="mt-4 flex items-center gap-2 rounded-lg bg-vermilion/10 p-3 font-medium text-vermilion-dark">
          <TriangleAlert className="size-5 shrink-0" aria-hidden /> Refunded booking. Do not admit.
        </p>
      )}

      {admittedNow ? (
        <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
          <span className="stamp inline-flex items-center gap-2 rounded-md border-[3px] border-emerald px-4 py-1.5 text-xl font-bold tracking-[0.18em] text-emerald">
            <CircleCheck className="size-6" aria-hidden /> ADMITTED
          </span>
          {onNext && (
            <button type="button" onClick={onNext} className="btn btn-quiet min-h-11">
              <ScanLine className="size-4" aria-hidden /> Scan next guest
            </button>
          )}
        </div>
      ) : (
        <>
          <button
            type="button"
            onClick={admit}
            disabled={busy || b.checkedIn || !paid}
            className="btn btn-go mt-5 min-h-16 w-full text-lg font-bold tracking-wide disabled:cursor-not-allowed disabled:opacity-40"
          >
            {b.checkedIn ? "CHECK-IN LOCKED" : busy ? "CHECKING IN…" : `ALLOW ENTRY & CHECK IN · ${b.seats} ${b.seats === 1 ? "GUEST" : "GUESTS"}`}
          </button>
          {used && onNext && (
            <button type="button" onClick={onNext} className="btn btn-quiet mt-3 min-h-11 w-full">
              <ScanLine className="size-4" aria-hidden /> Scan next guest
            </button>
          )}
        </>
      )}
    </article>
  );
}

function CardSkeleton() {
  return (
    <div className="rounded-xl border border-line bg-surface p-5" aria-busy="true">
      <Skeleton className="h-7 w-48" />
      <Skeleton className="mt-3 h-4 w-64" />
      <Skeleton className="mt-6 h-16 w-full" />
    </div>
  );
}
