import { Injectable, NotFoundException } from '@nestjs/common';
import { DatabaseService } from '../db/database.service';
import { ListingStatus } from '@parkingspot/shared';

@Injectable()
export class AdminService {
  constructor(private readonly db: DatabaseService) {}

  async getDashboardStats() {
    const [spaces, bookings, revenue, kyc, reqs, carWash] = await Promise.all([
      this.db.query<{ status: string; count: string }>(
        `SELECT status, COUNT(*)::text AS count FROM parking_spaces GROUP BY status`,
      ),
      this.db.query<{ status: string; count: string }>(
        `SELECT status, COUNT(*)::text AS count FROM bookings GROUP BY status`,
      ),
      this.db.query<{ gross_inr: string; platform_fee_inr: string; owner_payouts_inr: string }>(
        `SELECT COALESCE(SUM(total_inr),0)::text AS gross_inr,
                COALESCE(SUM(platform_fee_inr),0)::text AS platform_fee_inr,
                COALESCE(SUM(owner_share_inr),0)::text AS owner_payouts_inr
         FROM bookings WHERE status IN ('CONFIRMED', 'CHECKED_IN', 'COMPLETED')`,
      ),
      this.db.query<{ cnt: string }>(
        `SELECT COUNT(*)::text AS cnt FROM owner_profiles WHERE identity_status = 'SUBMITTED'`,
      ),
      this.db.query<{ cnt: string }>(
        `SELECT COUNT(*)::text AS cnt FROM payout_requests WHERE status = 'PENDING'`,
      ),
      this.db.query<{ cnt: string }>(
        `SELECT COUNT(*)::text AS cnt FROM bookings WHERE include_car_cleaning = TRUE AND status IN ('CONFIRMED', 'CHECKED_IN', 'COMPLETED')`,
      ),
    ]);

    return {
      spacesByStatus: spaces.rows,
      bookingsByStatus: bookings.rows,
      revenue: revenue.rows[0],
      pendingKycCount: Number(kyc.rows[0]?.cnt || '0'),
      pendingPayoutRequestsCount: Number(reqs.rows[0]?.cnt || '0'),
      carWashBookingsCount: Number(carWash.rows[0]?.cnt || '0'),
    };
  }

  async listAllSpaces(filters: {
    status?: ListingStatus;
    city?: string;
    state?: string;
    locality?: string;
    pinCode?: string;
    q?: string;
  }) {
    const params: unknown[] = [];
    const conds: string[] = [];
    if (filters.status) {
      params.push(filters.status);
      conds.push(`ps.status = $${params.length}`);
    }
    if (filters.city?.trim()) {
      params.push(`%${filters.city.trim()}%`);
      conds.push(`p.city ILIKE $${params.length}`);
    }
    if (filters.state?.trim()) {
      params.push(`%${filters.state.trim()}%`);
      conds.push(`COALESCE(p.state, '') ILIKE $${params.length}`);
    }
    if (filters.locality?.trim()) {
      params.push(`%${filters.locality.trim()}%`);
      conds.push(`p.locality ILIKE $${params.length}`);
    }
    if (filters.pinCode?.trim()) {
      params.push(`%${filters.pinCode.trim()}%`);
      conds.push(`p.pin_code ILIKE $${params.length}`);
    }
    if (filters.q?.trim()) {
      params.push(`%${filters.q.trim()}%`);
      const i = params.length;
      conds.push(`(
        ps.listing_code ILIKE $${i}
        OR ps.title ILIKE $${i}
        OR ps.slot_reference ILIKE $${i}
        OR u.mobile ILIKE $${i}
        OR u.name ILIKE $${i}
        OR EXISTS (SELECT 1 FROM bookings b WHERE b.space_id = ps.id AND b.vehicle_registration ILIKE $${i})
      )`);
    }
    const where = conds.length > 0 ? `WHERE ${conds.join(' AND ')}` : '';
    const res = await this.db.query(
      `
      SELECT ps.*, p.society_name, p.address, p.locality, p.city, p.state, p.pin_code,
             p.permission_status, p.permission_doc_url,
             u.name AS owner_name, u.mobile AS owner_mobile,
             op.aadhaar_name, op.doc_type AS kyc_doc_type, op.doc_url AS kyc_doc_url, op.identity_status AS kyc_status,
             COALESCE(
               (SELECT json_agg(json_build_object('id', ph.id, 'storage_url', ph.storage_url, 'photo_type', ph.photo_type, 'is_primary', ph.is_primary))
                FROM parking_photos ph WHERE ph.space_id = ps.id),
               '[]'::json
             ) AS photos
      FROM parking_spaces ps
      JOIN properties p ON p.id = ps.property_id
      JOIN users u ON u.id = ps.owner_id
      LEFT JOIN owner_profiles op ON op.user_id = u.id
      ${where}
      ORDER BY ps.created_at DESC
      `,
      params,
    );
    return res.rows;
  }

  async reviewSpace(
    adminId: string,
    spaceId: string,
    body: {
      status: ListingStatus;
      permissionStatus?: 'PENDING' | 'VERIFIED' | 'REJECTED';
      hourlyRateInr?: number;
      proposedRateInr?: number;
      commissionPercent?: number;
      adminRemarks?: string;
      note?: string;
    },
  ) {
    return this.db.transaction(async (client) => {
      const spaceRes = await client.query<{ property_id: string; owner_id: string; title: string }>(
        `UPDATE parking_spaces
         SET status = $2,
             hourly_rate_inr = COALESCE($3, hourly_rate_inr),
             proposed_rate_inr = COALESCE($4, proposed_rate_inr),
             commission_percent = COALESCE($5, commission_percent),
             admin_remarks = COALESCE($6, admin_remarks),
             updated_at = NOW()
         WHERE id = $1
         RETURNING property_id, owner_id, title`,
        [
          spaceId,
          body.status,
          body.hourlyRateInr ?? null,
          body.proposedRateInr ?? null,
          body.commissionPercent ?? null,
          body.adminRemarks ?? body.note ?? null,
        ],
      );
      if (spaceRes.rows.length === 0) {
        throw new NotFoundException('Parking space not found');
      }

      if (body.permissionStatus) {
        await client.query(
          `UPDATE properties SET permission_status = $2 WHERE id = $1`,
          [spaceRes.rows[0].property_id, body.permissionStatus],
        );
      }

      await client.query(
        `INSERT INTO notifications (user_id, title, body) VALUES ($1, $2, $3)`,
        [
          spaceRes.rows[0].owner_id,
          `Listing Update: ${spaceRes.rows[0].title}`,
          body.status === 'RATE_PROPOSED'
            ? `Admin proposed ₹${body.proposedRateInr}/hr. Review and accept in Owner Portal.`
            : body.adminRemarks
            ? `Status: ${body.status}. Remark: ${body.adminRemarks}`
            : `Listing status updated to ${body.status}.`,
        ],
      );

      await client.query(
        `INSERT INTO audit_logs (actor_id, action, entity_type, entity_id, metadata)
         VALUES ($1, 'ADMIN_SPACE_REVIEW', 'PARKING_SPACE', $2, $3)`,
        [adminId, spaceId, JSON.stringify(body)],
      );

      return { updated: true, spaceId, status: body.status };
    });
  }

  async getSpaceAuditLogs(spaceId: string) {
    const res = await this.db.query(
      `SELECT al.*, u.name AS actor_name, u.role AS actor_role
       FROM audit_logs al
       LEFT JOIN users u ON u.id = al.actor_id
       WHERE al.entity_id = $1
       ORDER BY al.created_at DESC
       LIMIT 50`,
      [spaceId],
    );
    return res.rows;
  }

  async listRecentBookings() {
    const res = await this.db.query(
      `
      SELECT b.*, ps.listing_code, ps.title AS space_title,
             u.name AS customer_name, u.mobile AS customer_mobile,
             pay.razorpay_order_id, pay.razorpay_payment_id, pay.status AS payment_status
      FROM bookings b
      JOIN parking_spaces ps ON ps.id = b.space_id
      JOIN users u ON u.id = b.customer_id
      LEFT JOIN payments pay ON pay.booking_id = b.id
      ORDER BY b.created_at DESC
      LIMIT 100
      `,
    );
    return res.rows;
  }

  async getAuditLogs() {
    const res = await this.db.query(
      `
      SELECT al.*, u.name AS actor_name, u.role AS actor_role
      FROM audit_logs al
      LEFT JOIN users u ON u.id = al.actor_id
      ORDER BY al.created_at DESC
      LIMIT 100
      `,
    );
    return res.rows;
  }

  async listOwnerPayoutBalances() {
    const res = await this.db.query(
      `
      SELECT
        ps.id AS space_id,
        ps.listing_code,
        ps.title AS space_title,
        u.id AS owner_id,
        u.name AS owner_name,
        u.mobile AS owner_mobile,
        op.identity_status,
        op.payout_profile_reference,
        op.address AS owner_address,
        COALESCE(SUM(b.parking_charge_inr), 0)::integer AS gross_inr,
        COALESCE(SUM(b.platform_fee_inr), 0)::integer AS fees_inr,
        COALESCE(SUM(b.owner_share_inr), 0)::integer AS earned_inr,
        COALESCE((SELECT SUM(p.net_inr) FROM payouts p WHERE p.space_id = ps.id AND p.status = 'PAID'), 0)::integer AS paid_inr
      FROM parking_spaces ps
      JOIN users u ON u.id = ps.owner_id
      LEFT JOIN owner_profiles op ON op.user_id = u.id
      LEFT JOIN bookings b ON b.space_id = ps.id AND b.status IN ('CONFIRMED', 'CHECKED_IN', 'COMPLETED')
      GROUP BY ps.id, ps.listing_code, ps.title, u.id, u.name, u.mobile, op.identity_status, op.payout_profile_reference, op.address
      ORDER BY earned_inr DESC
      `,
    );
    return res.rows.map((r) => ({
      ...r,
      pending_inr: Math.max(0, r.earned_inr - r.paid_inr),
    }));
  }

  async verifyOwnerKyc(
    adminId: string,
    ownerId: string,
    identityStatus: 'VERIFIED' | 'REJECTED',
  ) {
    await this.db.query(
      `INSERT INTO owner_profiles (user_id, identity_status)
       VALUES ($1, $2)
       ON CONFLICT (user_id) DO UPDATE SET identity_status = $2`,
      [ownerId, identityStatus],
    );
    await this.db.query(
      `INSERT INTO audit_logs (actor_id, action, entity_type, entity_id, metadata)
       VALUES ($1, 'OWNER_KYC_REVIEWED', 'USER', $2, $3)`,
      [adminId, ownerId, JSON.stringify({ identityStatus })],
    );
    return { ownerId, identityStatus };
  }

  async settleOwnerPayout(
    adminId: string,
    ownerId: string,
    amountInr: number,
    spaceId?: string,
  ) {
    const batchRef = `BATCH-${Date.now()}`;
    const res = await this.db.query(
      `INSERT INTO payouts (owner_id, space_id, batch_reference, gross_inr, fees_inr, net_inr, status)
       VALUES ($1, $2, $3, $4, 0, $4, 'PAID') RETURNING *`,
      [ownerId, spaceId || null, batchRef, amountInr],
    );
    await this.db.query(
      `INSERT INTO audit_logs (actor_id, action, entity_type, entity_id, metadata)
       VALUES ($1, 'OWNER_PAYOUT_SETTLED', 'PAYOUT', $2, $3)`,
      [adminId, res.rows[0].id, JSON.stringify({ ownerId, spaceId, amountInr, batchRef })],
    );
    return res.rows[0];
  }

  async updateOfferBanner(banner: string) {
    await this.db.query(
      `INSERT INTO site_settings (key, value, updated_at)
       VALUES ('offer_banner', $1, NOW())
       ON CONFLICT (key) DO UPDATE SET value = $1, updated_at = NOW()`,
      [banner.trim()],
    );
    return { banner: banner.trim() };
  }

  async listPromos() {
    const res = await this.db.query(
      `SELECT * FROM promo_codes ORDER BY created_at DESC`,
    );
    return res.rows;
  }

  async createPromo(body: {
    code: string;
    discountPercent: number;
    maxDiscountInr: number;
    maxUses?: number;
  }) {
    const res = await this.db.query(
      `INSERT INTO promo_codes (code, discount_percent, max_discount_inr, max_uses)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (code) DO UPDATE SET
         discount_percent = $2,
         max_discount_inr = $3,
         max_uses = $4,
         is_active = TRUE
       RETURNING *`,
      [
        body.code.trim().toUpperCase(),
        body.discountPercent,
        body.maxDiscountInr,
        body.maxUses ?? null,
      ],
    );
    return res.rows[0];
  }

  async updatePromo(
    id: string,
    body: { discountPercent?: number; maxDiscountInr?: number; maxUses?: number | null; isActive?: boolean },
  ) {
    const res = await this.db.query(
      `UPDATE promo_codes SET
         discount_percent = COALESCE($2, discount_percent),
         max_discount_inr = COALESCE($3, max_discount_inr),
         max_uses = COALESCE($4, max_uses),
         is_active = COALESCE($5, is_active)
       WHERE id = $1 RETURNING *`,
      [
        id,
        body.discountPercent ?? null,
        body.maxDiscountInr ?? null,
        body.maxUses ?? null,
        body.isActive ?? null,
      ],
    );
    return res.rows[0];
  }

  async deletePromo(id: string) {
    await this.db.query(`DELETE FROM promo_codes WHERE id = $1`, [id]);
    return { deleted: true };
  }

  async listPayoutRequests() {
    const res = await this.db.query(
      `SELECT pr.*, u.name AS owner_name, u.mobile AS owner_mobile, u.email AS owner_email,
              op.aadhaar_name, op.identity_status, op.payout_profile_reference, op.address AS owner_address
       FROM payout_requests pr
       JOIN users u ON u.id = pr.owner_id
       LEFT JOIN owner_profiles op ON op.user_id = u.id
       ORDER BY pr.created_at DESC
       LIMIT 100`,
    );
    return res.rows;
  }

  async processPayoutRequest(
    adminId: string,
    requestId: string,
    status: 'PAID' | 'REJECTED',
    note?: string,
  ) {
    return this.db.transaction(async (client) => {
      const reqRes = await client.query<{ id: string; owner_id: string; amount_inr: number }>(
        `UPDATE payout_requests SET status = $2, note = COALESCE($3, note), processed_at = NOW()
         WHERE id = $1 AND status = 'PENDING' RETURNING *`,
        [requestId, status, note?.trim() || null],
      );
      if (reqRes.rows.length === 0) {
        throw new NotFoundException('Pending payout request not found');
      }
      const pr = reqRes.rows[0];
      if (status === 'PAID') {
        const batchRef = `REQ-${Date.now()}`;
        await client.query(
          `INSERT INTO payouts (owner_id, batch_reference, gross_inr, fees_inr, net_inr, status)
           VALUES ($1, $2, $3, 0, $3, 'PAID')`,
          [pr.owner_id, batchRef, pr.amount_inr],
        );
      }
      await client.query(
        `INSERT INTO audit_logs (actor_id, action, entity_type, entity_id, metadata)
         VALUES ($1, 'PAYOUT_REQUEST_PROCESSED', 'PAYOUT_REQUEST', $2, $3)`,
        [adminId, requestId, JSON.stringify({ status, amountInr: pr.amount_inr, note })],
      );
      return pr;
    });
  }

  async listCarCleaningPricing() {
    const res = await this.db.query(
      `SELECT * FROM car_cleaning_pricing ORDER BY CASE WHEN city = 'DEFAULT' THEN 0 ELSE 1 END, city ASC, locality ASC`,
    );
    return res.rows;
  }

  async upsertCarCleaningPricing(body: { city: string; locality?: string; priceInr: number }) {
    const city = (body.city || 'DEFAULT').trim();
    const locality = (body.locality || '').trim();
    const res = await this.db.query(
      `INSERT INTO car_cleaning_pricing (city, locality, price_inr, updated_at)
       VALUES ($1, $2, $3, NOW())
       ON CONFLICT (city, locality) DO UPDATE SET price_inr = $3, is_active = TRUE, updated_at = NOW()
       RETURNING *`,
      [city, locality, Math.max(10, Math.round(body.priceInr))],
    );
    return res.rows[0];
  }

  async deleteCarCleaningPricing(id: string) {
    await this.db.query(`DELETE FROM car_cleaning_pricing WHERE id = $1 AND city <> 'DEFAULT'`, [id]);
    return { deleted: true };
  }
}
