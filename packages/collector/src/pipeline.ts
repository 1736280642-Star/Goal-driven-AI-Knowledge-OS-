import { Database, L0Repo, ContentStore, contentHash, newId, nowIso } from '@ai-knowledge-os/core';
import type { CollectionPlan } from '@ai-knowledge-os/core';
import type { CollectedItem, SourceAdapter, CollectResult } from './types';
import { relevanceScore } from './relevance';
import { summarize } from './summarize';

/**
 * 采集流水线：来源拉取 → 清洗 → 去重（URL/内容哈希）→ 目标相关度标注 →
 * 原文外置到文件 + 生成概要 → 存 L0（只存 summary + content_path 索引）。
 * 手动收藏（collectLink）与来源采集共用同一 ingest 逻辑。
 */
export class CollectorPipeline {
  private l0: L0Repo;

  constructor(db: Database, private contentStore: ContentStore) {
    this.l0 = new L0Repo(db);
  }

  async collectFromAdapter(adapter: SourceAdapter, plan: CollectionPlan): Promise<CollectResult> {
    const items = await adapter.fetch();
    return this.ingest(items, plan);
  }

  collectLink(link: CollectedItem, plan: CollectionPlan): CollectResult {
    return this.ingest([link], plan);
  }

  /** 定时主动采集：返回 disposer（对应 DSH ctx.timer.interval 语义）。 */
  startPolling(adapter: SourceAdapter, plan: CollectionPlan, intervalMs: number): () => void {
    const timer = setInterval(() => {
      void this.collectFromAdapter(adapter, plan).catch((e) => {
        console.error('[collector] 采集失败:', (e as Error)?.message ?? e);
      });
    }, intervalMs);
    return () => clearInterval(timer);
  }

  private ingest(items: CollectedItem[], plan: CollectionPlan): CollectResult {
    const out: CollectResult = { stored: 0, skippedDuplicate: 0, items: [] };
    for (const it of items) {
      if (!it.url || !it.raw_content) continue;
      const hash = contentHash(it.raw_content);
      if (this.l0.findByUrl(it.url) || this.l0.findByHash(hash)) {
        out.skippedDuplicate += 1;
        continue;
      }
      const relevance = relevanceScore((it.title ?? '') + ' ' + it.raw_content, plan.topics, plan.priorities);
      const id = it.id ?? newId();
      const contentPath = this.contentStore.write(it.raw_content);
      this.l0.insert({
        id,
        url: it.url,
        source: it.source,
        hash,
        summary: summarize(it.raw_content),
        content_path: contentPath,
        transcript_status: it.transcript_status ?? 'n/a',
        goal_relevance: relevance,
        published_at: it.published_at ?? null,
        // collected_at 表示进入本系统的时间；原内容发布时间单独存 published_at。
        collected_at: nowIso(),
        distilled_at: null,
      });
      out.stored += 1;
      out.items.push({ id, url: it.url, source: it.source, goal_relevance: relevance });
    }
    return out;
  }
}
