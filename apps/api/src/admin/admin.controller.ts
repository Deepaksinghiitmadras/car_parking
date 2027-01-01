import { Body, Controller, Delete, Get, Param, Patch, Post, Put, Query, Req, UseGuards } from '@nestjs/common';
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
  listSpaces(
    @Query('status') status?: ListingStatus,
    @Query('city') city?: string,
    @Query('state') state?: string,
    @Query('locality') locality?: string,
    @Query('pinCode') pinCode?: string,
    @Query('q') q?: string,
  ) {
    return this.adminService.listAllSpaces({ status, city, state, locality, pinCode, q });
  }

  @Get('spaces/:id/logs')
  getSpaceLogs(@Param('id') id: string) {
    return this.adminService.getSpaceAuditLogs(id);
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
      proposedRateInr?: number;
      commissionPercent?: number;
      adminRemarks?: string;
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

  @Get('payouts')
  listPayouts() {
    return this.adminService.listOwnerPayoutBalances();
  }

  @Patch('owners/:id/kyc')
  verifyOwnerKyc(
    @Req() req: { user: { sub: string } },
    @Param('id') id: string,
    @Body() body: { identityStatus: 'VERIFIED' | 'REJECTED' },
  ) {
    return this.adminService.verifyOwnerKyc(req.user.sub, id, body.identityStatus);
  }

  @Post('payouts/settle')
  settlePayout(
    @Req() req: { user: { sub: string } },
    @Body() body: { ownerId: string; amountInr: number; spaceId?: string },
  ) {
    return this.adminService.settleOwnerPayout(
      req.user.sub,
      body.ownerId,
      body.amountInr,
      body.spaceId,
    );
  }

  @Get('payout-requests')
  listPayoutRequests() {
    return this.adminService.listPayoutRequests();
  }

  @Patch('payout-requests/:id')
  processPayoutRequest(
    @Req() req: { user: { sub: string } },
    @Param('id') id: string,
    @Body() body: { status: 'PAID' | 'REJECTED'; note?: string },
  ) {
    return this.adminService.processPayoutRequest(req.user.sub, id, body.status, body.note);
  }

  @Put('offer-banner')
  updateOfferBanner(@Body() body: { banner: string }) {
    return this.adminService.updateOfferBanner(body.banner);
  }

  @Get('promos')
  listPromos() {
    return this.adminService.listPromos();
  }

  @Post('promos')
  createPromo(
    @Body()
    body: {
      code: string;
      discountPercent: number;
      maxDiscountInr: number;
      maxUses?: number;
    },
  ) {
    return this.adminService.createPromo(body);
  }

  @Patch('promos/:id')
  updatePromo(
    @Param('id') id: string,
    @Body()
    body: {
      discountPercent?: number;
      maxDiscountInr?: number;
      maxUses?: number | null;
      isActive?: boolean;
    },
  ) {
    return this.adminService.updatePromo(id, body);
  }

  @Delete('promos/:id')
  deletePromo(@Param('id') id: string) {
    return this.adminService.deletePromo(id);
  }

  @Get('car-cleaning-pricing')
  listCarCleaningPricing() {
    return this.adminService.listCarCleaningPricing();
  }

  @Post('car-cleaning-pricing')
  upsertCarCleaningPricing(@Body() body: { city: string; locality?: string; priceInr: number }) {
    return this.adminService.upsertCarCleaningPricing(body);
  }

  @Delete('car-cleaning-pricing/:id')
  deleteCarCleaningPricing(@Param('id') id: string) {
    return this.adminService.deleteCarCleaningPricing(id);
  }
}
