import { Injectable, NotFoundException } from '@nestjs/common';
import { DatabaseService } from '../db/database.service';
import { ListingStatus } from '@parkingspot/shared';

@Injectable()
export class AdminService {
  constructor(private readonly db: DatabaseService) {}

  async getDashboardStats() {
    const [spaces, bookings, revenue] = await Promise.all([
      this.db.query<{ status: string; count: string }>(
        `SELECT status, COUNT(*)::text AS count FROM parking_spaces GROUP BY status`,
      ),
      this.db.query<{ status: string; count: string }>(
        `SELECT status, COUNT(*)::text AS count FROM bookings GROUP BY status`,
      ),
      this.db.query<{ gross_inr: string; platform_fee_inr: string }>(
        `SELECT COALESCE(SUM(total_inr),0)::text AS gross_inr,
                COALESCE(SUM(platform_fee_inr),0)::text AS platform_fee_inr
         FROM bookings WHERE status IN ('CONFIRMED', 'CHECKED_IN', 'COMPLETED')`,
      ),
    ]);

    return {
      spacesByStatus: spaces.rows,
      bookingsByStatus: bookings.rows,
      revenue: revenue.rows[0],
    };
  }

  async listAllSpaces(status?: ListingStatus) {
    const params: unknown[] = [];
    let where = '';
    if (status) {
      params.push(status);
      where = `WHERE ps.status = $1`;
    }
    const res = await this.db.query(
      `
      SELECT ps.*, p.society_name, p.locality, p.city, p.permission_status, p.permission_doc_url,
             u.name AS owner_name, u.mobile AS owner_mobile,
             COALESCE(
               (SELECT json_agg(json_build_object('id', ph.id, 'storage_url', ph.storage_url, 'photo_type', ph.photo_type, 'is_primary', ph.is_primary))
                FROM parking_photos ph WHERE ph.space_id = ps.id),
               '[]'::json
             ) AS photos
      FROM parking_spaces ps
      JOIN properties p ON p.id = ps.property_id
      JOIN users u ON u.id = ps.owner_id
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
      commissionPercent?: number;
      note?: string;
    },
  ) {
    return this.db.transaction(async (client) => {
      const spaceRes = await client.query<{ property_id: string }>(
        `UPDATE parking_spaces
         SET status = $2,
             hourly_rate_inr = COALESCE($3, hourly_rate_inr),
             commission_percent = COALESCE($4, commission_percent),
             updated_at = NOW()
         WHERE id = $1
         RETURNING property_id`,
        [
          spaceId,
          body.status,
          body.hourlyRateInr ?? null,
          body.commissionPercent ?? null,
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
        `INSERT INTO audit_logs (actor_id, action, entity_type, entity_id, metadata)
         VALUES ($1, 'ADMIN_SPACE_REVIEW', 'PARKING_SPACE', $2, $3)`,
        [adminId, spaceId, JSON.stringify(body)],
      );

      return { updated: true, spaceId, status: body.status };
    });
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
        u.id AS owner_id,
        u.name AS owner_name,
        u.mobile AS owner_mobile,
        op.identity_status,
        op.payout_profile_reference,
        op.address AS owner_address,
        COALESCE(SUM(b.parking_charge_inr), 0)::integer AS gross_inr,
        COALESCE(SUM(b.platform_fee_inr), 0)::integer AS fees_inr,
        COALESCE(SUM(b.owner_share_inr), 0)::integer AS earned_inr,
        COALESCE((SELECT SUM(p.net_inr) FROM payouts p WHERE p.owner_id = u.id AND p.status = 'PAID'), 0)::integer AS paid_inr
      FROM users u
      JOIN parking_spaces ps ON ps.owner_id = u.id
      LEFT JOIN owner_profiles op ON op.user_id = u.id
      LEFT JOIN bookings b ON b.space_id = ps.id AND b.status IN ('CONFIRMED', 'CHECKED_IN', 'COMPLETED')
      GROUP BY u.id, u.name, u.mobile, op.identity_status, op.payout_profile_reference, op.address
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

  async settleOwnerPayout(adminId: string, ownerId: string, amountInr: number) {
    const batchRef = `BATCH-${Date.now()}`;
    const res = await this.db.query(
      `INSERT INTO payouts (owner_id, batch_reference, gross_inr, fees_inr, net_inr, status)
       VALUES ($1, $2, $3, 0, $3, 'PAID') RETURNING *`,
      [ownerId, batchRef, amountInr],
    );
    await this.db.query(
      `INSERT INTO audit_logs (actor_id, action, entity_type, entity_id, metadata)
       VALUES ($1, 'OWNER_PAYOUT_SETTLED', 'PAYOUT', $2, $3)`,
      [adminId, res.rows[0].id, JSON.stringify({ ownerId, amountInr, batchRef })],
    );
    return res.rows[0];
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
  }) {
    const res = await this.db.query(
      `INSERT INTO promo_codes (code, discount_percent, max_discount_inr)
       VALUES ($1, $2, $3)
       ON CONFLICT (code) DO UPDATE SET discount_percent = $2, max_discount_inr = $3, is_active = TRUE
       RETURNING *`,
      [body.code.trim().toUpperCase(), body.discountPercent, body.maxDiscountInr],
    );
    return res.rows[0];
  }
}
