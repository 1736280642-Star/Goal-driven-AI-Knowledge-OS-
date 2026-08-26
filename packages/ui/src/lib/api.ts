// API 数据层：经 Vite 代理 `/api` → @ai-knowledge-os/api（端口 8787）

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly path: string,
  ) {
    super(message)
    this.name = 'ApiError'
  }
}

export interface UserFacingError {
  title: string
  detail: string
}

export function toUserFacingError(error: unknown, action = '加载内容'): UserFacingError {
  if (error instanceof ApiError && error.status === 0) {
    return {
      title: '无法连接本地服务',
      detail: `${action}尚未完成。已保留页面中的内容，请启动 KariMind 服务后重试。`,
    }
  }
  const detail = error instanceof Error && error.message
    ? error.message
    : '服务没有返回可识别的结果。'
  return {
    title: `${action}失败`,
    detail: `${detail} 页面中的输入仍会保留，请检查后重试。`,
  }
}

export async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const base = window.location.pathname === '/knowledge-os' || window.location.pathname.startsWith('/knowledge-os/')
    ? '/knowledge-os'
    : ''
  let res: Response
  try {
    res = await fetch(`${base}${path}`, {
      headers: { 'Content-Type': 'application/json' },
      ...init,
    })
  } catch {
    throw new ApiError('本地 API 服务没有响应。', 0, path)
  }
  if (!res.ok) {
    const body = await res.json().catch(() => null) as { error?: string } | null
    throw new ApiError(body?.error || `服务返回 ${res.status}。`, res.status, path)
  }
  return res.json() as Promise<T>
}

// 与后端 ProactiveDigest 对齐
export interface DigestHotTopic {
  text: string
  source_ids: string[]
  reason: string
}

export interface ProactiveDigest {
  generated_at: string
  summary: string
  hotTopics: DigestHotTopic[]
  outline: { kind: string; title: string; tone: string; points: Array<{ text: string; source_ids: string[] }> }
  sopReminders: Array<{ title: string; version: number }>
  gaps: Array<{ id: string; goal_id: string; knowledge_area: string; level: number; priority: number }>
  preferences: Record<string, unknown>
}

export interface EvidenceClaim {
  id: string
  text: string
  source_ids: string[]
  confidence: number
  status: 'supported' | 'conflicting' | 'needs_evidence'
}

export interface CollectionItem {
  id: string
  url: string
  source: string
  summary: string | null
  goal_relevance: number
  collected_at: string
  published_at?: string | null
  transcript_status?: string
}

export type NextActionKind =
  | 'wait'
  | 'review'
  | 'publish'
  | 'prepare_assets'
  | 'add_evidence'
  | 'review_conflict'
  | 'add_judgment'
  | 'set_brief'
  | 'edit_outline'

export interface ContentProject {
  id: string
  signal: string
  title: string
  topic_key: string
  status: 'captured' | 'researching' | 'ready_to_create' | 'producing' | 'published' | 'reviewed' | 'blocked'
  platform: string
  audience: string
  format: string
  core_judgment: string
  research_pack: {
    claims: EvidenceClaim[]
    conflicts: string[]
    missing_evidence: string[]
    source_ids: string[]
  }
  outline: Array<{ id: string; text: string; role: string; source_ids: string[] }>
  production_checklist: Array<{ id: string; label: string; required: boolean; completed: boolean; reason: string }>
  next_action: { kind: NextActionKind; label: string; reason: string }
  version: number
  created_at: string
  updated_at: string
  published_at: string | null
}
