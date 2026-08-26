import { z } from 'zod';

/**
 * 数据模型（对齐 PRD §5.4）
 * 目标图谱：Goal → SubGoal → Gap
 * 实体图谱：Node（7 类实体）+ Edge（6 类关系）
 * 偏好：Preference（7 个维度）
 * 资产：Asset（5 类可执行资产）
 * 记忆：L0 原始 → L1 原子事实 → L2 场景 → L3 画像
 */

export const NODE_TYPES = ['人物', '产品', '机构', '论文', '概念', '事件', '工具'] as const;
export const EDGE_TYPES = ['related_to', 'competes_with', 'built_on', 'cites', 'founded_by', 'discussed_in'] as const;
export const ASSET_TYPES = ['methodology', 'sop', 'workflow', 'plan', 'outline'] as const;
export const PREFERENCE_KEYS = ['tone', 'platforms', 'depth', 'output_format', 'digest_time', 'push_frequency', 'focus_areas'] as const;

// ---- 目标图谱 ----
export const GoalSchema = z.object({
  id: z.string(),
  text: z.string(),
  deadline: z.string().optional(),
  status: z.enum(['active', 'done', 'paused']).default('active'),
  parent_id: z.string().nullable().default(null),
});
export type Goal = z.infer<typeof GoalSchema>;

export const SubGoalSchema = z.object({
  id: z.string(),
  goal_id: z.string(),
  text: z.string(),
  status: z.enum(['active', 'done']).default('active'),
});
export type SubGoal = z.infer<typeof SubGoalSchema>;

export const GapSchema = z.object({
  id: z.string(),
  goal_id: z.string(),
  knowledge_area: z.string(),
  level: z.number().int().min(0).max(5).default(0),
  priority: z.number().int().min(0).default(0),
});
export type Gap = z.infer<typeof GapSchema>;

// ---- 实体图谱 ----
export const NodeSchema = z.object({
  id: z.string(),
  type: z.enum(NODE_TYPES),
  name: z.string(),
  aliases: z.array(z.string()).default([]),
  source_ids: z.array(z.string()).default([]),
  confidence: z.number().min(0).max(1),
  goal_relevance: z.number().min(0).max(1).default(0),
  created_at: z.string().default(() => new Date().toISOString()),
  updated_at: z.string().default(() => new Date().toISOString()),
});
export type EntityNode = z.infer<typeof NodeSchema>;

export const EdgeSchema = z.object({
  from_id: z.string(),
  to_id: z.string(),
  type: z.enum(EDGE_TYPES),
  source_ids: z.array(z.string()).default([]),
  confidence: z.number().min(0).max(1),
  created_at: z.string().default(() => new Date().toISOString()),
});
export type EntityEdge = z.infer<typeof EdgeSchema>;

// ---- 偏好 ----
export const PreferenceSchema = z.object({
  user_id: z.string().default('default'),
  key: z.enum(PREFERENCE_KEYS),
  value: z.unknown(),
  updated_at: z.string().default(() => new Date().toISOString()),
});
export type Preference = z.infer<typeof PreferenceSchema>;

// ---- 可执行资产 ----
export const AssetSchema = z.object({
  id: z.string(),
  type: z.enum(ASSET_TYPES),
  title: z.string(),
  goal_id: z.string().nullable().default(null),
  content: z.string(),
  source_ids: z.array(z.string()).default([]),
  version: z.number().int().default(1),
  created_at: z.string().default(() => new Date().toISOString()),
});
export type Asset = z.infer<typeof AssetSchema>;

// ---- 记忆 L0-L3 ----
export const TRANSCRIPT_STATUSES = ['n/a', 'pending', 'done', 'failed'] as const;
export type TranscriptStatus = (typeof TRANSCRIPT_STATUSES)[number];

export const L0ItemSchema = z.object({
  id: z.string(),
  url: z.string(),
  source: z.string(),
  hash: z.string(),
  summary: z.string().nullable().default(null),          // 概要（短文本，进 DB，展示用）
  content_path: z.string().nullable().default(null),      // 原文/转录文件路径（外置，不进 DB）
  transcript_status: z.enum(TRANSCRIPT_STATUSES).default('n/a'),
  goal_relevance: z.number().min(0).max(1).default(0),
  published_at: z.string().nullable().default(null),       // 原内容发布时间
  collected_at: z.string().default(() => new Date().toISOString()),
  distilled_at: z.string().nullable().default(null),
});
export type L0Item = z.infer<typeof L0ItemSchema>;

export const L1FactSchema = z.object({
  id: z.string(),
  l0_id: z.string(),
  content: z.string(),
  source_ids: z.array(z.string()).default([]),
  confidence: z.number().min(0).max(1),
  verified: z.boolean().default(false),
  created_at: z.string().default(() => new Date().toISOString()),
});
export type L1Fact = z.infer<typeof L1FactSchema>;

export interface MemoryEmbedding {
  fact_id: string;
  provider: string;
  model: string;
  content_hash: string;
  dimensions: number;
  vector: number[];
  updated_at: string;
}

export const L2SceneSchema = z.object({
  id: z.string(),
  theme: z.string(),
  fact_ids: z.array(z.string()).default([]),
  summary: z.string(),
  created_at: z.string().default(() => new Date().toISOString()),
});
export type L2Scene = z.infer<typeof L2SceneSchema>;

export const L3ProfileSchema = z.object({
  id: z.string(),
  user_id: z.string().default('default'),
  identity: z.string(),
  level: z.string().default(''),
  tech_stack: z.array(z.string()).default([]),
  tone: z.string().default('auto'),
  updated_at: z.string().default(() => new Date().toISOString()),
});
export type L3Profile = z.infer<typeof L3ProfileSchema>;

// ---- 采集计划（onboarding 生成，collector 消费） ----
export const CollectionPlanSchema = z.object({
  id: z.string(),
  user_id: z.string().default('default'),
  sources: z.array(z.string()).default([]),      // 平台/来源
  topics: z.array(z.string()).default([]),       // 话题关键词
  schedule: z.string().default('0 * * * *'),     // 采集频率（cron）
  priorities: z.array(z.string()).default([]),   // 优先级知识领域
  created_at: z.string().default(() => new Date().toISOString()),
  updated_at: z.string().default(() => new Date().toISOString()),
});
export type CollectionPlan = z.infer<typeof CollectionPlanSchema>;

// ---- 真实采集来源 ----
export const CollectionSourceSchema = z.object({
  id: z.string(),
  user_id: z.string().default('default'),
  type: z.enum(['rss']),
  url: z.string().url(),
  name: z.string().default(''),
  enabled: z.boolean().default(true),
  created_at: z.string().default(() => new Date().toISOString()),
  updated_at: z.string().default(() => new Date().toISOString()),
});
export type CollectionSource = z.infer<typeof CollectionSourceSchema>;

export interface StoredDailyDigest {
  id: string;
  user_id: string;
  digest_date: string;
  query: string;
  payload: unknown;
  generated_at: string;
}

export interface JobRun {
  job_key: string;
  last_run_at: string;
  status: 'success' | 'failed';
  message: string | null;
}

// ---- 内容项目（MVP1：从选题卡升级为可推进的工作对象） ----
export const CONTENT_PROJECT_STATUSES = [
  'captured', 'researching', 'ready_to_create', 'producing', 'published', 'reviewed', 'blocked',
] as const;
export type ContentProjectStatus = (typeof CONTENT_PROJECT_STATUSES)[number];

export const EVIDENCE_CLAIM_STATUSES = ['supported', 'conflicting', 'needs_evidence'] as const;
export type EvidenceClaimStatus = (typeof EVIDENCE_CLAIM_STATUSES)[number];

export const EvidenceClaimSchema = z.object({
  id: z.string(),
  text: z.string(),
  source_ids: z.array(z.string()).default([]),
  confidence: z.number().min(0).max(1).default(0),
  status: z.enum(EVIDENCE_CLAIM_STATUSES).default('supported'),
});
export type EvidenceClaim = z.infer<typeof EvidenceClaimSchema>;

export const ResearchPackSchema = z.object({
  claims: z.array(EvidenceClaimSchema).default([]),
  conflicts: z.array(z.string()).default([]),
  missing_evidence: z.array(z.string()).default([]),
  source_ids: z.array(z.string()).default([]),
});
export type ResearchPack = z.infer<typeof ResearchPackSchema>;

export const ContentOutlineItemSchema = z.object({
  id: z.string(),
  text: z.string(),
  role: z.enum(['creator_judgment', 'evidence', 'transition', 'cta']).default('evidence'),
  source_ids: z.array(z.string()).default([]),
});
export type ContentOutlineItem = z.infer<typeof ContentOutlineItemSchema>;

export const ProductionChecklistItemSchema = z.object({
  id: z.string(),
  label: z.string(),
  required: z.boolean().default(true),
  completed: z.boolean().default(false),
  reason: z.string().default(''),
});
export type ProductionChecklistItem = z.infer<typeof ProductionChecklistItemSchema>;

export const NextActionSchema = z.object({
  kind: z.enum(['add_evidence', 'add_judgment', 'review_conflict', 'set_brief', 'edit_outline', 'prepare_assets', 'publish', 'review', 'wait']),
  label: z.string(),
  reason: z.string(),
});
export type NextAction = z.infer<typeof NextActionSchema>;

export const ContentProjectSchema = z.object({
  id: z.string(),
  user_id: z.string().default('default'),
  signal: z.string(),
  title: z.string(),
  topic_key: z.string(),
  status: z.enum(CONTENT_PROJECT_STATUSES),
  route_type: z.enum(['original', 'research', 'repurpose', 'rewrite']).default('research'),
  platform: z.string().default(''),
  audience: z.string().default(''),
  format: z.string().default('article'),
  core_judgment: z.string().default(''),
  research_pack: ResearchPackSchema,
  outline: z.array(ContentOutlineItemSchema).default([]),
  production_checklist: z.array(ProductionChecklistItemSchema).default([]),
  next_action: NextActionSchema,
  version: z.number().int().min(1).default(1),
  created_at: z.string(),
  updated_at: z.string(),
  published_at: z.string().nullable().default(null),
});
export type ContentProject = z.infer<typeof ContentProjectSchema>;

// ---- 自然行为反馈（MVP2：从显式赞踩升级为可回放事件） ----
export const ACTIVITY_EVENT_TYPES = [
  'project_opened', 'judgment_added', 'outline_edited', 'evidence_added', 'stage_changed',
  'project_exported', 'project_published', 'project_skipped', 'project_abandoned', 'project_blocked',
] as const;
export type ActivityEventType = (typeof ACTIVITY_EVENT_TYPES)[number];

export const ActivityEventSchema = z.object({
  id: z.string(),
  user_id: z.string().default('default'),
  project_id: z.string(),
  type: z.enum(ACTIVITY_EVENT_TYPES),
  payload: z.record(z.unknown()).default({}),
  created_at: z.string(),
  reverted_at: z.string().nullable().default(null),
});
export type ActivityEvent = z.infer<typeof ActivityEventSchema>;

export const PersonalizationStateSchema = z.object({
  topic_affinity: z.record(z.number()).default({}),
  format_affinity: z.record(z.number()).default({}),
  evidence_threshold: z.number().min(0).max(1).default(0.7),
  recent_published_topics: z.array(z.string()).default([]),
  production_bottlenecks: z.record(z.number()).default({}),
});
export type PersonalizationState = z.infer<typeof PersonalizationStateSchema>;

export const PersonalizationSnapshotSchema = z.object({
  user_id: z.string().default('default'),
  version: z.number().int().min(1),
  state: PersonalizationStateSchema,
  source_event_ids: z.array(z.string()).default([]),
  updated_at: z.string(),
});
export type PersonalizationSnapshot = z.infer<typeof PersonalizationSnapshotSchema>;
