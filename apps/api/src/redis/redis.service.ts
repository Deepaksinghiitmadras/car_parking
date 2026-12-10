import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import Redis from 'ioredis';

@Injectable()
export class RedisService implements OnModuleDestroy {
  private readonly logger = new Logger(RedisService.name);
  private client: Redis | null = null;
  private memoryFallback = new Map<string, { value: string; expiresAt: number }>();

  constructor() {
    const redisUrl = process.env.REDIS_URL || 'redis://localhost:6379';
    try {
      this.client = new Redis(redisUrl, {
        maxRetriesPerRequest: 2,
        lazyConnect: true,
        ...(redisUrl.startsWith('rediss://') ? { tls: { rejectUnauthorized: false } } : {}),
      });
      this.client.on('error', (err) => {
        this.logger.warn(`Redis unavailable (${err.message}); using in-memory lock fallback`);
      });
      this.client.connect().catch(() => {
        this.client = null;
      });
    } catch {
      this.client = null;
    }
  }

  async onModuleDestroy() {
    if (this.client) {
      this.client.disconnect();
      this.client = null;
    }
  }

  async acquireHoldLock(key: string, value: string, ttlSeconds: number): Promise<boolean> {
    if (this.client && this.client.status === 'ready') {
      const res = await this.client.set(key, value, 'EX', ttlSeconds, 'NX');
      return res === 'OK';
    }
    const existing = this.memoryFallback.get(key);
    if (existing && existing.expiresAt > Date.now()) {
      return false;
    }
    this.memoryFallback.set(key, {
      value,
      expiresAt: Date.now() + ttlSeconds * 1000,
    });
    return true;
  }

  async releaseLock(key: string): Promise<void> {
    if (this.client && this.client.status === 'ready') {
      await this.client.del(key);
      return;
    }
    this.memoryFallback.delete(key);
  }

  async setValue(key: string, value: string, ttlSeconds: number): Promise<void> {
    if (this.client && this.client.status === 'ready') {
      await this.client.set(key, value, 'EX', ttlSeconds);
      return;
    }
    this.memoryFallback.set(key, {
      value,
      expiresAt: Date.now() + ttlSeconds * 1000,
    });
  }

  async getValue(key: string): Promise<string | null> {
    if (this.client && this.client.status === 'ready') {
      return this.client.get(key);
    }
    const entry = this.memoryFallback.get(key);
    if (!entry || entry.expiresAt <= Date.now()) {
      this.memoryFallback.delete(key);
      return null;
    }
    return entry.value;
  }
}
