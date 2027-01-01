import {
  BadRequestException,
  ConflictException,
  HttpException,
  HttpStatus,
  Injectable,
  Logger,
  UnauthorizedException,
} from '@nestjs/common';
import * as crypto from 'crypto';
import { JwtService } from '@nestjs/jwt';
import { DatabaseService } from '../db/database.service';
import { RedisService } from '../redis/redis.service';
import { EmailService } from '../email/email.service';
import { UserRole } from '@parkingspot/shared';

export interface UserRow {
  id: string;
  role: UserRole;
  name: string;
  mobile: string;
  email: string | null;
  profile_photo_url?: string | null;
  referral_code?: string | null;
  coins?: number;
}

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private readonly db: DatabaseService,
    private readonly redis: RedisService,
    private readonly jwtService: JwtService,
    private readonly emailService: EmailService,
  ) {}

  private hashPassword(password: string): string {
    const salt = crypto.randomBytes(16).toString('hex');
    const derived = crypto.scryptSync(password, salt, 64).toString('hex');
    return `${salt}:${derived}`;
  }

  private verifyPassword(password: string, stored: string): boolean {
    const [salt, key] = stored.split(':');
    if (!salt || !key) return false;
    const derived = crypto.scryptSync(password, salt, 64).toString('hex');
    return crypto.timingSafeEqual(Buffer.from(key, 'hex'), Buffer.from(derived, 'hex'));
  }

  async signup(body: {
    name: string;
    mobile: string;
    email?: string;
    password: string;
    role?: UserRole;
    otp?: string;
    referredBy?: string;
  }) {
    const mobile = body.mobile.trim();
    const email = body.email?.trim().toLowerCase() || null;
    if (!body.name?.trim() || !mobile || !email || !body.password || body.password.length < 6) {
      throw new BadRequestException('Name, mobile, email, and password (min 6 chars) are required');
    }
    if (!body.otp?.trim()) {
      throw new BadRequestException('Please enter and verify the Email OTP before creating your account');
    }

    const failKey = `otp_fail:${email}`;
    const fails = Number((await this.redis.getValue(failKey)) || '0');
    if (fails >= 5) {
      throw new HttpException('Too many failed OTP attempts. Request a new OTP in 5 minutes.', HttpStatus.TOO_MANY_REQUESTS);
    }

    const stored =
      (await this.redis.getValue(`otp:${email}`)) ||
      (await this.redis.getValue(`otp:${mobile}`));
    const isMockBypass = (process.env.OTP_PROVIDER || 'mock') === 'mock' && body.otp.trim() === '123456';
    if (!isMockBypass && (!stored || stored !== body.otp.trim())) {
      await this.redis.setValue(failKey, String(fails + 1), 300);
      throw new UnauthorizedException('Invalid or expired verification OTP');
    }
    await this.redis.releaseLock(`otp:${email}`);
    await this.redis.releaseLock(`otp:${mobile}`);
    await this.redis.releaseLock(failKey);

    const existing = await this.db.query(
      `SELECT id FROM users WHERE mobile = $1 OR ($2::text IS NOT NULL AND email = $2)`,
      [mobile, email],
    );
    if (existing.rows.length > 0) {
      throw new ConflictException('Account already exists with this mobile or email. Please Sign In.');
    }

    const assignedRole: UserRole = body.role === 'OWNER' ? 'OWNER' : 'CUSTOMER';
    const passwordHash = this.hashPassword(body.password);
    const referralCode = `CITY-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
    const refInput = body.referredBy?.trim().toUpperCase() || null;
    let validReferrerCode: string | null = null;
    if (refInput) {
      const refCheck = await this.db.query(`SELECT referral_code FROM users WHERE referral_code = $1`, [refInput]);
      if (refCheck.rows.length > 0) {
        validReferrerCode = refCheck.rows[0].referral_code;
      }
    }

    const inserted = await this.db.query<UserRow>(
      `INSERT INTO users (role, name, mobile, email, password_hash, referral_code, referred_by, coins)
       VALUES ($1, $2, $3, $4, $5, $6, $7, 0)
       RETURNING id, role, name, mobile, email, profile_photo_url, referral_code, coins`,
      [assignedRole, body.name.trim(), mobile, email, passwordHash, referralCode, validReferrerCode],
    );
    const user = inserted.rows[0];
    if (assignedRole === 'OWNER') {
      await this.db.query(
        'INSERT INTO owner_profiles (user_id) VALUES ($1) ON CONFLICT DO NOTHING',
        [user.id],
      );
    }

    const accessToken = await this.jwtService.signAsync({
      sub: user.id,
      role: user.role,
      mobile: user.mobile,
    });
    return { accessToken, user };
  }

  async loginWithPassword(identifier: string, password: string) {
    const id = identifier.trim();
    const failKey = `login_fail:${id.toLowerCase()}`;
    const fails = Number((await this.redis.getValue(failKey)) || '0');
    if (fails >= 5) {
      throw new HttpException('Too many failed login attempts. Please wait 5 minutes.', HttpStatus.TOO_MANY_REQUESTS);
    }
    const res = await this.db.query<UserRow & { password_hash: string | null }>(
      `SELECT id, role, name, mobile, email, profile_photo_url, referral_code, coins, password_hash FROM users
       WHERE mobile = $1 OR LOWER(email) = LOWER($1)
       LIMIT 1`,
      [id],
    );
    if (res.rows.length === 0 || !res.rows[0].password_hash) {
      await this.redis.setValue(failKey, String(fails + 1), 300);
      throw new UnauthorizedException('Invalid credentials or password not set (use OTP Sign In)');
    }
    if (!this.verifyPassword(password, res.rows[0].password_hash)) {
      await this.redis.setValue(failKey, String(fails + 1), 300);
      throw new UnauthorizedException('Invalid mobile/email or password');
    }
    await this.redis.releaseLock(failKey);
    const { password_hash: _, ...user } = res.rows[0];
    const accessToken = await this.jwtService.signAsync({
      sub: user.id,
      role: user.role,
      mobile: user.mobile,
    });
    return { accessToken, user };
  }

  async requestOtp(identifier: string, email?: string) {
    const normalized = identifier.trim();
    const rateKey = `otp_rate:${normalized}`;
    const existingCount = Number((await this.redis.getValue(rateKey)) || '0');
    if (existingCount >= 5) {
      throw new HttpException(
        'Too many OTP requests. Please wait a few minutes.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
    await this.redis.setValue(rateKey, String(existingCount + 1), 300);

    const targetEmail = email?.trim() || (normalized.includes('@') ? normalized : undefined);
    const provider = process.env.OTP_PROVIDER || 'mock';
    const otp =
      provider === 'mock'
        ? '123456'
        : Math.floor(100000 + Math.random() * 900000).toString();

    await this.redis.setValue(`otp:${normalized}`, otp, 300);
    if (targetEmail) {
      await this.redis.setValue(`otp:${targetEmail.toLowerCase()}`, otp, 300);
    }

    if (provider !== 'mock' && targetEmail) {
      const sent = await this.emailService.sendEmail(
        targetEmail,
        'Your City Parking India Verification OTP',
        `<div style="font-family:sans-serif;max-width:480px;margin:0 auto;padding:20px;border:1px solid #e2e8f0;border-radius:12px;">
          <h2 style="color:#0A2E5C;margin-top:0;">City Parking India — Verification OTP</h2>
          <p>Your one-time verification code is:</p>
          <div style="font-size:28px;font-weight:800;letter-spacing:6px;color:#0052A5;padding:12px 0;">${otp}</div>
          <p style="font-size:12px;color:#64748b;">Valid for 5 minutes. Do not share this code with anyone.</p>
        </div>`,
      );
      if (!sent) {
        throw new BadRequestException(
          'Unable to deliver email OTP right now. Please check email configuration or try again shortly.',
        );
      }
      return { message: 'OTP sent to email', provider };
    }

    if (provider === 'mock') {
      this.logger.log(`[DEV MOCK OTP] Identifier: ${normalized} -> OTP: ${otp}`);
      return {
        message: 'OTP sent (Dev Mock mode)',
        provider: 'mock',
        devOtpHint: otp,
      };
    }

    this.logger.log(`OTP dispatched via ${provider} for ${normalized}`);
    return { message: 'OTP sent', provider };
  }

  async verifyOtp(identifier: string, otp: string, name?: string, role?: UserRole) {
    const normalized = identifier.trim();
    const stored = await this.redis.getValue(`otp:${normalized}`);
    const isMockBypass = (process.env.OTP_PROVIDER || 'mock') === 'mock' && otp === '123456';

    if (!isMockBypass && (!stored || stored !== otp)) {
      throw new UnauthorizedException('Invalid or expired OTP');
    }
    await this.redis.releaseLock(`otp:${normalized}`);

    const existing = await this.db.query<UserRow>(
      'SELECT id, role, name, mobile, email, profile_photo_url, referral_code, coins FROM users WHERE mobile = $1 OR LOWER(email) = LOWER($1)',
      [normalized],
    );

    let user: UserRow;
    if (existing.rows.length > 0) {
      user = existing.rows[0];
    } else {
      const assignedRole: UserRole = role === 'OWNER' ? 'OWNER' : 'CUSTOMER';
      const inserted = await this.db.query<UserRow>(
        `INSERT INTO users (role, name, mobile)
         VALUES ($1, $2, $3)
         RETURNING id, role, name, mobile, email`,
        [assignedRole, name?.trim() || 'Parking Spot User', normalized],
      );
      user = inserted.rows[0];
      if (assignedRole === 'OWNER') {
        await this.db.query(
          'INSERT INTO owner_profiles (user_id) VALUES ($1) ON CONFLICT DO NOTHING',
          [user.id],
        );
      }
    }

    const accessToken = await this.jwtService.signAsync({
      sub: user.id,
      role: user.role,
      mobile: user.mobile,
    });

    return { accessToken, user };
  }

  async adminLogin(identifier: string, passcode: string) {
    const rateKey = `admin_fail:${identifier.trim()}`;
    const fails = Number((await this.redis.getValue(rateKey)) || '0');
    if (fails >= 5) {
      throw new HttpException('Too many failed admin login attempts. Wait 5 minutes.', HttpStatus.TOO_MANY_REQUESTS);
    }
    const expectedPasscode =
      process.env.ADMIN_PASSCODE ||
      (process.env.NODE_ENV !== 'production' ? 'parkingspot-admin-2026' : '');
    const match =
      Boolean(expectedPasscode) &&
      passcode.length === expectedPasscode.length &&
      crypto.timingSafeEqual(Buffer.from(passcode), Buffer.from(expectedPasscode));
    if (!match) {
      await this.redis.setValue(rateKey, String(fails + 1), 300);
      throw new UnauthorizedException('Invalid admin credentials');
    }
    await this.redis.releaseLock(rateKey);
    const res = await this.db.query<UserRow>(
      `SELECT id, role, name, mobile, email FROM users
       WHERE role = 'ADMIN' AND (mobile = $1 OR email = $1)
       LIMIT 1`,
      [identifier.trim()],
    );
    if (res.rows.length === 0) {
      throw new UnauthorizedException('Admin account not found');
    }
    const user = res.rows[0];
    const accessToken = await this.jwtService.signAsync({
      sub: user.id,
      role: user.role,
      mobile: user.mobile,
    });
    return { accessToken, user };
  }

  async getMe(userId: string) {
    const res = await this.db.query<UserRow>(
      'SELECT id, role, name, mobile, email, profile_photo_url, referral_code, coins FROM users WHERE id = $1',
      [userId],
    );
    if (res.rows.length === 0) {
      throw new UnauthorizedException('User not found');
    }
    return res.rows[0];
  }

  async updateProfile(userId: string, body: { name?: string; profilePhotoUrl?: string }) {
    const res = await this.db.query<UserRow>(
      `UPDATE users SET
         name = COALESCE($2, name),
         profile_photo_url = COALESCE($3, profile_photo_url)
       WHERE id = $1
       RETURNING id, role, name, mobile, email, profile_photo_url, referral_code, coins`,
      [userId, body.name?.trim() || null, body.profilePhotoUrl?.trim() || null],
    );
    return res.rows[0];
  }

  async getOwnerProfile(userId: string) {
    const res = await this.db.query(
      `SELECT op.*, u.name, u.mobile, u.email
       FROM users u
       LEFT JOIN owner_profiles op ON op.user_id = u.id
       WHERE u.id = $1`,
      [userId],
    );
    return res.rows[0] || null;
  }

  async updateOwnerProfile(
    userId: string,
    body: {
      aadhaarName?: string;
      address?: string;
      docType?: string;
      docUrl?: string;
      payoutProfileReference?: string;
    },
  ) {
    if (!body.aadhaarName?.trim() || !body.address?.trim() || !body.docUrl?.trim()) {
      throw new BadRequestException(
        'Full name as per ID, residential address, and ownership/ID document upload are mandatory.',
      );
    }
    const payoutClean = (body.payoutProfileReference || '').replace(/\|/g, '').trim();
    if (!payoutClean) {
      throw new BadRequestException(
        'Please provide either your UPI ID or Bank Account & IFSC details for payouts.',
      );
    }
    const res = await this.db.query(
      `INSERT INTO owner_profiles (user_id, aadhaar_name, address, doc_type, doc_url, identity_status, payout_profile_reference)
       VALUES ($1, $2, $3, $4, $5, 'SUBMITTED', $6)
       ON CONFLICT (user_id) DO UPDATE SET
         aadhaar_name = COALESCE($2, owner_profiles.aadhaar_name),
         address = COALESCE($3, owner_profiles.address),
         doc_type = COALESCE($4, owner_profiles.doc_type),
         doc_url = COALESCE($5, owner_profiles.doc_url),
         payout_profile_reference = COALESCE($6, owner_profiles.payout_profile_reference),
         identity_status = 'SUBMITTED'
       RETURNING *`,
      [
        userId,
        body.aadhaarName?.trim() || null,
        body.address?.trim() || null,
        body.docType?.trim() || null,
        body.docUrl?.trim() || null,
        body.payoutProfileReference?.trim() || null,
      ],
    );
    return res.rows[0];
  }

  async getWallet(userId: string) {
    const userRes = await this.db.query<{ coins: number; referral_code: string | null }>(
      `SELECT coins, referral_code FROM users WHERE id = $1`,
      [userId],
    );
    if (userRes.rows.length === 0) throw new UnauthorizedException('User not found');
    const refCode = userRes.rows[0].referral_code;
    const refCountRes = refCode
      ? await this.db.query<{ cnt: string }>(
          `SELECT COUNT(*)::text AS cnt FROM users WHERE referred_by = $1 AND referral_rewarded = TRUE`,
          [refCode],
        )
      : { rows: [{ cnt: '0' }] };
    const txRes = await this.db.query(
      `SELECT id, type, amount_coins, description, reference_id, created_at
       FROM wallet_transactions
       WHERE user_id = $1
       ORDER BY created_at DESC
       LIMIT 50`,
      [userId],
    );
    return {
      coins: userRes.rows[0].coins || 0,
      referralCode: refCode,
      referralCount: Number(refCountRes.rows[0]?.cnt || '0'),
      transactions: txRes.rows,
    };
  }
}
