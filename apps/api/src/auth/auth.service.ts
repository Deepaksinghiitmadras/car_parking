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
import { UserRole } from '@parkingspot/shared';

export interface UserRow {
  id: string;
  role: UserRole;
  name: string;
  mobile: string;
  email: string | null;
}

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private readonly db: DatabaseService,
    private readonly redis: RedisService,
    private readonly jwtService: JwtService,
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
  }) {
    const mobile = body.mobile.trim();
    const email = body.email?.trim().toLowerCase() || null;
    if (!body.name?.trim() || !mobile || !body.password || body.password.length < 6) {
      throw new BadRequestException('Name, mobile, and password (min 6 chars) are required');
    }

    const existing = await this.db.query(
      `SELECT id FROM users WHERE mobile = $1 OR ($2::text IS NOT NULL AND email = $2)`,
      [mobile, email],
    );
    if (existing.rows.length > 0) {
      throw new ConflictException('Account already exists with this mobile or email. Please Sign In.');
    }

    const assignedRole: UserRole =
      body.role === 'OWNER' || body.role === 'GUARD' ? body.role : 'CUSTOMER';
    const passwordHash = this.hashPassword(body.password);

    const inserted = await this.db.query<UserRow>(
      `INSERT INTO users (role, name, mobile, email, password_hash)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING id, role, name, mobile, email`,
      [assignedRole, body.name.trim(), mobile, email, passwordHash],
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
    const res = await this.db.query<UserRow & { password_hash: string | null }>(
      `SELECT id, role, name, mobile, email, password_hash FROM users
       WHERE mobile = $1 OR LOWER(email) = LOWER($1)
       LIMIT 1`,
      [id],
    );
    if (res.rows.length === 0 || !res.rows[0].password_hash) {
      throw new UnauthorizedException('Invalid credentials or password not set (use OTP Sign In)');
    }
    if (!this.verifyPassword(password, res.rows[0].password_hash)) {
      throw new UnauthorizedException('Invalid mobile/email or password');
    }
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

    if (provider === 'resend' && process.env.RESEND_API_KEY && targetEmail) {
      await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: 'Parking Spot <onboarding@resend.dev>',
          to: [targetEmail],
          subject: 'Your Parking Spot Verification OTP',
          html: `<p>Your Parking Spot OTP is <strong>${otp}</strong>. Valid for 5 minutes.</p>`,
        }),
      });
      this.logger.log(`OTP dispatched via Resend to ${targetEmail}`);
      return { message: 'OTP sent to email', provider: 'resend' };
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
      'SELECT id, role, name, mobile, email FROM users WHERE mobile = $1 OR LOWER(email) = LOWER($1)',
      [normalized],
    );

    let user: UserRow;
    if (existing.rows.length > 0) {
      user = existing.rows[0];
    } else {
      const assignedRole: UserRole =
        role === 'OWNER' || role === 'GUARD' ? role : 'CUSTOMER';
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
    const expectedPasscode =
      process.env.ADMIN_PASSCODE ||
      (process.env.NODE_ENV !== 'production' ? 'parkingspot-admin-2026' : '');
    if (!expectedPasscode || passcode !== expectedPasscode) {
      throw new UnauthorizedException('Invalid admin credentials');
    }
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
      'SELECT id, role, name, mobile, email FROM users WHERE id = $1',
      [userId],
    );
    if (res.rows.length === 0) {
      throw new UnauthorizedException('User not found');
    }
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
    body: { address?: string; payoutProfileReference?: string },
  ) {
    const res = await this.db.query(
      `INSERT INTO owner_profiles (user_id, address, identity_status, payout_profile_reference)
       VALUES ($1, $2, 'SUBMITTED', $3)
       ON CONFLICT (user_id) DO UPDATE SET
         address = COALESCE($2, owner_profiles.address),
         payout_profile_reference = COALESCE($3, owner_profiles.payout_profile_reference),
         identity_status = 'SUBMITTED'
       RETURNING *`,
      [userId, body.address?.trim() || null, body.payoutProfileReference?.trim() || null],
    );
    return res.rows[0];
  }
}
