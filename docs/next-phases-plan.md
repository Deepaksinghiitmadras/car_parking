# Parking Spot — Product Review & Next Phases Plan

This document captures gaps found during live testing (`cityparking.vercel.app`) compared to `Parking_Spot_Startup_Blueprint_English.pdf` and `docs/oss-reference-ideas.md`, organized into clean execution phases.

---

## Current Gaps Identified
1. **Search Geocoding:** Typing a city/landmark (e.g., `"Connaught Place"`) currently only runs SQL `ILIKE` text matching against existing listings. It needs **geocoding** (OpenStreetMap Nominatim free API or Google Maps Places) to convert any destination name into `(lat, lng)` and query PostGIS radius (`ST_DWithin`).
2. **Security — Hide Demo Login Buttons in Production:** The 1-click `Customer / Space Owner / Admin Ops` demo buttons in `Navbar.tsx` are great for staging/testing, but must be gated behind `NEXT_PUBLIC_ENABLE_DEMO=true` before real public launch.
3. **Guard Portal Access:** `/guard` should support a dedicated `GUARD` login or society-specific Guard PIN so security guards at society gates can verify passes without Admin privileges.
4. **Owner KYC & Payout Details (`owner_profiles`):** Owners need a Profile & KYC tab to submit Aadhaar/PAN/allotment proof and bank/UPI details for payouts.
5. **Cancellation Cut-off Policy & Refund Rules:** Enforce configurable time-based refund rules (e.g., 100% refund >2 hrs before arrival, 50% within 2 hrs, 0% after arrival).
6. **Cron Job for Stale Holds & Completed Bookings:** Background NestJS `@Cron` job to automatically expire `HOLD` bookings past 7 minutes and mark past `CONFIRMED` bookings as `COMPLETED`.

---

## Phased Execution Plan

### Phase 4: Search Geocoding, Cron Lifecycle & Guard Access (Next Sprint)
- Integrate **OpenStreetMap Nominatim** (₹0) geocoding in `GET /api/spaces/search` (or frontend autocomplete) so searching any landmark/locality finds nearby spaces via PostGIS.
- Add NestJS scheduled cron (`@nestjs/schedule`) to auto-expire stale `HOLD` bookings every minute and auto-complete past bookings.
- Add `GUARD` role login / society Guard PIN access to `/guard`.
- Gate demo login buttons behind `NEXT_PUBLIC_ENABLE_DEMO`.

### Phase 5: Production Hardening, KYC & Real OTP
- Owner Profile & KYC page (`/owner/profile`) for identity docs & UPI/bank payout details (`owner_profiles`).
- Switch `OTP_PROVIDER` from `mock` to `resend` (beta) or `msg91` (TRAI DLT production).
- Configure **Cloudflare R2** (`10 GB free`, `$0` egress) for all bay photos & RWA PDFs.
- Enforce cancellation cut-off refund rules in `BookingsService.cancelBooking`.
- Add Sentry error tracking & health-check endpoint (`/api/health`).

### Phase 6: Mobile Apps & Growth
- Compile and test `apps/mobile` (Flutter) on Android & iOS with Razorpay Flutter SDK + FCM push notifications.
- Publish to Google Play Console ($25 one-time) & Apple App Store ($99/year).
- Add corporate parking partnerships & recurring monthly subscriptions (`FR-16`).
