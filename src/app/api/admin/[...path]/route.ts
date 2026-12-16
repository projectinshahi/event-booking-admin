import type { NextRequest } from "next/server";
import { ADMIN_COOKIE, BACKEND_URL } from "@/lib/session";

// Same-origin proxy to the Express admin API: /api/admin/<path> -> BACKEND_URL/api/admin/<path>.
// The cookie is SameSite=Strict, so another site can't drive these PATCHes with it.
async function forward(req: NextRequest, { params }: { params: Promise<{ path: string[] }> }) {
  const key = req.cookies.get(ADMIN_COOKIE)?.value;
  if (!key) return Response.json({ error: "Unauthorized" }, { status: 401 });

  const { path } = await params;
  if (path.some((s) => s === "." || s === "..")) return Response.json({ error: "Not found" }, { status: 404 });

  const body = req.method === "GET" ? undefined : await req.text();
  try {
    const res = await fetch(`${BACKEND_URL}/api/admin/${path.map(encodeURIComponent).join("/")}${req.nextUrl.search}`, {
      method: req.method,
      headers: { "x-admin-key": key, ...(body ? { "content-type": "application/json" } : {}) },
      body,
      cache: "no-store",
    });
    return new Response(res.body, {
      status: res.status,
      headers: { "content-type": res.headers.get("content-type") ?? "application/json", "cache-control": "no-store" },
    });
  } catch {
    return Response.json({ error: "Can't reach the booking server" }, { status: 502 });
  }
}

export { forward as GET, forward as PATCH };
