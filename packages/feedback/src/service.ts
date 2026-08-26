import {
  ActivityEventRepo,
  ContentProjectRepo,
  Database,
  FeedbackRepo,
  L1Repo,
  PersonalizationSnapshotRepo,
  newId,
  nowIso,
} from '@ai-knowledge-os/core';
import type {
  ActivityEvent,
  ContentProjectStatus,
  NextAction,
  PersonalizationSnapshot,
  PersonalizationState,
} from '@ai-knowledge-os/core';
import type { FeedbackInput, ApplyResult, ProjectActivityInput, ProjectActivityResult } from './types';

/**
 * 反馈闭环（P1）：赞/踩/编辑反哺记忆信任、蒸馏、检索权重。
 * 反馈仅影响本用户，不用于训练；编辑记忆触发重新蒸馏。
 */
export class FeedbackService {
  private feedback: FeedbackRepo;
  private l1: L1Repo;
  private activities: ActivityEventRepo;
  private projects: ContentProjectRepo;
  private snapshots: PersonalizationSnapshotRepo;

  constructor(db: Database) {
    this.feedback = new FeedbackRepo(db);
    this.l1 = new L1Repo(db);
    this.activities = new ActivityEventRepo(db);
    this.projects = new ContentProjectRepo(db);
    this.snapshots = new PersonalizationSnapshotRepo(db);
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

  /**
   * 记录内容生产中的自然行为。单次打开、编辑或跳过只留痕，不直接解释为长期偏好；
   * 只有发布、导出、进入制作或重复卡点等较强信号才进入可撤销状态快照。
   */
  recordProjectActivity(input: ProjectActivityInput): ProjectActivityResult {
    const project = this.projects.get(input.projectId);
    if (!project) throw new Error(`内容项目不存在：${input.projectId}`);
    this.assertActivityTransition(project.status, input.type, input.payload ?? {});
    const event: ActivityEvent = {
      id: newId(),
      user_id: input.userId ?? project.user_id,
      project_id: project.id,
      type: input.type,
      payload: input.payload ?? {},
      created_at: input.createdAt ?? nowIso(),
      reverted_at: null,
    };
    this.activities.append(event);
    this.applyProjectStage(event);
    return { event, snapshot: this.rebuildSnapshot(event.user_id) };
  }

  revertProjectActivity(eventId: string): PersonalizationSnapshot {
    const event = this.activities.get(eventId);
    if (!event) throw new Error(`行为事件不存在：${eventId}`);
    this.activities.revert(eventId);
    return this.rebuildSnapshot(event.user_id);
  }

  listProjectActivities(projectId: string, includeReverted = false): ActivityEvent[] {
    return this.activities.listByProject(projectId, includeReverted);
  }

  getPersonalizationSnapshot(userId = 'default'): PersonalizationSnapshot {
    return this.snapshots.get(userId) ?? this.rebuildSnapshot(userId);
  }

  private rebuildSnapshot(userId: string): PersonalizationSnapshot {
    const events = this.activities.listByUser(userId);
    const previous = this.snapshots.get(userId);
    const state: PersonalizationState = {
      topic_affinity: {},
      format_affinity: {},
      evidence_threshold: 0.7,
      recent_published_topics: [],
      production_bottlenecks: {},
    };
    const abandonedByTopic: Record<string, number> = {};
    let evidenceAdded = 0;
    for (const event of events) {
      const project = this.projects.get(event.project_id);
      if (!project) continue;
      const topic = project.topic_key;
      const format = project.format || 'article';
      if (event.type === 'stage_changed' && event.payload.to === 'producing') {
        state.topic_affinity[topic] = (state.topic_affinity[topic] ?? 0) + 0.05;
      }
      if (event.type === 'project_exported') {
        state.topic_affinity[topic] = (state.topic_affinity[topic] ?? 0) + 0.05;
      }
      if (event.type === 'project_published') {
        state.topic_affinity[topic] = (state.topic_affinity[topic] ?? 0) + 0.2;
        state.format_affinity[format] = (state.format_affinity[format] ?? 0) + 0.1;
        if (!state.recent_published_topics.includes(topic)) state.recent_published_topics.push(topic);
      }
      if (event.type === 'project_abandoned') {
        abandonedByTopic[topic] = (abandonedByTopic[topic] ?? 0) + 1;
      }
      if (event.type === 'project_blocked') {
        const stage = typeof event.payload.stage === 'string' ? event.payload.stage : 'unknown';
        state.production_bottlenecks[stage] = (state.production_bottlenecks[stage] ?? 0) + 1;
      }
      if (event.type === 'evidence_added') evidenceAdded += 1;
    }
    for (const [topic, count] of Object.entries(abandonedByTopic)) {
      // 第一次放弃可能只是时间不足；从第二次同主题放弃开始才做小幅、可撤销降权。
      const penalty = Math.max(0, count - 1) * 0.1;
      state.topic_affinity[topic] = (state.topic_affinity[topic] ?? 0) - penalty;
    }
    state.evidence_threshold = Math.min(0.9, 0.7 + Math.max(0, evidenceAdded - 1) * 0.05);
    state.topic_affinity = clampWeights(state.topic_affinity);
    state.format_affinity = clampWeights(state.format_affinity);
    const snapshot: PersonalizationSnapshot = {
      user_id: userId,
      version: (previous?.version ?? 0) + 1,
      state,
      source_event_ids: events.map((event) => event.id),
      updated_at: nowIso(),
    };
    this.snapshots.upsert(snapshot);
    return snapshot;
  }

  private applyProjectStage(event: ActivityEvent): void {
    const current = this.projects.get(event.project_id);
    if (!current) return;
    if (event.type === 'project_published') {
      this.projects.updateStatus(current.id, 'published', stageNextAction('published'), event.created_at);
      return;
    }
    if (event.type === 'project_blocked') {
      this.projects.updateStatus(current.id, 'blocked', stageNextAction('blocked'));
      return;
    }
    if (event.type !== 'stage_changed') return;
    const requested = event.payload.to;
    if (typeof requested !== 'string' || !isProjectStatus(requested)) return;
    this.projects.updateStatus(current.id, requested, stageNextAction(requested), requested === 'published' ? event.created_at : null);
  }

  private assertActivityTransition(current: ContentProjectStatus, type: ProjectActivityInput['type'], payload: Record<string, unknown>): void {
    if (type === 'project_published' && current !== 'producing') {
      throw new Error('内容项目尚未进入制作或补齐发布条件，不能记录为已发布');
    }
    if (type === 'project_blocked' && ['captured', 'published', 'reviewed'].includes(current)) {
      throw new Error(`当前项目状态 ${current} 不能记录生产阻塞`);
    }
    if (type !== 'stage_changed') return;
    const requested = payload.to;
    if (typeof requested !== 'string' || !isProjectStatus(requested)) throw new Error('stage_changed 缺少有效的目标状态');
    if (requested === current) return;
    const allowed: Record<ContentProjectStatus, ContentProjectStatus[]> = {
      captured: [],
      researching: ['ready_to_create', 'blocked'],
      ready_to_create: ['producing', 'blocked'],
      producing: ['published', 'blocked'],
      published: ['reviewed'],
      reviewed: [],
      blocked: ['researching', 'ready_to_create', 'producing'],
    };
    if (!allowed[current].includes(requested)) throw new Error(`不允许的行为状态变化：${current} → ${requested}`);
  }
}

function clampWeights(weights: Record<string, number>): Record<string, number> {
  return Object.fromEntries(Object.entries(weights).map(([key, value]) => [key, Math.round(Math.max(-0.5, Math.min(0.5, value)) * 100) / 100]));
}

function isProjectStatus(value: string): value is ContentProjectStatus {
  return ['captured', 'researching', 'ready_to_create', 'producing', 'published', 'reviewed', 'blocked'].includes(value);
}

function stageNextAction(status: ContentProjectStatus): NextAction {
  const actions: Record<ContentProjectStatus, NextAction> = {
    captured: { kind: 'wait', label: '等待当前项目完成', reason: '一次只推进一个内容项目' },
    researching: { kind: 'add_evidence', label: '继续补充研究材料', reason: '研究阶段尚未完成' },
    ready_to_create: { kind: 'edit_outline', label: '检查并编辑内容结构', reason: '研究材料已进入可创作状态' },
    producing: { kind: 'prepare_assets', label: '补齐制作素材', reason: '在发布前检查案例、配图和演示材料' },
    published: { kind: 'review', label: '记录发布后观察', reason: '发布是强反馈，但原因需要谨慎复盘' },
    reviewed: { kind: 'wait', label: '项目已归档', reason: '等待下一个创作信号' },
    blocked: { kind: 'wait', label: '处理当前阻塞', reason: '先解决卡点，再继续推进' },
  };
  return actions[status];
}
