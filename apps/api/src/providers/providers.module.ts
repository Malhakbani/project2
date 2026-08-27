import { Global, Module } from '@nestjs/common';
import { CacheService } from './cache.service';
import { EmailService } from './email.service';
import { PushService } from './push.service';
import { RateLimitService } from './rate-limit.service';
import { SearchService } from './search.service';

/** Infrastructure boundaries (cache, email, push, search) in one global module. */
@Global()
@Module({
  providers: [CacheService, RateLimitService, EmailService, PushService, SearchService],
  exports: [CacheService, RateLimitService, EmailService, PushService, SearchService],
})
export class ProvidersModule {}
