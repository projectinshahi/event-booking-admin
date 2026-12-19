// Typed client for the dashboard. Calls go to this app's /api/admin/* proxy, which adds the
// session token from the HTTP-only cookie; a 401 sends the organizer back to sign-in.
import { toast } from "@/components/Toaster";
import { normalizeSearch } from "./format";
import type {
  AdminSummaryStats,
  AdminUser,
  BookingFilters,
  BookingPass,
  BookingRecord,
  CheckoutAnswer,
  DeskCheckout,
  FoodItem,
  FoodItemInput,
  IssuedPass,
  ManualPaymentMethod,
  PassTierConfig,
  PassTierId,
  PassTierUpdate,
  TicketInput,
} from "./types";

/** Server-Sent Events from the backend, through the proxy: "bookings:updated", "passes:updated", "food:updated", "checkin:updated". */
export const LIVE_URL = "/api/admin/events/stream";

export class ApiError extends Error {
  /** The parsed error body, e.g. a CheckInConflict for a 409 from /checkin/confirm. */
  constructor(message: string, readonly status: number, readonly data: Record<string, unknown> = {}) {
    super(message);
  }
}

type Method = "GET" | "PATCH" | "POST" | "DELETE";
type Init = { method?: Method; body?: unknown; signal?: AbortSignal };

async function request<T>(path: string, { method = "GET", body, signal }: Init = {}): Promise<T> {
  let res: Response;
  try {
    const form = body instanceof FormData; // the browser sets the multipart type and boundary
    res = await fetch(`/api/admin${path}`, {
      method,
      headers: body === undefined || form ? undefined : { "content-type": "application/json" },
      body: body === undefined || form ? body : JSON.stringify(body),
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
/** A desk ticket: paid ones carry their passes' QR images and `link`, the guest's pass page. */
export type Issued = One & { passes: IssuedPass[]; link?: string };
/** A pass admitted: its booking, and how many of the group are in now. */
type Admitted = One & { pass: BookingPass; arrived: number; totalSeats: number };
const passLabel = (b: BookingRecord, code: string) => {
  const p = b.passes.find((x) => x.passCode === code);
  return p ? `pass ${p.seatIndex} of ${b.passes.length}` : code;
};

export const adminApi = {
  summary: (signal?: AbortSignal) => request<AdminSummaryStats>("/summary", { signal }),

  bookings: ({ status, search, limit, before, since }: BookingFilters, signal?: AbortSignal) => {
    const q = new URLSearchParams();
    if (status) q.set("status", status);
    if (limit) q.set("limit", String(limit));
    if (before) q.set("before", before);
    if (since) q.set("since", since);
    const s = normalizeSearch(search ?? "").slice(0, 50);
    if (s) q.set("search", s);
    return request<{ count: number; total: number; bookings: BookingRecord[] }>(`/bookings?${q}`, { signal });
  },

  /**
   * Look up a pass by its QR token (a scan) or pass code, or a booking by its code. Read-only. passCode is the
   * pass asked about; null for a booking code (the door takes the next guest not yet in).
   */
  verifyPass: (q: { token: string } | { passCode: string } | { bookingCode: string }, signal?: AbortSignal) =>
    request<One & { passCode: string | null }>(`/checkin/verify?${new URLSearchParams(q)}`, { signal }),

  /** One-time, atomic, for one pass: a pass already used comes back as ApiError 409 with a CheckInConflict body. No toast. */
  confirmCheckIn: (passCode: string) => request<Admitted>("/checkin/confirm", { method: "POST", body: { passCode } }),

  checkIn: (passCode: string) =>
    write<Admitted>("/checkin/confirm", { passCode }, ({ booking: b }) => `${b.fullName}: ${passLabel(b, passCode)} checked in`, "POST"),

  undoCheckIn: (passCode: string) =>
    write<One>("/checkin/undo", { passCode }, ({ booking: b }) => `Check-in undone for ${b.fullName}, ${passLabel(b, passCode)}`, "POST"),

  markPaid: (code: string, paymentMethod: ManualPaymentMethod) =>
    write<One>(bookingPath(code, "mark-paid"), { paymentMethod }, ({ booking: b }) => `${b.bookingCode} marked paid`),

  /** The guest's email code, as on the public site. A 429 carries `retryAfter` (the last code still works). Errors are the form's to show. */
  sendOtp: (email: string) => request<{ ok: true; resendAfter: number }>("/otp/send", { method: "POST", body: { email } }),
  verifyOtp: (email: string, otp: string) => request<{ emailVerificationToken: string }>("/otp/verify", { method: "POST", body: { email, otp } }),

  /**
   * Issues passes from the dashboard. Cash comes back paid, with the passes' QR images and `link`, the guest's pass
   * page; UPI comes back pending with `checkout`, its Razorpay order. Errors are the form's to show.
   */
  createTicket: (input: TicketInput) => request<Issued & { checkout?: DeskCheckout }>("/bookings", { method: "POST", body: input }),
  /** Checkout's signed answer for a UPI ticket: verified on the server, paid comes back like a cash ticket. */
  verifyDeskPayment: (code: string, answer: CheckoutAnswer) => request<Issued>(bookingPath(code, "payment"), { method: "POST", body: answer }),
  /** A UPI ticket as it stands; the server asks Razorpay if it's still unpaid. Paid comes back like a cash ticket. */
  deskPayment: (code: string, signal?: AbortSignal) => request<Issued>(bookingPath(code, "payment"), { signal }),
  /** Frees a UPI ticket's seats. ApiError 409 if the payment came in first. */
  releaseDeskPayment: (code: string) => request<{ ok: true }>(bookingPath(code, "payment"), { method: "DELETE" }),

  resendEmail: (code: string) => write<{ email: string }>(bookingPath(code, "resend-email"), {}, ({ email }) => `Passes emailed to ${email}`, "POST"),

  passes: () => request<{ passes: PassTierConfig[] }>("/passes"),

  updatePass: (tierId: PassTierId, update: PassTierUpdate) =>
    write<{ pass: Omit<PassTierConfig, "seatsTaken"> }>(`/passes/${tierId}`, update, () => "Ticket settings saved"),

  food: () => request<{ food: FoodItem[] }>("/food"),
  createFood: (item: FoodItemInput) => write<{ item: FoodItem }>("/food", item, ({ item }) => `${item.name} added to the menu`, "POST"),
  updateFood: (id: string, update: Partial<FoodItemInput>) =>
    write<{ item: FoodItem }>(`/food/${encodeURIComponent(id)}`, update, ({ item }) => `${item.name} saved`),
  deleteFood: (item: FoodItem) => write<{ ok: true }>(`/food/${encodeURIComponent(item._id)}`, {}, () => `${item.name} removed from the menu`, "DELETE"),
  /** Sends a photo to the server, which stores a 600×600 square on Cloudinary. ApiError 413/415 for big or odd files, 501 if not set up. */
  uploadFoodImage: (image: File) => {
    const body = new FormData();
    body.append("image", image);
    return request<{ imageUrl: string; publicId: string }>("/food/upload-image", { method: "POST", body });
  },
};

type SetList = (update: (all: BookingRecord[] | null) => BookingRecord[] | null) => void;

/** Row updates shared by the ledger, the receipt drawer and the door screen. Check-in is optimistic. */
export function bookingActions(setList: SetList, afterChange: () => void) {
  const put = (b: BookingRecord) => setList((all) => all?.map((x) => (x.bookingCode === b.bookingCode ? b : x)) ?? all);
  return {
    /** Checks one pass in, or undoes it. */
    async togglePass(b: BookingRecord, pass: BookingPass) {
      put({ ...b, passes: b.passes.map((p) => (p.passCode === pass.passCode ? { ...p, checkedIn: !p.checkedIn } : p)) });
      try {
        put((await (pass.checkedIn ? adminApi.undoCheckIn : adminApi.checkIn)(pass.passCode)).booking);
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
