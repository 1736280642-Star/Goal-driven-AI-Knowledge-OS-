import { Database, ContentStore, L0Repo, L1Repo, L2Repo, L3ProfileRepo, DOMAIN_KEYWORDS, contentHash, nowIso } from '@ai-knowledge-os/core';
import type { Distiller, DistillationResult, DistillationSummary } from './types';
import { RuleBasedDistiller } from './rule-distiller';

/**
 * 蒸馏服务：拉取未蒸馏 L0 → 按 content_path 逐条读原文 → 蒸馏 → 证据门控 →
 * 落 L1/L2 → 富化 L3 画像 → 标记 L0 已蒸馏。
 */
export class DistillerService {
  private l0: L0Repo;
  private l1: L1Repo;
  private l2: L2Repo;
  private profile: L3ProfileRepo;
  private distiller: Distiller;

  constructor(db: Database, private contentStore: ContentStore, distiller?: Distiller) {
    this.l0 = new L0Repo(db);
    this.l1 = new L1Repo(db);
    this.l2 = new L2Repo(db);
    this.profile = new L3ProfileRepo(db);
    this.distiller = distiller ?? new RuleBasedDistiller();
  }

  run(options?: { minConfidence?: number }): DistillationSummary {
    const { items, records } = this.loadRecords();
    const result = this.distiller.distill(records, options);
    if (result instanceof Promise) {
      throw new Error('当前蒸馏器是异步 LLM 实现，请调用 runAsync()');
    }
    return this.persist(items, result);
  }

  async runAsync(options?: { minConfidence?: number }): Promise<DistillationSummary> {
    const { items, records } = this.loadRecords();
    const result = await this.distiller.distill(records, options);
    return this.persist(items, result);
  }

  private loadRecords() {
    const items = this.l0.listUndistilled().filter((it) => !!it.content_path && this.contentStore.has(it.content_path!));
    const records = items.map((it) => ({ id: it.id, content: this.contentStore.read(it.content_path!) }));
    return { items, records };
  }

  private persist(items: ReturnType<L0Repo['listUndistilled']>, result: DistillationResult): DistillationSummary {

    const factIds: string[] = [];
    for (const f of result.facts) {
      // 稳定 ID：同一来源的同一事实重复蒸馏不会产生重复行。
      const id = contentHash(`${f.l0_id}\n${f.content}`);
      factIds.push(id);
      this.l1.insert({
        id,
        l0_id: f.l0_id,
        content: f.content,
        source_ids: [f.l0_id],
        confidence: f.confidence,
        verified: true, // 已通过门控即视为 verified
        created_at: nowIso(),
      });
    }

    for (const s of result.scenes) {
      const sceneFactIds = s.fact_indices.map((i) => factIds[i]);
      this.l2.insert({
        id: contentHash(`scene\n${s.theme}\n${sceneFactIds.join(',')}`),
        theme: s.theme,
        fact_ids: sceneFactIds,
        summary: s.summary,
        created_at: nowIso(),
      });
    }

    const profileUpdated = this.enrichProfile(result.facts);

    for (const it of items) this.l0.markDistilled(it.id);

    return {
      processed: items.length,
      factsStored: result.facts.length,
      gated: result.gatedCount,
      scenesStored: result.scenes.length,
      profileUpdated,
    };
  }

  /** 规则版 L3 画像富化：把高频领域关键词并入 tech_stack。 */
  private enrichProfile(facts: { content: string }[]): boolean {
    const existing = this.profile.getByUser('default');
    if (!existing || facts.length === 0) return false;
    const counts = new Map<string, number>();
    for (const f of facts) {
      const lower = f.content.toLowerCase();
      for (const k of DOMAIN_KEYWORDS) {
        if (lower.includes(k.toLowerCase())) counts.set(k, (counts.get(k) ?? 0) + 1);
      }
    }
    const top = [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([k]) => k);
    const merged = Array.from(new Set([...existing.tech_stack, ...top])).slice(0, 10);
    this.profile.insert({ ...existing, tech_stack: merged, updated_at: nowIso() });
    return true;
  }
}
