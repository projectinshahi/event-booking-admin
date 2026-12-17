"use client";

import { Eye, EyeOff, LockKeyhole, Mail } from "lucide-react";
import Image from "next/image";
import { useState } from "react";
import { signIn } from "@/lib/adminApi";

export function LoginForm({ expired }: { expired: boolean }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await signIn(email.trim(), password);
      window.location.assign("/admin");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Sign-in failed");
      setBusy(false);
    }
  }

  const described = error ? "login-error" : undefined;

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

        <form onSubmit={submit} className="mt-6 space-y-4">
          <div>
            <label htmlFor="email" className="text-sm font-medium">
              Email
            </label>
            <div className="relative mt-1.5">
              <Mail className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden />
              <input
                id="email"
                type="email"
                inputMode="email"
                autoComplete="username"
                autoCapitalize="none"
                spellCheck={false}
                autoFocus
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                aria-invalid={Boolean(error)}
                aria-describedby={described}
                className="field pl-9"
              />
            </div>
          </div>

          <div>
            <label htmlFor="password" className="text-sm font-medium">
              Password
            </label>
            <div className="relative mt-1.5">
              <LockKeyhole className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden />
              <input
                id="password"
                type={show ? "text" : "password"}
                autoComplete="current-password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                aria-invalid={Boolean(error)}
                aria-describedby={described}
                className="field pl-9 pr-11"
              />
              <button
                type="button"
                onClick={() => setShow((s) => !s)}
                aria-label={show ? "Hide password" : "Show password"}
                aria-pressed={show}
                className="absolute right-1 top-1/2 grid size-9 -translate-y-1/2 place-items-center rounded-md text-muted hover:text-ink"
              >
                {show ? <EyeOff className="size-4" aria-hidden /> : <Eye className="size-4" aria-hidden />}
              </button>
            </div>
          </div>

          {error && (
            <p id="login-error" role="alert" className="text-sm text-vermilion-dark">
              {error}
            </p>
          )}

          <button type="submit" disabled={busy} className="btn btn-primary min-h-11 w-full">
            {busy ? "Signing in…" : "Sign in"}
          </button>
        </form>
        <p className="mt-4 text-xs text-muted">Organizer and door-staff accounts are set up with npm run seed:admin on the booking server.</p>
      </div>
    </div>
  );
}
