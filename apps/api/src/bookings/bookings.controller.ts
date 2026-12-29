import {
  Body,
  Controller,
  Get,
  Headers,
  Param,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { BookingsService, CreateHoldDto } from './bookings.service';
import { JwtAuthGuard, Roles, RolesGuard } from '../auth/auth.guard';

@Controller('bookings')
export class BookingsController {
  constructor(private readonly bookingsService: BookingsService) {}

  @Get('quote')
  quote(
    @Query('spaceId') spaceId: string,
    @Query('startAt') startAt: string,
    @Query('endAt') endAt: string,
    @Query('promoCode') promoCode?: string,
    @Query('evCharging') evCharging?: string,
    @Query('monthlyPass') monthlyPass?: string,
    @Query('carCleaning') carCleaning?: string,
    @Query('userId') userId?: string,
  ) {
    return this.bookingsService.quote(
      spaceId,
      startAt,
      endAt,
      promoCode,
      evCharging === 'true',
      monthlyPass === 'true',
      carCleaning === 'true',
      userId,
    );
  }

  @UseGuards(JwtAuthGuard)
  @Post('hold')
  createHold(@Req() req: { user: { sub: string } }, @Body() dto: CreateHoldDto) {
    return this.bookingsService.createHoldAndOrder(req.user.sub, dto);
  }

  @Post('webhooks/razorpay')
  razorpayWebhook(
    @Req() req: { rawBody?: Buffer; body: unknown },
    @Headers('x-razorpay-signature') signature: string,
  ) {
    const raw = req.rawBody ? req.rawBody.toString('utf8') : JSON.stringify(req.body);
    return this.bookingsService.handleRazorpayWebhook(raw, signature || '');
  }

  @UseGuards(JwtAuthGuard)
  @Post('verify-payment')
  verifyPayment(
    @Req() req: { user: { sub: string } },
    @Body()
    body: {
      razorpayOrderId: string;
      razorpayPaymentId: string;
      razorpaySignature: string;
    },
  ) {
    return this.bookingsService.verifyRazorpayPayment(req.user.sub, body);
  }

  @Post('verify-qr')
  verifyQr(@Body() body: { qrToken: string }) {
    return this.bookingsService.verifyQrPass(body.qrToken);
  }

  @Post('guard-action')
  guardAction(@Body() body: { qrToken: string; action: 'CHECK_IN' | 'CHECK_OUT' }) {
    return this.bookingsService.guardCheckInOut(body.qrToken, body.action);
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('OWNER', 'ADMIN')
  @Post('owner/verify-customer')
  ownerVerifyCustomer(
    @Req() req: { user: { sub: string } },
    @Body() body: { query: string },
  ) {
    return this.bookingsService.ownerVerifyCustomer(req.user.sub, body.query);
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('OWNER', 'ADMIN')
  @Post('owner/:id/action')
  ownerAction(
    @Req() req: { user: { sub: string } },
    @Param('id') id: string,
    @Body() body: { action: 'CHECK_IN' | 'CHECK_OUT' },
  ) {
    return this.bookingsService.ownerCheckInOut(req.user.sub, id, body.action);
  }

  @UseGuards(JwtAuthGuard)
  @Post(':id/dev-confirm')
  confirmDev(@Req() req: { user: { sub: string } }, @Param('id') id: string) {
    return this.bookingsService.confirmDevBooking(req.user.sub, id);
  }

  @UseGuards(JwtAuthGuard)
  @Get('my')
  getMyBookings(@Req() req: { user: { sub: string } }) {
    return this.bookingsService.getMyBookings(req.user.sub);
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('OWNER', 'ADMIN')
  @Get('owner')
  getOwnerBookings(@Req() req: { user: { sub: string } }) {
    return this.bookingsService.getOwnerBookings(req.user.sub);
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('OWNER', 'ADMIN')
  @Get('owner/payouts')
  getOwnerPayouts(@Req() req: { user: { sub: string } }) {
    return this.bookingsService.getOwnerPayoutSummary(req.user.sub);
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('OWNER', 'ADMIN')
  @Post('owner/payout-request')
  requestOwnerPayout(
    @Req() req: { user: { sub: string } },
    @Body() body: { amountInr: number },
  ) {
    return this.bookingsService.requestOwnerPayout(req.user.sub, Number(body.amountInr));
  }

  @UseGuards(JwtAuthGuard)
  @Post(':id/review')
  addReview(
    @Req() req: { user: { sub: string } },
    @Param('id') id: string,
    @Body() body: { rating: number; comment?: string },
  ) {
    return this.bookingsService.addReview(req.user.sub, id, body.rating, body.comment);
  }

  @UseGuards(JwtAuthGuard)
  @Post(':id/cancel')
  cancel(@Req() req: { user: { sub: string } }, @Param('id') id: string) {
    return this.bookingsService.cancelBooking(req.user.sub, id);
  }
}
