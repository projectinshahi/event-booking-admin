"use client";

import { CircleAlert, CircleCheck, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";

type Toast = { id: number; message: string; kind: "success" | "error" };
const EVENT = "ws-toast";
// Errors carry more to read.
const SHOW_MS: Record<Toast["kind"], number> = { success: 3500, error: 6000 };
let nextId = 0;

/** Callable from anywhere on the client, including lib code. */
export function toast(message: string, kind: Toast["kind"] = "success") {
  window.dispatchEvent(new CustomEvent<Toast>(EVENT, { detail: { id: ++nextId, message, kind } }));
}

export function Toaster() {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const ref = useRef<HTMLDivElement>(null);
  const dismiss = (id: number) => setToasts((all) => all.filter((x) => x.id !== id));

  useEffect(() => {
    const onToast = (e: Event) => {
      const t = (e as CustomEvent<Toast>).detail;
      setToasts((all) => [...all.slice(-2), t]); // at most 3
    };
    window.addEventListener(EVENT, onToast);
    return () => window.removeEventListener(EVENT, onToast);
  }, []);

  // A manual popover joins the top layer, so toasts land above an open <dialog> (the receipt drawer, a
  // confirm). Re-showing moves it to the top of that layer.
  useEffect(() => {
    const el = ref.current;
    if (!el?.showPopover) return;
    if (el.matches(":popover-open")) el.hidePopover();
    if (toasts.length) el.showPopover();
  }, [toasts]);

  // Top-right on desktop; on phones, full width less 12px a side at the top, clear of bottom bars. Only the toasts
  // take clicks: the box around them is see-through, over the header's buttons.
  return (
    <div
      ref={ref}
      popover="manual"
      className="pointer-events-none m-0 mx-auto mb-auto w-full max-w-sm overflow-visible border-0 bg-transparent p-3 pt-[max(0.75rem,env(safe-area-inset-top))] sm:mr-0 sm:p-4"
    >
      <div className="flex flex-col-reverse gap-2">
        {toasts.map((t) => (
          <div
            key={t.id}
            role={t.kind === "error" ? "alert" : "status"}
            onClick={() => dismiss(t.id)}
            className="toast toast-in pointer-events-auto relative flex cursor-pointer items-start gap-2.5 overflow-hidden rounded-xl border border-line bg-surface py-3 pl-4 pr-2 text-sm text-ink shadow-[0_14px_34px_-14px_rgb(28_27_26/0.45)]"
          >
            {t.kind === "error" ? (
              <CircleAlert className="mt-px size-[18px] shrink-0 text-vermilion" aria-hidden />
            ) : (
              <CircleCheck className="mt-px size-[18px] shrink-0 text-emerald" aria-hidden />
            )}
            <span className="min-w-0 flex-1 break-words pt-px">{t.message}</span>
            <button type="button" aria-label="Dismiss" className="-my-1 grid size-7 shrink-0 place-items-center rounded-md text-muted hover:bg-line/60 hover:text-ink">
              <X className="size-4" aria-hidden />
            </button>
            {/* The bar's animation is the timer: hover pauses both, its end dismisses the toast. */}
            <span
              aria-hidden
              onAnimationEnd={() => dismiss(t.id)}
              style={{ "--show-ms": `${SHOW_MS[t.kind]}ms` } as React.CSSProperties}
              className={`toast-bar absolute inset-x-0 bottom-0 h-[3px] origin-left ${t.kind === "error" ? "bg-vermilion" : "bg-emerald"}`}
            />
          </div>
        ))}
      </div>
    </div>
  );
}
