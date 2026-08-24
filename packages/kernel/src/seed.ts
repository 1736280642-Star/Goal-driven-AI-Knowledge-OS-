import { Database, ContentStore, CollectionPlanRepo, GoalRepo, L1Repo, nowIso } from '@ai-knowledge-os/core'
import { OnboardingService } from '@ai-knowledge-os/onboarding'
import { CollectorPipeline } from '@ai-knowledge-os/collector'
import { DistillerService } from '@ai-knowledge-os/distiller'
import { GraphService } from '@ai-knowledge-os/graph'
import { SynthesizerService } from '@ai-knowledge-os/synthesizer'

/**
 * 演示种子：onboarding → 多渠道路采集（当日）→ 蒸馏 → 图谱 → 合成。
 * 仅当库为空（无目标）时执行，避免重启重复播种。
 */
export function seedIfEmpty(db: Database, contentStore: ContentStore): boolean {
  if (new GoalRepo(db).list().length > 0) return false

  const onboarding = new OnboardingService(db)
  onboarding.run({ identity: 'AI 从业者', goal: '落地 Agent 项目', wantToTry: 'RAG 到 Agent', doing: '做 RAG 产品' })
  const plan = new CollectionPlanRepo(db).getByUser('default')!

  const pipeline = new CollectorPipeline(db, contentStore)
  const today = nowIso()
  const items = [
    { url: 'https://x.com/ai/status/1', title: 'GPT-4o 与 Claude 3.5 竞争', raw_content: 'GPT-4o 与 Claude 3.5 竞争激烈，多模态能力成为关键。', source: 'x' },
    { url: 'https://youtube.com/watch?v=1', title: 'Agent 实战', raw_content: '大模型 Agent 应用正在爆发，Agent 调用工具完成操作。', source: 'youtube' },
    { url: 'https://mp.weixin.qq.com/s/1', title: 'RAG 落地指南', raw_content: '搭建 RAG 需要向量数据库，RAG 检索要用混合检索。', source: 'wechat' },
    { url: 'https://rss.example.com/1', title: 'Transformer 详解', raw_content: 'Transformer 是大模型的底层基础，源自注意力机制。', source: 'rss' },
    { url: 'https://xiaohongshu.com/note/1', title: '多模态笔记', raw_content: '多模态大模型持续演进，图文理解能力提升。', source: 'xiaohongshu' },
    { url: 'https://manual.example/1', title: 'AGI 安全', raw_content: 'AGI 安全关注对齐，深度学习是 AGI 基础。', source: 'manual' },
  ]
  for (const it of items) {
    pipeline.collectLink({ ...it, published_at: today }, plan)
  }

  new DistillerService(db, contentStore).run()
  const facts = new L1Repo(db).list()
  new GraphService(db).run(facts)
  new SynthesizerService(db).run(facts)
  return true
}
