// Run: npm run check
import assert from "node:assert/strict";
import { inr, methodLabel, normalizeSearch, phoneDisplay, telLink, toCsv, whatsappLink } from "./format.ts";
import type { BookingRecord } from "./types.ts";

assert.equal(inr(2998), "₹2,998");
assert.equal(inr(149900), "₹1,49,900");

assert.equal(phoneDisplay("+919876543210"), "+91 98765 43210");
assert.equal(whatsappLink("+919876543210"), "https://wa.me/919876543210");
assert.equal(telLink("+919876543210"), "tel:+919876543210");

assert.equal(normalizeSearch(" 98765 43210 "), "9876543210");
assert.equal(normalizeSearch("+91-3210"), "913210");
assert.equal(normalizeSearch("WS-DEC24-AB12"), "WS-DEC24-AB12");
assert.equal(normalizeSearch("Asha K"), "Asha K");

assert.equal(methodLabel({ paymentMethod: "upi", paymentMode: "razorpay" }), "UPI");
assert.equal(methodLabel({ paymentMethod: "upi_direct", paymentMode: "pay_at_venue" }), "UPI (direct)");
assert.equal(methodLabel({ paymentMode: "pay_at_venue" }), "Pay at Venue");
assert.equal(methodLabel({ paymentMethod: "cardless_emi", paymentMode: "razorpay" }), "cardless_emi");

const row: BookingRecord = {
  _id: "1",
  bookingCode: "WS-DEC24-AB12CD",
  fullName: '=HYPERLINK("http://x","Asha")',
  phone: "+919876543210",
  focusArea: "Inner Peace",
  passTier: "standard",
  passName: "Standard Pass",
  unitPriceInr: 1499,
  seats: 2,
  totalAmountInr: 2998,
  paymentMode: "razorpay",
  paymentStatus: "paid",
  razorpayOrderId: "order_1",
  razorpayPaymentId: "pay_1",
  paymentMethod: "card",
  paidAt: "2026-12-16T09:34:00.000Z",
  checkedIn: true,
  createdAt: "2026-12-16T09:30:00.000Z",
  updatedAt: "2026-12-16T09:34:00.000Z",
};
const [header, line] = toCsv([row]).split("\r\n");
assert.ok(header.startsWith('"Booking Code","Booked At (IST)","Full Name","Phone"'));
assert.ok(line.includes(`"'=HYPERLINK(""http://x"",""Asha"")"`), "formula is neutralised and quotes doubled");
assert.ok(line.includes('"9876543210","Standard","2","1499","2998","Inner Peace","Paid","Card","order_1","pay_1"'));
assert.ok(line.includes("16 Dec 2026, 3:04"), "paidAt rendered in IST");
assert.ok(line.endsWith('"Yes"'));
assert.equal(toCsv([]).split("\r\n").length, 1, "header only when empty");

console.log("format checks passed");
