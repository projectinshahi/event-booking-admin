// Pure helpers, no imports at runtime, so `npm run check` can run them under plain Node.
import type { BookingRecord, PaymentStatus } from "./types";

/** ₹1,499 */
export const inr = (n: number) => "₹" + n.toLocaleString("en-IN");

export const STATUS_LABEL: Record<PaymentStatus, string> = {
  paid: "Paid",
  pending: "Pending",
  failed: "Failed",
  refunded: "Refunded",
};

const METHOD_LABEL: Record<string, string> = {
  upi: "UPI",
  card: "Card",
  netbanking: "Netbanking",
  wallet: "Wallet",
  emi: "EMI",
  paylater: "Pay Later",
  cash: "Cash",
  upi_direct: "UPI (direct)",
  bank_transfer: "Bank transfer",
  complimentary: "Complimentary",
};

export function methodLabel(b: Pick<BookingRecord, "paymentMethod" | "paymentMode">): string {
  if (b.paymentMethod) return METHOD_LABEL[b.paymentMethod] ?? b.paymentMethod;
  return b.paymentMode === "pay_at_venue" ? "Pay at Venue" : "Razorpay";
}

/** "+919876543210" -> "+91 98765 43210" */
export const phoneDisplay = (p: string) => p.replace(/^\+91(\d{5})(\d{5})$/, "+91 $1 $2");
export const whatsappLink = (p: string) => `https://wa.me/${p.replace(/\D/g, "")}`;
export const telLink = (p: string) => `tel:${p.replace(/[^\d+]/g, "")}`;

/** The server's rule for a WhatsApp number: 10 digits starting 6-9, with an optional +91, 91 or 0 in front. */
export const indianMobileOk = (s: string) => /^[6-9]\d{9}$/.test(s.replace(/\D/g, "").replace(/^(91|0)(?=\d{10}$)/, ""));
/** A WhatsApp number as typed or pasted, down to its ten digits: spaces, dashes and a +91, 0091 or 0 in front go. */
export const cleanMobile = (s: string) => s.replace(/\D/g, "").replace(/^(?:0091|91|0)(?=\d{10}$)/, "").slice(0, 10);

/** Phones are stored "+91XXXXXXXXXX": "98765 43210" or "+91-98765" must lose their spaces to match. */
export const normalizeSearch = (s: string) => {
  const t = s.trim();
  return /^[\d\s+()-]+$/.test(t) ? t.replace(/\D/g, "") : t;
};

const IST = { timeZone: "Asia/Kolkata" } as const;
const shortFmt = new Intl.DateTimeFormat("en-IN", { ...IST, day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
const longFmt = new Intl.DateTimeFormat("en-IN", { ...IST, dateStyle: "medium", timeStyle: "short" });
/** "16 Dec, 3:04 pm" (IST) */
export const shortDate = (iso?: string) => (iso ? shortFmt.format(new Date(iso)) : "—");
/** "16 Dec 2026, 3:04 pm" (IST) */
export const longDate = (iso?: string) => (iso ? longFmt.format(new Date(iso)) : "—");
const clockFmt = new Intl.DateTimeFormat("en-US", { ...IST, hour: "numeric", minute: "2-digit" });
const secondsFmt = new Intl.DateTimeFormat("en-US", { ...IST, hour: "numeric", minute: "2-digit", second: "2-digit" });
const dayFmt = new Intl.DateTimeFormat("en-CA", IST); // 2026-12-24
/** "9:42 AM" ("9:42:07 AM" with seconds) when it was today (IST), else shortDate's "16 Dec, 3:04 pm". For check-in times at the door. */
export const clockTime = (iso: string, now = new Date(), seconds = false) =>
  dayFmt.format(new Date(iso)) === dayFmt.format(now) ? (seconds ? secondsFmt : clockFmt).format(new Date(iso)) : shortDate(iso);

/** Guests of a booking checked in so far, one per pass. */
export const guestsIn = (b: Pick<BookingRecord, "passes">) => (b.passes ?? []).filter((p) => p.checkedIn).length;

const CSV_COLUMNS: [string, (b: BookingRecord) => string | number][] = [
  ["Booking Code", (b) => b.bookingCode],
  ["Booked At (IST)", (b) => longDate(b.createdAt)],
  ["Full Name", (b) => b.fullName],
  ["Phone", (b) => b.phone.replace(/^\+91/, "")],
  ["Email", (b) => b.email ?? ""],
  ["Seats", (b) => b.seats],
  ["Unit Price (INR)", (b) => b.unitPriceInr],
  ["Total (INR)", (b) => b.totalAmountInr],
  ["Payment Status", (b) => STATUS_LABEL[b.paymentStatus] ?? b.paymentStatus],
  ["Payment Method", methodLabel],
  ["Razorpay Order ID", (b) => b.razorpayOrderId ?? ""],
  ["Razorpay Payment ID", (b) => b.razorpayPaymentId ?? ""],
  ["Paid At (IST)", (b) => (b.paidAt ? longDate(b.paidAt) : "")],
  ["Guests Checked In", (b) => (b.passes?.length ? `${guestsIn(b)}/${b.passes.length}` : "")],
  ["Last Check-In (IST)", (b) => {
    const last = (b.passes ?? []).map((p) => p.checkedInAt ?? "").sort().at(-1); // ISO strings sort by time
    return last ? longDate(last) : "";
  }],
  ["Checked In By", (b) => [...new Set((b.passes ?? []).map((p) => p.checkedInBy).filter(Boolean))].join(", ")],
];

// Every cell is quoted. Names come from the public booking form, so a leading = + - @ gets an
// apostrophe: Excel/Sheets then shows "=HYPERLINK(…)" as text instead of running it.
const csvCell = (v: string | number) => {
  const s = String(v);
  return `"${(/^[=+\-@\t\r]/.test(s) ? "'" + s : s).replace(/"/g, '""')}"`;
};

export const toCsv = (rows: BookingRecord[]) =>
  [CSV_COLUMNS.map(([h]) => h), ...rows.map((b) => CSV_COLUMNS.map(([, get]) => get(b)))]
    .map((r) => r.map(csvCell).join(","))
    .join("\r\n");

/** Browser only: saves `rows` as wabi-sabi-bookings-<tag>-<IST date>.csv, with a BOM so Excel reads ₹ and names right. */
export function downloadCsv(rows: BookingRecord[], tag: string) {
  const day = new Date().toLocaleDateString("en-CA", IST);
  const url = URL.createObjectURL(new Blob(["\uFEFF" + toCsv(rows)], { type: "text/csv;charset=utf-8" }));
  Object.assign(document.createElement("a"), { href: url, download: `wabi-sabi-bookings-${tag}-${day}.csv` }).click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
