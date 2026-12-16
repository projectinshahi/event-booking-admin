// Server-only values: the route handlers and the dashboard layout read these, never the browser.
export const ADMIN_COOKIE = "ws_admin";
export const BACKEND_URL = (process.env.BACKEND_URL ?? "http://localhost:4000").replace(/\/+$/, "");
export const SESSION_HOURS = 12;
