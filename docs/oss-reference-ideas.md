# Open-Source Reference Repositories & Ideas to Adopt

This document tracks relevant open-source GitHub repositories for **Parking Spot** (as defined in `Parking_Spot_Startup_Blueprint_English.pdf`), along with specific architectural patterns and product ideas we can borrow while building our own production codebase.

---

## 1. Domain-Specific Parking Marketplace Repositories

### 1.1 `Deonkar/parkease`
- **Link:** https://github.com/Deonkar/parkease
- **Stack:** TypeScript monorepo, PostgreSQL + PostGIS, React Native (Android)
- **What it does:** Multi-role peer-to-peer parking marketplace supporting drivers, space owners, valets, car washers, and admins.
- **Ideas & Patterns to Borrow:**
  - **PostgreSQL + PostGIS geospatial queries** for fast radius-based parking search (`ST_DWithin`, `ST_Distance`) around a destination pin.
  - **Concurrency / double-booking controls** at the database level.
  - **Gate QR code generation & validation** flow for society/property security guards.
  - **Multi-role separation** (Owner vs. Driver vs. Admin) and real-time map pricing pins.
  - *Future Phase 3 idea:* Add-on services (e.g., EV charging, car wash, valet) modeled as optional listing/booking add-ons.

### 1.2 `Theparker/Theparker`
- **Link:** https://github.com/Theparker/Theparker
- **Stack:** Java (Android) + iOS companion, Firebase Realtime Database & Storage
- **What it does:** Peer-to-peer shared parking mobile app with map pins, spot photo uploads, and directions.
- **Ideas & Patterns to Borrow:**
  - **Step-by-step listing wizard UX** for owners (photos → pin on map → access notes).
  - **One-tap navigation handoff** to Google Maps / Apple Maps once a booking is confirmed.

### 1.3 `MichaelBalas/Parq`
- **Link:** https://github.com/MichaelBalas/Parq
- **Stack:** PHP + MySQL
- **What it does:** Web-based P2P parking reservation service where a single user account can toggle between Driver mode and Owner mode.
- **Ideas & Patterns to Borrow:**
  - **Unified account with role switching** (a resident who lists their spot can also book spots elsewhere using the same mobile number/profile, while keeping Owner and Customer dashboards cleanly separated).

### 1.4 `soham7kulkarni/Smart-Parking-System`
- **Link:** https://github.com/soham7kulkarni/Smart-Parking-System
- **Stack:** React, Node.js, Express, MySQL, Google Maps, Stripe
- **What it does:** Web app for checking slot availability across levels/floors and booking with online payment.
- **Ideas & Patterns to Borrow:**
  - **Multi-level / basement slot representation** (helpful for Indian apartment complexes with `B1`, `B2`, `Stilt`, `Open` slots).

### 1.5 `Pvnn/vehicle-parking-app`
- **Link:** https://github.com/Pvnn/vehicle-parking-app
- **Stack:** React (Vite), Flask (Python), Redis + Celery
- **What it does:** Real-time parking slot reservation and occupancy management using Redis/Celery background workers.
- **Ideas & Patterns to Borrow:**
  - **Background job queues** for auto-releasing expired checkout holds, sending pre-arrival reminders, and auto-marking bookings as completed after the exit window.

---

## 2. Production Architecture & Booking Engine Starters

### 2.1 `nestjs/example-booking-system` (Critical Reference)
- **Link:** https://github.com/nestjs/example-booking-system
- **Stack:** NestJS, PostgreSQL, Drizzle ORM
- **What it does:** Official NestJS booking engine reference handling resources, opening hours, time zones, and overlap prevention.
- **Ideas & Patterns to Borrow:**
  - **PostgreSQL Exclusion Constraints (`EXCLUDE USING gist`)** with `btree_gist` on `(space_id WITH =, tstzrange(start_at, end_at) WITH &&)` so the database physically rejects overlapping confirmed bookings—even under race conditions.
  - **Timezone-safe availability windows** stored in UTC and rendered in the property's local timezone (e.g., `Asia/Kolkata`).

### 2.2 `oNo500/nestjs-boilerplate` (Recommended Monorepo Pattern)
- **Link:** https://github.com/oNo500/nestjs-boilerplate
- **Stack:** NestJS, Next.js App Router, Drizzle ORM, PostgreSQL, Turborepo, shadcn/ui
- **What it does:** Production-ready TypeScript monorepo with RBAC, OpenAPI type-syncing to React, and structured logging.
- **Ideas & Patterns to Borrow:**
  - **Turborepo monorepo layout** sharing TypeScript DTOs/validation schemas between Backend API and Web Frontend.
  - **OpenAPI-generated frontend API client** so frontend and backend stay strictly type-safe.
  - **Role-Based Access Control (RBAC)** guards for `CUSTOMER`, `OWNER`, `ADMIN`, and `GUARD`.

### 2.3 `Nbruchi/marketplace` & `ikramkharbouch/Next.js-NestJS-E-commerce-Starter`
- **Links:**
  - https://github.com/Nbruchi/marketplace
  - https://github.com/ikramkharbouch/Next.js-NestJS-E-commerce-Starter
- **Stack:** Next.js, NestJS, PostgreSQL, Tailwind CSS, Docker, GitHub Actions
- **Ideas & Patterns to Borrow:**
  - **Docker Compose + CI/CD pipeline templates** for automated testing, linting, and deployments.
  - **Multi-vendor payout & commission ledger structure** (gross amount, platform fee, GST, net owner payable).

---

## 3. Summary: What We Build vs. What We Borrow

| Component | Decision | Source / Inspiration |
| :--- | :--- | :--- |
| **Core Monorepo & API** | Build fresh (cleanly structured) | `oNo500/nestjs-boilerplate` |
| **Double-Booking Prevention** | Build with Postgres Exclusion Constraints + Redis TTL holds | `nestjs/example-booking-system` |
| **Geo-Search & QR Gate Pass** | Build with PostGIS + signed QR tokens | `Deonkar/parkease` |
| **Payments (India + Global)** | Build unified `PaymentProvider` interface | Custom (**Razorpay** primary INR/UPI + **PayPal** international) |
| **RWA / Admin Approval & Pricing** | Build custom (blueprint differentiator) | `Parking_Spot_Startup_Blueprint_English.pdf` |
