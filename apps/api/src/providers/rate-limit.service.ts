import { Injectable } from '@nestjs/common';
import { ApiError } from '../common/api-error';
import { CacheService } from './cache.service';

@Injectable()
export class RateLimitService {
  constructor(private readonly cache: CacheService) {}

  /** Throws 429 once `limit` hits are recorded inside the window. */
  async consume(key: string, limit: number, windowSeconds: number): Promise<void> {
    const count = await this.cache.increment(`rl:${key}`, windowSeconds);
    if (count > limit) {
      throw ApiError.tooMany('rate.limited', { limit, windowSeconds });
    }
  }

  async check(key: string): Promise<boolean> {
    return (await this.cache.get(`rl:${key}`)) !== null;
  }

  /** Sets a cooldown flag. A non-positive TTL disables the cooldown entirely. */
  async mark(key: string, ttlSeconds: number): Promise<void> {
    if (ttlSeconds <= 0) return;
    await this.cache.set(`rl:${key}`, '1', ttlSeconds);
  }
}
