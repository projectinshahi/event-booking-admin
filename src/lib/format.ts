// Pure helpers, no imports at runtime, so `npm run check` can run them under plain Node.
import type { BookingRecord, PassTierId, PaymentStatus } from "./types";

/** ₹1,499 */
export const inr = (n: number) => "₹" + n.toLocaleString("en-IN");

export const TIER_LABEL: Record<PassTierId, string> = { normal: "Normal", standard: "Standard", premium: "Premium" };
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
};

export function methodLabel(b: Pick<BookingRecord, "paymentMethod" | "paymentMode">): string {
  if (b.paymentMethod) return METHOD_LABEL[b.paymentMethod] ?? b.paymentMethod;
  return b.paymentMode === "pay_at_venue" ? "Pay at Venue" : "Razorpay";
}

/** "+919876543210" -> "+91 98765 43210" */
export const phoneDisplay = (p: string) => p.replace(/^\+91(\d{5})(\d{5})$/, "+91 $1 $2");
export const whatsappLink = (p: string) => `https://wa.me/${p.replace(/\D/g, "")}`;
export const telLink = (p: string) => `tel:${p.replace(/[^\d+]/g, "")}`;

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
const dayFmt = new Intl.DateTimeFormat("en-CA", IST); // 2026-12-24
/** "9:42 AM" when it was today (IST), else shortDate's "16 Dec, 3:04 pm". For check-in times at the door. */
export const clockTime = (iso: string, now = new Date()) =>
  dayFmt.format(new Date(iso)) === dayFmt.format(now) ? clockFmt.format(new Date(iso)) : shortDate(iso);

const CSV_COLUMNS: [string, (b: BookingRecord) => string | number][] = [
  ["Booking Code", (b) => b.bookingCode],
  ["Booked At (IST)", (b) => longDate(b.createdAt)],
  ["Full Name", (b) => b.fullName],
  ["Phone", (b) => b.phone.replace(/^\+91/, "")],
  ["Email", (b) => b.email ?? ""],
  ["Pass", (b) => b.passName || TIER_LABEL[b.passTier] || b.passTier],
  ["Seats", (b) => b.seats],
  ["Unit Price (INR)", (b) => b.unitPriceInr],
  ["Total (INR)", (b) => b.totalAmountInr],
  ["Payment Status", (b) => STATUS_LABEL[b.paymentStatus] ?? b.paymentStatus],
  ["Payment Method", methodLabel],
  ["Razorpay Order ID", (b) => b.razorpayOrderId ?? ""],
  ["Razorpay Payment ID", (b) => b.razorpayPaymentId ?? ""],
  ["Paid At (IST)", (b) => (b.paidAt ? longDate(b.paidAt) : "")],
  ["Checked In", (b) => (b.checkedIn ? "Yes" : "No")],
  ["Checked In At (IST)", (b) => (b.checkedInAt ? longDate(b.checkedInAt) : "")],
  ["Checked In By", (b) => b.checkedInBy ?? ""],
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
