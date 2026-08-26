import {
  ContentProjectRepo,
  PersonalizationSnapshotRepo,
  newId,
  nowIso,
} from '@ai-knowledge-os/core';
import type {
  ContentOutlineItem,
  ContentProject,
  ContentProjectStatus,
  Database,
  EvidenceClaim,
  NextAction,
  ProductionChecklistItem,
  ResearchPack,
} from '@ai-knowledge-os/core';
import type { Cited } from './types';
import { CreatorService } from './service';

export interface CreateContentProjectInput {
  userId?: string;
  signal: string;
  title?: string;
  topicKey?: string;
  routeType?: ContentProject['route_type'];
  platform?: string;
  audience?: string;
  format?: string;
  coreJudgment?: string;
  evidence?: Array<{
    text: string;
    sourceIds: string[];
    confidence?: number;
    status?: EvidenceClaim['status'];
  }>;
  conflicts?: string[];
}

export interface UpdateContentProjectInput {
  title?: string;
  platform?: string;
  audience?: string;
  format?: string;
  coreJudgment?: string;
  outline?: ContentOutlineItem[];
  productionChecklist?: ProductionChecklistItem[];
  status?: ContentProjectStatus;
  addEvidence?: NonNullable<CreateContentProjectInput['evidence']>;
  resolveConflicts?: boolean;
}

const TERMINAL_STATUSES: ContentProjectStatus[] = ['published', 'reviewed'];

export class ContentProjectService {
  private projects: ContentProjectRepo;
  private snapshots: PersonalizationSnapshotRepo;

  constructor(db: Database, private creator: CreatorService) {
    this.projects = new ContentProjectRepo(db);
    this.snapshots = new PersonalizationSnapshotRepo(db);
  }

  create(input: CreateContentProjectInput): ContentProject {
    const outline = this.creator.createOutline(input.signal, input.userId ?? 'default');
    return this.persistNew(input, outline.points);
  }

  async createAsync(input: CreateContentProjectInput): Promise<ContentProject> {
    const outline = await this.creator.createOutlineAsync(input.signal, input.userId ?? 'default');
    return this.persistNew(input, outline.points);
  }

  get(id: string): ContentProject | undefined {
    return this.projects.get(id);
  }

  list(userId = 'default'): ContentProject[] {
    return this.projects.list(userId);
  }

  getActive(userId = 'default'): ContentProject | undefined {
    return this.projects.getActive(userId);
  }

  update(id: string, patch: UpdateContentProjectInput): ContentProject {
    const current = this.projects.get(id);
    if (!current) throw new Error(`内容项目不存在：${id}`);
    const addedClaims: EvidenceClaim[] = (patch.addEvidence ?? []).map((item) => ({
      id: newId(),
      text: item.text.trim(),
      source_ids: [...new Set(item.sourceIds.filter(Boolean))],
      confidence: item.confidence ?? 0.8,
      status: item.status ?? 'supported',
    })).filter((claim) => claim.text);
    const claims = [...current.research_pack.claims, ...addedClaims]
      .map((claim) => patch.resolveConflicts && claim.status === 'conflicting' ? { ...claim, status: 'supported' as const } : claim);
    const conflicts = patch.resolveConflicts ? [] : current.research_pack.conflicts;
    const researchPack = refreshResearchPack(claims, conflicts);
    const coreJudgment = patch.coreJudgment ?? current.core_judgment;
    const updated: ContentProject = {
      ...current,
      title: patch.title ?? current.title,
      platform: patch.platform ?? current.platform,
      audience: patch.audience ?? current.audience,
      format: patch.format ?? current.format,
      core_judgment: coreJudgment,
      research_pack: researchPack,
      outline: patch.outline ?? syncOutline(current.outline, coreJudgment, addedClaims),
      production_checklist: patch.productionChecklist ?? current.production_checklist,
      version: current.version + 1,
      updated_at: nowIso(),
    };
    updated.production_checklist = refreshChecklist(updated);
    if (patch.status) {
      assertTransition(current.status, patch.status);
      updated.status = patch.status;
      if (patch.status === 'published') updated.published_at = nowIso();
    } else if (current.status !== 'captured' && !TERMINAL_STATUSES.includes(current.status)) {
      updated.status = readinessStatus(updated);
    }
    updated.next_action = nextActionFor(updated);
    this.projects.upsert(updated);
    return updated;
  }

  activateNext(userId = 'default'): ContentProject | undefined {
    const current = this.projects.getActive(userId);
    if (current) return current;
    const affinity = this.snapshots.get(userId)?.state.topic_affinity ?? {};
    const next = this.projects.listCaptured(userId)
      .sort((a, b) => (affinity[b.topic_key] ?? 0) - (affinity[a.topic_key] ?? 0) || a.created_at.localeCompare(b.created_at))[0];
    if (!next) return undefined;
    const status = readinessStatus(next);
    this.projects.updateStatus(next.id, status, nextActionFor({ ...next, status }));
    return this.projects.get(next.id);
  }

  private persistNew(input: CreateContentProjectInput, retrieved: Cited[]): ContentProject {
    const userId = input.userId ?? 'default';
    const now = nowIso();
    const researchPack = buildResearchPack(input, retrieved);
    const outline = buildOutline(input.coreJudgment ?? '', researchPack.claims);
    const base: ContentProject = {
      id: newId(),
      user_id: userId,
      signal: input.signal.trim(),
      title: (input.title ?? input.signal).trim(),
      topic_key: normalizeTopicKey(input.topicKey ?? input.title ?? input.signal),
      status: 'researching',
      route_type: input.routeType ?? 'research',
      platform: input.platform ?? '',
      audience: input.audience ?? '',
      format: input.format ?? 'article',
      core_judgment: input.coreJudgment?.trim() ?? '',
      research_pack: researchPack,
      outline,
      production_checklist: [],
      next_action: { kind: 'wait', label: '正在准备内容项目', reason: '' },
      version: 1,
      created_at: now,
      updated_at: now,
      published_at: null,
    };
    base.production_checklist = refreshChecklist(base);
    base.status = this.projects.getActive(userId) ? 'captured' : readinessStatus(base);
    base.next_action = nextActionFor(base);
    this.projects.upsert(base);
    return base;
  }
}

function buildResearchPack(input: CreateContentProjectInput, retrieved: Cited[]): ResearchPack {
  const source = input.evidence?.length
    ? input.evidence.map((item) => ({
        id: newId(),
        text: item.text,
        source_ids: [...new Set(item.sourceIds)],
        confidence: item.confidence ?? 0.8,
        status: item.status ?? 'supported',
      }))
    : retrieved.map((item) => ({
        id: newId(),
        text: item.text,
        source_ids: [...new Set(item.source_ids)],
        confidence: item.source_ids.length ? 0.8 : 0.4,
        status: item.source_ids.length ? 'supported' as const : 'needs_evidence' as const,
      }));
  return refreshResearchPack(source, [...new Set(input.conflicts ?? [])]);
}

function refreshResearchPack(claims: EvidenceClaim[], conflicts: string[]): ResearchPack {
  const sourceIds = [...new Set(claims.flatMap((claim) => claim.source_ids))];
  const missing: string[] = [];
  if (!claims.length) missing.push('缺少可追溯事实');
  if (sourceIds.length < 2) missing.push('需要补充独立来源，或明确披露当前只有单一来源');
  if (claims.some((claim) => claim.status === 'needs_evidence' || !claim.source_ids.length)) missing.push('存在尚未获得来源支持的事实');
  if (conflicts.length || claims.some((claim) => claim.status === 'conflicting')) missing.push('存在需要人工确认的来源冲突');
  return { claims, conflicts, missing_evidence: [...new Set(missing)], source_ids: sourceIds };
}

function buildOutline(coreJudgment: string, claims: EvidenceClaim[]): ContentOutlineItem[] {
  const items: ContentOutlineItem[] = [];
  if (coreJudgment.trim()) {
    items.push({ id: newId(), text: coreJudgment.trim(), role: 'creator_judgment', source_ids: [] });
  }
  items.push(...claims.map((claim) => ({
    id: newId(), text: claim.text, role: 'evidence' as const, source_ids: claim.source_ids,
  })));
  return items;
}

function syncOutline(current: ContentOutlineItem[], coreJudgment: string, addedClaims: EvidenceClaim[]): ContentOutlineItem[] {
  const nonJudgment = current.filter((item) => item.role !== 'creator_judgment');
  const existingEvidence = new Set(nonJudgment.map((item) => `${item.text}|${item.source_ids.join(',')}`));
  const addedOutline = addedClaims
    .filter((claim) => !existingEvidence.has(`${claim.text}|${claim.source_ids.join(',')}`))
    .map((claim) => ({ id: newId(), text: claim.text, role: 'evidence' as const, source_ids: claim.source_ids }));
  return [
    ...(coreJudgment.trim() ? [{ id: current.find((item) => item.role === 'creator_judgment')?.id ?? newId(), text: coreJudgment.trim(), role: 'creator_judgment' as const, source_ids: [] }] : []),
    ...nonJudgment,
    ...addedOutline,
  ];
}

function refreshChecklist(project: ContentProject): ProductionChecklistItem[] {
  const previous = new Map(project.production_checklist.map((item) => [item.id, item]));
  const sourceCount = new Set(project.research_pack.source_ids).size;
  const entries: ProductionChecklistItem[] = [
    checklist('core_judgment', '补充创作者自己的核心判断', !!project.core_judgment, '避免把资料摘要当成个人观点'),
    checklist('claim_sources', '逐条保留事实来源', project.research_pack.claims.length > 0 && project.research_pack.claims.every((claim) => claim.source_ids.length > 0), '关键事实必须可追溯'),
    checklist('independent_source', '补充独立来源或披露单一来源边界', sourceCount >= 2, '避免转载或单一厂商材料虚增可信度'),
    checklist('audience_platform', '确认目标受众与发布平台', !!project.audience && !!project.platform, '专业深度和表达形式取决于具体受众'),
    checklist('production_assets', '确认案例、配图、演示或拍摄素材', previous.get('production_assets')?.completed ?? false, '在制作前发现缺口，减少后期返工'),
  ];
  return entries.map((entry) => previous.has(entry.id) && entry.id === 'production_assets'
    ? { ...entry, completed: previous.get(entry.id)!.completed }
    : entry);
}

function checklist(id: string, label: string, completed: boolean, reason: string): ProductionChecklistItem {
  return { id, label, required: true, completed, reason };
}

function readinessStatus(project: ContentProject): ContentProjectStatus {
  const evidenceIncomplete = project.research_pack.source_ids.length < 2
    || project.research_pack.claims.some((claim) => !claim.source_ids.length || claim.status === 'needs_evidence' || claim.status === 'conflicting');
  if (
    !project.research_pack.claims.length
    || evidenceIncomplete
    || !project.core_judgment
    || project.research_pack.conflicts.length
    || !project.platform
    || !project.audience
  ) return 'researching';
  return project.status === 'producing' ? 'producing' : 'ready_to_create';
}

export function nextActionFor(project: ContentProject): NextAction {
  if (project.status === 'captured') return { kind: 'wait', label: '等待当前内容项目完成', reason: '前台一次只推进一个项目，避免制造新的选择负担' };
  if (project.status === 'blocked') return { kind: 'wait', label: '处理当前阻塞', reason: '先解决卡点，再继续扩大内容范围' };
  if (project.status === 'published') return { kind: 'review', label: '记录发布后观察', reason: '发布行为是强反馈，但效果原因仍需谨慎复盘' };
  if (project.status === 'reviewed') return { kind: 'wait', label: '项目已归档', reason: '等待下一个创作信号' };
  if (project.status === 'producing') {
    const assets = project.production_checklist.find((item) => item.id === 'production_assets');
    return assets?.completed
      ? { kind: 'publish', label: '确认并导出发布版本', reason: '核心研究和制作素材均已准备' }
      : { kind: 'prepare_assets', label: '补齐案例、配图或演示素材', reason: '先消除制作阶段最常见的返工风险' };
  }
  if (!project.research_pack.claims.length) return { kind: 'add_evidence', label: '补充至少一条可核验材料', reason: '当前没有可支持内容结构的事实' };
  if (project.research_pack.conflicts.length || project.research_pack.claims.some((claim) => claim.status === 'conflicting')) return { kind: 'review_conflict', label: '确认来源冲突如何处理', reason: '不能把冲突材料包装成确定结论' };
  if (project.research_pack.claims.some((claim) => !claim.source_ids.length || claim.status === 'needs_evidence')) return { kind: 'add_evidence', label: '为未支持的事实补充来源', reason: '尚未核验的断言不能进入可创作状态' };
  if (project.research_pack.source_ids.length < 2) return { kind: 'add_evidence', label: '补充独立来源或标注单一来源', reason: '当前证据不足以支撑强结论' };
  if (!project.core_judgment) return { kind: 'add_judgment', label: '补充你对这个主题的核心判断', reason: '系统负责材料组织，创作者保留观点判断' };
  if (!project.platform || !project.audience) return { kind: 'set_brief', label: '确认发布平台与目标受众', reason: '系统需要据此控制内容深度和表达形式' };
  return { kind: 'edit_outline', label: '检查并编辑内容结构', reason: '研究材料已就绪，可以直接进入表达' };
}

function assertTransition(from: ContentProjectStatus, to: ContentProjectStatus): void {
  if (from === to) return;
  const allowed: Record<ContentProjectStatus, ContentProjectStatus[]> = {
    captured: ['researching', 'ready_to_create', 'blocked'],
    researching: ['ready_to_create', 'blocked'],
    ready_to_create: ['producing', 'blocked'],
    producing: ['published', 'blocked'],
    published: ['reviewed'],
    reviewed: [],
    blocked: ['researching', 'ready_to_create', 'producing'],
  };
  if (!allowed[from].includes(to)) throw new Error(`不允许的内容项目状态变化：${from} → ${to}`);
}

export function normalizeTopicKey(value: string): string {
  const normalized = value.toLowerCase().replace(/[\p{P}\p{S}]+/gu, ' ').replace(/\s+/g, ' ').trim();
  return normalized.split(' ').slice(0, 8).join(' ') || 'untitled';
}
