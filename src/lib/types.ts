// Mirrors event-booking-backend: models/Booking.ts, models/PassTier.ts and the JSON
// controllers/adminController.ts sends. Change both sides together.

export const PASS_TIERS = ["normal", "standard", "premium"] as const;
export type PassTierId = (typeof PASS_TIERS)[number];
export type PaymentStatus = "pending" | "paid" | "failed" | "refunded";
export type PaymentMode = "razorpay" | "pay_at_venue";
export type FocusArea = "Relationships" | "Career & Life" | "Inner Peace" | "General";
/** Recorded by "Mark paid" for money taken outside Razorpay. */
export type ManualPaymentMethod = "cash" | "upi_direct" | "bank_transfer";
/** How a pass issued from the dashboard (POST /bookings) is paid: cash at the desk, or UPI on a Razorpay QR. */
export const TICKET_METHODS = ["cash", "upi"] as const;
export type TicketMethod = (typeof TICKET_METHODS)[number];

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
  /** Food pre-ordered with the booking, at the prices it was ordered at. Absent on older bookings. */
  foodItems?: FoodLine[];
  foodTotalInr?: number;
  /** Seats and food. */
  totalAmountInr: number;
  paymentMode: PaymentMode;
  paymentStatus: PaymentStatus;
  razorpayOrderId?: string;
  razorpayPaymentId?: string;
  /** Razorpay's method (upi, card, netbanking, wallet…) or a ManualPaymentMethod. */
  paymentMethod?: string;
  /** Passes issued from the dashboard: the UPI UTR or a cash note ("Received by Rahul"). */
  paymentRef?: string;
  paidAt?: string;
  /** One per seat, minted when the booking turns paid: each guest's own QR and check-in. Empty until then. */
  passes: BookingPass[];
  /** "admin_manual": issued from the dashboard by createdBy (an admin email). Absent on older bookings. */
  source?: "public" | "admin_manual";
  createdBy?: string;
  notes?: string;
  /** Free ticket: both totals are 0; unitPriceInr and the food lines say what it would have cost. */
  isComplimentary?: boolean;
  /** An unpaid checkout past its 15-minute hold: its seats are free again (a late payment can still land). */
  holdExpired?: boolean;
  createdAt: string;
  updatedAt: string;
}

/** A seat's pass. Its QR token stays on the server: the dashboard can't print passes. */
export interface BookingPass {
  /** WS-DEC24-XXXXXX-2 */
  passCode: string;
  seatIndex: number;
  checkedIn: boolean;
  checkedInAt: string | null;
  /** Email of the admin who checked it in. */
  checkedInBy: string | null;
}

export interface FoodLine {
  foodItemId: string;
  name: string;
  priceInr: number;
  quantity: number;
}

export const FOOD_CATEGORIES = ["Veg", "Non-Veg", "Drinks", "Combos"] as const;
export type FoodCategory = (typeof FOOD_CATEGORIES)[number];

/** A menu item (models/FoodItem.ts), as GET /api/admin/food sends it. */
export interface FoodItem {
  _id: string;
  name: string;
  description: string;
  category: FoodCategory;
  isVeg: boolean;
  priceInr: number;
  imageUrl: string;
  /** Cloudinary id of an uploaded photo (deleted when replaced); "" for older items. */
  imagePublicId?: string;
  /** null: unlimited. */
  stockCap: number | null;
  maxPerBooking: number;
  isActive: boolean;
  sortOrder: number;
  /** Paid + pay-at-venue + in-checkout. */
  stockTaken: number;
}

export type FoodItemInput = Omit<FoodItem, "_id" | "stockTaken">;

/** POST /bookings: a ticket issued by staff, once the guest proved the email (POST /otp/verify). Prices and totals are the server's. */
export interface TicketInput {
  guestName: string;
  whatsapp: string;
  email: string;
  emailVerificationToken: string;
  passTierId: PassTierId;
  seats: number;
  foodItems: { foodItemId: string; quantity: number }[];
  paymentMethod: TicketMethod;
  /** A cash note ("Received by Rahul"). */
  paymentRef: string;
  /** Cash only: a UPI ticket's passes are always emailed when it's paid. */
  sendEmail: boolean;
}

/** A UPI ticket's Razorpay order, for Checkout on the desk's screen. `amount` in paise; `keyId` is the server's key. */
export interface DeskCheckout {
  orderId: string;
  amount: number;
  currency: string;
  keyId: string;
}

/** What Razorpay Checkout's handler gets for a paid order, as the server takes it. */
export interface CheckoutAnswer {
  razorpayOrderId: string;
  razorpayPaymentId: string;
  razorpaySignature: string;
}

/** A pass just issued, its QR as a PNG data URL. Only the create response carries these, for staff to hand over. */
export interface IssuedPass {
  passCode: string;
  seatIndex: number;
  qrPng: string;
}

/** `icon` is a key of PERK_ICONS (lib/perkIcons.ts); the public site maps the same keys. */
export interface Perk {
  icon: string;
  text: string;
}

export interface PassTierConfig {
  /** The one tier the public site sells. Ticket Settings edits only this one; staff never see tiers. */
  isTicket: boolean;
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
  /** Guests (passes) checked in. */
  checkedInSeats: number;
  /** The food part of amountInr. */
  foodInr: number;
}

export interface AdminSummaryStats {
  totalBookings: number;
  paidBookings: number;
  paidSeats: number;
  pendingBookings: number;
  failedBookings: number;
  /** Paid: seats and food. */
  totalCollectedInr: number;
  /** Paid: the food part of totalCollectedInr. */
  foodCollectedInr: number;
  /** Bookings with at least one guest in. */
  checkedIn: number;
  /** Guests (passes) checked in at the door. */
  checkedInSeats: number;
  /** Seats in the room: the ticket's seat cap, plus any sold on other tiers back when there were several. */
  capacity: number;
  /** The one ticket. seatsRemaining: left to sell, mid-checkout holds taken out. null before any ticket exists. */
  ticket: { priceInr: number; seatCap: number; seatsRemaining: number; onSale: boolean } | null;
  /** Paid pre-orders by item: the menu's order, then items since deleted. */
  food: { id: string; name: string; imageUrl: string; quantity: number }[];
  /** Paid pre-ordered items, all together. */
  foodItems: number;
  byStatus: Partial<Record<PaymentStatus, Totals>>;
}

export interface BookingFilters {
  status?: PaymentStatus | "";
  search?: string;
  /** A page: the newest few (or, with `before`, the next ones). None: every match. */
  limit?: number;
  /** createdAt of the last row shown: the page after it. */
  before?: string;
  /** createdAt of the oldest row shown: a live refresh of every row from it on. */
  since?: string;
}

export type AdminRole = "organizer" | "staff";
export interface AdminUser {
  email: string;
  name: string;
  role: AdminRole;
}

/** POST /checkin/confirm 409 body. The pass fields are there when it was already checked in. */
export interface CheckInConflict {
  error: string;
  alreadyCheckedIn?: boolean;
  checkedInAt?: string;
  checkedInBy?: string | null;
  passCode?: string;
  guestName?: string;
  seatIndex?: number;
  totalSeats?: number;
  booking?: BookingRecord;
}
