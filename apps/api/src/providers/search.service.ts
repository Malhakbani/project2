import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

export interface SearchDocument {
  id: string;
  kind: 'post' | 'topic' | 'user';
  title?: string;
  content?: string;
  topicId?: string;
  topicSlug?: string;
  authorId?: string;
  createdAt?: number;
  score?: number;
}

export interface SearchHit {
  id: string;
  kind: string;
}

/**
 * Meilisearch handles Arabic tokenisation out of the box, which Postgres FTS
 * does not (spec §6). Indexing is fire-and-forget: a search outage must never
 * fail a post. When Meilisearch is disabled the caller falls back to a SQL
 * LIKE query — see SearchModule's DbSearchFallback.
 */
@Injectable()
export class SearchService implements OnModuleInit {
  private readonly logger = new Logger(SearchService.name);
  private readonly index = 'almajlis';

  constructor(private readonly config: ConfigService) {}

  get enabled(): boolean {
    return !!this.config.get<boolean>('search.enabled');
  }

  async onModuleInit() {
    if (!this.enabled) return;
    try {
      await this.request('POST', '/indexes', { uid: this.index, primaryKey: 'id' });
      await this.request('PATCH', `/indexes/${this.index}/settings`, {
        searchableAttributes: ['title', 'content', 'nameAr', 'nameEn', 'username'],
        filterableAttributes: ['kind', 'topicId', 'authorId'],
        sortableAttributes: ['createdAt', 'score'],
        // Arabic prefixes/suffixes that shouldn't split a term.
        separatorTokens: ['-', '_'],
        stopWords: ['في', 'من', 'على', 'the', 'a', 'an'],
      });
    } catch (err) {
      this.logger.warn(`Meilisearch init skipped: ${(err as Error).message}`);
    }
  }

  async upsert(docs: SearchDocument[]): Promise<void> {
    if (!this.enabled || !docs.length) return;
    try {
      await this.request('POST', `/indexes/${this.index}/documents`, docs);
    } catch (err) {
      this.logger.warn(`Index upsert failed: ${(err as Error).message}`);
    }
  }

  async remove(id: string): Promise<void> {
    if (!this.enabled) return;
    try {
      await this.request('DELETE', `/indexes/${this.index}/documents/${id}`);
    } catch (err) {
      this.logger.warn(`Index delete failed: ${(err as Error).message}`);
    }
  }

  async search(query: string, opts: { kind?: string; limit?: number; offset?: number } = {}): Promise<SearchHit[]> {
    if (!this.enabled) return [];
    try {
      const body: Record<string, unknown> = {
        q: query,
        limit: opts.limit ?? 20,
        offset: opts.offset ?? 0,
      };
      if (opts.kind) body.filter = `kind = ${opts.kind}`;
      const res = await this.request('POST', `/indexes/${this.index}/search`, body);
      return (res?.hits ?? []).map((hit: any) => ({ id: hit.id, kind: hit.kind }));
    } catch (err) {
      this.logger.warn(`Search failed: ${(err as Error).message}`);
      return [];
    }
  }

  private async request(method: string, path: string, body?: unknown): Promise<any> {
    const res = await fetch(`${this.config.get<string>('search.host')}${path}`, {
      method,
      headers: {
        'Content-Type': 'application/json',
        ...(this.config.get<string>('search.apiKey')
          ? { Authorization: `Bearer ${this.config.get<string>('search.apiKey')}` }
          : {}),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    if (!res.ok && res.status !== 409) throw new Error(`${res.status} ${await res.text()}`);
    return res.status === 204 ? null : res.json().catch(() => null);
  }
}
