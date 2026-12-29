import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { DatabaseService } from '../db/database.service';

@Injectable()
export class SupportService {
  private readonly logger = new Logger(SupportService.name);

  constructor(private readonly db: DatabaseService) {}

  async createTicket(
    userId: string,
    body: { bookingId?: string; category: string; description: string },
  ) {
    const res = await this.db.query<{ id: string }>(
      `INSERT INTO support_tickets (user_id, booking_id, category, description)
       VALUES ($1, $2, $3, $4) RETURNING *`,
      [userId, body.bookingId || null, body.category, body.description.trim()],
    );
    await this.db.query(
      `INSERT INTO support_messages (ticket_id, sender_id, sender_role, message)
       VALUES ($1, $2, 'USER', $3)`,
      [res.rows[0].id, userId, body.description.trim()],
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
      `SELECT st.*, b.booking_code, u.name AS user_name, u.mobile AS user_mobile, u.email AS user_email
       FROM support_tickets st
       LEFT JOIN bookings b ON b.id = st.booking_id
       JOIN users u ON u.id = st.user_id
       ORDER BY st.created_at DESC LIMIT 100`,
    );
    return res.rows;
  }

  async getMessages(ticketId: string) {
    const res = await this.db.query(
      `SELECT sm.*, u.name AS sender_name
       FROM support_messages sm
       JOIN users u ON u.id = sm.sender_id
       WHERE sm.ticket_id = $1
       ORDER BY sm.created_at ASC`,
      [ticketId],
    );
    return res.rows;
  }

  async addMessage(
    senderId: string,
    senderRole: string,
    ticketId: string,
    message: string,
  ) {
    const tRes = await this.db.query<{ user_id: string; email: string | null; name: string }>(
      `SELECT st.user_id, u.email, u.name
       FROM support_tickets st
       JOIN users u ON u.id = st.user_id
       WHERE st.id = $1`,
      [ticketId],
    );
    if (tRes.rows.length === 0) throw new NotFoundException('Ticket not found');

    const msgRes = await this.db.query(
      `INSERT INTO support_messages (ticket_id, sender_id, sender_role, message)
       VALUES ($1, $2, $3, $4) RETURNING *`,
      [ticketId, senderId, senderRole, message.trim()],
    );

    if (senderRole === 'ADMIN') {
      await this.db.query(
        `UPDATE support_tickets SET status = 'IN_PROGRESS', updated_at = NOW()
         WHERE id = $1 AND status = 'OPEN'`,
        [ticketId],
      );
      await this.db.query(
        `INSERT INTO notifications (user_id, title, body) VALUES ($1, $2, $3)`,
        [tRes.rows[0].user_id, 'Support Reply Received', message.trim()],
      );
      if (process.env.RESEND_API_KEY && tRes.rows[0].email) {
        fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            from: 'City Parking India <onboarding@resend.dev>',
            to: [tRes.rows[0].email],
            subject: 'Update on your City Parking India Support Ticket',
            html: `<p>Hi ${tRes.rows[0].name},</p><p>Our support team replied:</p><blockquote>${message.trim()}</blockquote>`,
          }),
        }).catch((err) => this.logger.warn('Resend support email failed', err));
      }
    }

    return msgRes.rows[0];
  }

  async resolveTicket(adminId: string, ticketId: string, resolution: string) {
    const res = await this.db.query<{ user_id: string }>(
      `UPDATE support_tickets SET status = 'RESOLVED', resolution = $2, updated_at = NOW()
       WHERE id = $1 RETURNING *`,
      [ticketId, resolution.trim()],
    );
    if (res.rows.length === 0) throw new NotFoundException('Ticket not found');
    await this.db.query(
      `INSERT INTO support_messages (ticket_id, sender_id, sender_role, message)
       VALUES ($1, $2, 'ADMIN', $3)`,
      [ticketId, adminId, `[RESOLVED] ${resolution.trim()}`],
    );
    await this.db.query(
      `INSERT INTO audit_logs (actor_id, action, entity_type, entity_id, metadata)
       VALUES ($1, 'TICKET_RESOLVED', 'SUPPORT_TICKET', $2, $3)`,
      [adminId, ticketId, JSON.stringify({ resolution })],
    );
    return res.rows[0];
  }

  async closeMyTicket(userId: string, ticketId: string) {
    const res = await this.db.query(
      `UPDATE support_tickets SET status = 'RESOLVED', resolution = COALESCE(resolution, 'Closed by User'), updated_at = NOW()
       WHERE id = $1 AND user_id = $2 RETURNING *`,
      [ticketId, userId],
    );
    if (res.rows.length === 0) throw new NotFoundException('Ticket not found');
    await this.db.query(
      `INSERT INTO support_messages (ticket_id, sender_id, sender_role, message)
       VALUES ($1, $2, 'USER', '[CLOSED BY USER]')`,
      [ticketId, userId],
    );
    return res.rows[0];
  }
}
