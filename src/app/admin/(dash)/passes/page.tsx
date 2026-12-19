"use client";

import { Ban, ChevronDown, ChevronUp, Plus, Search, X } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { confirm } from "@/components/ConfirmModal";
import { useShowLive } from "@/components/Shell";
import { Flash, Meter, Skeleton } from "@/components/ui";
import { adminApi, LIVE_URL } from "@/lib/adminApi";
import { useLiveUpdates } from "@/hooks/useLiveUpdates";
import { PERK_ICON_GROUPS, PERK_ICON_STROKE, perkIcon } from "@/lib/perkIcons";
import type { PassTierConfig, Perk } from "@/lib/types";

const MAX_FEATURES = 20;

const LIVE_EVENTS = ["passes:updated", "bookings:updated"];

/**
 * The one ticket the public site sells. Underneath it's a pass tier (the one the booking API marks isTicket);
 * staff never see tiers. Saving broadcasts passes:updated, so open booking pages update live.
 */
export default function TicketSettingsPage() {
  const [passes, setPasses] = useState<PassTierConfig[] | null>(null);
  const [error, setError] = useState("");

  const load = useCallback(() => {
    setError("");
    adminApi.passes().then((r) => setPasses(r.passes), (e: Error) => setError(e.message));
  }, []);
  useEffect(load, [load]);
  // Seats taken move with every booking; another organizer may save the ticket.
  useShowLive(useLiveUpdates(LIVE_URL, LIVE_EVENTS, load));
  const ticket = passes?.find((p) => p.isTicket);

  return (
    <div className="max-w-2xl space-y-6">
      <header>
        <h1 className="font-serif text-2xl font-semibold sm:text-3xl">Ticket Settings</h1>
        <p className="mt-1 text-sm text-muted">
          Saves straight to the booking database: open public booking pages update within a second, with no reload or redeploy. Existing
          bookings keep the price they paid.
        </p>
      </header>

      {error ? (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-vermilion/30 bg-vermilion/5 p-4 text-sm text-vermilion-dark">
          <span>Couldn&apos;t load the ticket. {error}</span>
          <button type="button" onClick={load} className="btn btn-quiet">
            Try again
          </button>
        </div>
      ) : !passes ? (
        <div className="rounded-xl border border-line bg-surface p-5" aria-busy="true" aria-label="Loading the ticket">
          <Skeleton className="h-5 w-24" />
          <Skeleton className="mt-6 h-11 w-full" />
          <Skeleton className="mt-4 h-28 w-full" />
        </div>
      ) : !ticket ? (
        <p className="rounded-xl border border-line bg-surface p-6 text-sm text-muted">
          No ticket in the database yet. Start the booking server once (it creates it), then reload.
        </p>
      ) : (
        <TicketEditor
          key={ticket.tierId}
          pass={ticket}
          onSaved={(saved) => setPasses((all) => all?.map((x) => (x.tierId === saved.tierId ? { ...x, ...saved } : x)) ?? all)}
        />
      )}
    </div>
  );
}

const toForm = (p: PassTierConfig) => ({
  priceInr: String(p.priceInr),
  seatCap: String(p.seatCap),
  maxSeatsPerBooking: String(p.maxSeatsPerBooking),
  perks: p.perks.map((x) => ({ icon: x.icon ?? "", text: x.text })),
  active: p.active,
});

const id = (f: string) => `ticket-${f}`;

function TicketEditor({ pass, onSaved }: { pass: PassTierConfig; onSaved: (p: Omit<PassTierConfig, "seatsTaken" | "isTicket">) => void }) {
  const [form, setForm] = useState(() => toForm(pass));
  const [saving, setSaving] = useState(false);
  // Live reloads hand over a new object every time. Take the server's values only when they changed and
  // this form has no unsaved edits; seats-taken updates never touch what's typed.
  const server = JSON.stringify(toForm(pass));
  const shown = useRef(server);
  useEffect(() => {
    setForm((f) => (JSON.stringify(f) === shown.current ? JSON.parse(server) : f));
    shown.current = server;
  }, [server]);

  const cap = Number(form.seatCap);
  // Same rule as the API: a changed cap can't drop below seats already sold, reserved or mid-checkout.
  const capTooLow = form.seatCap !== "" && cap < pass.seatsTaken && cap !== pass.seatCap;
  const maxPer = Number(form.maxSeatsPerBooking);
  const maxBad = !Number.isInteger(maxPer) || maxPer < 1 || maxPer > 50; // "" is 0
  const dirty = JSON.stringify(form) !== JSON.stringify(toForm(pass));

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const { pass: saved } = await adminApi.updatePass(pass.tierId, {
        priceInr: Number(form.priceInr),
        seatCap: cap,
        maxSeatsPerBooking: maxPer,
        perks: form.perks.map((p) => ({ icon: p.icon, text: p.text.trim() })).filter((p) => p.text),
        active: form.active,
      });
      onSaved(saved);
    } catch {
      // toast already shown; keep the edits on screen
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={save} aria-label="Ticket settings" className="rounded-xl border border-line bg-surface">
      <div className="p-5">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-muted">Sales</h2>
          <button
            type="button"
            role="switch"
            aria-checked={form.active}
            aria-describedby={id("state")}
            onClick={() => setForm((f) => ({ ...f, active: !f.active }))}
            className="inline-flex min-h-9 items-center gap-2 text-sm"
          >
            <span className={`relative h-6 w-10 rounded-full transition-colors ${form.active ? "bg-ink" : "bg-line-strong"}`}>
              <span
                className={`absolute left-0.5 top-0.5 size-5 rounded-full bg-white shadow-[0_1px_2px_rgb(28_27_26/0.3)] transition-transform ${
                  form.active ? "translate-x-4" : ""
                }`}
              />
            </span>
            <span className="w-16 text-left font-medium">{form.active ? "On sale" : "Paused"}</span>
          </button>
        </div>
        <p id={id("state")} className={`mt-1 text-xs ${form.active ? "text-muted" : "text-amber-ink"}`}>
          {form.active ? "Open on the public booking page" : "The booking page shows the ticket as unavailable; new orders are refused"}
        </p>

        <div className="mt-4">
          <Meter value={pass.seatsTaken} max={pass.seatCap} tone="bg-gold" label="Seats taken" />
          <p className="mt-1.5 text-xs text-muted">
            <Flash value={`${pass.seatsTaken}/${pass.seatCap}`}>
              {pass.seatsTaken} of {pass.seatCap} seats taken · {Math.max(0, pass.seatCap - pass.seatsTaken)} left
            </Flash>
          </p>
        </div>

        <div className="mt-5 grid grid-cols-3 gap-3">
          <div>
            <label htmlFor={id("price")} className="text-sm font-medium">
              Price per seat
            </label>
            <div className="relative mt-1.5">
              <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted">₹</span>
              <input
                id={id("price")}
                type="number"
                inputMode="numeric"
                min={1}
                step={1}
                required
                value={form.priceInr}
                onChange={(e) => setForm((f) => ({ ...f, priceInr: e.target.value }))}
                className="field pl-7"
              />
            </div>
          </div>
          <div>
            <label htmlFor={id("cap")} className="text-sm font-medium">
              Seat cap
            </label>
            <input
              id={id("cap")}
              type="number"
              inputMode="numeric"
              min={Math.min(pass.seatsTaken, pass.seatCap)}
              step={1}
              required
              value={form.seatCap}
              onChange={(e) => setForm((f) => ({ ...f, seatCap: e.target.value }))}
              aria-invalid={capTooLow}
              aria-describedby={id("cap-warn")}
              className="field mt-1.5"
            />
          </div>
          <div>
            <label htmlFor={id("max")} className="whitespace-nowrap text-sm font-medium">
              Max / booking
            </label>
            <input
              id={id("max")}
              type="number"
              inputMode="numeric"
              min={1}
              max={50}
              step={1}
              required
              value={form.maxSeatsPerBooking}
              onChange={(e) => setForm((f) => ({ ...f, maxSeatsPerBooking: e.target.value }))}
              aria-invalid={maxBad}
              aria-describedby={id("max-help")}
              className="field mt-1.5"
            />
          </div>
        </div>
        {capTooLow && (
          <p id={id("cap-warn")} role="alert" className="mt-2 text-xs text-vermilion-dark">
            Can&apos;t go below the {pass.seatsTaken} seats already booked.
          </p>
        )}
        <p id={id("max-help")} role={maxBad ? "alert" : undefined} className={`mt-2 text-xs ${maxBad ? "text-vermilion-dark" : "text-muted"}`}>
          {maxBad ? "Max seats per booking: a whole number from 1 to 50." : "Max seats per booking: the most one visitor can pick at once."}
        </p>

        <FeaturesEditor features={form.perks} onChange={(perks) => setForm((f) => ({ ...f, perks }))} />
      </div>

      <div className="flex items-center justify-end gap-2 border-t border-line px-5 py-3">
        {dirty && (
          <button
            type="button"
            onClick={async () => {
              const ok = await confirm({ tone: "danger", title: "Discard changes?", message: "Your unsaved ticket changes will be lost.", confirmLabel: "Discard" });
              if (ok) setForm(toForm(pass));
            }}
            className="btn px-3 text-muted hover:text-ink"
          >
            Discard
          </button>
        )}
        <button type="submit" disabled={!dirty || saving || capTooLow || maxBad} className={`btn ${dirty ? "btn-primary" : "btn-quiet"}`}>
          {saving ? "Saving…" : "Save changes"}
        </button>
      </div>
    </form>
  );
}

/**
 * What the ticket includes, shown on the public booking page in this order. One row per feature: icon button,
 * text (edited in place), move up / down, remove; then a line to type a new one. Every icon button opens one
 * shared picker: search, "None", the icon grid by category. popover="auto" closes it on Escape or a click
 * outside; CSS anchor positioning (.icon-pop in globals.css) places it under the row's button.
 */
function FeaturesEditor({ features, onChange }: { features: Perk[]; onChange: (features: Perk[]) => void }) {
  const [open, setOpen] = useState<number | null>(null);
  const [query, setQuery] = useState("");
  const [draft, setDraft] = useState("");
  const popRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const popId = id("icon-picker");
  const anchor = (i: number) => `--${id(`feature-${i}`)}`;
  const full = features.length >= MAX_FEATURES;

  const set = (i: number, patch: Partial<Perk>) => onChange(features.map((p, j) => (j === i ? { ...p, ...patch } : p)));
  const close = () => {
    if (popRef.current?.matches(":popover-open")) popRef.current.hidePopover();
  };
  const pick = (icon: string) => {
    if (open !== null) set(open, { icon });
    close();
  };
  const move = (i: number, by: -1 | 1) => {
    const next = [...features];
    [next[i], next[i + by]] = [next[i + by], next[i]];
    onChange(next);
    // Rows are keyed by position, so focus follows the feature by hand: the same arrow on its new row, or the
    // other one once it reaches the end.
    const j = i + by;
    const [same, other] = by < 0 ? ["up", "down"] : ["down", "up"];
    requestAnimationFrame(() => {
      const btn = document.getElementById(id(`${same}-${j}`)) as HTMLButtonElement | null;
      (btn && !btn.disabled ? btn : document.getElementById(id(`${other}-${j}`)))?.focus();
    });
  };
  const add = () => {
    const text = draft.trim();
    if (!text || full) return;
    onChange([...features, { icon: "check", text }]);
    setDraft("");
  };

  const q = query.trim().toLowerCase();
  const groups = PERK_ICON_GROUPS.map((g) => ({ ...g, icons: g.icons.filter((o) => !q || `${o.label} ${o.key}`.toLowerCase().includes(q)) })).filter(
    (g) => g.icons.length,
  );
  const current = open === null ? undefined : features[open];
  const arrow = "grid size-9 shrink-0 place-items-center rounded-lg text-muted hover:bg-washi hover:text-ink disabled:opacity-30 disabled:hover:bg-transparent";

  return (
    <div className="mt-5 border-t border-line pt-4">
      <fieldset>
        <legend className="text-sm font-medium">
          Ticket Features <span className="font-normal text-muted">(Included in Pass)</span>
        </legend>
        <ul className="mt-2 space-y-2">
          {features.map((feature, i) => {
            const icon = perkIcon(feature.icon);
            return (
              <li key={i} className="flex items-center gap-1.5">
                <button
                  type="button"
                  popoverTarget={popId}
                  aria-label={`Feature ${i + 1} icon: ${icon?.label ?? "none"}. Change icon`}
                  onClick={(e) => {
                    // Another row's button while the picker is open: move the picker here instead of closing it.
                    if (open !== null && open !== i) e.preventDefault();
                    setOpen(i);
                  }}
                  style={{ anchorName: anchor(i) } as React.CSSProperties}
                  className={`grid size-9 shrink-0 place-items-center rounded-lg border bg-white transition-colors hover:border-gold ${
                    open === i ? "border-gold ring-2 ring-gold/30" : "border-line"
                  }`}
                >
                  {icon ? (
                    <icon.Icon className="size-[18px] text-ink/85" strokeWidth={PERK_ICON_STROKE} aria-hidden />
                  ) : (
                    <Ban className="size-4 text-muted/60" strokeWidth={PERK_ICON_STROKE} aria-hidden />
                  )}
                </button>
                <input
                  aria-label={`Feature ${i + 1}`}
                  value={feature.text}
                  maxLength={120}
                  onChange={(e) => set(i, { text: e.target.value })}
                  className="field ml-0.5 min-w-0"
                />
                <button type="button" id={id(`up-${i}`)} aria-label={`Move feature ${i + 1} up`} disabled={i === 0} onClick={() => move(i, -1)} className={arrow}>
                  <ChevronUp className="size-4" aria-hidden />
                </button>
                <button
                  type="button"
                  id={id(`down-${i}`)}
                  aria-label={`Move feature ${i + 1} down`}
                  disabled={i === features.length - 1}
                  onClick={() => move(i, 1)}
                  className={arrow}
                >
                  <ChevronDown className="size-4" aria-hidden />
                </button>
                <button
                  type="button"
                  aria-label={`Remove feature ${i + 1}${feature.text ? `: ${feature.text}` : ""}`}
                  onClick={() => {
                    close();
                    onChange(features.filter((_, j) => j !== i));
                  }}
                  className="grid size-9 shrink-0 place-items-center rounded-lg text-muted hover:bg-vermilion/10 hover:text-vermilion-dark"
                >
                  <X className="size-4" aria-hidden />
                </button>
              </li>
            );
          })}
        </ul>

        <div
          ref={popRef}
          id={popId}
          popover="auto"
          role="dialog"
          aria-label={open === null ? "Feature icon" : `Icon for feature ${open + 1}`}
          onToggle={(e) => {
            if (e.newState === "open") {
              setQuery("");
              searchRef.current?.focus();
            } else setOpen(null);
          }}
          style={{ positionAnchor: anchor(open ?? 0) } as React.CSSProperties}
          className="icon-pop w-[16.5rem] flex-col overflow-hidden rounded-xl border border-line bg-surface p-0 text-ink shadow-[0_18px_40px_-16px_rgb(28_27_26/0.4)] open:flex"
        >
          {current && (
            <>
              <div className="border-b border-line p-2.5">
                <label className="relative block">
                  <span className="sr-only">Search icon</span>
                  <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden />
                  <input
                    ref={searchRef}
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key !== "Enter") return;
                      e.preventDefault(); // not the form's Save
                      const first = groups[0]?.icons[0];
                      if (q && first) pick(first.key);
                    }}
                    placeholder="Search icon..."
                    autoComplete="off"
                    spellCheck={false}
                    className="h-9 w-full rounded-lg border border-line bg-white pl-8 pr-2 text-sm outline-none placeholder:text-muted/80 focus-visible:border-gold focus-visible:ring-2 focus-visible:ring-gold/30"
                  />
                </label>
              </div>

              <div className="min-h-0 flex-1 overflow-y-auto p-2.5">
                <button
                  type="button"
                  aria-pressed={!current.icon}
                  onClick={() => pick("")}
                  className={`flex h-10 w-full items-center gap-2.5 rounded-lg px-2.5 text-sm transition-colors ${
                    current.icon ? "text-muted hover:bg-white hover:text-ink" : "bg-white text-ink ring-2 ring-gold"
                  }`}
                >
                  <Ban className="size-[18px] text-muted" strokeWidth={PERK_ICON_STROKE} aria-hidden />
                  None (no icon)
                </button>
                {groups.map((g) => (
                  <div key={g.title} role="group" aria-label={g.title} className="mt-3">
                    <p aria-hidden className="mb-1.5 px-1 text-[11px] font-semibold uppercase tracking-wider text-muted">
                      {g.title}
                    </p>
                    <div className="grid grid-cols-5 gap-1">
                      {g.icons.map((o) => {
                        const on = current.icon === o.key;
                        return (
                          <button
                            key={o.key}
                            type="button"
                            title={o.label}
                            aria-label={o.label}
                            aria-pressed={on}
                            onClick={() => pick(o.key)}
                            className={`grid aspect-square place-items-center rounded-lg transition-colors ${
                              on ? "bg-white text-ink ring-2 ring-gold" : "text-ink/75 hover:bg-white hover:text-ink hover:ring-1 hover:ring-line"
                            }`}
                          >
                            <o.Icon className="size-5" strokeWidth={PERK_ICON_STROKE} aria-hidden />
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}
                {!groups.length && <p className="px-1 py-6 text-center text-sm text-muted">No icon matches “{query.trim()}”</p>}
              </div>
            </>
          )}
        </div>

        <div className="mt-2 flex gap-2">
          <input
            aria-label="New feature"
            value={draft}
            maxLength={120}
            disabled={full}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key !== "Enter") return;
              e.preventDefault(); // adds the line, not the form's Save
              add();
            }}
            placeholder="e.g. Hand-brewed traditional tea & evening refreshments"
            className="field min-w-0"
          />
          <button type="button" onClick={add} disabled={!draft.trim() || full} className="btn btn-quiet shrink-0">
            <Plus className="size-4" aria-hidden /> Add Feature
          </button>
        </div>
        <p className="mt-1 text-xs text-muted">
          {features.length
            ? `${features.length} of ${MAX_FEATURES} · Shown on the booking page in this order · Tap an icon to change it · Empty lines are dropped on save`
            : "No features yet: the booking page shows the ticket without a features list"}
        </p>
      </fieldset>
    </div>
  );
}
