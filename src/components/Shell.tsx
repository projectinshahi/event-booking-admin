"use client";

import { DoorOpen, LayoutList, LogOut, Menu, Ticket, X } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { confirm } from "@/components/ConfirmModal";
import { signOut } from "@/lib/adminApi";
import type { AdminUser } from "@/lib/types";

const NAV = [
  { href: "/admin", label: "Overview & Bookings", icon: LayoutList },
  { href: "/admin/passes", label: "Pass Tiers & Pricing", icon: Ticket },
  { href: "/admin/checkin", label: "Door Check-In", icon: DoorOpen },
] as const;

function Brand({ compact = false }: { compact?: boolean }) {
  return (
    <div className="flex items-center gap-2.5">
      <Image
        src="/images/sirus-logo.png"
        alt="Sirus Art Cafe"
        width={compact ? 42 : 60}
        height={compact ? 35 : 50}
        className="mix-blend-multiply"
        priority
      />
      <div className="leading-tight">
        <p className={`font-serif font-semibold ${compact ? "text-base" : "text-lg"}`}>Wabi-Sabi</p>
        <p className="text-xs text-muted">Organizer</p>
      </div>
    </div>
  );
}

function EventCard() {
  return (
    <div className="flex items-center gap-3 rounded-lg border border-line bg-surface p-3">
      <span className="grid w-11 shrink-0 place-items-center rounded-md bg-vermilion py-1.5 leading-none text-white">
        <span className="text-[10px] font-medium tracking-wider">DEC</span>
        <span className="text-lg font-bold">24</span>
      </span>
      <div className="text-xs leading-snug text-muted">
        <p className="font-medium text-ink">Thursday, full day</p>
        <p>Sirus Art Cafe</p>
        <p>Facilitator: M Noushad</p>
      </div>
    </div>
  );
}

function Nav({ pathname }: { pathname: string }) {
  return (
    <nav aria-label="Dashboard" className="grid gap-1">
      {NAV.map(({ href, label, icon: Icon }) => {
        const active = pathname === href;
        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? "page" : undefined}
            className={`flex min-h-11 items-center gap-3 rounded-lg px-3 text-sm transition-colors ${
              active
                ? "bg-surface font-medium text-ink shadow-[0_1px_3px_rgb(28_27_26/0.08)] ring-1 ring-line"
                : "text-muted hover:bg-surface/70 hover:text-ink"
            }`}
          >
            <Icon className={`size-[18px] shrink-0 ${active ? "text-vermilion" : ""}`} aria-hidden />
            {label}
          </Link>
        );
      })}
    </nav>
  );
}

function LogoutButton({ user }: { user: AdminUser | null }) {
  const [busy, setBusy] = useState(false);
  return (
    <>
    {user && (
      <p className="mb-1 truncate px-3 text-xs text-muted" title={user.email}>
        <span className="font-medium text-ink">{user.name}</span> · {user.role === "organizer" ? "Organizer" : "Door staff"}
        <span className="block truncate">{user.email}</span>
      </p>
    )}
    <button
      type="button"
      disabled={busy}
      onClick={async () => {
        const ok = await confirm({ icon: LogOut, title: "Log out?", message: "You'll need your email and password to sign back in.", confirmLabel: "Logout" });
        if (!ok) return;
        setBusy(true);
        await signOut().catch(() => {});
        window.location.assign("/admin/login"); // full reload drops any cached dashboard data
      }}
      className="flex min-h-11 w-full items-center gap-3 rounded-lg px-3 text-sm text-muted transition-colors hover:bg-surface/70 hover:text-vermilion-dark"
    >
      <LogOut className="size-[18px]" aria-hidden />
      {busy ? "Logging out…" : "Logout"}
    </button>
    </>
  );
}

export function Shell({ children, user }: { children: React.ReactNode; user: AdminUser | null }) {
  const pathname = usePathname();
  const menu = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    menu.current?.close();
  }, [pathname]);

  return (
    <>
      {/* Desktop: fixed 240px rail */}
      <aside className="fixed inset-y-0 left-0 z-20 hidden w-60 flex-col gap-6 border-r border-line bg-rail px-4 py-5 lg:flex">
        <Brand />
        <EventCard />
        <Nav pathname={pathname} />
        <div className="mt-auto border-t border-line pt-3">
          <LogoutButton user={user} />
        </div>
      </aside>

      {/* Phone and tablet: top bar + drawer */}
      <header className="sticky top-0 z-20 flex h-14 items-center justify-between gap-3 border-b border-line bg-rail px-3 sm:px-5 lg:hidden">
        <Brand compact />
        <div className="flex items-center gap-2">
          <span className="rounded-md bg-vermilion px-2 py-1 text-xs font-bold tracking-wide text-white">DEC 24</span>
          <button
            type="button"
            aria-label="Open menu"
            aria-haspopup="dialog"
            onClick={() => menu.current?.showModal()}
            className="grid size-11 place-items-center rounded-lg text-ink hover:bg-surface"
          >
            <Menu className="size-5" aria-hidden />
          </button>
        </div>
      </header>
      <dialog
        ref={menu}
        aria-label="Menu"
        onClick={(e) => e.target === e.currentTarget && menu.current?.close()}
        className="drawer-left m-0 h-dvh max-h-none w-72 max-w-[85vw] bg-rail p-0 text-ink shadow-[24px_0_60px_-24px_rgb(28_27_26/0.5)] lg:hidden"
      >
        <div className="flex h-full flex-col gap-6 p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
          <div className="flex items-start justify-between">
            <Brand />
            <button
              type="button"
              aria-label="Close menu"
              onClick={() => menu.current?.close()}
              className="grid size-11 place-items-center rounded-lg hover:bg-surface"
            >
              <X className="size-5" aria-hidden />
            </button>
          </div>
          <EventCard />
          <Nav pathname={pathname} />
          <div className="mt-auto border-t border-line pt-3">
            <LogoutButton user={user} />
          </div>
        </div>
      </dialog>

      <main className="lg:pl-60">
        <div className="mx-auto w-full max-w-[1400px] px-4 py-5 sm:px-6 sm:py-8 lg:px-10">{children}</div>
      </main>
    </>
  );
}
