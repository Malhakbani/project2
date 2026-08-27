import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { randomInt } from 'node:crypto';
import { Repository } from 'typeorm';
import { ApiError } from '../../common/api-error';
import { User } from '../../database/entities';

/** adjective + noun + number, e.g. quiet_falcon_204 (spec §4.1). */
const ADJECTIVES = [
  'quiet', 'calm', 'bright', 'swift', 'noble', 'golden', 'silent', 'brave',
  'clever', 'gentle', 'humble', 'keen', 'lively', 'mellow', 'proud', 'rapid',
  'sharp', 'steady', 'vivid', 'warm', 'wise', 'amber', 'coral', 'dusty',
  'northern', 'southern', 'desert', 'coastal', 'ancient', 'modern',
];

const NOUNS = [
  'falcon', 'oryx', 'palm', 'dune', 'oasis', 'lantern', 'compass', 'harbor',
  'cedar', 'jasmine', 'saffron', 'anchor', 'summit', 'meadow', 'river',
  'canyon', 'ember', 'comet', 'orbit', 'pearl', 'reef', 'ridge', 'sparrow',
  'thistle', 'valley', 'willow', 'zephyr', 'basalt', 'quartz', 'horizon',
];

/**
 * Reserved and impersonation-prone handles. Substring matches are rejected so
 * `real_admin` and `almajlis_support` are caught too.
 */
const BLOCKED_SUBSTRINGS = [
  'admin', 'administrator', 'moderator', 'almajlis', 'majlis', 'official',
  'support', 'help', 'staff', 'team', 'security', 'root', 'system',
  'sysadmin', 'owner', 'ceo', 'verified', 'police', 'ministry', 'gov',
  'مشرف', 'ادمن', 'المجلس', 'الدعم', 'رسمي', 'وزارة',
];

/**
 * Slur / hate-term blocklist. Kept deliberately small in source control: the
 * production list is loaded from ops config and reviewed by the T&S team.
 */
const BLOCKED_TERMS = (process.env.USERNAME_BLOCKLIST ?? '')
  .split(',')
  .map((s) => s.trim().toLowerCase())
  .filter(Boolean);

const USERNAME_RE = /^[a-z0-9_]{3,20}$/;

@Injectable()
export class UsernameService {
  constructor(@InjectRepository(User) private readonly users: Repository<User>) {}

  /** Generates a unique handle; falls back to a wider number range on collisions. */
  async generate(): Promise<string> {
    for (let attempt = 0; attempt < 12; attempt++) {
      const adjective = ADJECTIVES[randomInt(ADJECTIVES.length)];
      const noun = NOUNS[randomInt(NOUNS.length)];
      const number = randomInt(attempt < 6 ? 1000 : 100000);
      const candidate = `${adjective}_${noun}_${number}`;
      if (!(await this.isTaken(candidate))) return candidate;
    }
    return `majlis_${randomInt(1e9).toString(36)}${Date.now().toString(36)}`.slice(0, 20);
  }

  normalize(username: string): string {
    return username.trim().toLowerCase();
  }

  /** Throws ApiError when the handle is malformed, blocked, or taken. */
  async assertAvailable(username: string): Promise<string> {
    const normalized = this.normalize(username);
    if (!USERNAME_RE.test(normalized)) throw new ApiError('user.username_invalid');
    if (BLOCKED_SUBSTRINGS.some((term) => normalized.includes(term))) {
      throw new ApiError('user.username_blocked');
    }
    if (BLOCKED_TERMS.some((term) => normalized.includes(term))) {
      throw new ApiError('user.username_blocked');
    }
    if (await this.isTaken(normalized)) throw ApiError.conflict('user.username_taken');
    return normalized;
  }

  async isTaken(username: string): Promise<boolean> {
    const count = await this.users.count({
      where: { usernameLower: this.normalize(username) },
      withDeleted: true,
    });
    return count > 0;
  }
}
