import { useMemo, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { GraphCanvas } from '@/components/graph/GraphCanvas'
import { GraphLegend } from '@/components/graph/GraphLegend'
import { NodeDetail } from '@/components/graph/NodeDetail'
import { MOCK_GRAPH, queryNeighbors } from '@/lib/graph-data'
import type { GraphData } from '@/lib/graph-model'
import type { ProactiveDigest } from '@/lib/api'
import { useApi } from '@/hooks/useApi'
import { OnboardingView } from '@/components/OnboardingView'
import { api } from '@/lib/api'
import { Input } from '@/components/ui/input'

const NAV = ['图谱', '采集', '看板', '记忆与偏好', '引导'] as const
type View = (typeof NAV)[number]

const MOCK_METRICS = [
  { k: '记忆条目', v: '—' },
  { k: '图谱实体', v: '—' },
  { k: '主动服务采纳率', v: '—' },
  { k: '本周有效输出', v: '—' },
]

export default function App() {
  const [view, setView] = useState<View>('图谱')
  const [dark, setDark] = useState(false)
  const [selectedId, setSelectedId] = useState<string | null>(null)

  const graphApi = useApi<GraphData>('/api/graph', MOCK_GRAPH)
  const graph = graphApi.data ?? MOCK_GRAPH

  const selection = useMemo(() => {
    if (!selectedId) return null
    try {
      return queryNeighbors(graph, selectedId)
    } catch {
      return null
    }
  }, [selectedId, graph])

  function toggleTheme() {
    setDark((d) => {
      const next = !d
      document.documentElement.classList.toggle('dark', next)
      return next
    })
  }

  const status = graphApi.loading
    ? { text: '加载中…', cls: 'text-muted-foreground' }
    : graphApi.error
      ? { text: '离线 · 演示数据', cls: 'text-amber-500' }
      : { text: '实时数据', cls: 'text-emerald-500' }

  return (
    <div className="flex h-dvh bg-background text-foreground">
      {/* 侧栏 */}
      <aside className="flex w-56 shrink-0 flex-col border-r border-border">
        <div className="flex h-16 items-center gap-2.5 px-5">
          <span className="brand-gradient h-6 w-6 shrink-0 rounded-md" />
          <span className="text-sm font-semibold tracking-tight">KariMind</span>
        </div>
        <nav className="flex flex-col gap-1 px-3 py-2">
          {NAV.map((item) => (
            <button
              key={item}
              onClick={() => setView(item)}
              className={
                'flex h-9 items-center rounded-md px-3 text-sm transition-colors ' +
                (view === item
                  ? 'bg-primary/10 font-medium text-primary'
                  : 'text-muted-foreground hover:bg-muted hover:text-foreground')
              }
            >
              {item}
            </button>
          ))}
        </nav>
        <div className="mt-auto border-t border-border p-3">
          <Button variant="outline" size="sm" onClick={toggleTheme} className="w-full">
            {dark ? '浅色模式' : '深色模式'}
          </Button>
        </div>
      </aside>

      {/* 主内容 */}
      <main className="flex-1 overflow-hidden">
        {view === '图谱' && (
          <div className="flex h-full">
            <div className="flex min-w-0 flex-1 flex-col">
              <GraphHeader
                title="知识图谱"
                meta={`${graph.nodes.length} 节点 · ${graph.edges.length} 关系`}
                status={status}
                onRefresh={graphApi.refetch}
              />
              <div className="min-h-0 flex-1 border-t border-border">
                <GraphCanvas data={graph} selectedId={selectedId} onSelect={setSelectedId} />
              </div>
            </div>
            <aside className="flex w-72 shrink-0 flex-col gap-6 overflow-y-auto border-l border-border p-5">
              {selection ? (
                <NodeDetail node={selection.node} neighbors={selection.neighbors} />
              ) : (
                <p className="text-sm text-muted-foreground">点击节点查看详情与邻居。</p>
              )}
              <div className="border-t border-border pt-4">
                <GraphLegend />
              </div>
            </aside>
          </div>
        )}

        {view === '采集' && <CollectionsView />}
        {view === '看板' && <DigestView />}
        {view === '记忆与偏好' && <PreferencesView />}
        {view === '引导' && <OnboardingView />}
      </main>
    </div>
  )
}

function DigestView() {
  const { data, loading, error } = useApi<ProactiveDigest>('/api/digest')
  const digest = data
  return (
    <div className="mx-auto max-w-4xl px-8 py-8">
      <GraphHeader title="主动服务看板" meta={digest ? `生成于 ${digest.generated_at.slice(0, 19).replace('T', ' ')}` : '—'} />
      {loading && !digest && <p className="mt-4 text-sm text-muted-foreground">加载中…</p>}
      {error && !digest && <p className="mt-4 text-sm text-amber-500">API 离线，显示演示数据</p>}
      {digest && (
        <>
          <Card>
            <CardHeader>
              <CardTitle>今日摘要</CardTitle>
              <CardDescription>{digest.summary || '（暂无摘要）'}</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div>
                <p className="mb-2 font-mono text-[11px] uppercase tracking-[0.14em] text-muted-foreground">目标热点</p>
                <div className="flex flex-col gap-2">
                  {digest.hotTopics.map((h) => (
                    <div key={h.text} className="flex items-baseline justify-between rounded-md border border-border px-3 py-2">
                      <span className="text-sm">{h.text}</span>
                      <span className="ml-3 shrink-0 font-mono text-[11px] text-muted-foreground">{h.reason}</span>
                    </div>
                  ))}
                  {digest.hotTopics.length === 0 && <p className="text-xs text-muted-foreground">暂无热点</p>}
                </div>
              </div>
              <div>
                <p className="mb-2 font-mono text-[11px] uppercase tracking-[0.14em] text-muted-foreground">知识缺口</p>
                <div className="flex flex-wrap gap-2">
                  {digest.gaps.map((g) => (
                    <span key={g.id} className="rounded-md border border-border px-2.5 py-1 text-xs text-muted-foreground">{g.knowledge_area}</span>
                  ))}
                  {digest.gaps.length === 0 && <span className="text-xs text-muted-foreground">暂无缺口</span>}
                </div>
              </div>
              {digest.sopReminders.length > 0 && (
                <div>
                  <p className="mb-2 font-mono text-[11px] uppercase tracking-[0.14em] text-muted-foreground">SOP 提醒</p>
                  <div className="flex flex-col gap-1.5">
                    {digest.sopReminders.map((s) => (
                      <div key={s.title} className="flex items-center justify-between rounded-md border border-border px-3 py-2">
                        <span className="text-sm">{s.title}</span>
                        <span className="font-mono text-xs text-muted-foreground">v{s.version}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
          <Metrics />
        </>
      )}
    </div>
  )
}

interface CollectionItem {
  id: string
  url: string
  source: string
  summary: string | null
  goal_relevance: number
  collected_at: string
  transcript_status?: string
}

function isToday(iso: string): boolean {
  const d = new Date(iso)
  const now = new Date()
  return d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth() && d.getDate() === now.getDate()
}

const SOURCE_LABEL: Record<string, string> = {
  x: 'X', youtube: 'YouTube', wechat: '公众号', rss: 'RSS', xiaohongshu: '小红书', douyin: '抖音', manual: '手动',
}

function CollectionsView() {
  const { data, loading, error, refetch } = useApi<{ total: number; items: CollectionItem[] }>('/api/collections')
  const [todayOnly, setTodayOnly] = useState(true)
  const sources = useApi<{ items: Array<{ id: string; name: string; url: string; enabled: boolean }> }>('/api/sources')
  const [feedUrl, setFeedUrl] = useState('')
  const [youtubeUrl, setYoutubeUrl] = useState('')
  const [sourceBusy, setSourceBusy] = useState(false)
  const [sourceMessage, setSourceMessage] = useState<string | null>(null)
  const [transcriberStatus, setTranscriberStatus] = useState<string | null>(null)
  const items = data?.items ?? []
  const filtered = todayOnly ? items.filter((i) => isToday(i.collected_at)) : items

  async function addSource() {
    if (!feedUrl.trim()) return
    setSourceBusy(true)
    setSourceMessage(null)
    try {
      await api('/api/sources', { method: 'POST', body: JSON.stringify({ url: feedUrl }) })
      setFeedUrl('')
      sources.refetch()
      setSourceMessage('RSS 来源已添加')
    } catch (e) {
      setSourceMessage((e as Error).message)
    } finally {
      setSourceBusy(false)
    }
  }

  async function syncSources() {
    setSourceBusy(true)
    setSourceMessage(null)
    try {
      const result = await api<{ stored: number; skippedDuplicate: number; errors: unknown[] }>('/api/sources/sync', { method: 'POST' })
      setSourceMessage(`同步完成：新增 ${result.stored} 条，跳过 ${result.skippedDuplicate} 条，失败 ${result.errors.length} 个来源`)
      refetch()
    } catch (e) {
      setSourceMessage((e as Error).message)
    } finally {
      setSourceBusy(false)
    }
  }

  async function collectYoutube() {
    if (!youtubeUrl.trim()) return
    setSourceBusy(true)
    setSourceMessage(null)
    try {
      const result = await api<{ stored: number; skippedDuplicate: number; segments: number }>('/api/youtube/collect', {
        method: 'POST', body: JSON.stringify({ url: youtubeUrl }),
      })
      setYoutubeUrl('')
      setSourceMessage(result.stored ? `YouTube 转录完成：${result.segments} 个分段已入库` : '该视频已采集，无需重复处理')
      refetch()
    } catch (error) {
      setSourceMessage((error as Error).message)
    } finally {
      setSourceBusy(false)
    }
  }

  async function testTranscriber() {
    setSourceBusy(true)
    try {
      const result = await api<{ ok: boolean; message: string }>('/api/transcriber/test', { method: 'POST' })
      setTranscriberStatus(result.message)
    } catch {
      setTranscriberStatus('无法连接本地 API 服务')
    } finally {
      setSourceBusy(false)
    }
  }

  return (
    <div className="mx-auto max-w-4xl px-8 py-8">
      <GraphHeader
        title="采集详情"
        meta={data ? `共 ${items.length} 条 · 今日 ${items.filter((i) => isToday(i.collected_at)).length} 条` : '—'}
        onRefresh={refetch}
      />
      <div className="mt-4">
        <button
          onClick={() => setTodayOnly((v) => !v)}
          className={
            'rounded-md border px-3 py-1.5 text-xs transition-colors ' +
            (todayOnly ? 'border-primary/40 bg-primary/10 text-primary' : 'border-border text-muted-foreground hover:bg-muted')
          }
        >
          {todayOnly ? '仅看今日' : '查看全部'}
        </button>
      </div>

      <div className="mt-5 rounded-xl border border-border p-4">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-sm font-medium">真实 RSS 来源</p>
            <p className="mt-1 text-xs text-muted-foreground">添加后每小时自动同步，也可以立即手动同步。</p>
          </div>
          <Button variant="outline" size="sm" onClick={syncSources} disabled={sourceBusy}>立即同步</Button>
        </div>
        <div className="mt-3 flex gap-2">
          <Input value={feedUrl} onChange={(e) => setFeedUrl(e.target.value)} placeholder="https://example.com/feed.xml" />
          <Button onClick={addSource} disabled={sourceBusy || !feedUrl.trim()}>添加</Button>
        </div>
        {sourceMessage && <p className="mt-2 text-xs text-muted-foreground">{sourceMessage}</p>}
        {sources.data?.items && sources.data.items.length > 0 && (
          <div className="mt-3 divide-y divide-border border-t border-border">
            {sources.data.items.map((source) => (
              <div key={source.id} className="flex items-center justify-between py-2 text-xs">
                <span className="truncate">{source.name || source.url}</span>
                <span className={source.enabled ? 'text-emerald-500' : 'text-muted-foreground'}>{source.enabled ? '已启用' : '已停用'}</span>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="mt-4 rounded-xl border border-border p-4">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-sm font-medium">YouTube 视频</p>
            <p className="mt-1 text-xs text-muted-foreground">优先读取公开视频字幕；没有字幕时自动使用本地 Whisper。</p>
          </div>
          <Button variant="outline" size="sm" onClick={testTranscriber} disabled={sourceBusy}>检查运行时</Button>
        </div>
        {transcriberStatus && <p className="mt-2 text-xs text-muted-foreground">{transcriberStatus}</p>}
        <div className="mt-3 flex gap-2">
          <Input value={youtubeUrl} onChange={(e) => setYoutubeUrl(e.target.value)} placeholder="https://www.youtube.com/watch?v=..." />
          <Button onClick={collectYoutube} disabled={sourceBusy || !youtubeUrl.trim()}>转录并采集</Button>
        </div>
      </div>

      {loading && !data && <p className="mt-4 text-sm text-muted-foreground">加载中…</p>}
      {error && !data && <p className="mt-4 text-sm text-amber-500">API 离线</p>}

      {data && (
        <div className="mt-5 flex flex-col gap-2">
          {filtered.length === 0 ? (
            <p className="text-sm text-muted-foreground">暂无采集内容</p>
          ) : (
            filtered.map((it) => (
              <div key={it.id} className="flex items-baseline gap-3 rounded-md border border-border px-4 py-3">
                <span className="shrink-0 rounded border border-border px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
                  {SOURCE_LABEL[it.source] ?? it.source}
                </span>
                <span className="min-w-0 flex-1 truncate text-sm">{it.summary || '（无概要）'}</span>
                {it.transcript_status && it.transcript_status !== 'n/a' && (
                  <span className="shrink-0 font-mono text-[10px] text-muted-foreground">
                    {it.transcript_status === 'pending' ? '转写中' : it.transcript_status === 'done' ? '已转写' : '转写失败'}
                  </span>
                )}
                <a href={it.url} target="_blank" rel="noreferrer" className="shrink-0 text-sm text-primary hover:underline">
                  原文 ↗
                </a>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  )
}

function PreferencesView() {
  const { data, loading, error, refetch } = useApi<Record<string, unknown>>('/api/preferences')
  const prefs = data
  return (
    <div className="mx-auto max-w-4xl px-8 py-8">
      <GraphHeader title="记忆与偏好" meta="口吻 / 平台 / 深度 / 输出形式 / 推送节奏" />
      <LlmConnectionCard />
      {loading && !prefs && <p className="mt-4 text-sm text-muted-foreground">加载中…</p>}
      {error && !prefs && <p className="mt-4 text-sm text-amber-500">API 离线</p>}
      {prefs && (
        <div className="mt-6 divide-y divide-border rounded-xl border border-border">
          {Object.entries(prefs).map(([k, v]) => <PreferenceRow key={k} name={k} value={v} onSaved={refetch} />)}
        </div>
      )}
    </div>
  )
}

interface LlmHealth {
  ok: boolean
  mode: 'llm' | 'rule-based'
  provider?: string
  model?: string
  latencyMs: number
  message: string
}

function LlmConnectionCard() {
  const health = useApi<{ capabilities: { distiller: 'llm' | 'rule-based' } }>('/api/health')
  const [testing, setTesting] = useState(false)
  const [result, setResult] = useState<LlmHealth | null>(null)

  async function testConnection() {
    setTesting(true)
    try {
      setResult(await api<LlmHealth>('/api/llm/test', { method: 'POST' }))
    } catch {
      setResult({ ok: false, mode: 'rule-based', latencyMs: 0, message: '无法连接本地 API 服务' })
    } finally {
      setTesting(false)
    }
  }

  const mode = health.data?.capabilities.distiller
  return (
    <div className="mt-5 rounded-xl border border-border p-4">
      <div className="flex items-center justify-between gap-4">
        <div>
          <p className="text-sm font-medium">知识蒸馏模型</p>
          <p className="mt-1 text-xs text-muted-foreground">
            {mode === 'llm' ? '已启用真实 LLM；凭证仅从运行环境读取。' : '当前为规则蒸馏；配置运行时环境变量后重启即可切换。'}
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={testConnection} disabled={testing}>
          {testing ? '测试中…' : '测试连接'}
        </Button>
      </div>
      {result && (
        <p className={`mt-3 text-xs ${result.ok ? 'text-emerald-500' : 'text-amber-500'}`}>
          {result.message}{result.model ? ` · ${result.model}` : ''}{result.ok ? ` · ${result.latencyMs} ms` : ''}
        </p>
      )}
    </div>
  )
}

function PreferenceRow({ name, value, onSaved }: { name: string; value: unknown; onSaved: () => void }) {
  const [draft, setDraft] = useState(typeof value === 'string' ? value : JSON.stringify(value))
  const [saving, setSaving] = useState(false)
  async function save() {
    setSaving(true)
    try {
      let parsed: unknown = draft
      if (draft.startsWith('[') || draft.startsWith('{')) parsed = JSON.parse(draft)
      await api('/api/preferences', { method: 'PUT', body: JSON.stringify({ key: name, value: parsed }) })
      onSaved()
    } finally {
      setSaving(false)
    }
  }
  return (
    <div className="flex items-center gap-3 px-5 py-3">
      <span className="w-36 shrink-0 text-sm text-muted-foreground">{name}</span>
      <Input className="font-mono text-sm" value={draft} onChange={(e) => setDraft(e.target.value)} />
      <Button variant="outline" size="sm" onClick={save} disabled={saving}>{saving ? '保存中' : '保存'}</Button>
    </div>
  )
}

function Metrics() {
  const { data } = useApi<{ nodes: number; edges: number; collections: number }>('/api/health')
  const rows = data
    ? [
        { k: '图谱实体', v: String(data.nodes) },
        { k: '图谱关系', v: String(data.edges) },
        { k: '采集条目', v: String(data.collections) },
      ]
    : MOCK_METRICS
  return (
    <div className="mt-6 divide-y divide-border rounded-xl border border-border">
      {rows.map((row) => (
        <div key={row.k} className="flex items-center justify-between px-5 py-3">
          <span className="text-sm text-muted-foreground">{row.k}</span>
          <span className="font-mono text-sm tabular-nums">{row.v}</span>
        </div>
      ))}
    </div>
  )
}

function GraphHeader({ title, meta, status, onRefresh }: { title: string; meta: string; status?: { text: string; cls: string }; onRefresh?: () => void }) {
  return (
    <div className="flex h-16 items-center justify-between px-6">
      <h1 className="text-lg font-semibold tracking-tight">{title}</h1>
      <div className="flex items-center gap-3">
        {status && <span className={`font-mono text-xs ${status.cls}`}>{status.text}</span>}
        <span className="font-mono text-xs text-muted-foreground">{meta}</span>
        {onRefresh && (
          <Button variant="outline" size="sm" onClick={onRefresh}>刷新</Button>
        )}
      </div>
    </div>
  )
}
