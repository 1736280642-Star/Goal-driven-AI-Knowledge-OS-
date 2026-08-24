import { Database, FeedbackRepo, L1Repo, newId, nowIso } from '@ai-knowledge-os/core';
import type { FeedbackInput, ApplyResult } from './types';

/**
 * 反馈闭环（P1）：赞/踩/编辑反哺记忆信任、蒸馏、检索权重。
 * 反馈仅影响本用户，不用于训练；编辑记忆触发重新蒸馏。
 */
export class FeedbackService {
  private feedback: FeedbackRepo;
  private l1: L1Repo;

  constructor(db: Database) {
    this.feedback = new FeedbackRepo(db);
    this.l1 = new L1Repo(db);
  }

  /** 仅记录反馈（不立即应用副作用）。 */
  record(input: FeedbackInput): string {
    const id = newId();
    this.feedback.append({
      id,
      user_id: input.userId ?? 'default',
      kind: input.kind,
      target_type: input.targetType,
      target_id: input.targetId,
      note: input.note ?? null,
      created_at: nowIso(),
    });
    return id;
  }

  /** 记录并应用：edit 作为用户纠正直接更新记忆；like/dislike 调整记忆信任标记。 */
  apply(input: FeedbackInput): ApplyResult {
    this.record(input);
    const result: ApplyResult = { recorded: true };
    if (input.targetType === 'memory') {
      const fact = this.l1.get(input.targetId);
      if (fact) {
        if (input.kind === 'edit' && input.note) {
          this.l1.updateContent(fact.id, input.note);
          this.l1.markVerified(fact.id, true);
          result.edited = true;
          // 不重新蒸馏原文，否则原始抽取会覆盖用户纠正并产生重复事实。
          result.reopenedForDistill = false;
        } else if (input.kind === 'like') {
          this.l1.markVerified(fact.id, true);
        } else if (input.kind === 'dislike') {
          this.l1.markVerified(fact.id, false);
        }
      }
    }
    result.adjustedWeights = this.adjustWeights(input.userId);
    return result;
  }

  /** 记忆级净信号（供 injector 重排：like +1 / dislike -1）。 */
  memoryAdjustments(userId = 'default'): Map<string, number> {
    const map = new Map<string, number>();
    for (const r of this.feedback.listByUser(userId)) {
      if (r.target_type !== 'memory') continue;
      const delta = r.kind === 'like' ? 1 : r.kind === 'dislike' ? -1 : 0;
      map.set(r.target_id, (map.get(r.target_id) ?? 0) + delta);
    }
    return map;
  }

  /** 由反馈信号推导混合检索权重：不喜欢占比越高，越倾向 BM25（精确匹配）。 */
  adjustWeights(userId = 'default'): { vector: number; bm25: number } {
    let like = 0;
    let dislike = 0;
    for (const r of this.feedback.listByUser(userId)) {
      if (r.kind === 'like') like += 1;
      else if (r.kind === 'dislike') dislike += 1;
    }
    const total = like + dislike;
    if (total === 0) return { vector: 0.6, bm25: 0.4 };
    const bm25 = Math.round((0.4 + 0.2 * (dislike / total)) * 100) / 100;
    return { vector: Math.round((1 - bm25) * 100) / 100, bm25 };
  }
}
