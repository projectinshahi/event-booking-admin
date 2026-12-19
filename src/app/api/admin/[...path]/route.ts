import type { NextRequest } from "next/server";
import { ADMIN_COOKIE, BACKEND_URL } from "@/lib/session";

// Same-origin proxy to the Express admin API: /api/admin/<path> -> BACKEND_URL/api/admin/<path>.
// The backend's session cookie (HTTP-only JWT) is relayed onto this origin at login and sent back to the
// backend as a Bearer token, so page scripts never see it. SameSite=Lax keeps other sites from driving
// these POSTs/PATCHes with it.
async function forward(req: NextRequest, { params }: { params: Promise<{ path: string[] }> }) {
  const { path } = await params;
  if (path.some((s) => s === "." || s === "..")) return Response.json({ error: "Not found" }, { status: 404 });

  const token = req.cookies.get(ADMIN_COOKIE)?.value;
  const isLogin = path.join("/") === "auth/login";
  if (!token && !isLogin) return Response.json({ error: "Unauthorized" }, { status: 401 });

  // Bytes as sent, with their type: JSON, or a photo upload (multipart).
  const raw = req.method === "GET" ? null : await req.arrayBuffer();
  const body = raw?.byteLength ? raw : undefined;
  try {
    const res = await fetch(`${BACKEND_URL}/api/admin/${path.map(encodeURIComponent).join("/")}${req.nextUrl.search}`, {
      method: req.method,
      headers: {
        ...(token ? { authorization: `Bearer ${token}` } : {}),
        ...(body ? { "content-type": req.headers.get("content-type") ?? "application/json" } : {}),
      },
      body,
      cache: "no-store",
      signal: req.signal, // a closed tab ends the backend request too (matters for the live event stream)
    });
    const type = res.headers.get("content-type") ?? "application/json";
    // no-transform: Next's gzip would otherwise sit on live events until it had enough bytes to compress.
    const headers = new Headers({ "content-type": type, "cache-control": type.startsWith("text/event-stream") ? "no-cache, no-transform" : "no-store" });
    for (const c of res.headers.getSetCookie()) headers.append("set-cookie", c); // login sets, logout clears
    return new Response(res.body, { status: res.status, headers });
  } catch {
    return Response.json({ error: "Can't reach the booking server" }, { status: 502 });
  }
}

export { forward as DELETE, forward as GET, forward as PATCH, forward as POST };
