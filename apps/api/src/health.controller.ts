import { Controller, Get } from '@nestjs/common';
import { DatabaseService } from './db/database.service';

@Controller('health')
export class HealthController {
  constructor(private readonly db: DatabaseService) {}

  @Get()
  async check() {
    await this.db.query('SELECT 1');
    return {
      status: 'ok',
      timestamp: new Date().toISOString(),
    };
  }
}
