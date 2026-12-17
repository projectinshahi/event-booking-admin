import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { Shell } from "@/components/Shell";
import { ADMIN_COOKIE, BACKEND_URL } from "@/lib/session";
import type { AdminUser } from "@/lib/types";

// Route guard: an expired or forged session goes back to sign-in before any dashboard renders.
// If the backend is unreachable, the page still renders and its API calls show the error.
export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const token = (await cookies()).get(ADMIN_COOKIE)?.value;
  if (!token) redirect("/admin/login");

  const res = await fetch(`${BACKEND_URL}/api/admin/auth/me`, {
    headers: { authorization: `Bearer ${token}` },
    cache: "no-store",
  }).catch(() => null);
  if (res?.status === 401) redirect("/admin/login?expired=1");
  const user: AdminUser | null = res?.ok ? (await res.json()).user : null;

  return <Shell user={user}>{children}</Shell>;
}
