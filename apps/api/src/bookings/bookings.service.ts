import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import * as crypto from 'crypto';
import { Cron, CronExpression } from '@nestjs/schedule';
import Razorpay from 'razorpay';
import { DatabaseService } from '../db/database.service';
import { RedisService } from '../redis/redis.service';
import { PriceBreakdown, VehicleType } from '@parkingspot/shared';

export interface CreateHoldDto {
  spaceId: string;
  startAt: string;
  endAt: string;
  vehicleRegistration: string;
  vehicleType: VehicleType;
  promoCode?: string;
  includeEvCharging?: boolean;
  includeCarCleaning?: boolean;
  isMonthlyPass?: boolean;
  idempotencyKey?: string;
}

@Injectable()
export class BookingsService {
  private readonly logger = new Logger(BookingsService.name);
  private razorpay: Razorpay | null = null;

  constructor(
    private readonly db: DatabaseService,
    private readonly redis: RedisService,
  ) {
    if (process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET) {
      this.razorpay = new Razorpay({
        key_id: process.env.RAZORPAY_KEY_ID,
        key_secret: process.env.RAZORPAY_KEY_SECRET,
      });
    }
  }

  @Cron(CronExpression.EVERY_MINUTE)
  async cleanupExpiredHoldsAndCompletedBookings() {
    try {
      const expired = await this.db.query(
        `UPDATE bookings SET status = 'EXPIRED', updated_at = NOW()
         WHERE status = 'HOLD' AND hold_expires_at < NOW()`,
      );
      const completed = await this.db.query(
        `UPDATE bookings SET status = 'COMPLETED', updated_at = NOW()
         WHERE status IN ('CONFIRMED', 'CHECKED_IN') AND end_at < NOW()`,
      );
      if ((expired.rowCount || 0) > 0 || (completed.rowCount || 0) > 0) {
        this.logger.log(
          `Cron lifecycle: expired ${expired.rowCount} holds, completed ${completed.rowCount} bookings`,
        );
      }
    } catch (err) {
      this.logger.warn('Cron lifecycle check skipped', err);
    }
  }

  async quote(
    spaceId: string,
    startAt: string,
    endAt: string,
    promoCode?: string,
    includeEvCharging = false,
    isMonthlyPass = false,
    includeCarCleaning = false,
    customerId?: string,
  ): Promise<PriceBreakdown> {
    const start = new Date(startAt);
    const end = new Date(endAt);
    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end <= start) {
      throw new BadRequestException('Invalid startAt or endAt');
    }

    const spaceRes = await this.db.query<{
      hourly_rate_inr: number;
      commission_percent: number;
      ev_charging_cost_inr?: number;
      car_cleaning_cost_inr?: number;
      city?: string;
      locality?: string;
    }>(
      `SELECT ps.hourly_rate_inr, ps.commission_percent, ps.ev_charging_cost_inr, ps.car_cleaning_cost_inr,
              p.city, p.locality
       FROM parking_spaces ps
       JOIN properties p ON p.id = ps.property_id
       WHERE ps.id = $1 AND ps.status = 'APPROVED'`,
      [spaceId],
    );
    if (spaceRes.rows.length === 0) {
      throw new NotFoundException('Approved parking space not found');
    }

    const { hourly_rate_inr, commission_percent, ev_charging_cost_inr, car_cleaning_cost_inr, city, locality } =
      spaceRes.rows[0];
    const hours = Math.max(1, Math.ceil((end.getTime() - start.getTime()) / (1000 * 60 * 60)));
    const rawBaseParking = hours * hourly_rate_inr;
    const baseParkingInr = isMonthlyPass ? Math.round(rawBaseParking * 0.75) : rawBaseParking;
    const evAddonInr = includeEvCharging ? ev_charging_cost_inr || 40 : 0;
    let cleanAddonInr = 0;
    if (includeCarCleaning) {
      const cleanRes = await this.db.query<{ price_inr: number }>(
        `SELECT price_inr FROM car_cleaning_pricing
         WHERE is_active = TRUE
           AND (
             (LOWER(city) = LOWER($1) AND LOWER(locality) = LOWER($2))
             OR (LOWER(city) = LOWER($1) AND locality = '')
             OR (city = 'DEFAULT' AND locality = '')
           )
         ORDER BY CASE WHEN LOWER(city) = LOWER($1) AND LOWER(locality) = LOWER($2) THEN 0 WHEN LOWER(city) = LOWER($1) THEN 1 ELSE 2 END
         LIMIT 1`,
        [city || '', locality || ''],
      );
      cleanAddonInr = cleanRes.rows[0]?.price_inr ?? car_cleaning_cost_inr ?? 150;
    }
    const parkingChargeInr = baseParkingInr + evAddonInr + cleanAddonInr;
    const platformFeeInr = Math.round((parkingChargeInr * commission_percent) / 100);
    const gstInr = Math.round(platformFeeInr * 0.18);

    let discountInr = 0;
    if (promoCode && promoCode.trim()) {
      const promoRes = await this.db.query<{
        discount_percent: number;
        max_discount_inr: number;
      }>(
        `SELECT discount_percent, max_discount_inr FROM promo_codes
         WHERE code = $1 AND is_active = TRUE
           AND (expires_at IS NULL OR expires_at > NOW())
           AND (max_uses IS NULL OR used_count < max_uses)`,
        [promoCode.trim().toUpperCase()],
      );
      if (promoRes.rows.length > 0) {
        const rawDiscount = Math.round((parkingChargeInr * promoRes.rows[0].discount_percent) / 100);
        discountInr = Math.min(rawDiscount, promoRes.rows[0].max_discount_inr);
      }
    }

    let coinsAppliedInr = 0;
    if (customerId) {
      const uRes = await this.db.query<{ coins: number }>(
        `SELECT coins FROM users WHERE id = $1`,
        [customerId],
      );
      const userCoins = uRes.rows[0]?.coins || 0;
      const preCoinTotal = Math.max(1, parkingChargeInr + gstInr - discountInr);
      coinsAppliedInr = Math.min(10, userCoins, Math.max(0, preCoinTotal - 1));
    }

    const totalInr = Math.max(1, parkingChargeInr + gstInr - discountInr - coinsAppliedInr);
    const ownerShareInr = parkingChargeInr - platformFeeInr;

    return {
      hours,
      hourlyRateInr: hourly_rate_inr,
      baseParkingInr,
      evAddonInr,
      cleanAddonInr,
      parkingChargeInr,
      platformFeeInr,
      gstInr,
      discountInr,
      coinsAppliedInr,
      totalInr,
      ownerShareInr,
      commissionPercent: commission_percent,
    };
  }

  async createHoldAndOrder(customerId: string, dto: CreateHoldDto) {
    const start = new Date(dto.startAt);
    const end = new Date(dto.endAt);
    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end <= start) {
      throw new BadRequestException('Invalid booking time range');
    }

    const rawIdempotency =
      dto.idempotencyKey || `${customerId}:${dto.spaceId}:${start.toISOString()}:${end.toISOString()}`;
    const idempotencyKey =
      rawIdempotency.length > 100
        ? crypto.createHash('sha256').update(rawIdempotency).digest('hex')
        : rawIdempotency;

    // Return existing hold/confirmed booking if idempotencyKey matches
    const existing = await this.db.query(
      `SELECT b.*, p.razorpay_order_id FROM bookings b
       LEFT JOIN payments p ON p.booking_id = b.id
       WHERE b.idempotency_key = $1`,
      [idempotencyKey],
    );
    if (existing.rows.length > 0) {
      return {
        booking: existing.rows[0],
        razorpayKeyId: process.env.RAZORPAY_KEY_ID || null,
        razorpayOrderId: existing.rows[0].razorpay_order_id,
        devMode: !this.razorpay,
      };
    }

    // Expire any stale holds for this space before checking availability
    await this.db.query(
      `UPDATE bookings SET status = 'EXPIRED', updated_at = NOW()
       WHERE space_id = $1 AND status = 'HOLD' AND hold_expires_at < NOW()`,
      [dto.spaceId],
    );

    const spaceCheck = await this.db.query<{ supported_vehicles: string[] }>(
      `SELECT supported_vehicles FROM parking_spaces WHERE id = $1 AND status = 'APPROVED'`,
      [dto.spaceId],
    );
    if (spaceCheck.rows.length === 0) {
      throw new NotFoundException('Parking space not found or not approved');
    }
    if (!spaceCheck.rows[0].supported_vehicles.includes(dto.vehicleType)) {
      throw new BadRequestException(`Vehicle type ${dto.vehicleType} is not permitted in this space`);
    }

    const windowCheck = await this.db.query(
      `SELECT 1 FROM availability_windows
       WHERE space_id = $1 AND status = 'ACTIVE' AND start_at <= $2 AND end_at >= $3`,
      [dto.spaceId, start.toISOString(), end.toISOString()],
    );
    if (windowCheck.rows.length === 0) {
      throw new ConflictException('Space is not available during the requested window');
    }

    const blockCheck = await this.db.query(
      `SELECT 1 FROM availability_blocks
       WHERE space_id = $1 AND tstzrange(start_at, end_at, '[)') && tstzrange($2::timestamptz, $3::timestamptz, '[)')`,
      [dto.spaceId, start.toISOString(), end.toISOString()],
    );
    if (blockCheck.rows.length > 0) {
      throw new ConflictException('Owner has blocked this time period');
    }

    const lockKey = `hold:${dto.spaceId}:${start.getTime()}:${end.getTime()}`;
    const acquired = await this.redis.acquireHoldLock(lockKey, customerId, 300);
    if (!acquired) {
      throw new ConflictException('Another driver is currently checking out this slot');
    }

    const pricing = await this.quote(
      dto.spaceId,
      dto.startAt,
      dto.endAt,
      dto.promoCode,
      Boolean(dto.includeEvCharging),
      Boolean(dto.isMonthlyPass),
      Boolean(dto.includeCarCleaning),
      customerId,
    );
    const bookingCode = `PS-BKG-${Math.floor(100000 + Math.random() * 900000)}`;

    try {
      const booking = await this.db.transaction(async (client) => {
        const bRes = await client.query(
          `
          INSERT INTO bookings (
            booking_code, customer_id, space_id, vehicle_registration, vehicle_type,
            start_at, end_at, status, parking_charge_inr, platform_fee_inr, gst_inr,
            total_inr, owner_share_inr, include_ev_charging, include_car_cleaning,
            coins_used, idempotency_key, hold_expires_at
          )
          VALUES ($1, $2, $3, $4, $5, $6, $7, 'HOLD', $8, $9, $10, $11, $12, $13, $14, $15, $16, NOW() + INTERVAL '5 minutes')
          RETURNING *
          `,
          [
            bookingCode,
            customerId,
            dto.spaceId,
            dto.vehicleRegistration.toUpperCase(),
            dto.vehicleType,
            start.toISOString(),
            end.toISOString(),
            pricing.parkingChargeInr,
            pricing.platformFeeInr,
            pricing.gstInr,
            pricing.totalInr,
            pricing.ownerShareInr,
            Boolean(dto.includeEvCharging),
            Boolean(dto.includeCarCleaning),
            pricing.coinsAppliedInr || 0,
            idempotencyKey,
          ],
        );

        let razorpayOrderId = `order_dev_${bookingCode}`;
        if (this.razorpay) {
          const order = await this.razorpay.orders.create({
            amount: pricing.totalInr * 100, // paise
            currency: 'INR',
            receipt: bookingCode,
            notes: { bookingId: bRes.rows[0].id },
          });
          razorpayOrderId = order.id;
        }

        await client.query(
          `INSERT INTO payments (booking_id, provider, razorpay_order_id, amount_inr, status)
           VALUES ($1, 'RAZORPAY', $2, $3, 'PENDING')`,
          [bRes.rows[0].id, razorpayOrderId, pricing.totalInr],
        );

        return { ...bRes.rows[0], razorpay_order_id: razorpayOrderId };
      });

      return {
        booking,
        razorpayKeyId: process.env.RAZORPAY_KEY_ID || null,
        razorpayOrderId: booking.razorpay_order_id,
        devMode: !this.razorpay,
      };
    } catch (err: unknown) {
      await this.redis.releaseLock(lockKey);
      if (typeof err === 'object' && err !== null && 'code' in err && (err as { code: string }).code === '23P01') {
        throw new ConflictException('This time slot was just reserved by another driver');
      }
      throw err;
    }
  }

  async handleRazorpayWebhook(rawBody: string, signature: string) {
    const secret = process.env.RAZORPAY_WEBHOOK_SECRET;
    if (secret) {
      const expected = crypto
        .createHmac('sha256', secret)
        .update(rawBody)
        .digest('hex');
      if (expected !== signature) {
        throw new UnauthorizedException('Invalid Razorpay webhook signature');
      }
    }

    const event = JSON.parse(rawBody);
    if (event.event === 'payment.captured' || event.event === 'order.paid') {
      const paymentEntity = event.payload?.payment?.entity;
      const orderId: string | undefined = paymentEntity?.order_id;
      const paymentId: string | undefined = paymentEntity?.id;
      if (orderId) {
        await this.confirmBookingByOrderId(orderId, paymentId || `pay_${Date.now()}`);
      }
    }
    return { received: true };
  }

  async verifyRazorpayPayment(
    customerId: string,
    body: {
      razorpayOrderId: string;
      razorpayPaymentId: string;
      razorpaySignature: string;
    },
  ) {
    const secret = process.env.RAZORPAY_KEY_SECRET;
    if (!secret) {
      throw new BadRequestException('Razorpay secret not configured');
    }
    const expected = crypto
      .createHmac('sha256', secret)
      .update(`${body.razorpayOrderId}|${body.razorpayPaymentId}`)
      .digest('hex');

    if (expected !== body.razorpaySignature) {
      throw new UnauthorizedException('Invalid Razorpay payment signature');
    }

    const ownerCheck = await this.db.query(
      `SELECT 1 FROM payments p JOIN bookings b ON b.id = p.booking_id
       WHERE p.razorpay_order_id = $1 AND b.customer_id = $2`,
      [body.razorpayOrderId, customerId],
    );
    if (ownerCheck.rows.length === 0) {
      throw new NotFoundException('Booking order not found for user');
    }

    return this.confirmBookingByOrderId(body.razorpayOrderId, body.razorpayPaymentId);
  }

  async verifyQrPass(qrToken: string) {
    const res = await this.db.query(
      `
      SELECT b.booking_code, b.status, b.vehicle_registration, b.vehicle_type,
             b.start_at, b.end_at, ps.slot_reference, ps.title AS space_title,
             p.society_name
      FROM bookings b
      JOIN parking_spaces ps ON ps.id = b.space_id
      JOIN properties p ON p.id = ps.property_id
      WHERE b.qr_token = $1 OR b.booking_code = $1
      `,
      [qrToken.trim().toUpperCase()],
    );
    if (res.rows.length === 0) {
      throw new NotFoundException('No booking found for this QR/Booking code');
    }
    const row = res.rows[0];
    const now = new Date();
    const start = new Date(row.start_at);
    const end = new Date(row.end_at);
    const isWithinWindow = now >= new Date(start.getTime() - 30 * 60000) && now <= end;

    return {
      ...row,
      isValidForEntry: row.status === 'CONFIRMED' && isWithinWindow,
    };
  }

  async guardCheckInOut(qrToken: string, action: 'CHECK_IN' | 'CHECK_OUT') {
    const token = qrToken.trim().toUpperCase();
    const nextStatus = action === 'CHECK_IN' ? 'CHECKED_IN' : 'COMPLETED';
    const expectedCurrent = action === 'CHECK_IN' ? 'CONFIRMED' : 'CHECKED_IN';
    const res = await this.db.query(
      `UPDATE bookings SET status = $2, updated_at = NOW()
       WHERE (qr_token = $1 OR booking_code = $1) AND status = $3
       RETURNING id, booking_code, status`,
      [token, nextStatus, expectedCurrent],
    );
    if (res.rows.length === 0) {
      throw new BadRequestException(
        `Booking must be ${expectedCurrent} to perform ${action}`,
      );
    }
    return res.rows[0];
  }

  private signQrToken(bookingCode: string, verificationCode: string): string {
    const secret =
      process.env.QR_SIGNING_SECRET ||
      process.env.JWT_SECRET ||
      'cityparking-qr-secret';
    const payload = `${bookingCode}.${verificationCode}`;
    const sig = crypto
      .createHmac('sha256', secret)
      .update(payload)
      .digest('hex')
      .slice(0, 16)
      .toUpperCase();
    return `CP1.${payload}.${sig}`;
  }

  private verifySignedQrToken(raw: string): { bookingCode: string; verificationCode: string } | null {
    const trimmed = raw.trim().toUpperCase();
    if (!trimmed.startsWith('CP1.')) return null;
    const parts = trimmed.split('.');
    if (parts.length !== 4) {
      throw new UnauthorizedException('Malformed City Parking QR pass');
    }
    const [, bookingCode, verificationCode, sig] = parts;
    const expected = this.signQrToken(bookingCode, verificationCode).split('.')[3];
    if (sig !== expected) {
      throw new UnauthorizedException('Invalid or tampered QR signature');
    }
    return { bookingCode, verificationCode };
  }

  async ownerVerifyCustomer(ownerId: string, queryText: string) {
    const signed = this.verifySignedQrToken(queryText);
    const q = signed ? signed.verificationCode : queryText.trim().toUpperCase();
    const res = await this.db.query(
      `
      SELECT b.id, b.booking_code, b.verification_code, b.qr_token, b.status,
             b.vehicle_registration, b.vehicle_type, b.start_at, b.end_at,
             b.checked_in_at, b.checked_out_at,
             ps.slot_reference, ps.title AS space_title,
             u.name AS customer_name, u.mobile AS customer_mobile
      FROM bookings b
      JOIN parking_spaces ps ON ps.id = b.space_id
      JOIN users u ON u.id = b.customer_id
      WHERE ps.owner_id = $1
        AND (
          UPPER(COALESCE(b.verification_code, '')) = $2
          OR UPPER(COALESCE(b.qr_token, '')) = $2
          OR UPPER(b.booking_code) = $2
          OR UPPER(REPLACE(b.vehicle_registration, ' ', '')) = REPLACE($2, ' ', '')
          OR u.mobile ILIKE $3
        )
      ORDER BY b.created_at DESC
      LIMIT 5
      `,
      [ownerId, q, `%${queryText.trim()}%`],
    );
    return res.rows;
  }

  async ownerCheckInOut(ownerId: string, bookingId: string, action: 'CHECK_IN' | 'CHECK_OUT') {
    const nextStatus = action === 'CHECK_IN' ? 'CHECKED_IN' : 'COMPLETED';
    const expectedCurrent = action === 'CHECK_IN' ? 'CONFIRMED' : 'CHECKED_IN';
    const timeCol = action === 'CHECK_IN' ? 'checked_in_at = NOW(),' : 'checked_out_at = NOW(),';
    const res = await this.db.query(
      `UPDATE bookings b SET status = $3, ${timeCol} updated_at = NOW()
       FROM parking_spaces ps
       WHERE b.space_id = ps.id AND b.id = $1 AND ps.owner_id = $2 AND b.status = $4
       RETURNING b.id, b.booking_code, b.status, b.checked_in_at, b.checked_out_at`,
      [bookingId, ownerId, nextStatus, expectedCurrent],
    );
    if (res.rows.length === 0) {
      throw new BadRequestException(`Booking must be ${expectedCurrent} to perform ${action}`);
    }
    return res.rows[0];
  }

  async confirmDevBooking(customerId: string, bookingId: string) {
    if (this.razorpay) {
      throw new BadRequestException('Dev confirmation is disabled when live Razorpay keys are configured');
    }
    const res = await this.db.query<{ razorpay_order_id: string }>(
      `SELECT p.razorpay_order_id FROM payments p
       JOIN bookings b ON b.id = p.booking_id
       WHERE b.id = $1 AND b.customer_id = $2`,
      [bookingId, customerId],
    );
    if (res.rows.length === 0) throw new NotFoundException('Booking not found');
    return this.confirmBookingByOrderId(res.rows[0].razorpay_order_id, `pay_dev_${Date.now()}`);
  }

  private async confirmBookingByOrderId(orderId: string, paymentId: string) {
    return this.db.transaction(async (client) => {
      const payRes = await client.query<{ booking_id: string }>(
        `UPDATE payments SET status = 'CAPTURED', razorpay_payment_id = $2, updated_at = NOW()
         WHERE razorpay_order_id = $1 RETURNING booking_id`,
        [orderId, paymentId],
      );
      if (payRes.rows.length === 0) {
        throw new NotFoundException('Payment record not found');
      }

      const bookingId = payRes.rows[0].booking_id;
      const existingRes = await client.query<{ booking_code: string }>(
        `SELECT booking_code FROM bookings WHERE id = $1`,
        [bookingId],
      );
      const bCode = existingRes.rows[0]?.booking_code || bookingId.slice(0, 8).toUpperCase();
      const verificationCode = crypto
        .randomBytes(4)
        .toString('hex')
        .toUpperCase()
        .slice(0, 6);
      const qrToken = this.signQrToken(bCode, verificationCode);

      const bRes = await client.query<{
        id: string;
        booking_code: string;
        customer_id: string;
        space_id: string;
        qr_token: string;
        verification_code: string;
        vehicle_registration: string;
        total_inr: number;
        coins_used: number;
        start_at: string;
        end_at: string;
      }>(
        `UPDATE bookings SET status = 'CONFIRMED', qr_token = $2, verification_code = $3, hold_expires_at = NULL, updated_at = NOW()
         WHERE id = $1 RETURNING *`,
        [bookingId, qrToken, verificationCode],
      );
      const b = bRes.rows[0];
      if (b.coins_used > 0) {
        await client.query(
          `UPDATE users SET coins = GREATEST(0, coins - $2) WHERE id = $1`,
          [b.customer_id, b.coins_used],
        );
        await client.query(
          `INSERT INTO wallet_transactions (user_id, type, amount_coins, description, reference_id)
           VALUES ($1, 'DEBIT', $2, $3, $4)`,
          [b.customer_id, b.coins_used, `Redeemed on booking ${b.booking_code}`, b.booking_code],
        );
      }
      await client.query(
        `INSERT INTO notifications (user_id, title, body) VALUES ($1, $2, $3)`,
        [
          b.customer_id,
          `Booking ${b.booking_code} Confirmed`,
          `Vehicle: ${b.vehicle_registration}. Entry Code: ${verificationCode}.`,
        ],
      );
      const ownerRes = await client.query<{
        owner_id: string;
        owner_email: string | null;
        owner_name: string;
        title: string;
        slot_reference: string;
        society_name: string;
      }>(
        `SELECT ps.owner_id, u.email AS owner_email, u.name AS owner_name, ps.title, ps.slot_reference, p.society_name
         FROM parking_spaces ps
         JOIN properties p ON p.id = ps.property_id
         JOIN users u ON u.id = ps.owner_id
         WHERE ps.id = $1`,
        [b.space_id],
      );
      if (ownerRes.rows.length > 0) {
        await client.query(
          `INSERT INTO notifications (user_id, title, body) VALUES ($1, $2, $3)`,
          [
            ownerRes.rows[0].owner_id,
            `New Reservation ${b.booking_code}`,
            `Your space "${ownerRes.rows[0].title}" has a confirmed booking (${b.vehicle_registration}).`,
          ],
        );
      }
      const custRes = await client.query<{
        email: string | null;
        name: string;
        referred_by: string | null;
        referral_rewarded: boolean;
      }>(
        `SELECT email, name, referred_by, referral_rewarded FROM users WHERE id = $1`,
        [b.customer_id],
      );
      const cust = custRes.rows[0];
      if (cust?.referred_by && !cust.referral_rewarded) {
        const refAward = await client.query<{ id: string }>(
          `UPDATE users SET coins = coins + 50 WHERE referral_code = $1 RETURNING id`,
          [cust.referred_by],
        );
        if (refAward.rows.length > 0) {
          await client.query(
            `UPDATE users SET coins = coins + 25, referral_rewarded = TRUE WHERE id = $1`,
            [b.customer_id],
          );
          await client.query(
            `INSERT INTO wallet_transactions (user_id, type, amount_coins, description, reference_id)
             VALUES ($1, 'CREDIT', 50, $2, $3), ($4, 'CREDIT', 25, $5, $3)`,
            [
              refAward.rows[0].id,
              `Referral bonus: ${cust.name} completed 1st booking`,
              b.booking_code,
              b.customer_id,
              'Welcome referral bonus on 1st booking',
            ],
          );
          await client.query(
            `INSERT INTO notifications (user_id, title, body) VALUES ($1, $2, $3)`,
            [
              refAward.rows[0].id,
              'Referral Reward Earned (+50 Coins)',
              `${cust.name} completed their first booking using your referral code!`,
            ],
          );
        }
      }
      const spaceInfo = ownerRes.rows[0];
      const windowStr = `${new Date(b.start_at).toLocaleString('en-IN')} → ${new Date(b.end_at).toLocaleString('en-IN')}`;
      if (process.env.RESEND_API_KEY && cust?.email) {
        fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            from: process.env.RESEND_FROM_EMAIL || 'City Parking India <onboarding@resend.dev>',
            to: [cust.email],
            subject: `Booking Confirmed: ${b.booking_code} | Entry Code: ${verificationCode}`,
            html: `
              <div style="font-family:sans-serif;max-width:540px;margin:0 auto;padding:20px;border:1px solid #e2e8f0;border-radius:12px;">
                <h2 style="color:#0A2E5C;margin-top:0;">Booking Confirmed — ${b.booking_code}</h2>
                <p>Hi ${cust.name},</p>
                <p>Your parking reservation is confirmed with the details below:</p>
                <table style="width:100%;font-size:13px;border-collapse:collapse;margin:12px 0;">
                  <tr><td style="padding:6px 0;color:#64748b;">Booking Code</td><td style="font-weight:700;">${b.booking_code}</td></tr>
                  <tr><td style="padding:6px 0;color:#64748b;">Location</td><td><strong>${spaceInfo?.society_name || ''}</strong> — ${spaceInfo?.title || ''} (Slot <strong>${spaceInfo?.slot_reference || ''}</strong>)</td></tr>
                  <tr><td style="padding:6px 0;color:#64748b;">Vehicle No.</td><td style="font-weight:700;">${b.vehicle_registration}</td></tr>
                  <tr><td style="padding:6px 0;color:#64748b;">Date &amp; Time</td><td>${windowStr}</td></tr>
                  <tr><td style="padding:6px 0;color:#64748b;">Total Paid</td><td style="font-weight:700;">₹${b.total_inr}</td></tr>
                </table>
                <div style="background:#f0fdf4;border:1px solid #bbf7d0;padding:14px;border-radius:10px;text-align:center;margin:14px 0;">
                  <div style="font-size:11px;color:#166534;font-weight:700;text-transform:uppercase;">Verification / Entry Code</div>
                  <div style="font-size:26px;font-weight:800;letter-spacing:5px;color:#0A2E5C;margin-top:4px;">${verificationCode}</div>
                </div>
                <p style="font-size:12px;color:#475569;">Please share your vehicle number and this booking code at arrival. Need help? Email cityparkingindia@gmail.com.</p>
              </div>
            `,
          }),
        }).catch((err) => this.logger.warn(`Failed to send driver confirmation email: ${err}`));
      }
      if (process.env.RESEND_API_KEY && spaceInfo?.owner_email) {
        fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            from: process.env.RESEND_FROM_EMAIL || 'City Parking India <onboarding@resend.dev>',
            to: [spaceInfo.owner_email],
            subject: `New Parking Booking ${b.booking_code} — ${b.vehicle_registration}`,
            html: `
              <div style="font-family:sans-serif;max-width:540px;margin:0 auto;padding:20px;border:1px solid #e2e8f0;border-radius:12px;">
                <h2 style="color:#0A2E5C;margin-top:0;">New Confirmed Booking — ${b.booking_code}</h2>
                <p>Hi ${spaceInfo.owner_name},</p>
                <p>A driver has booked your parking slot <strong>${spaceInfo.title} (Slot ${spaceInfo.slot_reference})</strong>.</p>
                <ul style="font-size:13px;color:#334155;">
                  <li><strong>Driver:</strong> ${cust?.name || 'Customer'}</li>
                  <li><strong>Vehicle Number:</strong> ${b.vehicle_registration}</li>
                  <li><strong>Schedule:</strong> ${windowStr}</li>
                  <li><strong>Entry Code:</strong> ${verificationCode}</li>
                </ul>
                <p style="font-size:12px;color:#475569;">You can verify the driver using their vehicle number (${b.vehicle_registration}) or booking code.</p>
              </div>
            `,
          }),
        }).catch((err) => this.logger.warn(`Failed to send owner confirmation email: ${err}`));
      }
      this.logger.log(`Booking ${b.booking_code} CONFIRMED via Razorpay ${paymentId}`);
      return b;
    });
  }

  async getMyBookings(customerId: string) {
    const res = await this.db.query(
      `
      SELECT b.*, ps.title AS space_title, ps.slot_reference, ps.access_instructions,
             p.society_name, p.address, p.locality, p.city, p.lat, p.lng, p.visitor_rules
      FROM bookings b
      JOIN parking_spaces ps ON ps.id = b.space_id
      JOIN properties p ON p.id = ps.property_id
      WHERE b.customer_id = $1
      ORDER BY b.created_at DESC
      `,
      [customerId],
    );
    return res.rows;
  }

  async getOwnerBookings(ownerId: string) {
    const res = await this.db.query(
      `
      SELECT b.*, ps.title AS space_title, ps.slot_reference, u.name AS customer_name
      FROM bookings b
      JOIN parking_spaces ps ON ps.id = b.space_id
      JOIN users u ON u.id = b.customer_id
      WHERE ps.owner_id = $1
      ORDER BY b.start_at DESC
      `,
      [ownerId],
    );
    return res.rows;
  }

  async getOwnerPayoutSummary(ownerId: string) {
    const totalsRes = await this.db.query<{
      gross_inr: string;
      fees_inr: string;
      net_payable_inr: string;
    }>(
      `
      SELECT
        COALESCE(SUM(b.parking_charge_inr), 0)::text AS gross_inr,
        COALESCE(SUM(b.platform_fee_inr), 0)::text AS fees_inr,
        COALESCE(SUM(b.owner_share_inr), 0)::text AS net_payable_inr
      FROM bookings b
      JOIN parking_spaces ps ON ps.id = b.space_id
      WHERE ps.owner_id = $1 AND b.status IN ('CONFIRMED', 'CHECKED_IN', 'COMPLETED')
      `,
      [ownerId],
    );

    const paidRes = await this.db.query<{ paid_inr: string }>(
      `SELECT COALESCE(SUM(net_inr), 0)::text AS paid_inr FROM payouts WHERE owner_id = $1 AND status = 'PAID'`,
      [ownerId],
    );

    const historyRes = await this.db.query(
      `SELECT * FROM payouts WHERE owner_id = $1 ORDER BY created_at DESC LIMIT 50`,
      [ownerId],
    );
    const reqRes = await this.db.query(
      `SELECT * FROM payout_requests WHERE owner_id = $1 ORDER BY created_at DESC LIMIT 50`,
      [ownerId],
    );

    const totalNet = Number(totalsRes.rows[0].net_payable_inr);
    const totalPaid = Number(paidRes.rows[0].paid_inr);

    return {
      grossInr: Number(totalsRes.rows[0].gross_inr),
      feesInr: Number(totalsRes.rows[0].fees_inr),
      totalEarnedInr: totalNet,
      paidInr: totalPaid,
      pendingInr: Math.max(0, totalNet - totalPaid),
      payouts: historyRes.rows,
      payoutRequests: reqRes.rows,
    };
  }

  async requestOwnerPayout(ownerId: string, amountInr: number) {
    if (!Number.isFinite(amountInr) || amountInr <= 0) {
      throw new BadRequestException('Payout amount must be greater than ₹0');
    }
    const summary = await this.getOwnerPayoutSummary(ownerId);
    if (amountInr > summary.pendingInr) {
      throw new BadRequestException(`Requested amount exceeds pending balance (₹${summary.pendingInr})`);
    }
    const res = await this.db.query(
      `INSERT INTO payout_requests (owner_id, amount_inr, status) VALUES ($1, $2, 'PENDING') RETURNING *`,
      [ownerId, Math.round(amountInr)],
    );
    await this.db.query(
      `INSERT INTO audit_logs (actor_id, action, entity_type, entity_id, metadata)
       VALUES ($1, 'OWNER_PAYOUT_REQUESTED', 'PAYOUT_REQUEST', $2, $3)`,
      [ownerId, res.rows[0].id, JSON.stringify({ amountInr: Math.round(amountInr) })],
    );
    return res.rows[0];
  }

  async cancelBooking(userId: string, bookingId: string) {
    return this.db.transaction(async (client) => {
      const bRes = await client.query<{
        id: string;
        booking_code: string;
        status: string;
        start_at: string;
      }>(
        `UPDATE bookings SET status = 'CANCELLED', updated_at = NOW()
         WHERE id = $1 AND customer_id = $2 AND status IN ('HOLD', 'CONFIRMED')
         RETURNING id, booking_code, status, start_at`,
        [bookingId, userId],
      );
      if (bRes.rows.length === 0) {
        throw new NotFoundException('Cancellable booking not found');
      }

      const hoursUntilStart =
        (new Date(bRes.rows[0].start_at).getTime() - Date.now()) / (1000 * 60 * 60);
      const refundPercent = hoursUntilStart >= 2 ? 100 : hoursUntilStart > 0 ? 50 : 0;
      let refundAmountInr = 0;

      const payRes = await client.query<{
        id: string;
        razorpay_payment_id: string | null;
        amount_inr: number;
        status: string;
      }>(
        `SELECT id, razorpay_payment_id, amount_inr, status FROM payments WHERE booking_id = $1`,
        [bookingId],
      );

      if (payRes.rows.length > 0 && payRes.rows[0].status === 'CAPTURED') {
        const pay = payRes.rows[0];
        refundAmountInr = Math.round((pay.amount_inr * refundPercent) / 100);
        let refundRef =
          refundAmountInr > 0 ? `rfnd_dev_${Date.now()}` : 'NO_REFUND_LATE_CANCEL';
        if (
          refundAmountInr > 0 &&
          this.razorpay &&
          pay.razorpay_payment_id &&
          !pay.razorpay_payment_id.startsWith('pay_dev_')
        ) {
          try {
            const refund = await this.razorpay.payments.refund(pay.razorpay_payment_id, {
              amount: refundAmountInr * 100,
            });
            refundRef = refund.id;
          } catch (err) {
            this.logger.warn(`Razorpay refund API failed for ${pay.razorpay_payment_id}`, err);
          }
        }
        await client.query(
          `UPDATE payments SET status = $2, refund_reference = $3, updated_at = NOW() WHERE id = $1`,
          [pay.id, refundAmountInr > 0 ? 'REFUNDED' : 'CAPTURED', refundRef],
        );
      }

      await client.query(
        `INSERT INTO audit_logs (actor_id, action, entity_type, entity_id, metadata)
         VALUES ($1, 'BOOKING_CANCELLED', 'BOOKING', $2, $3)`,
        [
          userId,
          bookingId,
          JSON.stringify({
            bookingCode: bRes.rows[0].booking_code,
            refundPercent,
            refundAmountInr,
          }),
        ],
      );

      return { ...bRes.rows[0], refundPercent, refundAmountInr };
    });
  }

  async addReview(
    customerId: string,
    bookingId: string,
    rating: number,
    comment?: string,
  ) {
    if (rating < 1 || rating > 5) {
      throw new BadRequestException('Rating must be between 1 and 5');
    }
    const bRes = await this.db.query<{ space_id: string }>(
      `SELECT space_id FROM bookings WHERE id = $1 AND customer_id = $2 AND status IN ('CONFIRMED', 'COMPLETED')`,
      [bookingId, customerId],
    );
    if (bRes.rows.length === 0) {
      throw new NotFoundException('Confirmed booking not found for review');
    }
    const res = await this.db.query(
      `INSERT INTO reviews (booking_id, space_id, customer_id, rating, comment)
       VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (booking_id) DO UPDATE SET rating = $4, comment = $5
       RETURNING *`,
      [bookingId, bRes.rows[0].space_id, customerId, rating, comment?.trim() || null],
    );
    return res.rows[0];
  }
}
