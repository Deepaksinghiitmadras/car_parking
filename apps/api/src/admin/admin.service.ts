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
      SELECT ps.*, p.society_name, p.locality, p.city, p.permission_status,
             u.name AS owner_name, u.mobile AS owner_mobile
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
}
