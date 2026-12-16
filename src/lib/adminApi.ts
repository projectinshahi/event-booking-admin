// Typed client for the dashboard. Calls go to this app's /api/admin/* proxy, which adds
// x-admin-key from the HTTP-only session cookie; a 401 sends the organizer back to sign-in.
import { toast } from "@/components/Toaster";
import { normalizeSearch } from "./format";
import type {
  AdminSummaryStats,
  BookingFilters,
  BookingRecord,
  ManualPaymentMethod,
  PassTierConfig,
  PassTierId,
  PassTierUpdate,
} from "./types";

export class ApiError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

type Init = { method?: "GET" | "PATCH"; body?: unknown; signal?: AbortSignal };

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
  if (!res.ok) throw new ApiError(data.error ?? `Request failed (${res.status})`, res.status);
  return data as T;
}

// Reads leave errors to the page; writes always say how they went.
async function write<T>(path: string, body: unknown, done: (data: T) => string): Promise<T> {
  try {
    const data = await request<T>(path, { method: "PATCH", body });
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

  checkIn: (code: string, checkedIn: boolean) =>
    write<One>(bookingPath(code, "checkin"), { checkedIn }, ({ booking: b }) =>
      b.checkedIn ? `${b.fullName} checked in` : `Check-in undone for ${b.fullName}`,
    ),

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
        put((await adminApi.checkIn(b.bookingCode, !b.checkedIn)).booking);
        afterChange();
      } catch {
        put(b); // roll back; the toast already said why
      }
    },
    async markPaid(b: BookingRecord, method: ManualPaymentMethod) {
      put((await adminApi.markPaid(b.bookingCode, method)).booking);
      afterChange();
    },
  };
}

export async function signIn(key: string) {
  const res = await fetch("/api/session", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ key }),
  }).catch(() => null);
  if (!res) throw new Error("No connection. Check the network and try again.");
  if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error ?? "Sign-in failed");
}

export const signOut = () => fetch("/api/session", { method: "DELETE" });
