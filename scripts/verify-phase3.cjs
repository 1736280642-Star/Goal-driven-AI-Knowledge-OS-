'use strict';
/**
 * Phase 3 验收脚本
 * 验证：混合检索（Top-K 排序）/ 注入上下文（记忆+邻居+画像+偏好）/ 创作辅助（带引用）/
 *       主动服务（摘要/热点封顶/大纲/缺口/SOP 提醒）/ 端到端
 */
const assert = require('node:assert');
const path = require('node:path');
const os = require('node:os');
const core = require('@ai-knowledge-os/core');
const { PreferenceService } = require('@ai-knowledge-os/preference');
const { InjectorService } = require('@ai-knowledge-os/injector');
const { CreatorService } = require('@ai-knowledge-os/creator');
const { ProactiveService } = require('@ai-knowledge-os/proactive');
const { OnboardingService } = require('@ai-knowledge-os/onboarding');
const { CollectorPipeline } = require('@ai-knowledge-os/collector');
const { DistillerService } = require('@ai-knowledge-os/distiller');
const { GraphService } = require('@ai-knowledge-os/graph');
const { SynthesizerService } = require('@ai-knowledge-os/synthesizer');

let passed = 0;
const ok = (name) => { passed += 1; console.log('  PASS  ' + name); };
const section = (t) => console.log('\n== ' + t + ' ==');

const db = new core.Database(':memory:');
db.createTables();
const l1Repo = new core.L1Repo(db);
const preference = new PreferenceService(db);

// 数据准备：onboarding（画像+目标+缺口）+ 事实 + 图谱 + 资产
const ob = new OnboardingService(db);
ob.run({ identity: 'AI 从业者', goal: '落地 Agent 项目', wantToTry: 'RAG 到 Agent' });

const facts = [
  { id: 'm1', l0_id: 'l0-1', content: '大模型 Agent 应用正在爆发', source_ids: ['s1'], confidence: 0.9, verified: true, created_at: 'x' },
  { id: 'm2', l0_id: 'l0-2', content: '多模态大模型持续演进', source_ids: ['s2'], confidence: 0.9, verified: true, created_at: 'x' },
  { id: 'm3', l0_id: 'l0-3', content: 'RAG 检索需要向量库', source_ids: ['s3'], confidence: 0.9, verified: true, created_at: 'x' },
  { id: 'm4', l0_id: 'l0-4', content: '视频剪辑转场技巧', source_ids: ['s4'], confidence: 0.9, verified: true, created_at: 'x' },
  { id: 'm5', l0_id: 'l0-5', content: '公众号涨粉写作方法', source_ids: ['s5'], confidence: 0.9, verified: true, created_at: 'x' },
];
for (const f of facts) l1Repo.insert(f);
new GraphService(db).run(facts);
new SynthesizerService(db).run(facts);

// ---- 1. 混合检索 ----
section('3.1 injector: 混合检索（向量 0.6 + BM25 0.4）');
const injector = new InjectorService(db, preference);
const results = injector.retrieve('大模型 Agent 最新进展', 5);
assert.strictEqual(results.length, 5);
assert.strictEqual(results[0].fact.id, 'm1'); // 最相关排第一
assert.ok(results[0].score >= results[1].score); // 降序
assert.ok(results.some((r) => r.fact.id === 'm2')); // 相关事实进 Top-5
ok('Top-5 降序，最相关「大模型 Agent」排第一，相关事实命中');

// ---- 2. 注入上下文 ----
section('3.1 injector: 上下文组装（记忆 + 图谱邻居 + 画像 + 偏好）');
const ctx = injector.buildContext('大模型 Agent 最新进展');
assert.ok(ctx.memories.length <= 5);
assert.ok(ctx.neighbors.length >= 2);                       // 大模型/Agent/多模态/RAG
assert.ok(ctx.neighbors.some((n) => n.name === 'Agent'));
assert.ok(ctx.profile && ctx.profile.identity === 'AI 从业者');
assert.ok(ctx.preferences.tone);
const prompt = injector.toPromptSection(ctx);
assert.ok(prompt.includes('【相关记忆】') && prompt.includes('【图谱邻居】') && prompt.includes('【画像】'));
ok('注入上下文：Top-5 记忆 + 图谱邻居 + 画像 + 偏好 → prompt 片段');

// ---- 3. 创作辅助 ----
section('3.2 creator: 大纲/脚本/计划（带引用、贴口吻）');
const creator = new CreatorService(injector, preference);
const outline = creator.createOutline('大模型 Agent 热点');
assert.strictEqual(outline.kind, 'outline');
assert.ok(outline.points.length > 0);
assert.ok(outline.points.every((p) => p.source_ids.length > 0)); // 带引用
assert.strictEqual(outline.tone, 'auto');                        // 贴口吻
const script = creator.createScript('大模型 Agent 热点');
assert.ok(script.segments.length >= 7);                          // 开场 + 5 记忆 + 收尾
const plan = creator.createPlan('落地 Agent 项目');
assert.ok(plan.steps.length > 0);
assert.ok(plan.steps.every((s) => /^步骤 \d+/.test(s.text)));
ok('大纲/脚本/计划均带 source 引用，口吻读自偏好');

// ---- 4. 主动服务 ----
section('3.3 proactive: 主动服务编排（相关性优先）');
const proactive = new ProactiveService(db, injector, creator);
const digest = proactive.composeDigest('大模型 Agent 热点');
assert.ok(digest.summary.length > 0);
assert.ok(digest.hotTopics.length <= 3);                        // 宁可少推
assert.ok(digest.hotTopics.every((h) => h.reason && h.source_ids.length > 0));
assert.strictEqual(digest.outline.kind, 'outline');
assert.ok(digest.gaps.length >= 1);                             // 来自 onboarding 的知识缺口
assert.ok(digest.sopReminders.length >= 1);                     // 来自合成器的资产
assert.ok(digest.preferences.tone);
ok('摘要/热点(≤3)/大纲/知识缺口/SOP 提醒/偏好 全部组装');

// ---- 5. 端到端 ----
section('端到端: 采集 → 蒸馏 → 图谱 → 合成 → 注入 → 创作 → 主动服务');
const db2 = new core.Database(':memory:');
db2.createTables();
const contentStore2 = new core.ContentStore(path.join(os.tmpdir(), 'dsh-content-' + Date.now()));
const ob2 = new OnboardingService(db2);
ob2.run({ identity: 'AI 自媒体博主', goal: '成为细分头部', doing: '日更公众号' });
const plan2 = new core.CollectionPlanRepo(db2).getByUser('default');
new CollectorPipeline(db2, contentStore2).collectLink({ url: 'https://e2e/1', title: '大模型 Agent', raw_content: '大模型 Agent 应用正在爆发。多模态大模型持续演进。', source: 'manual' }, plan2);
const dsum = new DistillerService(db2, contentStore2).run();
assert.strictEqual(dsum.factsStored, 2);
const facts2 = new core.L1Repo(db2).list();
new GraphService(db2).run(facts2);
new SynthesizerService(db2).run(facts2);
const pref2 = new PreferenceService(db2);
const inj2 = new InjectorService(db2, pref2);
const cre2 = new CreatorService(inj2, pref2);
const digest2 = new ProactiveService(db2, inj2, cre2).composeDigest('大模型 Agent 最新进展');
assert.ok(digest2.summary.length > 0);
assert.ok(digest2.hotTopics.length <= 3);
assert.ok(digest2.outline.points.every((p) => p.source_ids.length > 0));
ok('端到端：1 条采集 → 2 事实 → 图谱 → 资产 → 主动服务包（带引用）');

console.log('\n----------------------------------------');
console.log('Phase 3 验收通过：' + passed + ' 组断言全部 PASS');
console.log('----------------------------------------');
process.exit(0);
