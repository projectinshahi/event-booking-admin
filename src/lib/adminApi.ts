// Typed client for the dashboard. Calls go to this app's /api/admin/* proxy, which adds the
// session token from the HTTP-only cookie; a 401 sends the organizer back to sign-in.
import { toast } from "@/components/Toaster";
import { normalizeSearch } from "./format";
import type {
  AdminSummaryStats,
  AdminUser,
  BookingFilters,
  BookingRecord,
  ManualPaymentMethod,
  PassTierConfig,
  PassTierId,
  PassTierUpdate,
} from "./types";

/** Server-Sent Events from the backend, through the proxy: "bookings:updated", "passes:updated", "checkin:updated". */
export const LIVE_URL = "/api/admin/events/stream";

export class ApiError extends Error {
  /** The parsed error body, e.g. a CheckInConflict for a 409 from /checkin/confirm. */
  constructor(message: string, readonly status: number, readonly data: Record<string, unknown> = {}) {
    super(message);
  }
}

type Method = "GET" | "PATCH" | "POST";
type Init = { method?: Method; body?: unknown; signal?: AbortSignal };

async function request<T>(path: string, { method = "GET", body, signal }: Init = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`/api/admin${path}`, {
      method,
      headers: body === undefined ? undefined : { "content-type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal,
      cache: "no-store",
    });
  } catch (e) {
    if (signal?.aborted) throw e;
    throw new ApiError("No connection. Check the network and try again.", 0);
  }
  if (res.status === 401) {
    window.location.assign("/admin/login?expired=1");
    throw new ApiError("Session expired", 401);
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(data.error ?? `Request failed (${res.status})`, res.status, data);
  return data as T;
}

// Reads leave errors to the page; writes always say how they went.
async function write<T>(path: string, body: unknown, done: (data: T) => string, method: Method = "PATCH"): Promise<T> {
  try {
    const data = await request<T>(path, { method, body });
    toast(done(data));
    return data;
  } catch (e) {
    if (!(e instanceof ApiError && e.status === 401)) toast(e instanceof Error ? e.message : "Something went wrong", "error");
    throw e;
  }
}

const bookingPath = (code: string, action: string) => `/bookings/${encodeURIComponent(code)}/${action}`;
type One = { booking: BookingRecord };

export const adminApi = {
  summary: (signal?: AbortSignal) => request<AdminSummaryStats>("/summary", { signal }),

  bookings: ({ tier, status, search }: BookingFilters, signal?: AbortSignal) => {
    const q = new URLSearchParams();
    if (tier) q.set("tier", tier);
    if (status) q.set("status", status);
    const s = normalizeSearch(search ?? "").slice(0, 50);
    if (s) q.set("search", s);
    return request<{ count: number; bookings: BookingRecord[] }>(`/bookings?${q}`, { signal });
  },

  /** Look up a pass by its QR token (scan) or booking code. Read-only. */
  verifyPass: (q: { token: string } | { bookingCode: string }, signal?: AbortSignal) =>
    request<One>(`/checkin/verify?${new URLSearchParams(q)}`, { signal }),

  /** One-time, atomic: a pass already used comes back as ApiError 409 with a CheckInConflict body. No toast. */
  confirmCheckIn: (code: string) => request<One>("/checkin/confirm", { method: "POST", body: { bookingCode: code } }),

  checkIn: (code: string) =>
    write<One>("/checkin/confirm", { bookingCode: code }, ({ booking: b }) => `${b.fullName} checked in`, "POST"),

  undoCheckIn: (code: string) =>
    write<One>("/checkin/undo", { bookingCode: code }, ({ booking: b }) => `Check-in undone for ${b.fullName}`, "POST"),

  markPaid: (code: string, paymentMethod: ManualPaymentMethod) =>
    write<One>(bookingPath(code, "mark-paid"), { paymentMethod }, ({ booking: b }) => `${b.bookingCode} marked paid`),

  passes: () => request<{ passes: PassTierConfig[] }>("/passes"),

  updatePass: (tierId: PassTierId, update: PassTierUpdate) =>
    write<{ pass: Omit<PassTierConfig, "seatsTaken"> }>(`/passes/${tierId}`, update, ({ pass }) => `${pass.name} saved`),
};

type SetList = (update: (all: BookingRecord[] | null) => BookingRecord[] | null) => void;

/** Row updates shared by the ledger, the receipt drawer and the door screen. Check-in is optimistic. */
export function bookingActions(setList: SetList, afterChange: () => void) {
  const put = (b: BookingRecord) => setList((all) => all?.map((x) => (x.bookingCode === b.bookingCode ? b : x)) ?? all);
  return {
    async toggleCheckIn(b: BookingRecord) {
      put({ ...b, checkedIn: !b.checkedIn });
      try {
        put((await (b.checkedIn ? adminApi.undoCheckIn : adminApi.checkIn)(b.bookingCode)).booking);
        afterChange();
      } catch (e) {
        // Roll back (the toast already said why), or show who got there first.
        put((e instanceof ApiError && (e.data.booking as BookingRecord | undefined)) || b);
      }
    },
    async markPaid(b: BookingRecord, method: ManualPaymentMethod) {
      put((await adminApi.markPaid(b.bookingCode, method)).booking);
      afterChange();
    },
  };
}

export async function signIn(email: string, password: string): Promise<AdminUser> {
  const res = await fetch("/api/admin/auth/login", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ email, password }),
  }).catch(() => null);
  if (!res) throw new Error("No connection. Check the network and try again.");
  const data = await res.json().catch(() => ({}));
  if (res.status === 400) throw new Error("Enter your email and password.");
  if (!res.ok) throw new Error(data.error ?? "Sign-in failed. Try again.");
  return data.user;
}

export const signOut = () => fetch("/api/admin/auth/logout", { method: "POST" });
