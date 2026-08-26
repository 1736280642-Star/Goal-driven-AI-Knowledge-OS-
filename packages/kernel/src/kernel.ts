import { mkdirSync } from 'node:fs'
import { dirname } from 'node:path'
import { Database, ContentStore, contentDirFor, L1Repo, CollectionPlanRepo, nowIso } from '@ai-knowledge-os/core'
import type { CollectionPlan } from '@ai-knowledge-os/core'
import { OnboardingService } from '@ai-knowledge-os/onboarding'
import { CollectorPipeline, CollectionSourceService } from '@ai-knowledge-os/collector'
import type { ArticleTextFetcher } from '@ai-knowledge-os/collector'
import { DistillerService, LlmDistiller, OpenAICompatibleClient } from '@ai-knowledge-os/distiller'
import type { Distiller } from '@ai-knowledge-os/distiller'
import type { DistillerHealth } from '@ai-knowledge-os/distiller'
import { GraphService } from '@ai-knowledge-os/graph'
import { SynthesizerService } from '@ai-knowledge-os/synthesizer'
import { PreferenceService } from '@ai-knowledge-os/preference'
import { InjectorService } from '@ai-knowledge-os/injector'
import { OpenAICompatibleEmbeddingProvider } from '@ai-knowledge-os/injector'
import type { EmbeddingProvider } from '@ai-knowledge-os/injector'
import { ContentProjectService, CreatorService } from '@ai-knowledge-os/creator'
import { ProactiveService } from '@ai-knowledge-os/proactive'
import { FeedbackService } from '@ai-knowledge-os/feedback'
import { TranscriberService, WhisperTranscriber } from '@ai-knowledge-os/transcriber'
import type { Transcriber } from '@ai-knowledge-os/transcriber'
import { seedIfEmpty } from './seed'

/**
 * 内核（记忆 + 动态数据库）：统一打开 DB + 建所有服务。
 * Web / API / MCP / Skill 四个面都是它的薄适配器，读写同一份 SQLite + content 文件。
 */
export interface Kernel {
  db: Database
  contentStore: ContentStore
  onboarding: OnboardingService
  collector: CollectorPipeline
  sources: CollectionSourceService
  distiller: DistillerService
  graph: GraphService
  synthesizer: SynthesizerService
  preference: PreferenceService
  injector: InjectorService
  creator: CreatorService
  contentProjects: ContentProjectService
  proactive: ProactiveService
  feedback: FeedbackService
  transcriber?: TranscriberService
  capabilities: { distiller: 'rule-based' | 'llm'; embeddings: 'lexical' | 'semantic'; transcriber: 'disabled' | 'whisper' | 'fixture' }
  testLlm: () => Promise<DistillerHealth | {
    ok: false
    mode: 'rule-based'
    latencyMs: 0
    message: string
  }>
  collectYoutube: (url: string, title?: string) => Promise<{ stored: number; skippedDuplicate: number; segments: number; language?: string }>
  testTranscriber: () => Promise<{ ok: boolean; message: string }>
  getPlan: () => CollectionPlan
  /** 蒸馏 → 图谱 → 合成 全链路刷新。 */
  refresh: () => Promise<{ distilled: unknown; graph: unknown; synthesis: unknown }>
}

export function createKernel(dbPath: string, opts: { seed?: boolean; distiller?: Distiller; articleFetcher?: ArticleTextFetcher; embeddingProvider?: EmbeddingProvider; transcriber?: Transcriber } = {}): Kernel {
  if (dbPath !== ':memory:') mkdirSync(dirname(dbPath), { recursive: true })
  const db = new Database(dbPath)
  db.createTables()
  const contentStore = new ContentStore(contentDirFor(dbPath))
  // 生产默认必须是空库；演示数据只能显式 opts.seed=true 开启。
  if (opts.seed === true) seedIfEmpty(db, contentStore)

  const preference = new PreferenceService(db)
  const feedback = new FeedbackService(db)
  const embeddingBaseUrl = process.env.DSH_AI_OS_EMBEDDING_BASE_URL
  const embeddingModel = process.env.DSH_AI_OS_EMBEDDING_MODEL
  const envEmbeddingProvider = embeddingBaseUrl && embeddingModel
    ? new OpenAICompatibleEmbeddingProvider({
        baseUrl: embeddingBaseUrl,
        model: embeddingModel,
        apiKey: process.env.DSH_AI_OS_EMBEDDING_API_KEY,
      })
    : undefined
  const embeddingProvider = opts.embeddingProvider ?? envEmbeddingProvider
  const injector = new InjectorService(db, preference, undefined, {
    weights: (userId) => feedback.adjustWeights(userId),
    adjustments: (userId) => feedback.memoryAdjustments(userId),
  }, embeddingProvider)
  const creator = new CreatorService(injector, preference)
  const contentProjects = new ContentProjectService(db, creator)
  const graph = new GraphService(db)
  const synthesizer = new SynthesizerService(db)
  const llmBaseUrl = process.env.DSH_AI_OS_LLM_BASE_URL
  const llmModel = process.env.DSH_AI_OS_LLM_MODEL
  const envDistiller = llmBaseUrl && llmModel
    ? new LlmDistiller(new OpenAICompatibleClient({
        baseUrl: llmBaseUrl,
        model: llmModel,
        apiKey: process.env.DSH_AI_OS_LLM_API_KEY,
      }))
    : undefined
  const configuredDistiller = opts.distiller ?? envDistiller
  const distiller = new DistillerService(db, contentStore, configuredDistiller)
  const planRepo = new CollectionPlanRepo(db)
  const collector = new CollectorPipeline(db, contentStore)
  const configuredTranscriber = opts.transcriber ?? (process.env.DSH_AI_OS_TRANSCRIBER === 'whisper'
    ? new WhisperTranscriber({
        model: process.env.DSH_AI_OS_WHISPER_MODEL,
        language: process.env.DSH_AI_OS_WHISPER_LANGUAGE || undefined,
        device: process.env.DSH_AI_OS_WHISPER_DEVICE,
        computeType: process.env.DSH_AI_OS_WHISPER_COMPUTE_TYPE,
      })
    : undefined)
  const transcriber = configuredTranscriber ? new TranscriberService(configuredTranscriber) : undefined

  const kernel: Kernel = {
    db,
    contentStore,
    onboarding: new OnboardingService(db),
    collector,
    sources: new CollectionSourceService(db, collector, opts.articleFetcher),
    distiller,
    graph,
    synthesizer,
    preference,
    injector,
    creator,
    contentProjects,
    proactive: new ProactiveService(db, injector, creator),
    feedback,
    transcriber,
    capabilities: {
      distiller: configuredDistiller?.name === 'llm' ? 'llm' : 'rule-based',
      embeddings: embeddingProvider ? 'semantic' : 'lexical',
      transcriber: configuredTranscriber?.name === 'whisper'
        ? 'whisper'
        : configuredTranscriber?.name === 'fixture' ? 'fixture' : 'disabled',
    },
    testLlm: async () => configuredDistiller?.healthCheck
      ? configuredDistiller.healthCheck()
      : {
          ok: false,
          mode: 'rule-based',
          latencyMs: 0,
          message: '尚未配置真实 LLM，当前使用规则蒸馏',
        },
    collectYoutube: async (url, title) => {
      if (!transcriber) throw new Error('YouTube 转录未启用，请配置 Whisper 运行时后重启')
      const transcript = await transcriber.transcribe(url)
      const content = transcript.segments.map((segment) => {
        const minute = Math.floor(segment.start / 60)
        const second = Math.floor(segment.start % 60).toString().padStart(2, '0')
        return `[${minute}:${second}] ${segment.text}`
      }).join('\n')
      const collected = collector.collectLink({
        url, title, raw_content: content, source: 'youtube', transcript_status: 'done',
      }, planRepo.getByUser('default') ?? {
        id: 'default', user_id: 'default', sources: ['youtube'], topics: [], schedule: '0 * * * *', priorities: [], created_at: nowIso(), updated_at: nowIso(),
      })
      if (collected.stored > 0) await kernel.refresh()
      return { stored: collected.stored, skippedDuplicate: collected.skippedDuplicate, segments: transcript.segments.length, language: transcript.language }
    },
    testTranscriber: async () => transcriber
      ? transcriber.healthCheck()
      : { ok: false, message: 'YouTube 转录未启用' },
    getPlan: () => planRepo.getByUser('default') ?? {
      id: 'default', user_id: 'default', sources: ['rss'], topics: [], schedule: '0 * * * *', priorities: [], created_at: nowIso(), updated_at: nowIso(),
    },
    refresh: async () => ({ distilled: {}, graph: {}, synthesis: {} }),
  }

  kernel.refresh = async () => {
    const distilled = await distiller.runAsync()
    const facts = new L1Repo(db).list().filter((fact) => fact.verified)
    await injector.indexFacts(facts).catch(() => 0)
    const graphResult = graph.run(facts)
    const synthesis = synthesizer.run(facts)
    return { distilled, graph: graphResult, synthesis }
  }

  return kernel
}
