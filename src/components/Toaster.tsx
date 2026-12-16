"use client";

import { CircleAlert, CircleCheck } from "lucide-react";
import { useEffect, useRef, useState } from "react";

type Toast = { id: number; message: string; kind: "success" | "error" };
const EVENT = "ws-toast";
let nextId = 0;

/** Callable from anywhere on the client, including lib code. */
export function toast(message: string, kind: Toast["kind"] = "success") {
  window.dispatchEvent(new CustomEvent<Toast>(EVENT, { detail: { id: ++nextId, message, kind } }));
}

export function Toaster() {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onToast = (e: Event) => {
      const t = (e as CustomEvent<Toast>).detail;
      setToasts((all) => [...all.slice(-2), t]);
      setTimeout(() => setToasts((all) => all.filter((x) => x.id !== t.id)), t.kind === "error" ? 6000 : 3500);
    };
    window.addEventListener(EVENT, onToast);
    return () => window.removeEventListener(EVENT, onToast);
  }, []);

  // A manual popover joins the top layer, so toasts land above an open <dialog> (the receipt drawer).
  // Re-showing moves it to the top of that layer.
  useEffect(() => {
    const el = ref.current;
    if (!el?.showPopover) return;
    if (el.matches(":popover-open")) el.hidePopover();
    if (toasts.length) el.showPopover();
  }, [toasts]);

  return (
    <div
      ref={ref}
      popover="manual"
      className="m-0 ml-auto mt-auto w-full max-w-sm overflow-visible bg-transparent p-4 pb-[max(1rem,env(safe-area-inset-bottom))]"
    >
      <div className="flex flex-col gap-2">
        {toasts.map((t) => (
          <div
            key={t.id}
            role={t.kind === "error" ? "alert" : "status"}
            className="toast-in flex items-start gap-2.5 rounded-lg bg-ink px-4 py-3 text-sm text-white shadow-[0_12px_30px_-12px_rgb(28_27_26/0.6)]"
          >
            {t.kind === "error" ? (
              <CircleAlert className="mt-px size-4 shrink-0 text-[#f19a8f]" aria-hidden />
            ) : (
              <CircleCheck className="mt-px size-4 shrink-0 text-[#7fd49b]" aria-hidden />
            )}
            <span>{t.message}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
