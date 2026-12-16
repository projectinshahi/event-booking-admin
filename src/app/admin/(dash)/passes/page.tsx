"use client";

import { useCallback, useEffect, useState } from "react";
import { Meter, Skeleton, TierBadge } from "@/components/ui";
import { adminApi } from "@/lib/adminApi";
import type { PassTierConfig } from "@/lib/types";

const MAX_PERKS = 20;

export default function PassesPage() {
  const [passes, setPasses] = useState<PassTierConfig[] | null>(null);
  const [error, setError] = useState("");

  const load = useCallback(() => {
    setError("");
    adminApi.passes().then((r) => setPasses(r.passes), (e: Error) => setError(e.message));
  }, []);
  useEffect(load, [load]);

  return (
    <div className="space-y-6">
      <header>
        <h1 className="font-serif text-2xl font-semibold sm:text-3xl">Pass Tiers & Pricing</h1>
        <p className="mt-1 max-w-2xl text-sm text-muted">
          Saves straight to the booking database, so the next order uses it with no redeploy. Existing bookings keep the price
          they paid.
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
  priceInr: String(p.priceInr),
  seatCap: String(p.seatCap),
  perks: p.perks.join("\n"),
  active: p.active,
});

function PassEditor({ pass, onSaved }: { pass: PassTierConfig; onSaved: (p: Omit<PassTierConfig, "seatsTaken">) => void }) {
  const [form, setForm] = useState(() => toForm(pass));
  const [saving, setSaving] = useState(false);
  useEffect(() => setForm(toForm(pass)), [pass]);

  const perks = form.perks.split("\n").map((s) => s.trim()).filter(Boolean);
  const cap = Number(form.seatCap);
  const dirty = JSON.stringify(form) !== JSON.stringify(toForm(pass));
  const tooManyPerks = perks.length > MAX_PERKS;
  const id = (f: string) => `${pass.tierId}-${f}`;

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const { pass: saved } = await adminApi.updatePass(pass.tierId, {
        priceInr: Number(form.priceInr),
        seatCap: cap,
        perks,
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
      aria-labelledby={id("name")}
      className={`rounded-xl border bg-surface ${pass.tierId === "standard" ? "border-gold/70" : "border-line"}`}
    >
      <div className="p-5">
        <div className="flex items-center justify-between gap-3">
          <TierBadge tier={pass.tierId} />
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
            <span className="w-16 text-left font-medium">{form.active ? "Active" : "Sold out"}</span>
          </button>
        </div>

        <h2 id={id("name")} className="mt-3 font-serif text-xl font-semibold">
          {pass.name}
        </h2>
        <p id={id("state")} className={`mt-0.5 text-xs ${form.active ? "text-muted" : "text-amber-ink"}`}>
          {form.active ? "On sale on the public booking page" : "Hidden from public booking; new orders for it are refused"}
        </p>

        <div className="mt-4">
          <Meter value={pass.seatsTaken} max={pass.seatCap} tone="bg-gold" label="Seats taken" />
          <p className="mt-1.5 text-xs text-muted">
            {pass.seatsTaken} of {pass.seatCap} seats taken · {Math.max(0, pass.seatCap - pass.seatsTaken)} left
          </p>
        </div>

        <div className="mt-5 grid grid-cols-2 gap-3">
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
              min={0}
              step={1}
              required
              value={form.seatCap}
              onChange={(e) => setForm((f) => ({ ...f, seatCap: e.target.value }))}
              aria-describedby={id("cap-warn")}
              className="field mt-1.5"
            />
          </div>
        </div>
        {form.seatCap !== "" && cap < pass.seatsTaken && (
          <p id={id("cap-warn")} className="mt-2 text-xs text-vermilion-dark">
            Below the {pass.seatsTaken} seats already taken. Nobody loses a seat, but no new orders will fit.
          </p>
        )}

        <div className="mt-4">
          <label htmlFor={id("perks")} className="text-sm font-medium">
            Perks
          </label>
          <textarea
            id={id("perks")}
            rows={5}
            value={form.perks}
            onChange={(e) => setForm((f) => ({ ...f, perks: e.target.value }))}
            aria-describedby={id("perks-help")}
            aria-invalid={tooManyPerks}
            className="field mt-1.5 resize-y leading-relaxed"
          />
          <p id={id("perks-help")} className={`mt-1 text-xs ${tooManyPerks ? "text-vermilion-dark" : "text-muted"}`}>
            One perk per line · {perks.length} of {MAX_PERKS}
          </p>
        </div>
      </div>

      <div className="flex items-center justify-end gap-2 border-t border-line px-5 py-3">
        {dirty && (
          <button type="button" onClick={() => setForm(toForm(pass))} className="btn px-3 text-muted hover:text-ink">
            Discard
          </button>
        )}
        <button type="submit" disabled={!dirty || saving || tooManyPerks} className={`btn ${dirty ? "btn-primary" : "btn-quiet"}`}>
          {saving ? "Saving…" : "Save changes"}
        </button>
      </div>
    </form>
  );
}
