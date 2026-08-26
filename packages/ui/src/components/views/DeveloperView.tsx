import { useMemo, useState } from 'react'
import { api } from '@/lib/api'
import { useApi } from '@/hooks/useApi'
import { useAsyncAction } from '@/hooks/useAsyncAction'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { InlineError, LoadingWorkspace, PageError } from '@/components/feedback/AsyncFeedback'
import { GraphCanvas } from '@/components/graph/GraphCanvas'
import { GraphLegend } from '@/components/graph/GraphLegend'
import { NodeDetail } from '@/components/graph/NodeDetail'
import { MOCK_GRAPH, queryNeighbors } from '@/lib/graph-data'
import type { GraphData } from '@/lib/graph-model'
import { OnboardingView } from '@/components/OnboardingView'

type Tool = 'graph' | 'preferences' | 'onboarding'

const TOOLS: Array<{ id: Tool; label: string; description: string }> = [
  { id: 'graph', label: '图谱调试', description: '查看底层实体与关系，不参与当前项目主导航。' },
  { id: 'preferences', label: '偏好与模型', description: '检查原始偏好和模型运行模式。' },
  { id: 'onboarding', label: '旧版四问引导', description: '保留兼容入口，用于验证历史画像流程。' },
]

export default function DeveloperView() {
  const [tool, setTool] = useState<Tool>('graph')
  return (
    <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
      <header className="border-b border-border pb-6">
        <p className="font-mono text-xs font-semibold uppercase tracking-[0.14em] text-warning">开发入口</p>
        <h1 className="font-display mt-2 text-3xl font-semibold tracking-tight">系统调试</h1>
        <p className="mt-2 max-w-2xl text-base leading-7 text-muted-foreground">这里展示底层能力和原始配置。日常内容生产只需要返回工作台处理当前项目。</p>
      </header>
      <div className="mt-6 grid gap-6 lg:grid-cols-[14rem_minmax(0,1fr)]">
        <nav aria-label="开发工具" className="space-y-2">
          {TOOLS.map((item) => (
            <button key={item.id} type="button" onClick={() => setTool(item.id)} aria-current={tool === item.id ? 'page' : undefined} className={`w-full rounded-[10px] border px-4 py-3 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${tool === item.id ? 'border-primary/30 bg-primary/5' : 'border-border hover:bg-muted'}`}>
              <span className="block text-sm font-semibold">{item.label}</span>
              <span className="mt-1 block text-xs leading-5 text-muted-foreground">{item.description}</span>
            </button>
          ))}
        </nav>
        <div className="min-w-0">
          {tool === 'graph' ? <DeveloperGraph /> : null}
          {tool === 'preferences' ? <PreferencesView /> : null}
          {tool === 'onboarding' ? <OnboardingView /> : null}
        </div>
      </div>
    </div>
  )
}

function DeveloperGraph() {
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const graphApi = useApi<GraphData>('/api/graph', MOCK_GRAPH)
  const graph = graphApi.data ?? MOCK_GRAPH
  const selection = useMemo(() => {
    if (!selectedId) return null
    try { return queryNeighbors(graph, selectedId) } catch { return null }
  }, [selectedId, graph])

  return (
    <section className="overflow-hidden rounded-2xl border border-border bg-card" aria-labelledby="graph-title">
      <div className="flex flex-col gap-3 border-b border-border px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
        <div><h2 id="graph-title" className="font-display text-lg font-semibold">知识图谱</h2><p className="mt-1 text-sm text-muted-foreground">{graph.nodes.length} 节点 · {graph.edges.length} 关系</p></div>
        <Button variant="outline" size="sm" onClick={graphApi.refetch}>刷新图谱</Button>
      </div>
      {graphApi.error ? <div className="m-4"><InlineError error={graphApi.error} onRetry={graphApi.refetch} /></div> : null}
      <div className="grid min-h-[36rem] lg:grid-cols-[minmax(0,1fr)_18rem]">
        <div className="min-h-[28rem] border-b border-border lg:border-b-0 lg:border-r"><GraphCanvas data={graph} selectedId={selectedId} onSelect={setSelectedId} /></div>
        <aside className="space-y-6 p-5">{selection ? <NodeDetail node={selection.node} neighbors={selection.neighbors} /> : <p className="text-sm text-muted-foreground">图谱仅用于开发调试。点击节点可查看当前实体和邻居详情。</p>}<div className="border-t border-border pt-4"><GraphLegend /></div></aside>
      </div>
    </section>
  )
}

function PreferencesView() {
  const preferences = useApi<Record<string, unknown>>('/api/preferences')
  if (preferences.status === 'loading') return <LoadingWorkspace />
  if (preferences.status === 'error' && preferences.error) return <PageError error={preferences.error} onRetry={preferences.refetch} />
  return (
    <section aria-labelledby="preferences-title">
      <div className="rounded-[10px] border border-warning/25 bg-warning/5 px-4 py-3 text-sm leading-6 text-warning">这是开发视图，显示内部字段和原始 JSON。用户工作台不会要求手动编辑这些值。</div>
      <div className="mt-5 rounded-2xl border border-border bg-card p-5 sm:p-6">
        <h2 id="preferences-title" className="font-display text-xl font-semibold">原始偏好与模型</h2>
        <LlmConnectionCard />
        <div className="mt-6 divide-y divide-border border-t border-border">
          {Object.entries(preferences.data ?? {}).map(([name, value]) => <PreferenceRow key={name} name={name} value={value} onSaved={preferences.refetch} />)}
        </div>
      </div>
    </section>
  )
}

interface LlmHealth {
  ok: boolean
  mode: 'llm' | 'rule-based'
  model?: string
  latencyMs: number
  message: string
}

function LlmConnectionCard() {
  const health = useApi<{ capabilities: { distiller: 'llm' | 'rule-based' } }>('/api/health')
  const action = useAsyncAction('测试模型连接')
  const [result, setResult] = useState<LlmHealth | null>(null)
  async function testConnection() {
    const next = await action.run(() => api<LlmHealth>('/api/llm/test', { method: 'POST' }))
    if (next.ok) setResult(next.data)
  }
  const mode = health.data?.capabilities.distiller
  return (
    <div className="mt-5 rounded-[12px] border border-border p-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div><p className="text-sm font-semibold">知识蒸馏模型</p><p className="mt-1 text-sm leading-6 text-muted-foreground">{mode === 'llm' ? '已启用真实 LLM，凭证只从运行环境读取。' : '当前为规则蒸馏，配置运行环境后重启可切换。'}</p></div>
        <Button variant="outline" size="sm" onClick={() => void testConnection()} disabled={action.pending}>{action.pending ? '测试中…' : '测试连接'}</Button>
      </div>
      {result ? <p className={`mt-3 text-sm ${result.ok ? 'text-success' : 'text-warning'}`}>{result.message}{result.model ? ` · ${result.model}` : ''}{result.ok ? ` · ${result.latencyMs} ms` : ''}</p> : null}
      {action.error ? <div className="mt-3"><InlineError error={action.error} /></div> : null}
    </div>
  )
}

function PreferenceRow({ name, value, onSaved }: { name: string; value: unknown; onSaved: () => void }) {
  const [draft, setDraft] = useState(typeof value === 'string' ? value : JSON.stringify(value))
  const action = useAsyncAction(`保存 ${name}`)
  async function save() {
    const result = await action.run(async () => {
      let parsed: unknown = draft
      if (draft.startsWith('[') || draft.startsWith('{')) parsed = JSON.parse(draft)
      await api('/api/preferences', { method: 'PUT', body: JSON.stringify({ key: name, value: parsed }) })
    })
    if (result.ok) onSaved()
  }
  return (
    <div className="py-4">
      <label htmlFor={`pref-${name}`} className="font-mono text-xs font-semibold">{name}</label>
      <div className="mt-2 flex flex-col gap-2 sm:flex-row"><Input id={`pref-${name}`} className="font-mono" value={draft} onChange={(event) => setDraft(event.target.value)} /><Button variant="outline" onClick={() => void save()} disabled={action.pending}>{action.pending ? '保存中…' : '保存原始值'}</Button></div>
      {action.error ? <div className="mt-2"><InlineError error={action.error} /></div> : null}
    </div>
  )
}
