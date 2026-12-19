// Razorpay Checkout for desk UPI tickets: the standard Orders + Checkout flow, as on the public site.
import type { BookingRecord, CheckoutAnswer, DeskCheckout } from "./types";

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => { open(): void };
  }
}

/** Checkout was closed with nothing paid. */
export class CheckoutClosed extends Error {}

let script: Promise<void> | null = null;
/** checkout.js, loaded once on demand (when UPI is picked), never with the page. */
export const loadCheckout = () =>
  (script ??= new Promise<void>((resolve, reject) => {
    if (window.Razorpay) return resolve();
    const s = document.createElement("script");
    s.src = "https://checkout.razorpay.com/v1/checkout.js";
    s.onload = () => resolve();
    s.onerror = () => {
      script = null;
      s.remove();
      reject(new Error("Couldn't load Razorpay. Check the connection and try again."));
    };
    document.head.append(s);
  }));

/** Live: UPI only (cash has its own button), the guest scans its QR or approves a request on their UPI app. */
const UPI_ONLY = {
  display: {
    blocks: { upi: { name: "Pay with UPI", instruments: [{ method: "upi" }] } },
    sequence: ["block.upi"],
    preferences: { show_default_blocks: false },
  },
};

/**
 * Opens Checkout for a desk ticket's order. Test keys get every method, as Razorpay's own default: a test-mode UPI QR
 * can't be paid from a phone, a test card can. Resolves with the signed answer, for the server to verify; rejects
 * with CheckoutClosed when closed unpaid.
 */
export async function payAtDesk(c: DeskCheckout, b: BookingRecord): Promise<CheckoutAnswer> {
  await loadCheckout();
  return new Promise((resolve, reject) => {
    new window.Razorpay!({
      ...(!c.keyId.startsWith("rzp_test_") && { config: UPI_ONLY }),
      key: c.keyId,
      order_id: c.orderId,
      amount: c.amount,
      currency: c.currency,
      name: "Wabi-Sabi Live Sessions",
      description: `Booking #${b.bookingCode}`,
      prefill: { name: b.fullName, email: b.email, contact: b.phone },
      notes: { bookingCode: b.bookingCode },
      theme: { color: "#A32620" },
      handler: (r: { razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string }) =>
        resolve({ razorpayOrderId: r.razorpay_order_id, razorpayPaymentId: r.razorpay_payment_id, razorpaySignature: r.razorpay_signature }),
      modal: { ondismiss: () => reject(new CheckoutClosed()) },
    }).open();
  });
}
