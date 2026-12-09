# Parking Spot — Production Startup Build Plan, Tech Stack & Cost Estimate

This document translates `Parking_Spot_Startup_Blueprint_English.pdf` into an actionable engineering plan, technology stack, **Razorpay-only** payment architecture, and **free-tier-first** cloud & OTP setup.

---

## 1. Strategic Approach: Web-First Monorepo → Mobile Apps

Following **Section 19** of the blueprint (*"Platform scope: mobile apps at launch, or responsive website first to validate the model?"*):
1. **Phase 1A (Weeks 1–6 — Dev & Pilot Launch):** Launch a **responsive Next.js web application** (works on mobile browsers + desktop) covering Customer Search/Booking, Owner Dashboard, and Admin Panel, powered by a single **NestJS + PostgreSQL + Redis** backend.
2. **Phase 1B / Phase 2 (Weeks 7–12 — Mobile Apps):** Once 100–200 verified spots and real pilot bookings are validated, build the **Flutter** Android & iOS apps against the exact same NestJS REST API.

---

## 2. Recommended Production Tech Stack

| Layer | Technology | Why It Fits the Blueprint |
| :--- | :--- | :--- |
| **Monorepo** | **Turborepo** (`pnpm` workspaces) | Single repo for `apps/api`, `apps/web`, and `packages/shared` (types/validation). |
| **Backend API** | **Node.js + NestJS (TypeScript)** | Modular architecture, RBAC guards, cron jobs, webhook verification, OpenAPI docs. |
| **Web Frontend (Customer, Owner, Admin)** | **Next.js (App Router) + Tailwind CSS + shadcn/ui** | Fast SEO-friendly customer search, responsive mobile-web UX, and rich Admin data tables. |
| **Mobile Apps (Android & iOS)** | **Flutter** (Phase 1B/2) | Single codebase for Android + iOS as recommended in Section 13.1. |
| **Primary Database** | **PostgreSQL 16 + PostGIS + `btree_gist`** | PostGIS for radius/map search; `btree_gist` exclusion constraints to guarantee zero double-booking. |
| **Cache & Locks** | **Redis** | 5–10 minute checkout inventory holds (`SET NX EX`), rate limiting, OTP throttling. |
| **File / Photo Storage** | **Cloudflare R2** | S3-compatible storage for parking bay photos, RWA permission PDFs, and KYC docs ($0 egress). |
| **Maps & Geocoding** | **Google Maps Platform** (or **Mapbox / Leaflet + OSM** for ₹0 dev) | Places Autocomplete, Geocoding, Map display, and turn-by-turn navigation links. |
| **Payments** | **Razorpay** (Only) | UPI, RuPay, Debit/Credit Cards, NetBanking, Refunds, and Owner Payouts (RazorpayX / Route). |
| **OTP / Auth (Dev → Prod)** | **Dev Mock OTP / Email OTP (Resend)** → **Firebase Phone Auth** → **MSG91 (DLT)** | Zero DLT cost during development; seamless upgrade to DLT SMS when scaling. |
| **Monitoring & Errors** | **Sentry** | Real-time API error tracking and webhook failure alerts. |

---

## 3. Payment Architecture: Razorpay-Only

Using **Razorpay** as the sole payment gateway simplifies compliance, INR settlement, UPI, and owner payouts:

1. **Quote & Order:** Calculate `parking_charge + platform_fee + gst` in INR (paise). Create a Razorpay Order (`order_id`) with an `idempotency_key` and acquire a 7-minute Redis inventory hold (`hold:space_id:slot`).
2. **Checkout:** Open Razorpay Standard Checkout (UPI intent/QR, Cards, NetBanking) on Web/Flutter.
3. **Webhook-Verified Confirmation (Critical):**
   - Never rely solely on the client-side success callback.
   - Verify the `X-Razorpay-Signature` header on `payment.captured` / `order.paid` webhooks.
   - Inside a PostgreSQL transaction: mark `Payments.status = 'CAPTURED'`, `Bookings.status = 'CONFIRMED'`, generate the QR/Booking Pass, and release the Redis hold.
   - If the hold expires without payment, a background worker marks the booking `EXPIRED` and frees the slot.
4. **Transaction Fees (Razorpay India):**
   - **Standard Domestic (UPI, Cards, NetBanking):** **2% + 18% GST on fee** (~2.36% effective).
   - **Setup / AMC:** ₹0.

---

## 4. Free-Tier OTP Alternatives (Avoiding ₹5,900 DLT During Dev)

TRAI DLT registration (~₹5,900) is only required when sending commercial bulk A2P SMS via Indian providers like MSG91/Twilio. During development and early beta, use these **₹0 alternatives** behind an `OtpProvider` interface:

| Stage | Solution | Cost | Notes |
| :--- | :--- | :--- | :--- |
| **Local Development** | **Dev Mock OTP** (`NODE_ENV=development`) | **₹0** | Logs a static/random 6-digit OTP to the server console; zero external API calls. |
| **Staging / Early Beta** | **Email OTP (Resend)** or **Google Sign-In** | **₹0** | Resend gives **3,000 free emails/month**; Supabase/Firebase Auth give **50,000 free MAUs**. |
| **Real Phone SMS (No DLT)** | **Firebase Phone Auth** (Blaze Plan) | **₹0** (up to 10 SMS/day) | First **10 SMS/day (~300/mo) are free** + unlimited test phone numbers; no DLT needed on your side (Google manages it). Beyond 10/day: $0.07/SMS in India. |
| **Public Scale (500+ users)** | **MSG91 + DLT Registration** | ~₹5,900 DLT + ₹0.15–0.25/SMS | Switch when scaling so SMS cost drops by ~95% compared to Firebase ($0.07 ≈ ₹6/SMS). |

---

## 5. Expanded Cloud & Services Comparison (Best Free Tiers)

### 5.1 Database (PostgreSQL + PostGIS)
| Provider | Free Tier Limits | Pros & Cons | Verdict |
| :--- | :--- | :--- | :--- |
| **Neon** (Recommended) | 1 GB/project, 100 CU-hrs/mo, 10 branches, 5 GB transfer, scales to zero after 5m idle. | Supports PostGIS + `btree_gist`, **never permanently pauses/deletes**, instant wake-up. | **Best for Dev & Pilot** |
| **Supabase** | 500 MB DB, 1 GB storage, 5 GB bandwidth, 50k MAUs. | Includes Auth & Storage, **but pauses DB after 7 days of inactivity**. | Good if you also use Supabase Auth |
| **Render Postgres** | 1 GB storage. | **Free DB expires and is deleted after 30 days.** | Avoid for anything beyond short tests |

### 5.2 Backend API Hosting (NestJS)
| Provider | Free Tier Limits | Pros & Cons | Verdict |
| :--- | :--- | :--- | :--- |
| **Render (Hobby)** | $0/mo, 512 MB RAM, 5 GB bandwidth. | Easy Git auto-deploy; **spins down after 15m inactivity** (~30s cold start). | **Best ₹0 Dev/Staging** |
| **Railway** | $5/mo free usage credits (1 project, up to 3 services, 0.5 GB RAM/service). | Clean DX, sleeps after 5–10m idle; stops if $5 credit runs out. | **Best for Always-On Pilot ($5/mo)** |
| **AWS / GCP Free Tier** | 12-month `t2.micro`/`e2-micro` VM. | No sleep, full control, but requires manual Docker/SSL/Nginx setup. | Good if comfortable with Linux/DevOps |

### 5.3 Web Frontend Hosting (Next.js)
| Provider | Free Tier Limits | Verdict |
| :--- | :--- | :--- |
| **Vercel (Hobby)** | $0/mo, 100 GB bandwidth, automatic preview deploys. | **Best for Next.js** (zero config) |
| **Cloudflare Pages** | $0/mo, unlimited bandwidth. | Strong alternative if you hit Vercel limits |

### 5.4 Cache / Inventory Locks (Redis)
| Provider | Free Tier Limits | Verdict |
| :--- | :--- | :--- |
| **Upstash Redis** | **500,000 commands/month**, 200 GB bandwidth, serverless HTTP/TCP. | **Best Free Redis** (plenty for dev & early pilot holds) |

### 5.5 Object Storage (Photos & RWA Permission PDFs)
| Provider | Free Tier Limits | Verdict |
| :--- | :--- | :--- |
| **Cloudflare R2** | **10 GB storage/mo**, 1M writes, 10M reads, **$0 egress forever**. | **Best Free Storage** (cheaper than S3 at every scale) |
| **Supabase Storage** | 1 GB storage, 5 GB egress. | Fine if already on Supabase |

### 5.6 Maps & Geocoding
| Provider | Free Tier Limits | Verdict |
| :--- | :--- | :--- |
| **Leaflet + OpenStreetMap (Nominatim/Photon)** | **100% Free** (no billing card needed). | **Best for ₹0 Development** |
| **Mapbox** | 50,000 map loads/mo free. | Great free tier for polished UI |
| **Google Maps Platform** | Free monthly usage tier/credit (requires billing card). | **Best for India address accuracy** at Pilot/Launch |

---

## 6. Best Stack Combinations

### Combination A: ₹0 / $0 "Pure Free-Tier Dev & Beta Stack" (Use This Now)
* **Web (Customer + Owner + Admin):** Vercel Hobby (`$0`)
* **Backend API (NestJS):** Render Free (`$0`) or Railway Free Trial (`$0`)
* **Database (Postgres + PostGIS):** Neon Free (`$0`)
* **Redis (Checkout Holds):** Upstash Redis Free (`$0`)
* **Storage (Photos/Docs):** Cloudflare R2 Free (`$0`)
* **Maps:** Leaflet + OpenStreetMap (`$0`, switchable to Google Maps via config)
* **OTP:** Dev Mock OTP locally + Resend Email OTP / Firebase Phone Auth (`10 free SMS/day`) for beta
* **Payments:** Razorpay Test Mode (`₹0`)
* **Total Monthly Cost:** **₹0 / $0**

### Combination B: "Always-On Pilot Stack" (~₹1,500 – ₹3,000 / month)
When you launch your 100–200 spot pilot to real drivers (so there are zero 30-second cold starts):
* Upgrade **Backend API** to Railway Hobby (`$5/mo`) or Render Starter (`$7/mo`)
* Keep **Vercel ($0)**, **Neon ($0)**, **Upstash ($0)**, **Cloudflare R2 ($0)**
* Enable **Google Maps Platform** (staying mostly within free credit by caching geocodes in Postgres)
* Use **Firebase Phone Auth** (for <10 new users/day) or **MSG91 + DLT** when daily signups grow.

---

## 7. Database Schema & Concurrency Controls (From Blueprint Section 13.2 & 13.3)

Core tables in PostgreSQL:
1. `users`, `owner_profiles`, `customer_profiles`, `vehicles`
2. `properties` (with `geo_point` PostGIS `GEOGRAPHY(Point, 4326)` and `permission_status`)
3. `parking_spaces`, `parking_photos`
4. `availability_windows` (date/time + recurrence rule) & `availability_blocks` (owner personal block-outs)
5. `pricing_rules` (Admin-controlled hourly/duration/location pricing + commission %)
6. `bookings` — **Protected by Exclusion Constraint:**
   ```sql
   ALTER TABLE bookings
   ADD CONSTRAINT no_overlapping_confirmed_bookings
   EXCLUDE USING gist (
     space_id WITH =,
     tstzrange(start_at, end_at, '[)') WITH &&
   )
   WHERE (status IN ('CONFIRMED', 'HOLD'));
   ```
7. `payments` (tracks `provider: 'RAZORPAY'`, `provider_reference`, `idempotency_key`, `refund_reference`)
8. `payouts`, `reviews`, `support_tickets`, `audit_logs`

---

## 8. Phased Development Roadmap

- **Week 1–2:** Monorepo setup, Docker (Postgres+PostGIS, Redis), database schema + migrations, OTP Auth (with Dev Mock + Firebase/Resend adapter) + RBAC (`CUSTOMER`, `OWNER`, `ADMIN`).
- **Week 3–4:** Owner onboarding, Add Parking Space (photos to R2, map pin, dimensions, RWA permission doc upload), Owner Availability Calendar & Block-outs.
- **Week 5:** Admin Web Panel (Listing Review Queue, Approve/Reject, Admin Pricing & Commission rules, Audit Logs).
- **Week 6–7:** Customer Search (PostGIS radius + date/time/vehicle filter), Price Quote, Redis Hold + Razorpay Checkout + Webhook Confirmation.
- **Week 8:** Digital Booking Pass / QR code, Booking History, Notifications, Admin Reconciliation & Concurrency Tests.
- **Week 9–16 (Phase 2):** **Flutter** Android & iOS apps, RazorpayX automated payouts, Guard QR scanner, Reviews & Disputes.
