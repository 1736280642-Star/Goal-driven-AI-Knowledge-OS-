// API 数据层：经 Vite 代理 `/api` → @ai-knowledge-os/api（端口 8787）

export async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const base = window.location.pathname === '/knowledge-os' || window.location.pathname.startsWith('/knowledge-os/')
    ? '/knowledge-os'
    : ''
  const res = await fetch(`${base}${path}`, {
    headers: { 'Content-Type': 'application/json' },
    ...init,
  })
  if (!res.ok) throw new Error(`API ${res.status}: ${path}`)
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
