# Parking Spot

A production-ready, two-sided marketplace for renting and booking private residential & society parking spaces by the hour.

## Architecture
- **`apps/api`** — NestJS REST API (TypeScript), PostgreSQL + PostGIS + `btree_gist` exclusion constraints (overlap-proof bookings), Redis TTL checkout holds, Razorpay orders/webhooks/refunds, and RBAC (`CUSTOMER`, `OWNER`, `ADMIN`, `GUARD`).
- **`apps/web`** — Next.js App Router + Tailwind CSS + Leaflet/OpenStreetMap + `qrcode.react` (Customer Search & Checkout, My Bookings & Saved Vehicles, Owner Portal, Admin Operations Panel, and Guard Gate Check-In).
- **`packages/shared`** — Shared TypeScript types and enums.

## Quick Local Start
```bash
cp .env.example .env
docker compose up -d
pnpm install
pnpm dev
```
- Web App: `http://localhost:3000`
- API: `http://localhost:4000/api`
- Tests: `pnpm --filter @parkingspot/api test`

## Docs
- [Startup Build Plan & Free-Tier Stack](docs/startup-build-plan.md)
- [Open-Source Reference Ideas](docs/oss-reference-ideas.md)
