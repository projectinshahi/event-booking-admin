"use client";

import { KeyRound } from "lucide-react";
import Image from "next/image";
import { useState } from "react";
import { signIn } from "@/lib/adminApi";

export function LoginForm({ expired }: { expired: boolean }) {
  const [key, setKey] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await signIn(key);
      window.location.assign("/admin");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Sign-in failed");
      setBusy(false);
    }
  }

  return (
    <div className="w-full max-w-sm">
      <div className="sheet rounded-2xl border border-line p-6 sm:p-8">
        <div className="flex items-center gap-3">
          <Image src="/images/sirus-logo.png" alt="Sirus Art Cafe" width={60} height={50} className="mix-blend-multiply" priority />
          <span className="rounded-md bg-vermilion px-2 py-1 text-xs font-bold tracking-wide text-white">DEC 24</span>
        </div>
        <h1 className="mt-6 font-serif text-2xl font-semibold">Wabi-Sabi organizer</h1>
        <p className="mt-1 text-sm text-muted">One-day experiential learning workshop · Sirus Art Cafe · M Noushad</p>

        {expired && (
          <p role="status" className="mt-5 rounded-lg bg-amber-wash px-3 py-2 text-sm text-amber-ink">
            Your session ended. Sign in again to continue.
          </p>
        )}

        <form onSubmit={submit} className="mt-6">
          <label htmlFor="key" className="text-sm font-medium">
            Admin access key
          </label>
          <div className="relative mt-1.5">
            <KeyRound className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden />
            <input
              id="key"
              type="password"
              autoComplete="current-password"
              autoFocus
              required
              value={key}
              onChange={(e) => setKey(e.target.value)}
              aria-invalid={Boolean(error)}
              aria-describedby={error ? "key-error" : "key-help"}
              className="field pl-9 font-mono"
            />
          </div>
          {error ? (
            <p id="key-error" role="alert" className="mt-2 text-sm text-vermilion-dark">
              {error}
            </p>
          ) : (
            <p id="key-help" className="mt-2 text-xs text-muted">
              The organizer key from the booking system setup. Door staff can use the same key.
            </p>
          )}
          <button type="submit" disabled={busy} className="btn btn-primary mt-6 min-h-11 w-full">
            {busy ? "Checking key…" : "Sign in"}
          </button>
        </form>
      </div>
    </div>
  );
}
