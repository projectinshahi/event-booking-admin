"use client";

import { Camera, CameraOff, ChevronRight, ImageUp, LoaderCircle, QrCode, RotateCcw, ScanLine, Search, X } from "lucide-react";
import type { CameraDevice, Html5Qrcode } from "html5-qrcode";
import { useCallback, useEffect, useImperativeHandle, useRef, useState } from "react";
import { ScanResultModal, type Scan } from "@/components/ScanResultModal";
import { toast } from "@/components/Toaster";
import { useShowLive } from "@/components/Shell";
import { Flash, FoodBadges, Meter, PaymentPill, Skeleton } from "@/components/ui";
import { ApiError, LIVE_URL, adminApi } from "@/lib/adminApi";
import { useLiveUpdates } from "@/hooks/useLiveUpdates";
import { guestsIn, normalizeSearch } from "@/lib/format";
import type { AdminSummaryStats, BookingRecord } from "@/lib/types";
import { useDebounced } from "@/lib/useDebounced";

const MIN_CHARS = 3;
const MAX_RESULTS = 8;
const LIVE_EVENTS = ["checkin:updated", "bookings:updated"];

/** The attendee's QR holds JSON {"bookingCode","qrToken"}; only the token is trusted. */
function qrTokenFrom(text: string): string | null {
  try {
    const p = JSON.parse(text);
    return typeof p?.qrToken === "string" && /^[a-f0-9]{32}$/.test(p.qrToken) ? p.qrToken : null;
  } catch {
    return null;
  }
}

export default function CheckInPage() {
  const [text, setText] = useState("");
  const query = useDebounced(text.trim(), 300);
  const [results, setResults] = useState<BookingRecord[] | null>(null);
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState("");
  const [scan, setScan] = useState<Scan | null>(null);
  const [summary, setSummary] = useState<AdminSummaryStats | null>(null);
  const scanner = useRef<ScannerHandle>(null);
  const lookup = useRef(0); // the latest verify; a closed or replaced one must not reopen the modal
  const [reload, setReload] = useState(0);

  const loadSummary = useCallback(() => {
    adminApi.summary().then(setSummary, () => {});
  }, []);
  useEffect(() => {
    loadSummary();
    const id = setInterval(loadSummary, 30_000);
    return () => clearInterval(id);
  }, [loadSummary]);
  // Every door phone and laptop shows the same "X / Y guests in", search results and open verdict within a second
  // of any check-in: a pass admitted on another phone turns red here before anyone taps Check In.
  const live = useLiveUpdates(LIVE_URL, LIVE_EVENTS, () => {
    loadSummary();
    setReload((n) => n + 1);
    if (scan?.status !== "found") return;
    const code = scan.booking.bookingCode;
    adminApi.verifyPass({ bookingCode: code }).then(
      ({ booking }) => setScan((s) => (s?.status === "found" && s.booking.bookingCode === code ? { ...s, booking } : s)),
      () => {},
    );
  });
  useShowLive(live);

  useEffect(() => {
    if (normalizeSearch(query).length < MIN_CHARS) {
      setResults(null);
      setSearching(false);
      return;
    }
    const ctrl = new AbortController();
    setSearching(true);
    adminApi
      .bookings({ search: query, limit: MAX_RESULTS }, ctrl.signal)
      .then((r) => {
        setResults(r.bookings);
        setError("");
      })
      .catch((e: Error) => {
        if (!ctrl.signal.aborted) setError(e.message);
      })
      .finally(() => {
        if (!ctrl.signal.aborted) setSearching(false);
      });
    return () => ctrl.abort();
  }, [query, reload]);

  /** Opens the modal at once with a spinner, then the server's verdict. The camera holds still meanwhile. */
  const verify = useCallback(async (q: { token: string } | { passCode: string } | { bookingCode: string }) => {
    const id = ++lookup.current;
    scanner.current?.pause();
    setScan({ status: "loading" });
    let next: Scan;
    try {
      const { booking, passCode } = await adminApi.verifyPass(q);
      next = { status: "found", booking, passCode };
    } catch (e) {
      const fake = "token" in q && e instanceof ApiError && e.status === 404;
      next = { status: "invalid", message: fake ? "No pass matches this QR code. It may be fake or from another event." : (e as Error).message };
    }
    if (id === lookup.current) setScan(next);
  }, []);

  const onScan = useCallback(
    (raw: string) => {
      navigator.vibrate?.(100);
      setText("");
      const token = qrTokenFrom(raw);
      if (token) return void verify({ token });
      lookup.current++;
      setScan({ status: "invalid", message: "This QR code isn't a Wabi-Sabi pass." });
    },
    [verify],
  );

  function closeScan() {
    lookup.current++;
    setScan(null);
    scanner.current?.resume();
  }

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
          <div className="w-full sm:w-64">
            <div className="flex items-center gap-3 sm:justify-end">
              <p className="text-sm" aria-live="polite">
                <span className="text-2xl font-bold">
                  <Flash value={summary.checkedInSeats} />
                </span>
                <span className="text-muted"> / {summary.paidSeats} guests in</span>
              </p>
            </div>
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
            onChange={(e) => setText(e.target.value)}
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

      <div aria-live="polite">
        {error ? (
          <p role="alert" className="rounded-xl border border-vermilion/30 bg-vermilion/5 p-4 text-vermilion-dark">
            Search failed. {error}
          </p>
        ) : searching && !results ? (
          <div className="space-y-2" aria-busy="true">
            <Skeleton className="h-[72px] w-full rounded-xl" />
            <Skeleton className="h-[72px] w-full rounded-xl" />
          </div>
        ) : results === null ? (
          tooShort && <p className="px-1 text-sm text-muted">Keep typing: at least {MIN_CHARS} characters.</p>
        ) : results.length === 0 ? (
          <p className="rounded-xl border border-line bg-surface px-5 py-8 text-center">
            <span className="block text-lg font-medium">No booking for “{query}”</span>
            <span className="mt-1 block text-sm text-muted">Check the spelling, or try the phone digits or name instead.</span>
          </p>
        ) : (
          <ul className="space-y-2">
            {results.map((b) => (
              <li key={b.bookingCode}>
                <button
                  type="button"
                  // A full pass code typed (WS-DEC24-XXXXXX-2): that guest. Otherwise the booking's next guest.
                  onClick={() => {
                    const typed = b.passes.find((p) => p.passCode === query.toUpperCase());
                    verify(typed ? { passCode: typed.passCode } : { bookingCode: b.bookingCode });
                  }}
                  className="flex min-h-[72px] w-full items-center gap-3 rounded-xl border border-line bg-surface px-4 py-3 text-left transition-colors hover:border-ink"
                >
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-lg font-bold">{b.fullName}</span>
                    <span className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
                      <span className="font-mono">{b.bookingCode}</span>
                      <span className="font-medium">
                        {b.seats} {b.seats === 1 ? "seat" : "seats"}
                      </span>
                    </span>
                    {!!b.foodItems?.length && (
                      <span className="mt-1.5 block">
                        <FoodBadges items={b.foodItems} />
                      </span>
                    )}
                  </span>
                  {guestsIn(b) ? (
                    <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold uppercase tracking-wider tabular-nums ${guestsIn(b) === b.passes.length ? "bg-ink text-white" : "bg-emerald-wash text-emerald-dark"}`}>
                      {guestsIn(b) === b.passes.length ? "All in" : `${guestsIn(b)}/${b.passes.length} in`}
                    </span>
                  ) : (
                    <PaymentPill b={b} />
                  )}
                  <ChevronRight className="size-5 shrink-0 text-muted" aria-hidden />
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      <ScanResultModal
        scan={scan}
        onClose={closeScan}
        onChange={(b) => {
          setScan((s) => (s?.status === "found" ? { ...s, booking: b } : s)); // same pass, fresh booking
          putResult(b);
        }}
        onAdmitted={() => {
          setSummary((s) => s && { ...s, checkedInSeats: s.checkedInSeats + 1 }); // one guest, now; the reload confirms
          loadSummary();
        }}
        onPaid={(b) => {
          setSummary((s) => s && { ...s, paidSeats: s.paidSeats + b.seats });
          loadSummary();
        }}
      />
    </div>
  );
}

type ScannerHandle = { pause: () => void; resume: () => void };
type CamState = "off" | "starting" | "on" | "paused" | "image";

const SAVED_CAMERA = "door-camera";
// Html5QrcodeScannerState values; importing the enum would load the library before "Start camera".
const NOT_STARTED = 1;
const SCANNING = 2;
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
    /** A searched pass is open: the camera must not read another one behind the modal. */
    pause() {
      if (instance.current?.getState() !== SCANNING) return;
      instance.current.pause(true);
      setState("paused");
    },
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
              <QrCode className="size-4" aria-hidden /> Paused while a pass is open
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
