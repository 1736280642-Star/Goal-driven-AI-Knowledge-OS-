'use strict';
/**
 * 场景评测：PRD 三个真实场景（创作者/从业者/爱好者）端到端跑通。
 * 用法：node eval/scenarios.cjs
 */
const assert = require('node:assert');
const path = require('node:path');
const os = require('node:os');
const core = require('@ai-knowledge-os/core');
const { OnboardingService } = require('@ai-knowledge-os/onboarding');
const { CollectorPipeline } = require('@ai-knowledge-os/collector');
const { DistillerService } = require('@ai-knowledge-os/distiller');
const { GraphService } = require('@ai-knowledge-os/graph');
const { SynthesizerService } = require('@ai-knowledge-os/synthesizer');
const { PreferenceService } = require('@ai-knowledge-os/preference');
const { InjectorService } = require('@ai-knowledge-os/injector');
const { CreatorService } = require('@ai-knowledge-os/creator');
const { ProactiveService } = require('@ai-knowledge-os/proactive');

function buildPipeline(answers, content) {
  const db = new core.Database(':memory:');
  db.createTables();
  const contentStore = new core.ContentStore(path.join(os.tmpdir(), 'dsh-content-' + Date.now()));
  new OnboardingService(db).run(answers);
  const plan = new core.CollectionPlanRepo(db).getByUser('default');
  new CollectorPipeline(db, contentStore).collectLink({ url: 'https://eval/1', title: 's', raw_content: content, source: 'manual' }, plan);
  new DistillerService(db, contentStore).run();
  const facts = new core.L1Repo(db).list();
  new GraphService(db).run(facts);
  new SynthesizerService(db).run(facts);
  const pref = new PreferenceService(db);
  const inj = new InjectorService(db, pref);
  const cre = new CreatorService(inj, pref);
  const pro = new ProactiveService(db, inj, cre);
  return { facts, cre, pro };
}

// 场景 A：创作者
{
  const { facts, cre } = buildPipeline(
    { identity: 'AI 自媒体博主', goal: '成为细分头部', doing: '日更公众号' },
    '大模型 Agent 应用正在爆发。多模态大模型持续演进。',
  );
  assert.ok(facts.length >= 1);
  const outline = cre.createOutline('大模型 Agent 热点');
  assert.ok(outline.points.every((p) => p.source_ids.length > 0));
  console.log('  PASS 场景 A（创作者）：基于采集生成推文大纲（带引用）');
}

// 场景 B：从业者
{
  const { pro } = buildPipeline(
    { identity: 'AI 从业者', goal: '落地 Agent 项目', wantToTry: 'RAG 到 Agent' },
    '搭建 RAG 需要向量库。RAG 检索要用混合检索。RAG 评估要看召回率。',
  );
  const digest = pro.composeDigest('RAG 到 Agent 实践');
  assert.ok(digest.sopReminders.length >= 1);
  console.log('  PASS 场景 B（从业者）：RAG 内容沉淀为可执行 SOP 提醒');
}

// 场景 C：爱好者
{
  const { pro } = buildPipeline(
    { identity: '转行学习者', goal: '系统掌握 AGI 安全' },
    'AGI 安全关注对齐。深度学习是 AGI 基础。大模型需要安全对齐。',
  );
  const digest = pro.composeDigest('AGI 安全学习路径');
  assert.ok(digest.gaps.length >= 1);
  assert.ok(digest.summary.length > 0);
  console.log('  PASS 场景 C（爱好者）：梳理知识缺口 + 学习路径摘要');
}

console.log('\n----------------------------------------');
console.log('3 个真实场景用例全部 PASS');
console.log('----------------------------------------');
