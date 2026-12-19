"use client";

import { ImageUp, LoaderCircle, Pencil, Plus, Trash2, UtensilsCrossed, X } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { confirm } from "@/components/ConfirmModal";
import { useShowLive } from "@/components/Shell";
import { Flash, Skeleton, Thumb, VegMark } from "@/components/ui";
import { adminApi, LIVE_URL } from "@/lib/adminApi";
import { inr } from "@/lib/format";
import { useLiveUpdates } from "@/hooks/useLiveUpdates";
import { FOOD_CATEGORIES, type FoodCategory, type FoodItem, type FoodItemInput } from "@/lib/types";

// Menu edits and bookings (which take stock) both change this page; another organizer may edit too.
const LIVE_EVENTS = ["food:updated", "bookings:updated"];
const PHOTO_TYPES = ["image/jpeg", "image/png", "image/webp", "image/avif"];
const MAX_PHOTO_BYTES = 5 * 1024 * 1024; // the server refuses bigger ones too

export default function FoodPage() {
  const [food, setFood] = useState<FoodItem[] | null>(null);
  const [error, setError] = useState("");
  const [editing, setEditing] = useState<FoodItem | "new" | null>(null);

  const load = useCallback(() => {
    setError("");
    adminApi.food().then((r) => setFood(r.food), (e: Error) => setError(e.message));
  }, []);
  useEffect(load, [load]);
  useShowLive(useLiveUpdates(LIVE_URL, LIVE_EVENTS, load));

  const put = (item: FoodItem) =>
    setFood((all) => {
      const rest = (all ?? []).filter((x) => x._id !== item._id);
      return [...rest, item].sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name));
    });

  async function remove(item: FoodItem) {
    const ok = await confirm({
      tone: "danger",
      title: `Remove ${item.name}?`,
      message: "It leaves the booking page at once. Bookings that already include it keep it, at the price they paid.",
      confirmLabel: "Remove",
    });
    if (!ok) return;
    await adminApi.deleteFood(item).then(() => setFood((all) => all?.filter((x) => x._id !== item._id) ?? all), () => {});
  }

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-serif text-2xl font-semibold sm:text-3xl">Food Menu</h1>
          <p className="mt-1 max-w-2xl text-sm text-muted">
            Pre-orders guests add after verifying their email, before paying. Saves reach open booking pages within a second. Prices on existing
            bookings never change.
          </p>
        </div>
        <button type="button" onClick={() => setEditing("new")} className="btn btn-primary">
          <Plus className="size-4" aria-hidden="true" />
          Add item
        </button>
      </header>

      {error ? (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-vermilion/30 bg-vermilion/5 p-4 text-sm text-vermilion-dark">
          <span>Couldn&apos;t load the menu. {error}</span>
          <button type="button" onClick={load} className="btn btn-quiet">
            Try again
          </button>
        </div>
      ) : !food ? (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3" aria-busy="true" aria-label="Loading the menu">
          {[0, 1, 2].map((i) => (
            <div key={i} className="flex gap-3 rounded-xl border border-line bg-surface p-4">
              <Skeleton className="size-16" />
              <div className="flex-1">
                <Skeleton className="h-5 w-32" />
                <Skeleton className="mt-2 h-4 w-full" />
                <Skeleton className="mt-4 h-8 w-24" />
              </div>
            </div>
          ))}
        </div>
      ) : food.length === 0 ? (
        <div className="rounded-xl border border-dashed border-line-strong bg-surface p-8 text-center">
          <UtensilsCrossed className="mx-auto size-8 text-gold" aria-hidden="true" />
          <p className="mt-3 font-medium">No food or drinks yet</p>
          <p className="mt-1 text-sm text-muted">With an empty menu, guests go straight from email verification to payment.</p>
        </div>
      ) : (
        <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {food.map((item) => (
            <FoodCard key={item._id} item={item} onEdit={() => setEditing(item)} onRemove={() => remove(item)} onSaved={put} />
          ))}
        </ul>
      )}

      <FoodEditor
        item={editing}
        onClose={() => setEditing(null)}
        onSaved={(item) => {
          put(item);
          setEditing(null);
        }}
      />
    </div>
  );
}

function ActiveSwitch({ on, onToggle, disabled, describedBy }: { on: boolean; onToggle: () => void; disabled?: boolean; describedBy?: string }) {
  return (
    <button type="button" role="switch" aria-checked={on} aria-describedby={describedBy} onClick={onToggle} disabled={disabled} className="inline-flex min-h-9 items-center gap-2 text-sm">
      <span className={`relative h-6 w-10 rounded-full transition-colors ${on ? "bg-ink" : "bg-line-strong"}`}>
        <span className={`absolute left-0.5 top-0.5 size-5 rounded-full bg-white shadow-[0_1px_2px_rgb(28_27_26/0.3)] transition-transform ${on ? "translate-x-4" : ""}`} />
      </span>
      <span className="w-14 text-left font-medium">{on ? "Active" : "Paused"}</span>
    </button>
  );
}

const stockText = (i: FoodItem) =>
  i.stockCap === null ? `${i.stockTaken} ordered · no stock limit` : `${i.stockTaken} of ${i.stockCap} ordered · ${Math.max(0, i.stockCap - i.stockTaken)} left`;

function FoodCard({ item, onEdit, onRemove, onSaved }: { item: FoodItem; onEdit: () => void; onRemove: () => void; onSaved: (i: FoodItem) => void }) {
  const [saving, setSaving] = useState(false);
  const soldOut = item.stockCap !== null && item.stockTaken >= item.stockCap;
  async function toggle() {
    setSaving(true);
    await adminApi.updateFood(item._id, { isActive: !item.isActive }).then((r) => onSaved(r.item), () => {});
    setSaving(false);
  }
  return (
    <li aria-label={item.name} className={`flex flex-col rounded-xl border border-line bg-surface p-4 ${item.isActive ? "" : "bg-washi/60"}`}>
      <div className="flex gap-3">
        <Thumb url={item.imageUrl} />
        <div className="min-w-0 flex-1">
          <p className="flex items-center gap-1.5 font-semibold">
            <VegMark veg={item.isVeg} />
            <span className="truncate">{item.name}</span>
          </p>
          <p className="mt-0.5 text-sm">
            <span className="font-semibold">{inr(item.priceInr)}</span>
            <span className="text-muted"> · {item.category}</span>
          </p>
          {item.description && <p className="mt-1 line-clamp-2 text-xs text-muted">{item.description}</p>}
        </div>
      </div>
      <p className={`mt-3 text-xs ${soldOut ? "font-medium text-vermilion-dark" : "text-muted"}`}>
        <Flash value={stockText(item)}>
          {soldOut ? "Sold out · " : ""}
          {stockText(item)}
        </Flash>{" "}
        · max {item.maxPerBooking} a booking
      </p>
      <div className="mt-3 flex items-center justify-between gap-2 border-t border-line pt-3">
        <ActiveSwitch on={item.isActive} onToggle={toggle} disabled={saving} />
        <div className="flex gap-1.5">
          <button type="button" onClick={onEdit} aria-label={`Edit ${item.name}`} title="Edit" className="btn btn-quiet w-10 px-0">
            <Pencil className="size-4" aria-hidden="true" />
          </button>
          <button type="button" onClick={onRemove} aria-label={`Remove ${item.name}`} title="Remove" className="btn btn-quiet w-10 px-0 hover:text-vermilion-dark">
            <Trash2 className="size-4" aria-hidden="true" />
          </button>
        </div>
      </div>
    </li>
  );
}

type Form = { name: string; description: string; category: FoodCategory; isVeg: boolean; priceInr: string; imageUrl: string; imagePublicId: string; stockCap: string; maxPerBooking: string; sortOrder: string; isActive: boolean };

const BLANK: Form = { name: "", description: "", category: "Veg", isVeg: true, priceInr: "", imageUrl: "", imagePublicId: "", stockCap: "", maxPerBooking: "10", sortOrder: "0", isActive: true };
const toForm = (i: FoodItem): Form => ({
  ...i,
  imagePublicId: i.imagePublicId ?? "",
  priceInr: String(i.priceInr),
  stockCap: i.stockCap === null ? "" : String(i.stockCap),
  maxPerBooking: String(i.maxPerBooking),
  sortOrder: String(i.sortOrder),
});
const whole = (s: string) => /^-?\d+$/.test(s.trim());

/** Add or edit one item, in a native modal <dialog> (Esc and the focus trap come free). */
function FoodEditor({ item, onClose, onSaved }: { item: FoodItem | "new" | null; onClose: () => void; onSaved: (i: FoodItem) => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [form, setForm] = useState<Form>(BLANK);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const existing = item && item !== "new" ? item : null;

  useEffect(() => {
    if (!item) return void (ref.current?.open && ref.current.close());
    setForm(item === "new" ? BLANK : toForm(item));
    if (!ref.current?.open) {
      ref.current?.showModal();
      ref.current?.querySelector<HTMLInputElement>("#food-name")?.focus(); // typing starts at once, not on the ×
    }
  }, [item]);

  const set = <K extends keyof Form>(k: K, v: Form[K]) => setForm((f) => ({ ...f, [k]: v }));
  const taken = existing?.stockTaken ?? 0;
  const errors = {
    name: !form.name.trim() && "Give it a name.",
    priceInr: (!whole(form.priceInr) || Number(form.priceInr) < 1) && "A whole number of rupees, at least ₹1.",
    stockCap:
      form.stockCap.trim() !== "" &&
      (!whole(form.stockCap) || Number(form.stockCap) < 0
        ? "A whole number, or leave it empty for no limit."
        : Number(form.stockCap) < taken && Number(form.stockCap) !== existing?.stockCap && `Can't go below the ${taken} already ordered.`),
    maxPerBooking: (!whole(form.maxPerBooking) || Number(form.maxPerBooking) < 1 || Number(form.maxPerBooking) > 50) && "A whole number from 1 to 50.",
    sortOrder: !whole(form.sortOrder) && "A whole number; lower shows first.",
  };
  const invalid = Object.values(errors).some(Boolean);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (invalid) return;
    const input: FoodItemInput = {
      name: form.name.trim(),
      description: form.description.trim(),
      category: form.category,
      isVeg: form.isVeg,
      priceInr: Number(form.priceInr),
      imageUrl: form.imageUrl,
      imagePublicId: form.imagePublicId,
      stockCap: form.stockCap.trim() === "" ? null : Number(form.stockCap),
      maxPerBooking: Number(form.maxPerBooking),
      sortOrder: Number(form.sortOrder),
      isActive: form.isActive,
    };
    setSaving(true);
    try {
      const { item: saved } = existing ? await adminApi.updateFood(existing._id, input) : await adminApi.createFood(input);
      onSaved(saved);
    } catch {
      // the toast said why; the form stays as typed
    } finally {
      setSaving(false);
    }
  }

  const field = (k: keyof typeof errors, label: string, input: React.ReactNode, help?: string) => (
    <div>
      <label htmlFor={`food-${k}`} className="text-sm font-medium">
        {label}
      </label>
      {input}
      {(errors[k] || help) && (
        <p id={`food-${k}-help`} className={`mt-1 text-xs ${errors[k] ? "text-vermilion-dark" : "text-muted"}`}>
          {errors[k] || help}
        </p>
      )}
    </div>
  );
  const aria = (k: keyof typeof errors) => ({ id: `food-${k}`, "aria-invalid": !!errors[k], "aria-describedby": `food-${k}-help` });

  return (
    <dialog
      ref={ref}
      aria-labelledby="food-editor-title"
      onClose={onClose}
      className="m-auto max-h-[92dvh] w-[calc(100%-1.5rem)] max-w-xl overflow-hidden rounded-2xl border border-line bg-surface p-0 text-ink shadow-xl backdrop:bg-black/45 backdrop:backdrop-blur-xs"
    >
      <form onSubmit={save} noValidate className="flex max-h-[92dvh] flex-col">
        <header className="flex items-center justify-between gap-3 border-b border-line px-5 py-4">
          <h2 id="food-editor-title" className="font-serif text-xl font-semibold">
            {existing ? `Edit ${existing.name}` : "Add food or drink"}
          </h2>
          <button type="button" onClick={() => ref.current?.close()} aria-label="Close" className="grid size-9 place-items-center rounded-md text-muted hover:bg-washi hover:text-ink">
            <X className="size-5" aria-hidden="true" />
          </button>
        </header>

        <div className="grid gap-4 overflow-y-auto px-5 py-5">
          {field("name", "Name", <input {...aria("name")} maxLength={60} value={form.name} onChange={(e) => set("name", e.target.value)} placeholder="e.g. Artisan Sandwich" className="field mt-1.5" />)}
          <div>
            <label htmlFor="food-description" className="text-sm font-medium">
              Description
            </label>
            <textarea
              id="food-description"
              rows={2}
              maxLength={160}
              value={form.description}
              onChange={(e) => set("description", e.target.value)}
              placeholder="One or two short lines"
              className="field mt-1.5 resize-none"
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="food-category" className="text-sm font-medium">
                Category
              </label>
              <select id="food-category" value={form.category} onChange={(e) => set("category", e.target.value as FoodCategory)} className="field mt-1.5">
                {FOOD_CATEGORIES.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            </div>
            <fieldset>
              <legend className="text-sm font-medium">Mark</legend>
              <div className="mt-1.5 grid grid-cols-2 gap-1 rounded-lg border border-line-strong bg-white p-1">
                {[true, false].map((veg) => (
                  <button
                    key={String(veg)}
                    type="button"
                    aria-pressed={form.isVeg === veg}
                    onClick={() => set("isVeg", veg)}
                    className={`inline-flex min-h-9 items-center justify-center gap-1.5 rounded-md text-sm ${form.isVeg === veg ? "bg-ink font-medium text-white" : "text-muted hover:text-ink"}`}
                  >
                    <VegMark veg={veg} />
                    {veg ? "Veg" : "Non-veg"}
                  </button>
                ))}
              </div>
            </fieldset>
          </div>

          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            {field(
              "priceInr",
              "Price (₹)",
              <input {...aria("priceInr")} type="number" inputMode="numeric" min={1} step={1} value={form.priceInr} onChange={(e) => set("priceInr", e.target.value)} className="field mt-1.5" />,
            )}
            {field(
              "stockCap",
              "Stock",
              <input {...aria("stockCap")} type="number" inputMode="numeric" min={0} step={1} value={form.stockCap} onChange={(e) => set("stockCap", e.target.value)} placeholder="No limit" className="field mt-1.5" />,
              existing ? `${taken} ordered` : "Empty: no limit",
            )}
            {field(
              "maxPerBooking",
              "Max / booking",
              <input {...aria("maxPerBooking")} type="number" inputMode="numeric" min={1} max={50} step={1} value={form.maxPerBooking} onChange={(e) => set("maxPerBooking", e.target.value)} className="field mt-1.5" />,
            )}
            {field(
              "sortOrder",
              "Sort order",
              <input {...aria("sortOrder")} type="number" inputMode="numeric" step={1} value={form.sortOrder} onChange={(e) => set("sortOrder", e.target.value)} className="field mt-1.5" />,
              "Lower first",
            )}
          </div>

          <PhotoField
            key={existing?._id ?? String(item)}
            url={form.imageUrl}
            uploading={uploading}
            setUploading={setUploading}
            onChange={(imageUrl, imagePublicId) => setForm((f) => ({ ...f, imageUrl, imagePublicId }))}
          />

          <div className="flex items-center justify-between gap-3 rounded-lg border border-line bg-washi/60 px-3 py-2">
            <span id="food-active-help" className="text-sm text-muted">
              {form.isActive ? "On the booking page" : "Hidden from the booking page"}
            </span>
            <ActiveSwitch on={form.isActive} onToggle={() => set("isActive", !form.isActive)} describedBy="food-active-help" />
          </div>
        </div>

        <footer className="flex items-center justify-end gap-2 border-t border-line px-5 py-3">
          <button type="button" onClick={() => ref.current?.close()} className="btn px-3 text-muted hover:text-ink">
            Cancel
          </button>
          <button type="submit" disabled={invalid || saving || uploading} className="btn btn-primary">
            {saving ? "Saving…" : existing ? "Save changes" : "Add to menu"}
          </button>
        </footer>
      </form>
    </dialog>
  );
}

/** A square photo: choose or drop a file, see it at once; the server stores a 600×600 crop on Cloudinary. */
function PhotoField({
  url,
  uploading,
  setUploading,
  onChange,
}: {
  url: string;
  uploading: boolean;
  setUploading: (busy: boolean) => void;
  onChange: (imageUrl: string, imagePublicId: string) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [picked, setPicked] = useState(""); // the chosen file, shown while it uploads
  const [error, setError] = useState("");
  const [over, setOver] = useState(false);
  useEffect(() => () => URL.revokeObjectURL(picked), [picked]);

  async function take(file: File | undefined) {
    if (!file || uploading) return;
    if (!PHOTO_TYPES.includes(file.type)) return setError("Use a JPG, PNG, WebP or AVIF image.");
    if (file.size > MAX_PHOTO_BYTES) return setError("That image is over 5 MB.");
    setError("");
    setPicked(URL.createObjectURL(file));
    setUploading(true);
    try {
      const { imageUrl, publicId } = await adminApi.uploadFoodImage(file);
      onChange(imageUrl, publicId);
    } catch (e) {
      setError(e instanceof Error ? e.message : "The photo didn't upload. Try again.");
    } finally {
      setUploading(false);
      setPicked("");
    }
  }

  const shown = picked || url;
  const choose = () => input.current?.click();
  return (
    <div>
      <p className="text-sm font-medium">Photo</p>
      <div className="mt-1.5 flex items-start gap-4">
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setOver(true);
          }}
          onDragLeave={() => setOver(false)}
          onDrop={(e) => {
            e.preventDefault();
            setOver(false);
            void take(e.dataTransfer.files[0]);
          }}
          className={`relative aspect-square w-36 shrink-0 overflow-hidden rounded-xl border-2 bg-washi/60 transition-colors ${
            over ? "border-ink" : shown ? "border-line" : "border-dashed border-line-strong"
          }`}
        >
          {shown ? (
            // eslint-disable-next-line @next/next/no-img-element -- a blob: preview, then Cloudinary's own optimized URL
            <img src={shown} alt="Photo preview" className="size-full object-cover" />
          ) : (
            <button type="button" onClick={choose} className="flex size-full flex-col items-center justify-center gap-1 text-xs text-muted hover:bg-washi hover:text-ink">
              <ImageUp className="size-6" strokeWidth={1.5} aria-hidden="true" />
              <span className="text-sm font-medium">Upload image</span>
              <span>or drop it here</span>
            </button>
          )}
          {uploading && (
            <div role="status" className="absolute inset-0 flex flex-col items-center justify-center gap-1.5 bg-surface/75 text-xs font-medium">
              <LoaderCircle className="size-6 animate-spin" aria-hidden="true" />
              Uploading…
            </div>
          )}
        </div>
        <div className="min-w-0 flex-1 space-y-2.5 pt-1">
          {url && !uploading && (
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={choose} className="btn btn-quiet">
                <ImageUp className="size-4" aria-hidden="true" /> Replace
              </button>
              <button type="button" onClick={() => onChange("", "")} className="btn btn-quiet hover:text-vermilion-dark">
                <Trash2 className="size-4" aria-hidden="true" /> Remove
              </button>
            </div>
          )}
          <p className="text-xs text-muted">JPG, PNG, WebP or AVIF, up to 5 MB. Cropped to a square around the dish.</p>
          {error && (
            <p role="alert" className="text-xs font-medium text-vermilion-dark">
              {error}
            </p>
          )}
        </div>
      </div>
      <input
        ref={input}
        type="file"
        accept={PHOTO_TYPES.join(",")}
        aria-label="Upload image"
        tabIndex={-1}
        className="sr-only"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = ""; // the same file again still fires
          void take(file);
        }}
      />
    </div>
  );
}
