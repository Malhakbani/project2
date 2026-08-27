import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Redis from 'ioredis';

/**
 * Redis-backed when configured, in-process otherwise. Used for rate limiting,
 * trending counters and short-lived caches — never as a source of truth, so a
 * cold cache degrades performance, not correctness.
 */
@Injectable()
export class CacheService implements OnModuleDestroy {
  private readonly logger = new Logger(CacheService.name);
  private readonly redis: Redis | null = null;
  private readonly memory = new Map<string, { value: string; expiresAt: number }>();

  constructor(private readonly config: ConfigService) {
    if (this.config.get<boolean>('redis.enabled')) {
      this.redis = new Redis(this.config.get<string>('redis.url')!, {
        maxRetriesPerRequest: 2,
        lazyConnect: false,
      });
      this.redis.on('error', (err) => this.logger.warn(`Redis error: ${err.message}`));
    }
  }

  async get(key: string): Promise<string | null> {
    if (this.redis) return this.redis.get(key);
    const hit = this.memory.get(key);
    if (!hit) return null;
    if (hit.expiresAt < Date.now()) {
      this.memory.delete(key);
      return null;
    }
    return hit.value;
  }

  async set(key: string, value: string, ttlSeconds: number): Promise<void> {
    if (this.redis) {
      await this.redis.set(key, value, 'EX', ttlSeconds);
      return;
    }
    this.memory.set(key, { value, expiresAt: Date.now() + ttlSeconds * 1000 });
  }

  async del(key: string): Promise<void> {
    if (this.redis) {
      await this.redis.del(key);
      return;
    }
    this.memory.delete(key);
  }

  /** Fixed-window counter. Returns the count after incrementing. */
  async increment(key: string, ttlSeconds: number): Promise<number> {
    if (this.redis) {
      const count = await this.redis.incr(key);
      if (count === 1) await this.redis.expire(key, ttlSeconds);
      return count;
    }
    const current = Number((await this.get(key)) ?? 0) + 1;
    const existing = this.memory.get(key);
    const expiresAt = existing && existing.expiresAt > Date.now()
      ? existing.expiresAt
      : Date.now() + ttlSeconds * 1000;
    this.memory.set(key, { value: String(current), expiresAt });
    return current;
  }

  /** Sorted-set increment for trending; no-ops without Redis. */
  async bumpTrending(bucketKey: string, member: string, by = 1, ttlSeconds = 86400): Promise<void> {
    if (!this.redis) return;
    await this.redis.zincrby(bucketKey, by, member);
    await this.redis.expire(bucketKey, ttlSeconds);
  }

  async topTrending(bucketKey: string, limit: number): Promise<Array<{ member: string; score: number }>> {
    if (!this.redis) return [];
    const raw = await this.redis.zrevrange(bucketKey, 0, limit - 1, 'WITHSCORES');
    const out: Array<{ member: string; score: number }> = [];
    for (let i = 0; i < raw.length; i += 2) out.push({ member: raw[i], score: Number(raw[i + 1]) });
    return out;
  }

  async onModuleDestroy() {
    await this.redis?.quit().catch(() => undefined);
  }
}
