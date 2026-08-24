import { CollectionSourceRepo, Database, newId, nowIso } from '@ai-knowledge-os/core';
import type { CollectionPlan, CollectionSource } from '@ai-knowledge-os/core';
import { CollectorPipeline } from './pipeline';
import { RssSourceAdapter } from './rss';
import { ReadableArticleFetcher } from './article-fetcher';
import type { ArticleTextFetcher } from './article-fetcher';

export interface SourceSyncResult {
  sources: number;
  stored: number;
  skippedDuplicate: number;
  errors: Array<{ sourceId: string; message: string }>;
}

function validateHttpUrl(raw: string): string {
  const url = new URL(raw);
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new Error('RSS URL 只支持 http/https');
  }
  return url.toString();
}

/** 真实来源管理：当前先支持 RSS，后续平台适配器沿同一接口扩展。 */
export class CollectionSourceService {
  private repo: CollectionSourceRepo;

  constructor(db: Database, private pipeline: CollectorPipeline, private articleFetcher: ArticleTextFetcher = new ReadableArticleFetcher()) {
    this.repo = new CollectionSourceRepo(db);
  }

  addRss(url: string, name = '', userId = 'default'): CollectionSource {
    const now = nowIso();
    const source: CollectionSource = {
      id: newId(),
      user_id: userId,
      type: 'rss',
      url: validateHttpUrl(url),
      name: name.trim(),
      enabled: true,
      created_at: now,
      updated_at: now,
    };
    this.repo.upsert(source);
    return this.repo.list(userId).find((s) => s.type === 'rss' && s.url === source.url)!;
  }

  list(userId = 'default'): CollectionSource[] {
    return this.repo.list(userId);
  }

  setEnabled(id: string, enabled: boolean): void {
    this.repo.setEnabled(id, enabled);
  }

  async sync(plan: CollectionPlan, userId = 'default'): Promise<SourceSyncResult> {
    const sources = this.repo.list(userId, true);
    const result: SourceSyncResult = { sources: sources.length, stored: 0, skippedDuplicate: 0, errors: [] };
    for (const source of sources) {
      try {
        const collected = await this.pipeline.collectFromAdapter(new RssSourceAdapter(source.url, this.articleFetcher), plan);
        result.stored += collected.stored;
        result.skippedDuplicate += collected.skippedDuplicate;
      } catch (error) {
        result.errors.push({ sourceId: source.id, message: (error as Error).message });
      }
    }
    return result;
  }
}
