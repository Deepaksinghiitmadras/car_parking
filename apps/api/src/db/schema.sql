-- Extensions for geospatial search and overlap-proof booking constraints
CREATE EXTENSION IF NOT EXISTS postgis;
CREATE EXTENSION IF NOT EXISTS btree_gist;
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. Users & Profiles
CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  role VARCHAR(20) NOT NULL DEFAULT 'CUSTOMER', -- CUSTOMER | OWNER | ADMIN | GUARD
  name VARCHAR(120) NOT NULL,
  mobile VARCHAR(20) UNIQUE NOT NULL,
  email VARCHAR(160),
  password_hash TEXT,
  verification_status VARCHAR(20) NOT NULL DEFAULT 'VERIFIED',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE users ADD COLUMN IF NOT EXISTS password_hash TEXT;
ALTER TABLE users ADD COLUMN IF NOT EXISTS profile_photo_url TEXT;
ALTER TABLE users ADD COLUMN IF NOT EXISTS referral_code VARCHAR(24);
ALTER TABLE users ADD COLUMN IF NOT EXISTS referred_by VARCHAR(24);
ALTER TABLE users ADD COLUMN IF NOT EXISTS coins INTEGER NOT NULL DEFAULT 50;

ALTER TABLE owner_profiles ADD COLUMN IF NOT EXISTS aadhaar_name VARCHAR(160);
ALTER TABLE owner_profiles ADD COLUMN IF NOT EXISTS doc_type VARCHAR(40);
ALTER TABLE owner_profiles ADD COLUMN IF NOT EXISTS doc_url TEXT;

ALTER TABLE properties ADD COLUMN IF NOT EXISTS state VARCHAR(80) DEFAULT 'Uttar Pradesh';

ALTER TABLE parking_spaces ADD COLUMN IF NOT EXISTS flat_number VARCHAR(40);
ALTER TABLE parking_spaces ADD COLUMN IF NOT EXISTS owner_contact VARCHAR(20);
ALTER TABLE parking_spaces ADD COLUMN IF NOT EXISTS guard_name VARCHAR(120);
ALTER TABLE parking_spaces ADD COLUMN IF NOT EXISTS guard_contact VARCHAR(20);
ALTER TABLE parking_spaces ADD COLUMN IF NOT EXISTS ev_charging_cost_inr INTEGER NOT NULL DEFAULT 0;
ALTER TABLE parking_spaces ADD COLUMN IF NOT EXISTS car_cleaning_cost_inr INTEGER NOT NULL DEFAULT 0;
ALTER TABLE parking_spaces ADD COLUMN IF NOT EXISTS weekday_schedule JSONB DEFAULT '{}'::jsonb;
ALTER TABLE parking_spaces ADD COLUMN IF NOT EXISTS supports_monthly BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE parking_spaces ADD COLUMN IF NOT EXISTS monthly_rate_inr INTEGER;
ALTER TABLE parking_spaces ADD COLUMN IF NOT EXISTS estimated_rate_inr INTEGER;
ALTER TABLE parking_spaces ADD COLUMN IF NOT EXISTS proposed_rate_inr INTEGER;
ALTER TABLE parking_spaces ADD COLUMN IF NOT EXISTS admin_remarks TEXT;
ALTER TABLE parking_spaces ALTER COLUMN commission_percent SET DEFAULT 10;

ALTER TABLE bookings ADD COLUMN IF NOT EXISTS verification_code VARCHAR(12);
ALTER TABLE bookings ADD COLUMN IF NOT EXISTS include_ev_charging BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE bookings ADD COLUMN IF NOT EXISTS include_car_cleaning BOOLEAN NOT NULL DEFAULT FALSE;

ALTER TABLE payouts ADD COLUMN IF NOT EXISTS space_id UUID REFERENCES parking_spaces(id) ON DELETE SET NULL;

ALTER TABLE promo_codes ADD COLUMN IF NOT EXISTS max_uses INTEGER;
ALTER TABLE promo_codes ADD COLUMN IF NOT EXISTS used_count INTEGER NOT NULL DEFAULT 0;
ALTER TABLE promo_codes ADD COLUMN IF NOT EXISTS owner_id UUID REFERENCES users(id) ON DELETE CASCADE;

CREATE TABLE IF NOT EXISTS support_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  ticket_id UUID NOT NULL REFERENCES support_tickets(id) ON DELETE CASCADE,
  sender_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  sender_role VARCHAR(20) NOT NULL,
  message TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS site_settings (
  key VARCHAR(64) PRIMARY KEY,
  value TEXT NOT NULL DEFAULT '',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO site_settings (key, value)
VALUES ('offer_banner', '🎉 Flat 20% OFF your first booking! Use code FIRST50 at checkout.')
ON CONFLICT (key) DO NOTHING;

CREATE TABLE IF NOT EXISTS owner_profiles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID UNIQUE NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  address TEXT,
  identity_status VARCHAR(20) NOT NULL DEFAULT 'PENDING',
  payout_profile_reference VARCHAR(120),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS vehicles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  registration_number VARCHAR(30) NOT NULL,
  make VARCHAR(60),
  model VARCHAR(60),
  vehicle_type VARCHAR(20) NOT NULL, -- HATCHBACK | SEDAN | SUV | TWO_WHEELER
  colour VARCHAR(30),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Properties & Parking Spaces
CREATE TABLE IF NOT EXISTS properties (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  society_name VARCHAR(160) NOT NULL,
  address TEXT NOT NULL,
  locality VARCHAR(120) NOT NULL,
  city VARCHAR(80) NOT NULL,
  pin_code VARCHAR(12) NOT NULL,
  lat DOUBLE PRECISION NOT NULL,
  lng DOUBLE PRECISION NOT NULL,
  geo_point GEOGRAPHY(Point, 4326) NOT NULL,
  permission_status VARCHAR(30) NOT NULL DEFAULT 'PENDING', -- PENDING | VERIFIED | REJECTED
  permission_doc_url TEXT,
  visitor_rules TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_properties_geo ON properties USING GIST (geo_point);

CREATE TABLE IF NOT EXISTS parking_spaces (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  listing_code VARCHAR(32) UNIQUE NOT NULL,
  property_id UUID NOT NULL REFERENCES properties(id) ON DELETE CASCADE,
  owner_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title VARCHAR(160) NOT NULL,
  slot_reference VARCHAR(40) NOT NULL, -- e.g. B2-047
  floor_label VARCHAR(40),
  parking_type VARCHAR(20) NOT NULL, -- COVERED | OPEN | BASEMENT | STILT
  supported_vehicles TEXT[] NOT NULL DEFAULT ARRAY['HATCHBACK','SEDAN'],
  dimensions VARCHAR(80),
  facilities TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  access_instructions TEXT,
  hourly_rate_inr INTEGER NOT NULL DEFAULT 30,
  commission_percent INTEGER NOT NULL DEFAULT 20,
  status VARCHAR(24) NOT NULL DEFAULT 'DRAFT', -- DRAFT | SUBMITTED | UNDER_REVIEW | CHANGES_REQUIRED | APPROVED | PAUSED | REJECTED | SUSPENDED
  timezone VARCHAR(64) NOT NULL DEFAULT 'Asia/Kolkata',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS parking_photos (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  space_id UUID NOT NULL REFERENCES parking_spaces(id) ON DELETE CASCADE,
  storage_url TEXT NOT NULL,
  photo_type VARCHAR(30) NOT NULL DEFAULT 'BAY', -- BAY | ENTRY | EXIT | SURROUNDINGS
  is_primary BOOLEAN NOT NULL DEFAULT FALSE,
  approval_status VARCHAR(20) NOT NULL DEFAULT 'APPROVED',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. Availability Windows & Personal Block-outs
CREATE TABLE IF NOT EXISTS availability_windows (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  space_id UUID NOT NULL REFERENCES parking_spaces(id) ON DELETE CASCADE,
  start_at TIMESTAMPTZ NOT NULL,
  end_at TIMESTAMPTZ NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'ACTIVE',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (end_at > start_at)
);

CREATE TABLE IF NOT EXISTS availability_blocks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  space_id UUID NOT NULL REFERENCES parking_spaces(id) ON DELETE CASCADE,
  start_at TIMESTAMPTZ NOT NULL,
  end_at TIMESTAMPTZ NOT NULL,
  reason VARCHAR(160),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (end_at > start_at)
);

-- 4. Admin Pricing Rules
CREATE TABLE IF NOT EXISTS pricing_rules (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  scope_type VARCHAR(20) NOT NULL DEFAULT 'GLOBAL', -- GLOBAL | LOCALITY | SPACE
  scope_value VARCHAR(120),
  duration_hours INTEGER NOT NULL,
  price_inr INTEGER NOT NULL,
  commission_percent INTEGER NOT NULL DEFAULT 20,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 5. Bookings (Protected against double-booking at DB level!)
CREATE TABLE IF NOT EXISTS bookings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_code VARCHAR(32) UNIQUE NOT NULL,
  customer_id UUID NOT NULL REFERENCES users(id),
  space_id UUID NOT NULL REFERENCES parking_spaces(id),
  vehicle_registration VARCHAR(30) NOT NULL,
  vehicle_type VARCHAR(20) NOT NULL,
  start_at TIMESTAMPTZ NOT NULL,
  end_at TIMESTAMPTZ NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'HOLD', -- HOLD | CONFIRMED | CHECKED_IN | COMPLETED | CANCELLED | EXPIRED
  parking_charge_inr INTEGER NOT NULL,
  platform_fee_inr INTEGER NOT NULL,
  gst_inr INTEGER NOT NULL,
  total_inr INTEGER NOT NULL,
  owner_share_inr INTEGER NOT NULL,
  qr_token VARCHAR(120),
  idempotency_key TEXT UNIQUE NOT NULL,
  hold_expires_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (end_at > start_at)
);

ALTER TABLE bookings ALTER COLUMN idempotency_key TYPE TEXT;

-- PostgreSQL Exclusion Constraint: physically prevents overlapping HOLD or CONFIRMED bookings for the same space
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'no_overlapping_active_bookings'
  ) THEN
    ALTER TABLE bookings
    ADD CONSTRAINT no_overlapping_active_bookings
    EXCLUDE USING gist (
      space_id WITH =,
      tstzrange(start_at, end_at, '[)') WITH &&
    )
    WHERE (status IN ('HOLD', 'CONFIRMED', 'CHECKED_IN'));
  END IF;
END $$;

-- 6. Payments & Audit Logs
CREATE TABLE IF NOT EXISTS payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id UUID NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
  provider VARCHAR(20) NOT NULL DEFAULT 'RAZORPAY',
  razorpay_order_id VARCHAR(120),
  razorpay_payment_id VARCHAR(120),
  amount_inr INTEGER NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'PENDING', -- PENDING | CAPTURED | FAILED | REFUNDED
  refund_reference VARCHAR(120),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS payouts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  batch_reference VARCHAR(80) NOT NULL,
  gross_inr INTEGER NOT NULL,
  fees_inr INTEGER NOT NULL,
  net_inr INTEGER NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'PENDING', -- PENDING | PAID | FAILED
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS reviews (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id UUID UNIQUE NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
  space_id UUID NOT NULL REFERENCES parking_spaces(id) ON DELETE CASCADE,
  customer_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
  comment TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS support_tickets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  booking_id UUID REFERENCES bookings(id) ON DELETE SET NULL,
  category VARCHAR(40) NOT NULL, -- ACCESS_FAILURE | REFUND | DAMAGE | DISPUTE | OTHER
  description TEXT NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'OPEN', -- OPEN | IN_PROGRESS | RESOLVED
  resolution TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS promo_codes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code VARCHAR(32) UNIQUE NOT NULL,
  discount_percent INTEGER NOT NULL CHECK (discount_percent BETWEEN 1 AND 100),
  max_discount_inr INTEGER NOT NULL DEFAULT 100,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  expires_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title VARCHAR(160) NOT NULL,
  body TEXT NOT NULL,
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id UUID REFERENCES users(id),
  action VARCHAR(80) NOT NULL,
  entity_type VARCHAR(40) NOT NULL,
  entity_id VARCHAR(80) NOT NULL,
  metadata JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Seed pilot data (Noida Sector 62 & Sector 18 from Blueprint Appendix B) if empty
INSERT INTO users (id, role, name, mobile, email)
VALUES
  ('11111111-1111-1111-1111-111111111111', 'ADMIN', 'Parking Spot Ops', '+919999900001', 'ops@parkingspot.in'),
  ('22222222-2222-2222-2222-222222222222', 'OWNER', 'Rajesh Sharma', '+919999900002', 'rajesh@example.com'),
  ('33333333-3333-3333-3333-333333333333', 'CUSTOMER', 'Ananya Verma', '+919999900003', 'ananya@example.com'),
  ('44444444-4444-4444-4444-444444444444', 'GUARD', 'Main Gate Security', '+919999900004', 'guard@example.com')
ON CONFLICT (mobile) DO NOTHING;

INSERT INTO properties (id, society_name, address, locality, city, pin_code, lat, lng, geo_point, permission_status, visitor_rules)
VALUES
  (
    'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa1',
    'Example Residency',
    'Plot B-12, Sector 62, Noida',
    'Sector 62',
    'Noida',
    '201309',
    28.6279,
    77.3649,
    ST_SetSRID(ST_MakePoint(77.3649, 28.6279), 4326)::geography,
    'VERIFIED',
    'Show QR pass at Main Gate #1. Speed limit 10 km/h inside basement.'
  ),
  (
    'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa2',
    'Metro View Towers',
    'Block C, Sector 18, Noida',
    'Sector 18',
    'Noida',
    '201301',
    28.5708,
    77.3260,
    ST_SetSRID(ST_MakePoint(77.3260, 28.5708), 4326)::geography,
    'VERIFIED',
    'Security guard verifies vehicle plate number at entry barrier.'
  )
ON CONFLICT DO NOTHING;

INSERT INTO parking_spaces (id, listing_code, property_id, owner_id, title, slot_reference, floor_label, parking_type, supported_vehicles, dimensions, facilities, access_instructions, hourly_rate_inr, commission_percent, status)
VALUES
  (
    'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbb1',
    'PS-NOI-000124',
    'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa1',
    '22222222-2222-2222-2222-222222222222',
    'Covered Basement Bay B2-047 (Near Lift)',
    'B2-047',
    'Basement 2',
    'BASEMENT',
    ARRAY['BIKE','ACTIVA','ELECTRIC_ACTIVA','HATCHBACK','SEDAN','SUV'],
    '16ft x 8ft (Max height 6.8ft)',
    ARRAY['CCTV','COVERED','LIFT_PROXIMITY','SECURITY_DESK','EV_CHARGING','CAR_CLEANING'],
    'Enter via Gate 1 ramp, turn left to B2 pillar 14. Bay B2-047 is marked in yellow.',
    25,
    10,
    'APPROVED'
  ),
  (
    'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbb2',
    'PS-NOI-000125',
    'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa2',
    '22222222-2222-2222-2222-222222222222',
    'Shaded Stilt Parking S1-12 (Sector 18 Market)',
    'S1-12',
    'Stilt',
    'STILT',
    ARRAY['BIKE','ACTIVA','HATCHBACK','SEDAN'],
    '14ft x 7.5ft',
    ARRAY['CCTV','LIGHTING','SECURITY_DESK'],
    '2 min walk to Sector 18 Metro Gate 2. Share 6-digit code at entry.',
    35,
    10,
    'APPROVED'
  )
ON CONFLICT (listing_code) DO NOTHING;

-- Seed generous 30-day availability windows for pilot testing
INSERT INTO availability_windows (id, space_id, start_at, end_at, status)
VALUES
  ('cccccccc-cccc-cccc-cccc-ccccccccccc1', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbb1', NOW() - INTERVAL '1 day', NOW() + INTERVAL '30 days', 'ACTIVE'),
  ('cccccccc-cccc-cccc-cccc-ccccccccccc2', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbb2', NOW() - INTERVAL '1 day', NOW() + INTERVAL '30 days', 'ACTIVE')
ON CONFLICT DO NOTHING;

INSERT INTO promo_codes (code, discount_percent, max_discount_inr, is_active)
VALUES ('FIRST50', 20, 50, TRUE)
ON CONFLICT (code) DO NOTHING;

ALTER TABLE bookings ADD COLUMN IF NOT EXISTS checked_in_at TIMESTAMPTZ;
ALTER TABLE bookings ADD COLUMN IF NOT EXISTS checked_out_at TIMESTAMPTZ;
ALTER TABLE bookings ADD COLUMN IF NOT EXISTS coins_used INTEGER NOT NULL DEFAULT 0;
ALTER TABLE users ADD COLUMN IF NOT EXISTS referral_rewarded BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE reviews ALTER COLUMN booking_id DROP NOT NULL;

CREATE TABLE IF NOT EXISTS payout_requests (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  owner_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  amount_inr INTEGER NOT NULL CHECK (amount_inr > 0),
  status VARCHAR(20) NOT NULL DEFAULT 'PENDING',
  note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  processed_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS wallet_transactions (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  type VARCHAR(10) NOT NULL CHECK (type IN ('CREDIT', 'DEBIT')),
  amount_coins INTEGER NOT NULL CHECK (amount_coins > 0),
  description TEXT NOT NULL,
  reference_id VARCHAR(100),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS car_cleaning_pricing (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  city VARCHAR(100) NOT NULL,
  locality VARCHAR(150) NOT NULL DEFAULT '',
  price_inr INTEGER NOT NULL CHECK (price_inr > 0),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (city, locality)
);

INSERT INTO car_cleaning_pricing (city, locality, price_inr)
VALUES ('DEFAULT', '', 150)
ON CONFLICT (city, locality) DO NOTHING;
