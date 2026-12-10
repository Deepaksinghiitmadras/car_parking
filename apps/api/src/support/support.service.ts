import { Injectable, NotFoundException } from '@nestjs/common';
import { DatabaseService } from '../db/database.service';

@Injectable()
export class SupportService {
  constructor(private readonly db: DatabaseService) {}

  async createTicket(
    userId: string,
    body: { bookingId?: string; category: string; description: string },
  ) {
    const res = await this.db.query(
      `INSERT INTO support_tickets (user_id, booking_id, category, description)
       VALUES ($1, $2, $3, $4) RETURNING *`,
      [userId, body.bookingId || null, body.category, body.description.trim()],
    );
    return res.rows[0];
  }

  async listMyTickets(userId: string) {
    const res = await this.db.query(
      `SELECT st.*, b.booking_code
       FROM support_tickets st
       LEFT JOIN bookings b ON b.id = st.booking_id
       WHERE st.user_id = $1
       ORDER BY st.created_at DESC`,
      [userId],
    );
    return res.rows;
  }

  async listAllTickets() {
    const res = await this.db.query(
      `SELECT st.*, b.booking_code, u.name AS user_name, u.mobile AS user_mobile
       FROM support_tickets st
       LEFT JOIN bookings b ON b.id = st.booking_id
       JOIN users u ON u.id = st.user_id
       ORDER BY st.created_at DESC LIMIT 100`,
    );
    return res.rows;
  }

  async resolveTicket(adminId: string, ticketId: string, resolution: string) {
    const res = await this.db.query(
      `UPDATE support_tickets SET status = 'RESOLVED', resolution = $2, updated_at = NOW()
       WHERE id = $1 RETURNING *`,
      [ticketId, resolution.trim()],
    );
    if (res.rows.length === 0) throw new NotFoundException('Ticket not found');
    await this.db.query(
      `INSERT INTO audit_logs (actor_id, action, entity_type, entity_id, metadata)
       VALUES ($1, 'TICKET_RESOLVED', 'SUPPORT_TICKET', $2, $3)`,
      [adminId, ticketId, JSON.stringify({ resolution })],
    );
    return res.rows[0];
  }
}
