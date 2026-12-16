---
version: 1
slug: "src-app-admin"
primary_target: "src/app/admin"
related_targets: []
---

## Scope

Organizer admin surface: `/admin/login`, `/admin` (overview + bookings ledger), `/admin/passes`, `/admin/checkin`. Mode: Operate. Inherits the public Wabi-Sabi site's world (no DESIGN.md exists; tokens live in the public site's globals.css). Code-led.

## Direction contract

THESIS: A venue ledger, not a SaaS analytics board. Every screen answers "who is coming, have they paid, are they in" in the site's washi-and-sumi vocabulary. Refuses chart walls, gradient KPI tiles and dark admin chrome.

OWN-WORLD: Washi cream #F4EFE6 canvas with the site's grain; #FAF7F2 sheets edged in #E2D9C8 hairlines; sumi #1C1B1A ink. Vermilion #B82925 only for primary actions and the active nav tab. Kintsugi gold #C8A24A marks the Standard tier and the capacity seam; emerald #15803D means PAID / admitted. Roboto with tabular numerals throughout; Lora for page titles only; monospace only for booking codes and Razorpay IDs.

STORY: The organizer reads revenue, seats sold, follow-ups owed and door count; narrows the ledger to a person; calls or WhatsApps them; opens the receipt drawer; marks cash paid. On Dec 24, staff type four digits and press CONFIRM ENTRY.

FIRST VIEWPORT: Desktop: 240px cream sidebar (logo, DEC 24 badge, three tabs, logout at foot). Main: Lora title "Overview & Bookings" with the event line, four KPI sheets in one row, filter bar (search, tier pills, status pills, Export CSV right), ledger header plus first rows above the fold. Mobile: top bar (logo, DEC 24, menu); KPIs 2×2; ledger as cards. Primary actions: per-row Check In; Export CSV.

FORM: seed: none (pinned) "Cohesive warm editorial dashboard matching the main site: Canvas background: #F4EFE6 (Warm Washi Cream); Card & table surfaces: #FAF7F2 with crisp hairline borders #E2D9C8; Primary Ink: #1C1B1A (Sumi Charcoal); Primary Actions & Active States: #B82925 (Vermilion Red); Highlighted / Standard Tier & Paid Accents: #C8A24A (Kintsugi Gold) and clean Emerald (#15803D) for PAID status pills" and "Fixed left sidebar (240px)… 4 Real-Time KPI Summary Cards… Responsive Desktop Table + Mobile Cards… big green CONFIRM ENTRY button". Signature interaction: the door check-in, where CONFIRM ENTRY flips optimistically into an emerald ADMITTED stamp that presses in like the site's hanko. Motion grammar: 150–200ms state changes; the receipt drawer slides from the right; the stamp press is the one authored moment.

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance

## Unresolved

- Public landing page still uses static prices (content.ts); it must read GET /api/passes for tier edits to show there.
