import { createServer, type IncomingMessage, type ServerResponse, type Server } from 'node:http'
import { URL } from 'node:url'
import { mkdirSync, readFileSync, existsSync, statSync } from 'node:fs'
import { dirname, resolve, extname, join } from 'node:path'
import {
  Database, NodeRepo, EdgeRepo, L0Repo, L1Repo, L3ProfileRepo, GoalRepo, CollectionPlanRepo, nowIso,
} from '@ai-knowledge-os/core'
import type { CollectionPlan } from '@ai-knowledge-os/core'
import type { OnboardingService } from '@ai-knowledge-os/onboarding'
import type { CollectorPipeline } from '@ai-knowledge-os/collector'
import type { ArticleTextFetcher } from '@ai-knowledge-os/collector'
import type { DistillerService } from '@ai-knowledge-os/distiller'
import type { GraphService } from '@ai-knowledge-os/graph'
import type { SynthesizerService } from '@ai-knowledge-os/synthesizer'
import type { PreferenceService } from '@ai-knowledge-os/preference'
import type { ProactiveService } from '@ai-knowledge-os/proactive'
import type { FeedbackService } from '@ai-knowledge-os/feedback'
import type { ContentProjectService } from '@ai-knowledge-os/creator'
import type { Distiller } from '@ai-knowledge-os/distiller'
import type { EmbeddingProvider } from '@ai-knowledge-os/injector'
import type { Transcriber } from '@ai-knowledge-os/transcriber'
import { createKernel, KnowledgeScheduler } from '@ai-knowledge-os/kernel'
import type { Kernel } from '@ai-knowledge-os/kernel'

export interface ApiContext {
  db: Database
  onboarding: OnboardingService
  collector: CollectorPipeline
  distiller: DistillerService
  graph: GraphService
  synthesizer: SynthesizerService
  preference: PreferenceService
  proactive: ProactiveService
  feedback: FeedbackService
  contentProjects: ContentProjectService
  nodeRepo: NodeRepo
  edgeRepo: EdgeRepo
  l0Repo: L0Repo
  planRepo: CollectionPlanRepo
}

function send(res: ServerResponse, status: number, data: unknown): void {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' })
  res.end(JSON.stringify(data))
}

function readBody(req: IncomingMessage): Promise<Record<string, any>> {
  return new Promise((resolve) => {
    let raw = ''
    req.on('data', (c) => (raw += c))
    req.on('end', () => {
      try {
        resolve(raw ? JSON.parse(raw) : {})
      } catch {
        resolve({})
      }
    })
  })
}

function isToday(iso: string | null): boolean {
  if (!iso) return false
  const now = new Date()
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()
  return new Date(iso).getTime() >= start
}

// 静态托管 UI 构建产物（packages/ui/dist），让 API 一个端口同时服务网页 + 数据
const UI_DIST = resolve(__dirname, '..', '..', 'ui', 'dist')
const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.svg': 'image/svg+xml',
  '.json': 'application/json',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.ico': 'image/x-icon',
}

function serveStatic(res: ServerResponse, pathname: string): boolean {
  const p = pathname === '/' ? '/index.html' : pathname
  const filePath = join(UI_DIST, p)
  if (!filePath.startsWith(UI_DIST)) {
    send(res, 403, { error: 'forbidden' })
    return true
  }
  if (existsSync(filePath) && statSync(filePath).isFile()) {
    res.writeHead(200, { 'Content-Type': MIME[extname(filePath).toLowerCase()] ?? 'application/octet-stream' })
    res.end(readFileSync(filePath))
    return true
  }
  const idx = join(UI_DIST, 'index.html')
  if (existsSync(idx)) {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' })
    res.end(readFileSync(idx))
    return true
  }
  return false
}

export function startServer(options: { port?: number; dbPath?: string; scheduler?: boolean; seed?: boolean; distiller?: Distiller; articleFetcher?: ArticleTextFetcher; embeddingProvider?: EmbeddingProvider; transcriber?: Transcriber; kernel?: Kernel; silent?: boolean } = {}): { server: Server; ctx: ApiContext; dbPath: string; scheduler: KnowledgeScheduler } {
  const port = options.port ?? 8787
  const dbPath = options.dbPath ?? process.env.DSH_AI_OS_DB ?? resolve(process.cwd(), '.data', 'memory.db')
  mkdirSync(dirname(dbPath), { recursive: true })

  const kernel = options.kernel ?? createKernel(dbPath, {
    seed: options.seed ?? process.env.DSH_AI_OS_DEMO === '1',
    distiller: options.distiller,
    articleFetcher: options.articleFetcher,
    embeddingProvider: options.embeddingProvider,
    transcriber: options.transcriber,
  })
  const db = kernel.db

  const ctx: ApiContext = {
    db,
    onboarding: kernel.onboarding,
    collector: kernel.collector,
    distiller: kernel.distiller,
    graph: kernel.graph,
    synthesizer: kernel.synthesizer,
    preference: kernel.preference,
    proactive: kernel.proactive,
    feedback: kernel.feedback,
    contentProjects: kernel.contentProjects,
    nodeRepo: new NodeRepo(db),
    edgeRepo: new EdgeRepo(db),
    l0Repo: new L0Repo(db),
    planRepo: new CollectionPlanRepo(db),
  }

  function currentPlan(): CollectionPlan {
    return ctx.planRepo.getByUser('default') ?? {
      id: 'default', user_id: 'default', sources: ['x'], topics: [], schedule: '0 * * * *', priorities: [], created_at: nowIso(), updated_at: nowIso(),
    }
  }

  const scheduler = new KnowledgeScheduler(kernel, {
    rssIntervalMs: Number(process.env.DSH_AI_OS_RSS_INTERVAL_MINUTES ?? 60) * 60_000,
  })
  if (options.scheduler !== false && process.env.DSH_AI_OS_SCHEDULER !== '0') scheduler.start()

  const server = createServer(async (req, res) => {
    const url = new URL(req.url ?? '/', 'http://localhost')
    const key = `${req.method ?? 'GET'} ${url.pathname}`
    try {
      if (key === 'GET /api/health') {
        return send(res, 200, {
          ok: true,
          nodes: ctx.nodeRepo.list().length,
          edges: ctx.edgeRepo.list().length,
          collections: ctx.l0Repo.list().length,
          contentProjects: ctx.contentProjects.list('default').length,
          activeProjectId: ctx.contentProjects.getActive('default')?.id ?? null,
          capabilities: kernel.capabilities,
        })
      }
      if (key === 'POST /api/llm/test') {
        return send(res, 200, await kernel.testLlm())
      }
      if (key === 'POST /api/transcriber/test') {
        return send(res, 200, await kernel.testTranscriber())
      }
      if (key === 'GET /api/graph') {
        const nodes = ctx.nodeRepo.list().map((n) => ({ id: n.id, name: n.name, type: n.type, aliases: n.aliases, confidence: n.confidence, goal_relevance: n.goal_relevance }))
        const edges = ctx.edgeRepo.list().map((e) => ({ id: `${e.from_id}-${e.to_id}-${e.type}`, from: e.from_id, to: e.to_id, type: e.type, confidence: e.confidence }))
        return send(res, 200, { nodes, edges })
      }
      if (key === 'GET /api/digest') {
        const q = url.searchParams.get('q')
        return send(res, 200, q ? await ctx.proactive.composeDigestAsync(q) : (ctx.proactive.latest() ?? await ctx.proactive.composeDigestAsync('AI 最新进展')))
      }
      if (key === 'GET /api/preferences') {
        return send(res, 200, ctx.preference.all('default'))
      }
      if (key === 'PUT /api/preferences') {
        const body = await readBody(req)
        ctx.preference.set('default', String(body.key), body.value)
        return send(res, 200, ctx.preference.all('default'))
      }
      if (key === 'POST /api/onboard') {
        const body = await readBody(req)
        const r = ctx.onboarding.run(body.answers ?? {})
        return send(res, 200, { profile: r.profile, goal: r.goal, collectionPlan: r.collectionPlan, growthRoute: r.growthRoute })
      }
      if (key === 'GET /api/onboarding') {
        return send(res, 200, {
          profile: new L3ProfileRepo(db).getByUser('default'),
          goal: new GoalRepo(db).getActive(),
          collectionPlan: currentPlan(),
        })
      }
      if (key === 'GET /api/sources') {
        return send(res, 200, { items: kernel.sources.list() })
      }
      if (key === 'POST /api/sources') {
        const body = await readBody(req)
        const source = kernel.sources.addRss(String(body.url ?? ''), String(body.name ?? ''))
        return send(res, 201, source)
      }
      if (key === 'PUT /api/sources') {
        const body = await readBody(req)
        kernel.sources.setEnabled(String(body.id ?? ''), body.enabled === true)
        return send(res, 200, { items: kernel.sources.list() })
      }
      if (key === 'POST /api/sources/sync') {
        const synced = await kernel.sources.sync(currentPlan())
        const refreshed = synced.stored > 0 ? await kernel.refresh() : null
        return send(res, 200, { ...synced, refreshed })
      }
      if (key === 'POST /api/collect') {
        const body = await readBody(req)
        const r = ctx.collector.collectLink({
          url: String(body.url ?? ''),
          title: body.title as string | undefined,
          raw_content: String(body.raw_content ?? ''),
          source: String(body.source ?? 'manual'),
        }, currentPlan())
        return send(res, 200, r)
      }
      if (key === 'POST /api/youtube/collect') {
        const body = await readBody(req)
        return send(res, 200, await kernel.collectYoutube(String(body.url ?? ''), body.title ? String(body.title) : undefined))
      }
      if (key === 'GET /api/collections') {
        const today = url.searchParams.get('today') === '1'
        const items = ctx.l0Repo.list().filter((i) => (today ? isToday(i.collected_at) : true))
        return send(res, 200, {
          total: items.length,
          today,
          items: items.map((i) => ({
            id: i.id,
            url: i.url,
            source: i.source,
            summary: i.summary,
            transcript_status: i.transcript_status,
            goal_relevance: i.goal_relevance,
            published_at: i.published_at,
            collected_at: i.collected_at,
          })),
        })
      }
      if (key === 'POST /api/refresh') {
        const result = await kernel.refresh()
        return send(res, 200, { ok: true, ...result, nodes: ctx.nodeRepo.list().length, edges: ctx.edgeRepo.list().length, facts: new L1Repo(db).list().length })
      }
      if (key === 'POST /api/feedback') {
        const body = await readBody(req)
        const r = ctx.feedback.apply({ kind: body.kind, targetType: body.targetType, targetId: body.targetId, note: body.note })
        return send(res, 200, r)
      }
      if (key === 'GET /api/content-projects/active') {
        return send(res, 200, { project: ctx.contentProjects.getActive('default') ?? null })
      }
      if (key === 'GET /api/content-projects') {
        return send(res, 200, {
          active: ctx.contentProjects.getActive('default') ?? null,
          items: ctx.contentProjects.list('default'),
        })
      }
      if (key === 'POST /api/content-projects') {
        const body = await readBody(req)
        const project = await ctx.contentProjects.createAsync({
          userId: 'default',
          signal: String(body.signal ?? ''),
          title: body.title ? String(body.title) : undefined,
          topicKey: body.topicKey ? String(body.topicKey) : undefined,
          routeType: body.routeType,
          platform: body.platform ? String(body.platform) : undefined,
          audience: body.audience ? String(body.audience) : undefined,
          format: body.format ? String(body.format) : undefined,
          coreJudgment: body.coreJudgment ? String(body.coreJudgment) : undefined,
          conflicts: Array.isArray(body.conflicts) ? body.conflicts.map(String) : undefined,
        })
        return send(res, 201, { project, active: ctx.contentProjects.getActive('default') ?? null })
      }
      if (key === 'PUT /api/content-projects') {
        const body = await readBody(req)
        const project = ctx.contentProjects.update(String(body.id ?? ''), {
          title: body.title === undefined ? undefined : String(body.title),
          platform: body.platform === undefined ? undefined : String(body.platform),
          audience: body.audience === undefined ? undefined : String(body.audience),
          format: body.format === undefined ? undefined : String(body.format),
          coreJudgment: body.coreJudgment === undefined ? undefined : String(body.coreJudgment),
          outline: Array.isArray(body.outline) ? body.outline : undefined,
          productionChecklist: Array.isArray(body.productionChecklist) ? body.productionChecklist : undefined,
          status: body.status,
          addEvidence: Array.isArray(body.addEvidence) ? body.addEvidence.map((item: any) => ({
            text: String(item.text ?? ''),
            sourceIds: Array.isArray(item.sourceIds) ? item.sourceIds.map(String) : [],
            confidence: item.confidence === undefined ? undefined : Number(item.confidence),
            status: item.status,
          })) : undefined,
          resolveConflicts: body.resolveConflicts === true,
        })
        return send(res, 200, { project })
      }
      if (key === 'POST /api/content-projects/activity') {
        const body = await readBody(req)
        const result = ctx.feedback.recordProjectActivity({
          userId: 'default',
          projectId: String(body.projectId ?? ''),
          type: body.type,
          payload: body.payload && typeof body.payload === 'object' ? body.payload : {},
        })
        const active = result.event.type === 'project_published'
          ? ctx.contentProjects.activateNext('default')
          : ctx.contentProjects.getActive('default')
        return send(res, 200, { ...result, active: active ?? null })
      }
      if (key === 'POST /api/content-projects/activity/revert') {
        const body = await readBody(req)
        return send(res, 200, { snapshot: ctx.feedback.revertProjectActivity(String(body.eventId ?? '')) })
      }
      if (key === 'GET /api/content-projects/snapshot') {
        return send(res, 200, ctx.feedback.getPersonalizationSnapshot('default'))
      }
      if (key === 'GET /api/content-projects/activity') {
        const projectId = url.searchParams.get('projectId') ?? ''
        return send(res, 200, { items: ctx.feedback.listProjectActivities(projectId, url.searchParams.get('all') === '1') })
      }
      if (url.pathname.startsWith('/api/')) {
        return send(res, 404, { error: 'not found', path: key })
      }
      if (serveStatic(res, url.pathname)) return
      send(res, 404, { error: 'not found' })
    } catch (e) {
      send(res, 500, { error: (e as Error).message })
    }
  })

  server.listen(port, '127.0.0.1', () => {
    if (!options.silent) console.log(`[api] listening on http://127.0.0.1:${port}  (db: ${dbPath})`)
  })
  server.on('close', () => scheduler.stop())

  return { server, ctx, dbPath, scheduler }
}
