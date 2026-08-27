import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createSign } from 'node:crypto';
import * as http2 from 'node:http2';

export interface PushMessage {
  /** Localisation key rendered by the app, plus interpolation params. */
  titleLocKey: string;
  bodyLocKey: string;
  locArgs?: string[];
  data?: Record<string, unknown>;
  threadId?: string;
  badge?: number;
}

/**
 * APNs token-based (p8) provider. Signing happens here rather than in a
 * dependency so the key never leaves the process, and the console provider
 * keeps local development free of Apple credentials.
 */
@Injectable()
export class PushService {
  private readonly logger = new Logger(PushService.name);
  private cachedJwt: { token: string; issuedAt: number } | null = null;

  constructor(private readonly config: ConfigService) {}

  async sendToTokens(tokens: string[], message: PushMessage): Promise<void> {
    if (!tokens.length) return;
    if (this.config.get<string>('push.provider') !== 'apns') {
      this.logger.log(`[push:console] ${tokens.length} device(s) <- ${message.bodyLocKey}`);
      return;
    }
    await Promise.all(tokens.map((token) => this.sendOne(token, message).catch((err) => {
      this.logger.warn(`APNs send failed for ${token.slice(0, 8)}…: ${err.message}`);
    })));
  }

  /** Uses `loc-key` so the notification renders in the device's language. */
  private buildPayload(message: PushMessage) {
    return {
      aps: {
        alert: {
          'title-loc-key': message.titleLocKey,
          'loc-key': message.bodyLocKey,
          'loc-args': message.locArgs ?? [],
        },
        sound: 'default',
        badge: message.badge,
        'thread-id': message.threadId,
      },
      data: message.data ?? {},
    };
  }

  private authToken(): string {
    const now = Math.floor(Date.now() / 1000);
    // Apple rejects tokens older than an hour; refresh at 50 minutes.
    if (this.cachedJwt && now - this.cachedJwt.issuedAt < 3000) return this.cachedJwt.token;

    const header = { alg: 'ES256', kid: this.config.get<string>('push.keyId') };
    const claims = { iss: this.config.get<string>('push.teamId'), iat: now };
    const encode = (obj: object) => Buffer.from(JSON.stringify(obj)).toString('base64url');
    const signingInput = `${encode(header)}.${encode(claims)}`;
    const signature = createSign('SHA256')
      .update(signingInput)
      .sign({ key: this.config.get<string>('push.privateKey')!, dsaEncoding: 'ieee-p1363' })
      .toString('base64url');

    const token = `${signingInput}.${signature}`;
    this.cachedJwt = { token, issuedAt: now };
    return token;
  }

  private sendOne(deviceToken: string, message: PushMessage): Promise<void> {
    const host = this.config.get<boolean>('push.production')
      ? 'https://api.push.apple.com'
      : 'https://api.sandbox.push.apple.com';

    return new Promise((resolve, reject) => {
      const client = http2.connect(host);
      client.on('error', reject);
      const req = client.request({
        ':method': 'POST',
        ':path': `/3/device/${deviceToken}`,
        authorization: `bearer ${this.authToken()}`,
        'apns-topic': this.config.get<string>('push.bundleId'),
        'apns-push-type': 'alert',
        'content-type': 'application/json',
      });
      let status = 0;
      let body = '';
      req.on('response', (headers) => { status = Number(headers[':status']); });
      req.setEncoding('utf8');
      req.on('data', (chunk) => { body += chunk; });
      req.on('end', () => {
        client.close();
        status >= 200 && status < 300 ? resolve() : reject(new Error(`${status} ${body}`));
      });
      req.on('error', reject);
      req.end(JSON.stringify(this.buildPayload(message)));
    });
  }
}
