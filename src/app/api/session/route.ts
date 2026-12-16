import { cookies } from "next/headers";
import { ADMIN_COOKIE, BACKEND_URL, SESSION_HOURS } from "@/lib/session";

// Sign in: the key is checked against the backend once, then kept in an HTTP-only cookie.
// Page scripts can't read it; /api/admin/* attaches it as x-admin-key server-side.
export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  const key = typeof body?.key === "string" ? body.key.trim() : "";
  if (!key || key.length > 256) return Response.json({ error: "Enter the organizer access key" }, { status: 400 });

  let res: Response;
  try {
    res = await fetch(`${BACKEND_URL}/api/admin/summary`, { headers: { "x-admin-key": key }, cache: "no-store" });
  } catch {
    return Response.json({ error: "Can't reach the booking server. Check it is running, then try again." }, { status: 502 });
  }
  if (res.status === 401) return Response.json({ error: "That access key isn't right. Check ADMIN_API_KEY and try again." }, { status: 401 });
  if (!res.ok) return Response.json({ error: `Booking server error (${res.status}). Try again shortly.` }, { status: 502 });

  (await cookies()).set(ADMIN_COOKIE, key, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/",
    maxAge: SESSION_HOURS * 3600,
  });
  return Response.json({ ok: true });
}

export async function DELETE() {
  (await cookies()).delete(ADMIN_COOKIE);
  return Response.json({ ok: true });
}
