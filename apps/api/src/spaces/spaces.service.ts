import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { S3Client, PutObjectCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { DatabaseService } from '../db/database.service';
import { RedisService } from '../redis/redis.service';
import { ParkingType, VehicleType } from '@parkingspot/shared';

export interface SearchSpacesQuery {
  q?: string;
  lat?: number;
  lng?: number;
  radiusKm?: number;
  startAt?: string;
  endAt?: string;
  vehicleType?: VehicleType;
  parkingType?: ParkingType;
  evCharging?: boolean;
  carCleaning?: boolean;
}

export interface CreateSpaceDto {
  societyName: string;
  address: string;
  locality: string;
  city: string;
  state?: string;
  pinCode: string;
  lat: number;
  lng: number;
  visitorRules?: string;
  title: string;
  slotReference: string;
  flatNumber?: string;
  floorLabel?: string;
  parkingType: ParkingType;
  supportedVehicles: VehicleType[];
  dimensions?: string;
  facilities?: string[];
  ownerContact?: string;
  guardName?: string;
  guardContact?: string;
  evChargingCostInr?: number;
  carCleaningCostInr?: number;
  weekdaySchedule?: Record<string, unknown>;
  supportsMonthly?: boolean;
  monthlyRateInr?: number;
  estimatedRateInr?: number;
  accessInstructions?: string;
  permissionDocUrl?: string;
  primaryPhotoUrl?: string;
  photos?: {
    storageUrl: string;
    photoType: 'BAY' | 'ENTRY' | 'EXIT' | 'SURROUNDINGS';
    isPrimary?: boolean;
  }[];
  availableFrom?: string;
  availableUntil?: string;
  submitForReview?: boolean;
  listingOtp?: string;
}

@Injectable()
export class SpacesService {
  constructor(
    private readonly db: DatabaseService,
    private readonly redis: RedisService,
  ) {}

  async searchSpaces(query: SearchSpacesQuery): Promise<Record<string, unknown>[]> {
    const params: unknown[] = [];
    const conditions: string[] = [
      `ps.status = 'APPROVED'`,
      `p.permission_status = 'VERIFIED'`,
    ];

    let distanceSelect = `0::double precision AS distance_meters`;

    if (
      typeof query.lat === 'number' &&
      !Number.isNaN(query.lat) &&
      typeof query.lng === 'number' &&
      !Number.isNaN(query.lng)
    ) {
      const radiusMeters = (query.radiusKm || 10) * 1000;
      params.push(query.lng, query.lat, radiusMeters);
      const lngIdx = params.length - 2;
      const latIdx = params.length - 1;
      const radIdx = params.length;
      distanceSelect = `ST_Distance(p.geo_point, ST_SetSRID(ST_MakePoint($${lngIdx}, $${latIdx}), 4326)::geography) AS distance_meters`;
      conditions.push(
        `ST_DWithin(p.geo_point, ST_SetSRID(ST_MakePoint($${lngIdx}, $${latIdx}), 4326)::geography, $${radIdx})`,
      );
    }

    if (query.q && query.q.trim()) {
      params.push(`%${query.q.trim()}%`);
      const qIdx = params.length;
      conditions.push(
        `(p.locality ILIKE $${qIdx} OR p.city ILIKE $${qIdx} OR p.society_name ILIKE $${qIdx} OR ps.title ILIKE $${qIdx})`,
      );
    }

    if (query.vehicleType && query.vehicleType !== 'ALL' && query.vehicleType !== 'OTHER') {
      if (query.vehicleType === 'TWO_WHEELER') {
        conditions.push(
          `ps.supported_vehicles && ARRAY['TWO_WHEELER','BIKE','ACTIVA','ELECTRIC_ACTIVA','ALL']::text[]`,
        );
      } else if (query.vehicleType === 'FOUR_WHEELER_SMALL') {
        conditions.push(
          `ps.supported_vehicles && ARRAY['FOUR_WHEELER_SMALL','FOUR_WHEELER','HATCHBACK','ALL']::text[]`,
        );
      } else if (query.vehicleType === 'FOUR_WHEELER_MEDIUM') {
        conditions.push(
          `ps.supported_vehicles && ARRAY['FOUR_WHEELER_MEDIUM','FOUR_WHEELER','SEDAN','ALL']::text[]`,
        );
      } else if (query.vehicleType === 'FOUR_WHEELER_BIG') {
        conditions.push(
          `ps.supported_vehicles && ARRAY['FOUR_WHEELER_BIG','FOUR_WHEELER','SUV','ALL']::text[]`,
        );
      } else if (query.vehicleType === 'COMMERCIAL_AUTO_TRUCK') {
        conditions.push(
          `ps.supported_vehicles && ARRAY['COMMERCIAL_AUTO_TRUCK','ALL']::text[]`,
        );
      } else if (query.vehicleType === 'FOUR_WHEELER') {
        conditions.push(
          `ps.supported_vehicles && ARRAY['FOUR_WHEELER','FOUR_WHEELER_SMALL','FOUR_WHEELER_MEDIUM','FOUR_WHEELER_BIG','HATCHBACK','SEDAN','SUV','ALL']::text[]`,
        );
      } else {
        params.push(query.vehicleType);
        conditions.push(
          `($${params.length} = ANY(ps.supported_vehicles) OR 'ALL' = ANY(ps.supported_vehicles))`,
        );
      }
    }

    if (query.parkingType) {
      params.push(query.parkingType);
      conditions.push(`ps.parking_type = $${params.length}`);
    }

    if (query.evCharging) {
      conditions.push(`'EV_CHARGING' = ANY(ps.facilities)`);
    }

    if (query.carCleaning) {
      conditions.push(`'CAR_CLEANING' = ANY(ps.facilities)`);
    }

    if (query.startAt && query.endAt) {
      const start = new Date(query.startAt);
      const end = new Date(query.endAt);
      if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end <= start) {
        throw new BadRequestException('Invalid startAt / endAt time window');
      }
      params.push(start.toISOString(), end.toISOString());
      const sIdx = params.length - 1;
      const eIdx = params.length;

      conditions.push(`
        EXISTS (
          SELECT 1 FROM availability_windows aw
          WHERE aw.space_id = ps.id
            AND aw.status = 'ACTIVE'
            AND aw.start_at <= $${sIdx}::timestamptz
            AND aw.end_at >= $${eIdx}::timestamptz
        )
      `);

      conditions.push(`
        NOT EXISTS (
          SELECT 1 FROM availability_blocks ab
          WHERE ab.space_id = ps.id
            AND tstzrange(ab.start_at, ab.end_at, '[)') && tstzrange($${sIdx}::timestamptz, $${eIdx}::timestamptz, '[)')
        )
      `);

      conditions.push(`
        NOT EXISTS (
          SELECT 1 FROM bookings b
          WHERE b.space_id = ps.id
            AND (
              b.status IN ('CONFIRMED', 'CHECKED_IN')
              OR (b.status = 'HOLD' AND (b.hold_expires_at IS NULL OR b.hold_expires_at > NOW()))
            )
            AND tstzrange(b.start_at, b.end_at, '[)') && tstzrange($${sIdx}::timestamptz, $${eIdx}::timestamptz, '[)')
        )
      `);
    }

    const sql = `
      SELECT
        ps.id,
        ps.listing_code,
        ps.title,
        ps.slot_reference,
        ps.floor_label,
        ps.parking_type,
        ps.supported_vehicles,
        ps.dimensions,
        ps.facilities,
        ps.hourly_rate_inr,
        ps.commission_percent,
        ps.ev_charging_cost_inr,
        ps.car_cleaning_cost_inr,
        ps.supports_monthly,
        ps.monthly_rate_inr,
        ps.status,
        p.society_name,
        p.address,
        p.locality,
        p.city,
        p.pin_code,
        p.lat,
        p.lng,
        p.visitor_rules,
        (
          SELECT storage_url FROM parking_photos ph
          WHERE ph.space_id = ps.id
          ORDER BY ph.is_primary DESC, ph.created_at ASC
          LIMIT 1
        ) AS primary_photo_url,
        (
          SELECT ROUND(AVG(r.rating), 1)::double precision FROM reviews r WHERE r.space_id = ps.id
        ) AS avg_rating,
        (
          SELECT COUNT(*)::integer FROM reviews r WHERE r.space_id = ps.id
        ) AS review_count,
        ${distanceSelect}
      FROM parking_spaces ps
      JOIN properties p ON p.id = ps.property_id
      WHERE ${conditions.join(' AND ')}
      ORDER BY distance_meters ASC, ps.hourly_rate_inr ASC
      LIMIT 50
    `;

    const res = await this.db.query(sql, params);
    if (
      res.rows.length === 0 &&
      query.q &&
      query.q.trim() &&
      query.lat === undefined &&
      query.lng === undefined
    ) {
      const geo = await this.geocodePlace(query.q.trim());
      if (geo) {
        return this.searchSpaces({
          ...query,
          q: undefined,
          lat: geo.lat,
          lng: geo.lng,
          radiusKm: query.radiusKm || 15,
        });
      }
    }
    return res.rows;
  }

  private async geocodePlace(place: string): Promise<{ lat: number; lng: number } | null> {
    try {
      const url = `https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=in&q=${encodeURIComponent(place)}`;
      const res = await fetch(url, {
        headers: { 'User-Agent': 'ParkingSpotApp/1.0 (https://cityparking.vercel.app)' },
      });
      if (!res.ok) return null;
      const items = (await res.json()) as { lat: string; lon: string }[];
      if (items.length === 0) return null;
      return { lat: Number(items[0].lat), lng: Number(items[0].lon) };
    } catch {
      return null;
    }
  }

  async getSpaceById(id: string, userId?: string) {
    const res = await this.db.query(
      `
      SELECT
        ps.*,
        p.society_name,
        p.address,
        p.locality,
        p.city,
        p.pin_code,
        p.lat,
        p.lng,
        p.permission_status,
        p.visitor_rules
      FROM parking_spaces ps
      JOIN properties p ON p.id = ps.property_id
      WHERE ps.id = $1
      `,
      [id],
    );
    if (res.rows.length === 0) {
      throw new NotFoundException('Parking space not found');
    }

    const windows = await this.db.query(
      `SELECT id, start_at, end_at, status FROM availability_windows WHERE space_id = $1 AND end_at > NOW() ORDER BY start_at ASC`,
      [id],
    );
    const blocks = await this.db.query(
      `SELECT id, start_at, end_at, reason FROM availability_blocks WHERE space_id = $1 AND end_at > NOW() ORDER BY start_at ASC`,
      [id],
    );
    const photos = await this.db.query(
      `SELECT id, storage_url, photo_type, is_primary FROM parking_photos WHERE space_id = $1 ORDER BY is_primary DESC, created_at ASC`,
      [id],
    );
    const reviews = await this.db.query(
      `SELECT r.id, r.rating, r.comment, r.created_at, u.name AS customer_name
       FROM reviews r
       JOIN users u ON u.id = r.customer_id
       WHERE r.space_id = $1
       ORDER BY r.created_at DESC
       LIMIT 30`,
      [id],
    );

    let canReview = false;
    if (userId) {
      const done = await this.db.query(
        `SELECT 1 FROM bookings WHERE space_id = $1 AND customer_id = $2 AND status = 'COMPLETED' LIMIT 1`,
        [id, userId],
      );
      canReview = done.rows.length > 0;
    }

    return {
      ...res.rows[0],
      availabilityWindows: windows.rows,
      availabilityBlocks: blocks.rows,
      photos: photos.rows,
      reviews: reviews.rows,
      canReview,
    };
  }

  async addSpaceReview(userId: string, spaceId: string, rating: number, comment: string) {
    if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
      throw new BadRequestException('Rating must be between 1 and 5');
    }
    const completed = await this.db.query(
      `SELECT id FROM bookings WHERE space_id = $1 AND customer_id = $2 AND status = 'COMPLETED' LIMIT 1`,
      [spaceId, userId],
    );
    if (completed.rows.length === 0) {
      throw new ForbiddenException(
        'You can rate this parking space only after completing a booking here.',
      );
    }
    const existing = await this.db.query(
      `SELECT id FROM reviews WHERE space_id = $1 AND customer_id = $2`,
      [spaceId, userId],
    );
    if (existing.rows.length > 0) {
      const updated = await this.db.query(
        `UPDATE reviews SET rating = $2, comment = $3 WHERE id = $1 RETURNING *`,
        [existing.rows[0].id, rating, comment.trim()],
      );
      return updated.rows[0];
    }
    const res = await this.db.query(
      `INSERT INTO reviews (space_id, customer_id, rating, comment)
       VALUES ($1, $2, $3, $4) RETURNING *`,
      [spaceId, userId, rating, comment.trim()],
    );
    return res.rows[0];
  }

  async createSpace(ownerId: string, dto: CreateSpaceDto) {
    if (!dto.listingOtp?.trim()) {
      throw new BadRequestException('Please verify the Listing OTP before submitting.');
    }
    const ownerRow = await this.db.query<{ email: string | null; mobile: string }>(
      `SELECT email, mobile FROM users WHERE id = $1`,
      [ownerId],
    );
    const ownerEmail = ownerRow.rows[0]?.email?.toLowerCase() || '';
    const ownerMobile = ownerRow.rows[0]?.mobile || '';
    const storedOtp =
      (ownerEmail && (await this.redis.getValue(`otp:${ownerEmail}`))) ||
      (await this.redis.getValue(`otp:${ownerMobile}`));
    const isMockBypass = (process.env.OTP_PROVIDER || 'mock') === 'mock' && dto.listingOtp.trim() === '123456';
    if (!isMockBypass && (!storedOtp || storedOtp !== dto.listingOtp.trim())) {
      throw new UnauthorizedException('Invalid or expired Listing OTP.');
    }
    if (ownerEmail) await this.redis.releaseLock(`otp:${ownerEmail}`);
    if (ownerMobile) await this.redis.releaseLock(`otp:${ownerMobile}`);

    const kycCheck = await this.db.query<{
      aadhaar_name: string | null;
      address: string | null;
      doc_url: string | null;
    }>(
      `SELECT aadhaar_name, address, doc_url FROM owner_profiles WHERE user_id = $1`,
      [ownerId],
    );
    if (
      kycCheck.rows.length === 0 ||
      !kycCheck.rows[0].aadhaar_name ||
      !kycCheck.rows[0].address ||
      !kycCheck.rows[0].doc_url
    ) {
      throw new BadRequestException(
        'Please complete your Owner KYC details (Full Name as per Aadhaar, Address, and Document) before submitting a parking space.',
      );
    }

    return this.db.transaction(async (client) => {
      const propRes = await client.query<{ id: string }>(
        `
        INSERT INTO properties (society_name, address, locality, city, state, pin_code, lat, lng, geo_point, permission_status, permission_doc_url, visitor_rules)
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, ST_SetSRID(ST_MakePoint($8, $7), 4326)::geography, 'PENDING', $9, $10)
        RETURNING id
        `,
        [
          dto.societyName,
          dto.address,
          dto.locality,
          dto.city,
          dto.state || 'Uttar Pradesh',
          dto.pinCode,
          dto.lat,
          dto.lng,
          dto.permissionDocUrl || null,
          dto.visitorRules || null,
        ],
      );

      const listingCode = `PS-${dto.city.slice(0, 3).toUpperCase()}-${Math.floor(100000 + Math.random() * 900000)}`;
      const status = dto.submitForReview ? 'SUBMITTED' : 'DRAFT';

      const spaceRes = await client.query(
        `
        INSERT INTO parking_spaces (
          listing_code, property_id, owner_id, title, slot_reference, flat_number, floor_label,
          parking_type, supported_vehicles, dimensions, facilities, owner_contact, guard_name, guard_contact,
          ev_charging_cost_inr, car_cleaning_cost_inr, weekday_schedule, supports_monthly, monthly_rate_inr,
          estimated_rate_inr, hourly_rate_inr, commission_percent, access_instructions, status
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20, $21, 10, $22, $23)
        RETURNING *
        `,
        [
          listingCode,
          propRes.rows[0].id,
          ownerId,
          dto.title,
          dto.slotReference,
          dto.flatNumber || null,
          dto.floorLabel || null,
          dto.parkingType,
          dto.supportedVehicles,
          dto.dimensions || null,
          dto.facilities || [],
          dto.ownerContact || null,
          dto.guardName || null,
          dto.guardContact || null,
          dto.evChargingCostInr || 0,
          dto.carCleaningCostInr || 0,
          JSON.stringify(dto.weekdaySchedule || {}),
          Boolean(dto.supportsMonthly),
          dto.monthlyRateInr || null,
          dto.estimatedRateInr || null,
          dto.estimatedRateInr || 30,
          dto.accessInstructions || null,
          status,
        ],
      );

      if (dto.photos && dto.photos.length > 0) {
        for (let i = 0; i < dto.photos.length; i++) {
          const ph = dto.photos[i];
          if (!ph.storageUrl?.trim()) continue;
          await client.query(
            `INSERT INTO parking_photos (space_id, storage_url, photo_type, is_primary)
             VALUES ($1, $2, $3, $4)`,
            [spaceRes.rows[0].id, ph.storageUrl.trim(), ph.photoType || 'BAY', Boolean(ph.isPrimary ?? i === 0)],
          );
        }
      } else if (dto.primaryPhotoUrl && dto.primaryPhotoUrl.trim()) {
        await client.query(
          `INSERT INTO parking_photos (space_id, storage_url, photo_type, is_primary)
           VALUES ($1, $2, 'BAY', TRUE)`,
          [spaceRes.rows[0].id, dto.primaryPhotoUrl.trim()],
        );
      }

      if (dto.availableFrom && dto.availableUntil) {
        const from = new Date(dto.availableFrom);
        const until = new Date(dto.availableUntil);
        if (!Number.isNaN(from.getTime()) && !Number.isNaN(until.getTime()) && until > from) {
          await client.query(
            `INSERT INTO availability_windows (space_id, start_at, end_at, status)
             VALUES ($1, $2, $3, 'ACTIVE')`,
            [spaceRes.rows[0].id, from.toISOString(), until.toISOString()],
          );
        }
      }

      await client.query(
        `INSERT INTO audit_logs (actor_id, action, entity_type, entity_id, metadata)
         VALUES ($1, 'SPACE_CREATED', 'PARKING_SPACE', $2, $3)`,
        [ownerId, spaceRes.rows[0].id, JSON.stringify({ status })],
      );

      return spaceRes.rows[0];
    });
  }

  async getOwnerSpaces(ownerId: string) {
    const res = await this.db.query(
      `
      SELECT ps.*, p.society_name, p.locality, p.city, p.permission_status
      FROM parking_spaces ps
      JOIN properties p ON p.id = ps.property_id
      WHERE ps.owner_id = $1
      ORDER BY ps.created_at DESC
      `,
      [ownerId],
    );
    return res.rows;
  }

  async addAvailabilityWindow(
    ownerId: string,
    spaceId: string,
    startAt: string,
    endAt: string,
  ) {
    await this.assertOwnership(ownerId, spaceId);
    const res = await this.db.query(
      `INSERT INTO availability_windows (space_id, start_at, end_at) VALUES ($1, $2, $3) RETURNING *`,
      [spaceId, startAt, endAt],
    );
    return res.rows[0];
  }

  async addBlockOut(
    ownerId: string,
    spaceId: string,
    startAt: string,
    endAt: string,
    reason?: string,
  ) {
    await this.assertOwnership(ownerId, spaceId);
    const res = await this.db.query(
      `INSERT INTO availability_blocks (space_id, start_at, end_at, reason) VALUES ($1, $2, $3, $4) RETURNING *`,
      [spaceId, startAt, endAt, reason || 'Owner personal use'],
    );
    return res.rows[0];
  }

  async addPhoto(
    ownerId: string,
    spaceId: string,
    storageUrl: string,
    photoType: 'BAY' | 'ENTRY' | 'EXIT' | 'SURROUNDINGS' = 'BAY',
    isPrimary = false,
  ) {
    await this.assertOwnership(ownerId, spaceId);
    if (isPrimary) {
      await this.db.query(`UPDATE parking_photos SET is_primary = FALSE WHERE space_id = $1`, [
        spaceId,
      ]);
    }
    const res = await this.db.query(
      `INSERT INTO parking_photos (space_id, storage_url, photo_type, is_primary)
       VALUES ($1, $2, $3, $4) RETURNING *`,
      [spaceId, storageUrl.trim(), photoType, isPrimary],
    );
    return res.rows[0];
  }

  async resubmitSpace(
    ownerId: string,
    spaceId: string,
    dto: Partial<CreateSpaceDto>,
  ) {
    await this.assertOwnership(ownerId, spaceId);
    const res = await this.db.query(
      `UPDATE parking_spaces SET
         title = COALESCE($2, title),
         slot_reference = COALESCE($3, slot_reference),
         flat_number = COALESCE($4, flat_number),
         dimensions = COALESCE($5, dimensions),
         access_instructions = COALESCE($6, access_instructions),
         owner_contact = COALESCE($7, owner_contact),
         guard_name = COALESCE($8, guard_name),
         guard_contact = COALESCE($9, guard_contact),
         estimated_rate_inr = COALESCE($10, estimated_rate_inr),
         status = 'SUBMITTED',
         updated_at = NOW()
       WHERE id = $1
       RETURNING *`,
      [
        spaceId,
        dto.title || null,
        dto.slotReference || null,
        dto.flatNumber || null,
        dto.dimensions || null,
        dto.accessInstructions || null,
        dto.ownerContact || null,
        dto.guardName || null,
        dto.guardContact || null,
        dto.estimatedRateInr ?? null,
      ],
    );
    await this.db.query(
      `INSERT INTO audit_logs (actor_id, action, entity_type, entity_id, metadata)
       VALUES ($1, 'SPACE_RESUBMITTED', 'PARKING_SPACE', $2, '{}'::jsonb)`,
      [ownerId, spaceId],
    );
    return res.rows[0];
  }

  async respondToRateProposal(ownerId: string, spaceId: string, accept: boolean) {
    await this.assertOwnership(ownerId, spaceId);
    if (accept) {
      const res = await this.db.query(
        `UPDATE parking_spaces
         SET hourly_rate_inr = COALESCE(proposed_rate_inr, hourly_rate_inr),
             status = 'APPROVED',
             updated_at = NOW()
         WHERE id = $1 AND status = 'RATE_PROPOSED'
         RETURNING *`,
        [spaceId],
      );
      if (res.rows.length === 0) {
        throw new BadRequestException('No pending rate proposal found for this space');
      }
      await this.db.query(
        `INSERT INTO audit_logs (actor_id, action, entity_type, entity_id, metadata)
         VALUES ($1, 'OWNER_ACCEPTED_RATE', 'PARKING_SPACE', $2, $3)`,
        [ownerId, spaceId, JSON.stringify({ hourlyRateInr: res.rows[0].hourly_rate_inr })],
      );
      return res.rows[0];
    }

    const res = await this.db.query(
      `UPDATE parking_spaces SET status = 'CHANGES_REQUIRED', admin_remarks = 'Owner requested rate revision', updated_at = NOW()
       WHERE id = $1 AND status = 'RATE_PROPOSED' RETURNING *`,
      [spaceId],
    );
    return res.rows[0];
  }

  async getOfferBanner() {
    const res = await this.db.query<{ value: string }>(
      `SELECT value FROM site_settings WHERE key = 'offer_banner'`,
    );
    return { banner: res.rows[0]?.value || '' };
  }

  async togglePause(ownerId: string, spaceId: string, pause: boolean) {
    await this.assertOwnership(ownerId, spaceId);
    const nextStatus = pause ? 'PAUSED' : 'APPROVED';
    const res = await this.db.query(
      `UPDATE parking_spaces SET status = $2, updated_at = NOW()
       WHERE id = $1 AND status IN ('APPROVED', 'PAUSED') RETURNING *`,
      [spaceId, nextStatus],
    );
    if (res.rows.length === 0) {
      throw new BadRequestException('Only APPROVED or PAUSED spaces can be toggled');
    }
    return res.rows[0];
  }

  async getUploadUrl(filename: string, contentType: string) {
    const safeName = `${Date.now()}-${filename.replace(/[^a-zA-Z0-9._-]/g, '_')}`;
    const key = `uploads/${safeName}`;

    // 1. Prefer Supabase Storage if configured (1 GB free, no card required)
    const supabaseUrl = process.env.SUPABASE_URL?.replace(/\/+$/, '');
    const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    const supabaseBucket = process.env.SUPABASE_STORAGE_BUCKET || 'parkingspot-media';

    if (supabaseUrl && supabaseKey) {
      const signRes = await fetch(
        `${supabaseUrl}/storage/v1/object/upload/sign/${supabaseBucket}/${key}`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${supabaseKey}`,
            apikey: supabaseKey,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({}),
        },
      );
      if (signRes.ok) {
        const data = (await signRes.json()) as { url: string };
        const uploadUrl = data.url.startsWith('http')
          ? data.url
          : `${supabaseUrl}/storage/v1${data.url.startsWith('/') ? '' : '/'}${data.url}`;
        return {
          configured: true,
          provider: 'supabase',
          uploadUrl,
          publicUrl: `${supabaseUrl}/storage/v1/object/public/${supabaseBucket}/${key}`,
        };
      }
    }

    // 2. Fallback to Cloudflare R2 if configured
    const accountId = process.env.R2_ACCOUNT_ID;
    const accessKeyId = process.env.R2_ACCESS_KEY_ID;
    const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY;
    const bucket = process.env.R2_BUCKET_NAME || 'parkingspot-media';

    if (!accountId || !accessKeyId || !secretAccessKey) {
      return { configured: false, uploadUrl: null, publicUrl: null };
    }

    const s3 = new S3Client({
      region: 'auto',
      endpoint: `https://${accountId}.r2.cloudflarestorage.com`,
      credentials: { accessKeyId, secretAccessKey },
    });

    const command = new PutObjectCommand({
      Bucket: bucket,
      Key: key,
      ContentType: contentType,
    });
    const uploadUrl = await getSignedUrl(s3, command, { expiresIn: 300 });
    const publicBase = process.env.R2_PUBLIC_URL || `https://${bucket}.${accountId}.r2.dev`;
    return {
      configured: true,
      provider: 'r2',
      uploadUrl,
      publicUrl: `${publicBase}/${key}`,
    };
  }

  private async assertOwnership(ownerId: string, spaceId: string) {
    const res = await this.db.query<{ owner_id: string }>(
      'SELECT owner_id FROM parking_spaces WHERE id = $1',
      [spaceId],
    );
    if (res.rows.length === 0) throw new NotFoundException('Space not found');
    if (res.rows[0].owner_id !== ownerId) {
      throw new ForbiddenException('You do not own this parking space');
    }
  }
}
