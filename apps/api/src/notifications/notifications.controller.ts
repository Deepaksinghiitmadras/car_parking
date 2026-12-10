import { Controller, Get, Patch, Req, UseGuards } from '@nestjs/common';
import { DatabaseService } from '../db/database.service';
import { JwtAuthGuard } from '../auth/auth.guard';

@UseGuards(JwtAuthGuard)
@Controller('notifications')
export class NotificationsController {
  constructor(private readonly db: DatabaseService) {}

  @Get()
  async list(@Req() req: { user: { sub: string } }) {
    const res = await this.db.query(
      `SELECT * FROM notifications WHERE user_id = $1 ORDER BY created_at DESC LIMIT 30`,
      [req.user.sub],
    );
    return res.rows;
  }

  @Patch('read-all')
  async markAllRead(@Req() req: { user: { sub: string } }) {
    await this.db.query(
      `UPDATE notifications SET is_read = TRUE WHERE user_id = $1 AND is_read = FALSE`,
      [req.user.sub],
    );
    return { updated: true };
  }
}
