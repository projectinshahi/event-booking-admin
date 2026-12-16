// Mirrors event-booking-backend: models/Booking.ts, models/PassTier.ts and the JSON
// controllers/adminController.ts sends. Change both sides together.

export const PASS_TIERS = ["normal", "standard", "premium"] as const;
export type PassTierId = (typeof PASS_TIERS)[number];
export type PaymentStatus = "pending" | "paid" | "failed" | "refunded";
export type PaymentMode = "razorpay" | "pay_at_venue";
export type FocusArea = "Relationships" | "Career & Life" | "Inner Peace" | "General";
/** Recorded by "Mark paid" for money taken outside Razorpay. */
export type ManualPaymentMethod = "cash" | "upi_direct";

export interface BookingRecord {
  _id: string;
  bookingCode: string; // WS-DEC24-XXXXXX
  fullName: string;
  phone: string; // +91XXXXXXXXXX
  focusArea: FocusArea;
  passTier: PassTierId;
  passName: string;
  unitPriceInr: number; // price snapshot at booking time
  seats: number;
  totalAmountInr: number;
  paymentMode: PaymentMode;
  paymentStatus: PaymentStatus;
  razorpayOrderId?: string;
  razorpayPaymentId?: string;
  /** Razorpay's method (upi, card, netbanking, wallet…) or a ManualPaymentMethod. */
  paymentMethod?: string;
  paidAt?: string;
  checkedIn: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface PassTierConfig {
  tierId: PassTierId;
  name: string;
  priceInr: number;
  seatCap: number;
  perks: string[];
  active: boolean;
  /** Paid + pay-at-venue + in-checkout seats (GET /api/admin/passes only). */
  seatsTaken: number;
}

export type PassTierUpdate = Partial<Pick<PassTierConfig, "name" | "priceInr" | "seatCap" | "perks" | "active">>;

export interface Totals {
  bookings: number;
  seats: number;
  amountInr: number;
}

export interface AdminSummaryStats {
  totalBookings: number;
  paidBookings: number;
  paidSeats: number;
  pendingBookings: number;
  failedBookings: number;
  totalCollectedInr: number;
  /** Bookings (not seats) checked in at the door. */
  checkedIn: number;
  byStatus: Partial<Record<PaymentStatus, Totals>>;
  byTier: Partial<
    Record<PassTierId, { name: string; priceInr: number; seatCap: number; byStatus: Partial<Record<PaymentStatus, Totals>> }>
  >;
}

export interface BookingFilters {
  tier?: PassTierId | "";
  status?: PaymentStatus | "";
  search?: string;
}
