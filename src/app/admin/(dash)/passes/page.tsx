"use client";

import { Ban, ChevronDown, ChevronUp, Plus, Search, X } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { confirm } from "@/components/ConfirmModal";
import { LivePill, Meter, Skeleton, TierBadge } from "@/components/ui";
import { adminApi, LIVE_URL } from "@/lib/adminApi";
import { useLiveUpdates } from "@/hooks/useLiveUpdates";
import { PERK_ICON_GROUPS, PERK_ICON_STROKE, perkIcon } from "@/lib/perkIcons";
import type { PassTierConfig, Perk } from "@/lib/types";

const MAX_PERKS = 20;

const LIVE_EVENTS = ["passes:updated", "bookings:updated"];

export default function PassesPage() {
  const [passes, setPasses] = useState<PassTierConfig[] | null>(null);
  const [error, setError] = useState("");

  const load = useCallback(() => {
    setError("");
    adminApi.passes().then((r) => setPasses(r.passes), (e: Error) => setError(e.message));
  }, []);
  useEffect(load, [load]);
  // Seats taken move with every booking; another organizer may save a tier.
  const live = useLiveUpdates(LIVE_URL, LIVE_EVENTS, load);

  return (
    <div className="space-y-6">
      <header>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <h1 className="font-serif text-2xl font-semibold sm:text-3xl">Pass Tiers & Pricing</h1>
          <LivePill status={live} />
        </div>
        <p className="mt-1 max-w-2xl text-sm text-muted">
          Saves straight to the booking database: open public booking pages update within a second, with no reload or redeploy. Existing
          bookings keep the price they paid.
        </p>
      </header>

      {error ? (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-vermilion/30 bg-vermilion/5 p-4 text-sm text-vermilion-dark">
          <span>Couldn&apos;t load pass tiers. {error}</span>
          <button type="button" onClick={load} className="btn btn-quiet">
            Try again
          </button>
        </div>
      ) : !passes ? (
        <div className="grid gap-4 lg:grid-cols-3" aria-busy="true" aria-label="Loading pass tiers">
          {[0, 1, 2].map((i) => (
            <div key={i} className="rounded-xl border border-line bg-surface p-5">
              <Skeleton className="h-5 w-20" />
              <Skeleton className="mt-3 h-7 w-40" />
              <Skeleton className="mt-6 h-11 w-full" />
              <Skeleton className="mt-4 h-28 w-full" />
            </div>
          ))}
        </div>
      ) : passes.length === 0 ? (
        <p className="rounded-xl border border-line bg-surface p-6 text-sm text-muted">
          No pass tiers in the database yet. Start the booking server once (it seeds Normal, Standard and Premium), then reload.
        </p>
      ) : (
        <div className="grid items-start gap-4 lg:grid-cols-3">
          {passes.map((p) => (
            <PassEditor
              key={p.tierId}
              pass={p}
              onSaved={(saved) => setPasses((all) => all?.map((x) => (x.tierId === saved.tierId ? { ...x, ...saved } : x)) ?? all)}
            />
          ))}
        </div>
      )}
    </div>
  );
}

const toForm = (p: PassTierConfig) => ({
  name: p.name,
  tagline: p.tagline,
  priceInr: String(p.priceInr),
  seatCap: String(p.seatCap),
  maxSeatsPerBooking: String(p.maxSeatsPerBooking),
  perks: p.perks.map((x) => ({ icon: x.icon ?? "", text: x.text })),
  active: p.active,
});

function PassEditor({ pass, onSaved }: { pass: PassTierConfig; onSaved: (p: Omit<PassTierConfig, "seatsTaken">) => void }) {
  const [form, setForm] = useState(() => toForm(pass));
  const [saving, setSaving] = useState(false);
  // Live reloads hand over a new object every time. Take the server's values only when they changed and
  // this form has no unsaved edits; seats-taken updates and other tiers' saves never touch what's typed.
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
  const id = (f: string) => `${pass.tierId}-${f}`;

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const { pass: saved } = await adminApi.updatePass(pass.tierId, {
        name: form.name.trim(),
        tagline: form.tagline.trim(),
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
    <form
      onSubmit={save}
      aria-label={pass.name}
      className={`rounded-xl border bg-surface ${pass.tierId === "standard" ? "border-gold/70" : "border-line"}`}
    >
      <div className="p-5">
        <div className="flex items-center justify-between gap-3">
          <TierBadge tier={pass.tierId} name={pass.name} />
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
            <span className="w-16 text-left font-medium">{form.active ? "Active" : "Paused"}</span>
          </button>
        </div>
        <p id={id("state")} className={`mt-1 text-xs ${form.active ? "text-muted" : "text-amber-ink"}`}>
          {form.active ? "On sale on the public booking page" : "Shown as sold out on the public page; new orders are refused"}
        </p>

        <div className="mt-4">
          <Meter value={pass.seatsTaken} max={pass.seatCap} tone="bg-gold" label="Seats taken" />
          <p className="mt-1.5 text-xs text-muted">
            {pass.seatsTaken} of {pass.seatCap} seats taken · {Math.max(0, pass.seatCap - pass.seatsTaken)} left
          </p>
        </div>

        <div className="mt-5">
          <label htmlFor={id("name")} className="text-sm font-medium">
            Name
          </label>
          <input
            id={id("name")}
            required
            maxLength={60}
            value={form.name}
            onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
            className="field mt-1.5 font-serif text-lg font-semibold"
          />
        </div>
        <div className="mt-3">
          <label htmlFor={id("tagline")} className="text-sm font-medium">
            Tagline
          </label>
          <input
            id={id("tagline")}
            maxLength={80}
            value={form.tagline}
            onChange={(e) => setForm((f) => ({ ...f, tagline: e.target.value }))}
            aria-describedby={id("tagline-help")}
            placeholder="e.g. VIP Experience"
            className="field mt-1.5"
          />
          <p id={id("tagline-help")} className="mt-1 text-xs text-muted">
            Under the name on the phone card
          </p>
        </div>

        <div className="mt-3 grid grid-cols-3 gap-3">
          <div>
            <label htmlFor={id("price")} className="text-sm font-medium">
              Price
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

        <PerksEditor id={id} perks={form.perks} onChange={(perks) => setForm((f) => ({ ...f, perks }))} />
      </div>

      <div className="flex items-center justify-end gap-2 border-t border-line px-5 py-3">
        {dirty && (
          <button
            type="button"
            onClick={async () => {
              const ok = await confirm({ tone: "danger", title: "Discard changes?", message: `Your unsaved edits to ${pass.name} will be lost.`, confirmLabel: "Discard" });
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
 * One row per perk: icon button, text, remove. Every icon button opens one shared picker: search, "None",
 * the icon grid by category, and reorder. popover="auto" closes it on Escape or a click outside; CSS anchor
 * positioning (.icon-pop in globals.css) places it under the row's button.
 */
function PerksEditor({ id, perks, onChange }: { id: (f: string) => string; perks: Perk[]; onChange: (perks: Perk[]) => void }) {
  const [open, setOpen] = useState<number | null>(null);
  const [query, setQuery] = useState("");
  const popRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const popId = id("icon-picker");
  const anchor = (i: number) => `--${id(`perk-${i}`)}`;

  const set = (i: number, patch: Partial<Perk>) => onChange(perks.map((p, j) => (j === i ? { ...p, ...patch } : p)));
  const close = () => {
    if (popRef.current?.matches(":popover-open")) popRef.current.hidePopover();
  };
  const pick = (icon: string) => {
    if (open !== null) set(open, { icon });
    close();
  };
  // The picker stays open and follows the perk: its anchor is the open row's button.
  const move = (i: number, by: -1 | 1) => {
    const next = [...perks];
    [next[i], next[i + by]] = [next[i + by], next[i]];
    onChange(next);
    setOpen(i + by);
  };

  const q = query.trim().toLowerCase();
  const groups = PERK_ICON_GROUPS.map((g) => ({ ...g, icons: g.icons.filter((o) => !q || `${o.label} ${o.key}`.toLowerCase().includes(q)) })).filter(
    (g) => g.icons.length,
  );
  const current = open === null ? undefined : perks[open];

  return (
    <fieldset className="mt-4">
      <legend className="text-sm font-medium">Perks</legend>
      <ul className="mt-1.5 space-y-2">
        {perks.map((perk, i) => {
          const icon = perkIcon(perk.icon);
          return (
            <li key={i} className="flex items-center gap-2">
              <button
                type="button"
                popoverTarget={popId}
                aria-label={`Perk ${i + 1} icon: ${icon?.label ?? "none"}. Change icon or order`}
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
                aria-label={`Perk ${i + 1}`}
                value={perk.text}
                maxLength={120}
                autoFocus={perk.text === "" && i === perks.length - 1}
                onChange={(e) => set(i, { text: e.target.value })}
                placeholder="e.g. Traditional lunch"
                className="field min-w-0"
              />
              <button
                type="button"
                aria-label={`Remove perk ${i + 1}${perk.text ? `: ${perk.text}` : ""}`}
                onClick={() => {
                  close();
                  onChange(perks.filter((_, j) => j !== i));
                }}
                className="grid size-11 shrink-0 place-items-center rounded-lg text-muted hover:bg-vermilion/10 hover:text-vermilion-dark"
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
        aria-label={open === null ? "Perk icon" : `Icon for perk ${open + 1}`}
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

            <div className="flex gap-1 border-t border-line p-1.5">
              <button type="button" disabled={open === 0} onClick={() => move(open!, -1)} className="btn min-h-9 flex-1 px-2 text-sm text-muted hover:text-ink">
                <ChevronUp className="size-4" aria-hidden /> Move up
              </button>
              <button
                type="button"
                disabled={open === perks.length - 1}
                onClick={() => move(open!, 1)}
                className="btn min-h-9 flex-1 px-2 text-sm text-muted hover:text-ink"
              >
                <ChevronDown className="size-4" aria-hidden /> Move down
              </button>
            </div>
          </>
        )}
      </div>

      <button
        type="button"
        disabled={perks.length >= MAX_PERKS}
        onClick={() => {
          close();
          onChange([...perks, { icon: "check", text: "" }]);
        }}
        className="btn btn-quiet mt-2 w-full"
      >
        <Plus className="size-4" aria-hidden /> Add perk
      </button>
      <p className="mt-1 text-xs text-muted">
        {perks.length
          ? `${perks.length} of ${MAX_PERKS} · Tap an icon to change, remove or reorder it · Empty perks are dropped on save`
          : "No perks: the public card shows just the name and price"}
      </p>
    </fieldset>
  );
}
