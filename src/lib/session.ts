// Server-only values: the route handlers and the dashboard layout read these, never the browser.
/** Set by the backend's POST /api/admin/auth/login (HTTP-only JWT); relayed to this origin by the proxy. */
export const ADMIN_COOKIE = "ws_admin_token";
export const BACKEND_URL = (process.env.BACKEND_URL ?? "http://localhost:4000").replace(/\/+$/, "");
