import { Database, GoalRepo, GapRepo, AssetRepo, DailyDigestRepo, L0Repo, newId, nowIso } from '@ai-knowledge-os/core';
import type { Gap } from '@ai-knowledge-os/core';
import { InjectorService } from '@ai-knowledge-os/injector';
import { CreatorService } from '@ai-knowledge-os/creator';
import type { ProactiveDigest, HotTopic, SopReminder } from './types';

/**
 * 主动服务引擎（Phase 3 规则版编排）：读偏好 → 检索 → 组装「今日摘要 / 目标热点 /
 * 素材+大纲 / SOP 提醒 / 知识缺口」，相关性优先于数量（热点封顶）。
 * 真实 LLM 生成与推送调度（node-cron / ctx.timer）在 DSH 运行时接入。
 */
export class ProactiveService {
  private goals: GoalRepo;
  private gaps: GapRepo;
  private assets: AssetRepo;
  private digests: DailyDigestRepo;
  private l0: L0Repo;

  constructor(
    private db: Database,
    private injector: InjectorService,
    private creator: CreatorService,
  ) {
    this.goals = new GoalRepo(db);
    this.gaps = new GapRepo(db);
    this.assets = new AssetRepo(db);
    this.digests = new DailyDigestRepo(db);
    this.l0 = new L0Repo(db);
  }

  composeDigest(query: string, userId = 'default'): ProactiveDigest {
    const ctx = this.injector.buildContext(query, userId);
    const cutoff = Date.now() - 24 * 60 * 60_000;
    const recent = new Map(
      this.l0.list()
        .filter((item) => new Date(item.collected_at).getTime() >= cutoff)
        .map((item) => [item.id, item]),
    );
    const recentMemories = ctx.memories.filter((m) => m.source_ids.some((id) => recent.has(id)));
    const selected = recentMemories.length ? recentMemories : ctx.memories;
    const summary = selected.map((m) => m.content).join('；') || '（暂无相关记忆）';

    const hotTopics: HotTopic[] = selected.slice(0, 3).map((m) => ({
      text: m.content,
      source_ids: m.source_ids,
      reason: recentMemories.includes(m) ? '过去 24 小时采集，且与你目标相关' : '与你目标相关',
    }));

    const outline = this.creator.createOutline(query, userId);
    const sopReminders: SopReminder[] = this.assets.list().map((a) => ({ title: a.title, version: a.version }));
    const gaps = this.listActiveGaps();

    return {
      generated_at: nowIso(),
      summary,
      hotTopics,
      outline,
      sopReminders,
      gaps,
      preferences: ctx.preferences,
    };
  }

  async composeDigestAsync(query: string, userId = 'default'): Promise<ProactiveDigest> {
    const ctx = await this.injector.buildContextAsync(query, userId);
    const cutoff = Date.now() - 24 * 60 * 60_000;
    const recent = new Map(
      this.l0.list()
        .filter((item) => new Date(item.collected_at).getTime() >= cutoff)
        .map((item) => [item.id, item]),
    );
    const recentMemories = ctx.memories.filter((memory) => memory.source_ids.some((id) => recent.has(id)));
    const selected = recentMemories.length ? recentMemories : ctx.memories;
    return {
      generated_at: nowIso(),
      summary: selected.map((memory) => memory.content).join('；') || '（暂无相关记忆）',
      hotTopics: selected.slice(0, 3).map((memory) => ({
        text: memory.content,
        source_ids: memory.source_ids,
        reason: recentMemories.includes(memory) ? '过去 24 小时采集，且与你目标相关' : '与你目标相关',
      })),
      outline: await this.creator.createOutlineAsync(query, userId),
      sopReminders: this.assets.list().map((asset) => ({ title: asset.title, version: asset.version })),
      gaps: this.listActiveGaps(),
      preferences: ctx.preferences,
    };
  }

  /** 生成并持久化当天摘要；同一天重复生成覆盖同一记录。 */
  generateDaily(query: string, userId = 'default', now = new Date()): ProactiveDigest {
    const digest = this.composeDigest(query, userId);
    const digestDate = localDateKey(now);
    this.digests.upsert({
      id: newId(),
      user_id: userId,
      digest_date: digestDate,
      query,
      payload: digest,
      generated_at: digest.generated_at,
    });
    return digest;
  }

  async generateDailyAsync(query: string, userId = 'default', now = new Date()): Promise<ProactiveDigest> {
    const digest = await this.composeDigestAsync(query, userId);
    this.digests.upsert({
      id: newId(), user_id: userId, digest_date: localDateKey(now), query,
      payload: digest, generated_at: digest.generated_at,
    });
    return digest;
  }

  latest(userId = 'default'): ProactiveDigest | undefined {
    return this.digests.latest(userId)?.payload as ProactiveDigest | undefined;
  }

  private listActiveGaps(): Gap[] {
    const active = this.goals.getActive();
    if (!active) return [];
    return this.gaps.listByGoal(active.id);
  }
}

function localDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}
