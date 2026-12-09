import { Body, Controller, Get, Param, Patch, Query, Req, UseGuards } from '@nestjs/common';
import { AdminService } from './admin.service';
import { JwtAuthGuard, Roles, RolesGuard } from '../auth/auth.guard';
import { ListingStatus } from '@parkingspot/shared';

@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('ADMIN')
@Controller('admin')
export class AdminController {
  constructor(private readonly adminService: AdminService) {}

  @Get('stats')
  getStats() {
    return this.adminService.getDashboardStats();
  }

  @Get('spaces')
  listSpaces(@Query('status') status?: ListingStatus) {
    return this.adminService.listAllSpaces(status);
  }

  @Patch('spaces/:id/review')
  reviewSpace(
    @Req() req: { user: { sub: string } },
    @Param('id') id: string,
    @Body()
    body: {
      status: ListingStatus;
      permissionStatus?: 'PENDING' | 'VERIFIED' | 'REJECTED';
      hourlyRateInr?: number;
      commissionPercent?: number;
      note?: string;
    },
  ) {
    return this.adminService.reviewSpace(req.user.sub, id, body);
  }

  @Get('bookings')
  listBookings() {
    return this.adminService.listRecentBookings();
  }

  @Get('audit-logs')
  getAuditLogs() {
    return this.adminService.getAuditLogs();
  }
}
