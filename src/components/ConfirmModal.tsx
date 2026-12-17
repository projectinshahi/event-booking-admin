"use client";

import { useEffect, useRef, useState } from "react";
import { CircleCheck, CircleHelp, TriangleAlert, type LucideIcon } from "lucide-react";

// Same file in event-booking-frontend and event-booking-admin: keep them in step.

type Tone = "danger" | "success" | "neutral";

export type ConfirmOptions = {
  title: string;
  message: React.ReactNode;
  confirmLabel: string;
  cancelLabel?: string;
  /** danger: undo or destructive (vermilion). success: check-in, mark paid (emerald). neutral: charcoal. */
  tone?: Tone;
  icon?: LucideIcon;
};

type Ask = ConfirmOptions & { resolve: (ok: boolean) => void };

const EVENT = "ws-confirm";

/** The styled stand-in for window.confirm, callable from anywhere on the client: `if (await confirm({ ... }))`. */
export const confirm = (opts: ConfirmOptions) =>
  new Promise<boolean>((resolve) => window.dispatchEvent(new CustomEvent<Ask>(EVENT, { detail: { ...opts, resolve } })));

const TONES: Record<Tone, { icon: LucideIcon; badge: string; button: string }> = {
  danger: { icon: TriangleAlert, badge: "bg-[#FBE9E7] text-[#B82925]", button: "bg-[#B82925] hover:bg-[#991F1C]" },
  success: { icon: CircleCheck, badge: "bg-[#E6F2E9] text-[#15803D]", button: "bg-[#15803D] hover:bg-[#116932]" },
  neutral: { icon: CircleHelp, badge: "bg-[#1C1B1A]/[0.07] text-[#1C1B1A]", button: "bg-[#1C1B1A] hover:bg-black" },
};

/**
 * Mount once in the root layout. A native modal <dialog>: Esc, the focus trap, an inert page behind it and
 * the top layer (so it opens above the receipt drawer, itself a dialog) come free. Focus starts on Cancel.
 */
export function ConfirmHost() {
  const ref = useRef<HTMLDialogElement>(null);
  const pending = useRef<Ask | null>(null);
  const [ask, setAsk] = useState<Ask | null>(null);

  useEffect(() => {
    const onAsk = (e: Event) => {
      pending.current?.resolve(false); // a new question cancels one left unanswered
      pending.current = (e as CustomEvent<Ask>).detail;
      setAsk(pending.current);
    };
    window.addEventListener(EVENT, onAsk);
    return () => window.removeEventListener(EVENT, onAsk);
  }, []);

  useEffect(() => {
    if (ask && !ref.current?.open) ref.current?.showModal();
  }, [ask]);

  function answer(ok: boolean) {
    pending.current?.resolve(ok);
    pending.current = null;
    if (ref.current?.open) ref.current.close();
  }

  const tone = TONES[ask?.tone ?? "neutral"];
  const Icon = ask?.icon ?? tone.icon;

  return (
    <dialog
      ref={ref}
      aria-labelledby="confirm-title"
      aria-describedby="confirm-message"
      onClose={() => answer(false)} // Esc
      onClick={(e) => e.target === e.currentTarget && answer(false)} // the backdrop
      className="confirm-modal m-auto w-[calc(100%-2rem)] max-w-md overflow-hidden rounded-2xl border border-[#E2D9C8] bg-[#FAF7F2] p-0 text-[#1C1B1A] shadow-xl backdrop:bg-black/45 backdrop:backdrop-blur-xs"
    >
      {ask && (
        <>
          <div className="flex gap-4 p-5 sm:p-6">
            <span className={`grid size-11 shrink-0 place-items-center rounded-full ${tone.badge}`}>
              <Icon className="size-5" aria-hidden="true" />
            </span>
            <div className="min-w-0 pt-0.5">
              <h2 id="confirm-title" className="text-lg font-bold leading-snug">
                {ask.title}
              </h2>
              <p id="confirm-message" className="mt-1.5 text-[0.9375rem] leading-relaxed text-[#57534E]">
                {ask.message}
              </p>
            </div>
          </div>
          {/* Phones: stacked, the action on top. Cancel comes first in the DOM, so it takes the first focus. */}
          <div className="flex flex-col-reverse gap-2.5 border-t border-[#C8A24A]/30 px-5 py-4 sm:flex-row sm:justify-end sm:px-6">
            <button
              type="button"
              onClick={() => answer(false)}
              className="min-h-[44px] rounded-lg border border-[#E2D9C8] bg-white px-5 font-semibold text-[#1C1B1A] transition-colors hover:bg-[#F4EFE6]"
            >
              {ask.cancelLabel ?? "Cancel"}
            </button>
            <button
              type="button"
              onClick={() => answer(true)}
              className={`min-h-[44px] rounded-lg px-5 font-semibold text-white transition-colors ${tone.button}`}
            >
              {ask.confirmLabel}
            </button>
          </div>
        </>
      )}
    </dialog>
  );
}
