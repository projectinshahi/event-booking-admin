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
  /** Required and OTP-verified for new bookings; missing on bookings made before email verification. */
  email?: string;
  emailVerified?: boolean;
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
  /** Minted when the booking turns paid; the QR on the attendee's pass. */
  qrToken?: string;
  checkedIn: boolean;
  checkedInAt?: string | null;
  /** Email of the admin who scanned the pass in. */
  checkedInBy?: string;
  createdAt: string;
  updatedAt: string;
}

/** `icon` is a key of PERK_ICONS (lib/perkIcons.ts); the public site maps the same keys. */
export interface Perk {
  icon: string;
  text: string;
}

export interface PassTierConfig {
  tierId: PassTierId;
  name: string;
  /** One line under the name on the public phone card. */
  tagline: string;
  priceInr: number;
  seatCap: number;
  /** The most seats one booking can take (1 to 50). */
  maxSeatsPerBooking: number;
  perks: Perk[];
  active: boolean;
  /** Paid + pay-at-venue + in-checkout seats (GET /api/admin/passes only). */
  seatsTaken: number;
}

export type PassTierUpdate = Partial<Pick<PassTierConfig, "name" | "tagline" | "priceInr" | "seatCap" | "maxSeatsPerBooking" | "perks" | "active">>;

export interface Totals {
  bookings: number;
  seats: number;
  amountInr: number;
  /** Seats (guests) of checked-in bookings. */
  checkedInSeats: number;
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
  /** Paid seats (guests) checked in at the door. */
  checkedInSeats: number;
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

export type AdminRole = "organizer" | "staff";
export interface AdminUser {
  email: string;
  name: string;
  role: AdminRole;
}

/** POST /checkin/confirm 409 body. */
export interface CheckInConflict {
  error: string;
  alreadyCheckedIn?: boolean;
  checkedInAt?: string;
  checkedInBy?: string | null;
  booking?: BookingRecord;
}
