import { describe, it } from 'node:test';
import * as assert from 'node:assert/strict';
import * as crypto from 'crypto';
import { BookingsService } from './bookings.service';
import { RedisService } from '../redis/redis.service';

describe('BookingsService & Concurrency Controls', () => {
  it('computes accurate quote breakdown with 18% GST on platform fee', async () => {
    const mockDb = {
      query: async () => ({
        rows: [{ hourly_rate_inr: 25, commission_percent: 20 }],
      }),
    };
    const mockRedis = new RedisService();
    const service = new BookingsService(mockDb as never, mockRedis);
    try {
      const start = new Date('2026-12-15T10:00:00Z').toISOString();
      const end = new Date('2026-12-15T14:00:00Z').toISOString(); // 4 hours

      const quote = await service.quote('space-1', start, end);
      assert.equal(quote.parkingChargeInr, 100);
      assert.equal(quote.platformFeeInr, 20);
      assert.equal(quote.gstInr, 4); // 18% of 20 = 3.6 -> 4
      assert.equal(quote.totalInr, 104);
      assert.equal(quote.ownerShareInr, 80);
    } finally {
      await mockRedis.onModuleDestroy();
    }
  });

  it('prevents two drivers from acquiring the same checkout hold simultaneously', async () => {
    const redis = new RedisService();
    try {
      const key = `hold:test-space:${Date.now()}`;
      const [first, second] = await Promise.all([
        redis.acquireHoldLock(key, 'driver-1', 60),
        redis.acquireHoldLock(key, 'driver-2', 60),
      ]);
      assert.equal(Number(first) + Number(second), 1);
      await redis.releaseLock(key);
    } finally {
      await redis.onModuleDestroy();
    }
  });

  it('rejects invalid Razorpay webhook signatures', async () => {
    process.env.RAZORPAY_WEBHOOK_SECRET = 'test_webhook_secret';
    const mockDb = { query: async () => ({ rows: [] }) };
    const mockRedis = new RedisService();
    const service = new BookingsService(mockDb as never, mockRedis);
    try {
      await assert.rejects(
        () => service.handleRazorpayWebhook('{"event":"payment.captured"}', 'bad_sig'),
        /Invalid Razorpay webhook signature/,
      );

      const validBody = '{"event":"ping"}';
      const validSig = crypto
        .createHmac('sha256', 'test_webhook_secret')
        .update(validBody)
        .digest('hex');
      const res = await service.handleRazorpayWebhook(validBody, validSig);
      assert.deepEqual(res, { received: true });
    } finally {
      delete process.env.RAZORPAY_WEBHOOK_SECRET;
      await mockRedis.onModuleDestroy();
    }
  });

  it('rejects tampered HMAC QR passes and accepts valid signed QR passes', async () => {
    process.env.QR_SIGNING_SECRET = 'test_qr_secret';
    const mockDb = {
      query: async () => ({ rows: [{ id: 'b1', booking_code: 'BK100', verification_code: 'AB12CD' }] }),
    };
    const mockRedis = new RedisService();
    const service = new BookingsService(mockDb as never, mockRedis);
    try {
      await assert.rejects(
        () => service.ownerVerifyCustomer('owner-1', 'CP1.BK100.AB12CD.0000000000000000'),
        /Invalid or tampered QR signature/,
      );

      const expectedSig = crypto
        .createHmac('sha256', 'test_qr_secret')
        .update('BK100.AB12CD')
        .digest('hex')
        .slice(0, 16)
        .toUpperCase();
      const rows = await service.ownerVerifyCustomer(
        'owner-1',
        `CP1.BK100.AB12CD.${expectedSig}`,
      );
      assert.equal(rows.length, 1);
    } finally {
      delete process.env.QR_SIGNING_SECRET;
      await mockRedis.onModuleDestroy();
    }
  });
});
