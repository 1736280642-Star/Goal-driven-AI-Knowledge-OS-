import { useCallback, useEffect, useMemo, useState } from 'react'
import { api, type CollectionItem, type ContentProject } from '@/lib/api'
import { useApi } from '@/hooks/useApi'
import { useAsyncAction } from '@/hooks/useAsyncAction'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { InlineError, LoadingWorkspace, PageError, SaveStatus } from '@/components/feedback/AsyncFeedback'
import { NextActionComposer } from '@/components/project/NextActionComposer'
import { SourceDrawer, sourceLabel } from '@/components/project/SourceDrawer'

interface DraftState {
  key: string
  base: string
  value: string
}

function useRemoteDraft(key: string | undefined, remoteValue: string) {
  const [state, setState] = useState<DraftState>({ key: '', base: '', value: '' })

  useEffect(() => {
    if (!key) return
    setState((current) => {
      if (current.key !== key) return { key, base: remoteValue, value: remoteValue }
      if (current.base === remoteValue) return current
      if (current.value === current.base) return { key, base: remoteValue, value: remoteValue }
      return { ...current, base: remoteValue }
    })
  }, [key, remoteValue])

  const setValue = useCallback((value: string) => {
    setState((current) => ({ ...current, value }))
  }, [])

  return { value: state.value, setValue, dirty: state.value !== state.base }
}

const STAGE_LABEL: Record<ContentProject['status'], string> = {
  captured: '等待推进',
  researching: '研究中',
  ready_to_create: '可开工',
  producing: '制作中',
  published: '已发布',
  reviewed: '已归档',
  blocked: '有阻塞',
}

const CLAIM_STATUS = {
  supported: { label: '已有来源支持', className: 'border-success/25 bg-success/5 text-success' },
  conflicting: { label: '来源存在冲突', className: 'border-destructive/25 bg-destructive/5 text-destructive' },
  needs_evidence: { label: '仍需补证', className: 'border-warning/25 bg-warning/5 text-warning' },
} as const

function outlineToDraft(project?: ContentProject | null) {
  return project?.outline.map((item) => item.text).join('\n') ?? ''
}

export function ProjectWorkspace({ onOpenCollections }: { onOpenCollections: () => void }) {
  const projectApi = useApi<{ project: ContentProject | null }>('/api/content-projects/active')
  const collectionsApi = useApi<{ total: number; items: CollectionItem[] }>('/api/collections')
  const project = projectApi.data?.project ?? null
  const [signal, setSignal] = useState('')
  const [evidenceText, setEvidenceText] = useState('')
  const [sourceId, setSourceId] = useState('')
  const [selectedSourceId, setSelectedSourceId] = useState<string | null>(null)
  const [publishStep, setPublishStep] = useState<'export' | 'confirm'>('export')
  const [completedProject, setCompletedProject] = useState<string | null>(null)

  const judgmentDraft = useRemoteDraft(project?.id, project?.core_judgment ?? '')
  const platformDraft = useRemoteDraft(project?.id, project?.platform ?? '')
  const audienceDraft = useRemoteDraft(project?.id, project?.audience ?? '')
  const outlineDraft = useRemoteDraft(project?.id, outlineToDraft(project))

  const createAction = useAsyncAction('创建内容项目')
  const evidenceAction = useAsyncAction('补充证据')
  const conflictAction = useAsyncAction('处理来源冲突')
  const judgmentAction = useAsyncAction('保存核心判断')
  const briefAction = useAsyncAction('确认平台与受众')
  const outlineAction = useAsyncAction('保存内容结构')
  const assetsAction = useAsyncAction('更新制作检查')
  const exportAction = useAsyncAction('导出发布包')
  const publishAction = useAsyncAction('记录发布')

  useEffect(() => {
    setPublishStep('export')
  }, [project?.id])

  const collectionById = useMemo(() => {
    const map = new Map<string, CollectionItem>()
    for (const item of collectionsApi.data?.items ?? []) {
      map.set(item.id, item)
      map.set(item.url, item)
    }
    return map
  }, [collectionsApi.data])

  const selectedSource = selectedSourceId ? collectionById.get(selectedSourceId) : undefined
  const closeSource = useCallback(() => setSelectedSourceId(null), [])
  const openCollectionsFromSource = useCallback(() => onOpenCollections(), [onOpenCollections])

  const recordActivity = useCallback(async (activeProject: ContentProject, type: string, payload: Record<string, unknown> = {}) => {
    await api('/api/content-projects/activity', {
      method: 'POST',
      body: JSON.stringify({ projectId: activeProject.id, type, payload }),
    })
  }, [])

  async function createProject() {
    if (!signal.trim()) return
    const result = await createAction.run(() => api('/api/content-projects', {
      method: 'POST',
      body: JSON.stringify({ signal: signal.trim(), title: signal.trim(), format: 'article' }),
    }))
    if (result.ok) {
      setSignal('')
      projectApi.refetch()
    }
  }

  async function addEvidence() {
    if (!project || !evidenceText.trim() || !sourceId.trim()) return
    const result = await evidenceAction.run(async () => {
      await api('/api/content-projects', {
        method: 'PUT',
        body: JSON.stringify({ id: project.id, addEvidence: [{ text: evidenceText.trim(), sourceIds: [sourceId.trim()] }] }),
      })
      await recordActivity(project, 'evidence_added', { sourceId: sourceId.trim() })
    })
    if (result.ok) {
      setEvidenceText('')
      setSourceId('')
      projectApi.refetch()
      collectionsApi.refetch()
    }
  }

  async function resolveConflicts() {
    if (!project) return
    const result = await conflictAction.run(() => api('/api/content-projects', {
      method: 'PUT',
      body: JSON.stringify({ id: project.id, resolveConflicts: true }),
    }))
    if (result.ok) projectApi.refetch()
  }

  async function saveJudgment() {
    if (!project || !judgmentDraft.value.trim()) return
    const result = await judgmentAction.run(async () => {
      await api('/api/content-projects', {
        method: 'PUT',
        body: JSON.stringify({ id: project.id, coreJudgment: judgmentDraft.value.trim() }),
      })
      await recordActivity(project, 'judgment_added', { length: judgmentDraft.value.trim().length })
    })
    if (result.ok) projectApi.refetch()
  }

  async function saveBrief() {
    if (!project || !platformDraft.value.trim() || !audienceDraft.value.trim()) return
    const result = await briefAction.run(() => api('/api/content-projects', {
      method: 'PUT',
      body: JSON.stringify({
        id: project.id,
        platform: platformDraft.value.trim(),
        audience: audienceDraft.value.trim(),
      }),
    }))
    if (result.ok) projectApi.refetch()
  }

  function buildOutline() {
    if (!project) return []
    return outlineDraft.value
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean)
      .map((text, index) => project.outline[index]
        ? { ...project.outline[index], text }
        : { id: `manual-${Date.now()}-${index}`, text, role: 'transition', source_ids: [] })
  }

  async function saveOutline(enterProducing = false) {
    if (!project) return false
    const outline = buildOutline()
    if (!outline.length) return false
    const result = await outlineAction.run(async () => {
      if (outlineDraft.dirty) {
        await api('/api/content-projects', { method: 'PUT', body: JSON.stringify({ id: project.id, outline }) })
        await recordActivity(project, 'outline_edited', { items: outline.length })
      }
      if (enterProducing) {
        await api('/api/content-projects', { method: 'PUT', body: JSON.stringify({ id: project.id, status: 'producing' }) })
        await recordActivity(project, 'stage_changed', { to: 'producing' })
      }
    })
    if (result.ok) projectApi.refetch()
    return result.ok
  }

  async function prepareAssets() {
    if (!project) return
    const next = project.production_checklist.map((item) => item.id === 'production_assets' ? { ...item, completed: true } : item)
    const result = await assetsAction.run(() => api('/api/content-projects', {
      method: 'PUT',
      body: JSON.stringify({ id: project.id, productionChecklist: next }),
    }))
    if (result.ok) projectApi.refetch()
  }

  async function exportProject() {
    if (!project) return
    const result = await exportAction.run(async () => {
      const lines = [
        `# ${project.title}`,
        '',
        '## 核心判断',
        project.core_judgment || '【待创作者补充】',
        '',
        '## 内容结构',
        ...project.outline.map((item, index) => `${index + 1}. ${item.text}${item.source_ids.length ? `（来源：${item.source_ids.join(', ')}）` : ''}`),
        '',
        '## 制作检查',
        ...project.production_checklist.map((item) => `- [${item.completed ? 'x' : ' '}] ${item.label}`),
      ]
      const href = URL.createObjectURL(new Blob([lines.join('\n')], { type: 'text/markdown;charset=utf-8' }))
      const link = document.createElement('a')
      link.href = href
      link.download = `${project.topic_key || 'content-project'}.md`
      link.click()
      URL.revokeObjectURL(href)
      await recordActivity(project, 'project_exported')
    })
    if (result.ok) setPublishStep('confirm')
  }

  async function markPublished() {
    if (!project) return
    const title = project.title
    const result = await publishAction.run(() => recordActivity(project, 'project_published'))
    if (result.ok) {
      setCompletedProject(title)
      projectApi.refetch()
    }
  }

  const nextFeedback = project?.next_action.kind === 'add_evidence'
    ? evidenceAction
    : project?.next_action.kind === 'review_conflict'
      ? conflictAction
      : project?.next_action.kind === 'add_judgment'
        ? judgmentAction
        : project?.next_action.kind === 'set_brief'
          ? briefAction
          : project?.next_action.kind === 'edit_outline'
            ? outlineAction
            : project?.next_action.kind === 'prepare_assets'
              ? assetsAction
              : project?.next_action.kind === 'publish' && publishStep === 'confirm'
                ? publishAction
                : exportAction

  if (projectApi.status === 'loading') return <LoadingWorkspace />
  if (projectApi.status === 'error' && projectApi.error) return <PageError error={projectApi.error} onRetry={projectApi.refetch} />
  if (projectApi.status === 'stale' && !project && projectApi.error) return <PageError error={projectApi.error} onRetry={projectApi.refetch} />

  if (completedProject) {
    return (
      <section className="mx-auto flex min-h-[70vh] max-w-2xl items-center px-4 py-12 sm:px-6">
        <div className="w-full rounded-2xl border border-success/25 bg-card p-6 sm:p-9">
          <p className="font-mono text-xs font-semibold uppercase tracking-[0.14em] text-success">项目已完成</p>
          <h1 className="font-display mt-3 text-3xl font-semibold tracking-tight">{completedProject}</h1>
          <p className="mt-4 text-base leading-7 text-muted-foreground">发布行为已记录。系统只会把它作为有上限的正向信号，并保留来源事件用于撤销和重放。</p>
          <Button className="mt-7 w-full sm:w-auto" onClick={() => setCompletedProject(null)}>查看下一个项目</Button>
        </div>
      </section>
    )
  }

  if (!project) {
    return (
      <section className="mx-auto max-w-3xl px-4 py-10 sm:px-6 sm:py-16 lg:px-8" aria-labelledby="capture-title">
        <p className="font-mono text-xs font-semibold uppercase tracking-[0.14em] text-primary">从信号到发布</p>
        <h1 id="capture-title" className="font-display mt-4 max-w-2xl text-4xl font-semibold leading-tight tracking-[-0.03em] sm:text-5xl">把脑中的火花，变成有证据的内容项目。</h1>
        <p className="mt-5 max-w-2xl text-lg leading-8 text-muted-foreground">粘贴一个收藏链接，或写下正在反复思考的问题。此刻不需要决定平台、受众或形式。</p>
        <div className="mt-10 rounded-2xl border border-primary/20 bg-card p-5 shadow-[0_24px_70px_-50px_rgba(67,56,202,0.7)] sm:p-7">
          <label htmlFor="capture-signal" className="text-sm font-semibold">想法或链接</label>
          <Input id="capture-signal" className="mt-2" value={signal} onChange={(event) => setSignal(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter' && signal.trim()) void createProject() }} placeholder="例如：为什么写 Prompt 不等于会用 Agent" />
          <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-sm leading-6 text-muted-foreground">创建后，系统只会给出第一个需要你处理的缺口。</p>
            <Button className="w-full sm:w-auto" onClick={createProject} disabled={createAction.pending || !signal.trim()}>{createAction.pending ? '正在创建…' : '开始内容项目'}</Button>
          </div>
          {createAction.error ? <div className="mt-4"><InlineError error={createAction.error} onRetry={createProject} /></div> : null}
        </div>
      </section>
    )
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
      {projectApi.status === 'stale' && projectApi.error ? (
        <div className="mb-5"><InlineError error={projectApi.error} onRetry={projectApi.refetch} /></div>
      ) : null}

      <header className="mb-7 border-b border-border pb-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full border border-primary/20 bg-primary/5 px-2.5 py-1 text-xs font-semibold text-primary">{STAGE_LABEL[project.status]}</span>
              {projectApi.loading ? <span className="text-xs text-muted-foreground">正在同步…</span> : null}
            </div>
            <h1 className="font-display mt-3 max-w-3xl text-3xl font-semibold leading-tight tracking-[-0.025em] sm:text-4xl">{project.title}</h1>
          </div>
          <div className="text-sm leading-6 text-muted-foreground sm:text-right">
            <p>{project.platform || '平台待确认'}</p>
            <p>{project.audience || '受众待确认'}</p>
          </div>
        </div>
      </header>

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_20rem] lg:gap-8">
        <div className="space-y-6">
          <NextActionComposer
            project={project}
            feedback={nextFeedback}
            evidenceText={evidenceText}
            sourceId={sourceId}
            judgmentDraft={judgmentDraft.value}
            platform={platformDraft.value}
            audience={audienceDraft.value}
            outlineDraft={outlineDraft.value}
            publishStep={publishStep}
            onEvidenceTextChange={setEvidenceText}
            onSourceIdChange={setSourceId}
            onJudgmentChange={judgmentDraft.setValue}
            onPlatformChange={platformDraft.setValue}
            onAudienceChange={audienceDraft.setValue}
            onOutlineChange={outlineDraft.setValue}
            onAddEvidence={() => void addEvidence()}
            onResolveConflicts={() => void resolveConflicts()}
            onSaveJudgment={() => void saveJudgment()}
            onSaveBrief={() => void saveBrief()}
            onCompleteOutline={() => void saveOutline(true)}
            onPrepareAssets={() => void prepareAssets()}
            onExport={() => void exportProject()}
            onPublished={() => void markPublished()}
          />

          <EvidencePanel project={project} collectionById={collectionById} onOpenSource={setSelectedSourceId} />

          <details className="group rounded-2xl border border-border bg-card" open={project.next_action.kind !== 'add_judgment'}>
            <summary className="cursor-pointer list-none px-5 py-5 font-display text-lg font-semibold sm:px-6">创作者判断与内容结构</summary>
            <div className="border-t border-border px-5 py-5 sm:px-6">
              <label htmlFor="core-judgment" className="text-sm font-semibold">核心判断</label>
              <Textarea id="core-judgment" className="mt-2" value={judgmentDraft.value} onChange={(event) => judgmentDraft.setValue(event.target.value)} placeholder="写下你真正想表达的判断" />
              <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <SaveStatus status={judgmentAction.status} dirty={judgmentDraft.dirty} error={judgmentAction.error} />
                <Button variant="outline" onClick={() => void saveJudgment()} disabled={judgmentAction.pending || !judgmentDraft.dirty || !judgmentDraft.value.trim()}>保存核心判断</Button>
              </div>

              {project.outline.length && project.next_action.kind !== 'edit_outline' ? (
                <div className="mt-7 border-t border-border pt-6">
                  <label htmlFor="content-outline" className="text-sm font-semibold">内容结构，每行一个段落任务</label>
                  <Textarea id="content-outline" className="mt-2 min-h-48" value={outlineDraft.value} onChange={(event) => outlineDraft.setValue(event.target.value)} />
                  <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <SaveStatus status={outlineAction.status} dirty={outlineDraft.dirty} error={outlineAction.error} />
                    <Button variant="outline" onClick={() => void saveOutline(false)} disabled={outlineAction.pending || !outlineDraft.dirty || !outlineDraft.value.trim()}>保存内容结构</Button>
                  </div>
                </div>
              ) : null}
            </div>
          </details>
        </div>

        <aside className="space-y-5 lg:sticky lg:top-6">
          <Card>
            <CardHeader className="p-5 pb-3">
              <CardTitle>开工条件</CardTitle>
              <CardDescription>系统验证过的条件保持只读，当前缺口只在左侧处理。</CardDescription>
            </CardHeader>
            <CardContent className="px-5 pb-5 pt-0">
              <ul className="space-y-3">
                {project.production_checklist.map((item) => (
                  <li key={item.id} className="flex gap-3 text-sm leading-5">
                    <span aria-hidden="true" className={item.completed ? 'text-success' : 'text-muted-foreground'}>{item.completed ? '●' : '○'}</span>
                    <span><span className="block font-medium">{item.label}</span><span className="mt-0.5 block text-xs leading-5 text-muted-foreground">{item.reason}</span></span>
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="p-5 pb-3"><CardTitle>项目上下文</CardTitle></CardHeader>
            <CardContent className="px-5 pb-5 pt-0 text-sm">
              <dl className="space-y-3">
                <div className="flex justify-between gap-4"><dt className="text-muted-foreground">事实</dt><dd>{project.research_pack.claims.length} 条</dd></div>
                <div className="flex justify-between gap-4"><dt className="text-muted-foreground">来源</dt><dd>{project.research_pack.source_ids.length} 个</dd></div>
                <div className="flex justify-between gap-4"><dt className="text-muted-foreground">结构项</dt><dd>{project.outline.length} 项</dd></div>
                <div className="flex justify-between gap-4"><dt className="text-muted-foreground">最后更新</dt><dd>{new Date(project.updated_at).toLocaleDateString('zh-CN')}</dd></div>
              </dl>
            </CardContent>
          </Card>
        </aside>
      </div>

      <SourceDrawer sourceId={selectedSourceId} source={selectedSource} onClose={closeSource} onOpenCollections={openCollectionsFromSource} />
    </div>
  )
}

function EvidencePanel({
  project,
  collectionById,
  onOpenSource,
}: {
  project: ContentProject
  collectionById: Map<string, CollectionItem>
  onOpenSource: (sourceId: string) => void
}) {
  return (
    <section className="rounded-2xl border border-border bg-card p-5 sm:p-6" aria-labelledby="evidence-title">
      <div className="flex flex-col gap-1 sm:flex-row sm:items-baseline sm:justify-between">
        <h2 id="evidence-title" className="font-display text-xl font-semibold">研究与证据</h2>
        <p className="text-sm text-muted-foreground">{project.research_pack.source_ids.length} 个来源 · {project.research_pack.claims.length} 条事实</p>
      </div>

      {project.research_pack.claims.length ? (
        <div className="mt-5 space-y-3">
          {project.research_pack.claims.map((claim) => {
            const status = CLAIM_STATUS[claim.status]
            return (
              <article key={claim.id} className="relative rounded-[12px] border border-border p-4 pl-5">
                <span aria-hidden="true" className="absolute bottom-4 left-0 top-4 w-1 rounded-r bg-primary/55" />
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <p className="text-base leading-7">{claim.text}</p>
                  <span className={`shrink-0 rounded-full border px-2.5 py-1 text-xs font-semibold ${status.className}`}>{status.label}</span>
                </div>
                <div className="mt-4 flex flex-wrap gap-2">
                  {claim.source_ids.length ? claim.source_ids.map((id) => (
                    <button key={id} type="button" onClick={() => onOpenSource(id)} className="min-h-10 rounded-full border border-border bg-background px-3 text-left text-xs font-semibold text-primary underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                      {sourceLabel(id, collectionById.get(id))}
                    </button>
                  )) : <span className="text-sm font-semibold text-destructive">没有绑定来源</span>}
                </div>
              </article>
            )
          })}
        </div>
      ) : (
        <p className="mt-5 rounded-[10px] border border-dashed border-border px-4 py-5 text-sm leading-6 text-muted-foreground">还没有可回查的事实。当前动作会引导你补充第一条材料。</p>
      )}

      {project.research_pack.missing_evidence.length ? (
        <div className="mt-4 rounded-[10px] border border-warning/25 bg-warning/5 px-4 py-3 text-sm text-warning">
          {project.research_pack.missing_evidence.map((item) => <p key={item}>待处理：{item}</p>)}
        </div>
      ) : null}
      {project.research_pack.conflicts.length ? (
        <div className="mt-4 rounded-[10px] border border-destructive/25 bg-destructive/5 px-4 py-3 text-sm text-destructive">
          {project.research_pack.conflicts.map((item) => <p key={item}>来源冲突：{item}</p>)}
        </div>
      ) : null}
    </section>
  )
}
