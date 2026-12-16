# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

The workshop organizer and door staff at Sirus Art Cafe. Before the event they work at a laptop: watching revenue and seats, chasing unpaid reservations by phone or WhatsApp (follow-up calls use their Malayalam script), and adjusting pass prices and caps. On Thursday, December 24, 2026, staff stand at the venue entrance with a phone, checking guests in one by one.

## Product Purpose

The organizer dashboard for **"Wabi-Sabi — One-Day Experiential Learning Workshop"** (Dec 24 · Sirus Art Cafe · Facilitator: M Noushad). It reads and writes the Express + MongoDB + Razorpay booking API (`event-booking-backend`, `/api/admin/*`). Success: the organizer knows at a glance who is coming and who has paid, can export the list for an offline venue backup, can edit tiers without a redeploy, and can admit a guest at the door in a few seconds.

## Operating Context

- Backend: `../Event-booking/event-booking-backend`. Admin routes need the `x-admin-key` header (`ADMIN_API_KEY`). This app holds the key in an HTTP-only cookie and proxies `/api/admin/*` server-side, so the browser never stores it.
- Booking codes look like `WS-DEC24-XXXXXX` (random, 6 chars). Phones are stored `+91XXXXXXXXXX`.
- Payment statuses: pending, paid, failed, refunded. Modes: Razorpay checkout or pay at venue. Cash or direct UPI taken over the helpline (9898675423) or at the door is recorded with "Mark paid" (`cash` / `upi_direct`).
- Pass tiers: normal, standard, premium (default ₹999 / ₹1,499 / ₹2,499), edited live in MongoDB.

## Capabilities and Constraints

- Sign-in is by the single organizer access key only (confirmed Dec 16, 2026). No per-user accounts.
- Door rule (confirmed): an unpaid guest is not blocked. Staff see the amount to collect and can mark it paid; entry is their call.
- Check-in is per booking (all seats on it), not per seat.
- Switching a tier off hides it from public sale; existing bookings keep their price snapshot.

## Brand Commitments

Same identity as the public site (`../Event-booking/event-booking-frontend/PRODUCT.md`): names as written ("Sirus Art Cafe", "M Noushad", "Wabi-Sabi"); washi cream, sumi charcoal, vermilion, kintsugi gold; Sirus Art Cafe logo at `public/images/sirus-logo.png`.

## Product Principles

1. The door wins: the check-in path works one-handed on a phone, fast, with no ambiguity about whether someone got in.
2. Money is never guessed: amounts, statuses and payment IDs are shown exactly as the backend holds them.
3. Every number on screen comes from the API; nothing is invented or estimated.

## Accessibility & Inclusion

Mobile-first from 360px, no horizontal scroll; keyboard-operable drawer, menu and forms; large tap targets on the check-in screen for use in a crowded entrance.
