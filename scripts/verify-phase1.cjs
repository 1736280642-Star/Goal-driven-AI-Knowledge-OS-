'use strict';
/**
 * Phase 1 验收脚本
 * 验证：四问引导（落库+兜底）/ 主动采集（去重+相关度）/ RSS 解析 / 转录契约 / 端到端闭环
 */
const assert = require('node:assert');
const path = require('node:path');
const os = require('node:os');
const core = require('@ai-knowledge-os/core');
const { OnboardingService } = require('@ai-knowledge-os/onboarding');
const { CollectorPipeline, parseRss, relevanceScore } = require('@ai-knowledge-os/collector');
const { TranscriberService, FixtureTranscriber, validateTranscript } = require('@ai-knowledge-os/transcriber');

let passed = 0;
const ok = (name) => { passed += 1; console.log('  PASS  ' + name); };
const section = (t) => console.log('\n== ' + t + ' ==');

const contentStore = new core.ContentStore(path.join(os.tmpdir(), 'dsh-content-' + Date.now()));

const db = new core.Database(':memory:');
db.createTables();

// ---- 1. onboarding：四问引导 + 落库 ----
section('1.1 onboarding: 四问 → 画像/目标图谱/采集计划/成长路线');
const onboarding = new OnboardingService(db);
const res = onboarding.run({
  identity: 'AI 自媒体博主',
  doing: '日更公众号',
  wantToTry: '想做 YouTube 视频',
  goal: '3 个月成为细分领域头部',
  deadline: '2026-11-20',
});
assert.ok(res.profile.id && res.profile.identity === 'AI 自媒体博主');
assert.ok(res.profile.tech_stack.length > 0);
assert.strictEqual(res.goal.text, '3 个月成为细分领域头部');
assert.strictEqual(res.goal.deadline, '2026-11-20');
assert.ok(res.subGoals.length >= 1 && res.gaps.length >= 1);
assert.ok(res.collectionPlan.topics.length > 0);
assert.ok(res.growthRoute.length >= 1);

const profileRepo = new core.L3ProfileRepo(db);
const goalRepo = new core.GoalRepo(db);
const subGoalRepo = new core.SubGoalRepo(db);
const gapRepo = new core.GapRepo(db);
const planRepo = new core.CollectionPlanRepo(db);
assert.strictEqual(profileRepo.getByUser('default').identity, 'AI 自媒体博主');
assert.strictEqual(goalRepo.list().length, 1);
assert.strictEqual(subGoalRepo.listByGoal(res.goal.id).length, res.subGoals.length);
assert.strictEqual(gapRepo.listByGoal(res.goal.id).length, res.gaps.length);
assert.deepStrictEqual(planRepo.getByUser('default').topics, res.collectionPlan.topics);
ok('四问落库：画像/目标/子目标/缺口/采集计划均可回读');

// ---- 2. onboarding：全跳过兜底 ----
section('1.1 onboarding: 全跳过兜底画像');
const res2 = onboarding.run({});
assert.strictEqual(res2.profile.identity, '通用 AI 关注者');
assert.strictEqual(res2.goal.text, '持续跟进 AI 前沿动态');
ok('全跳过 → 兜底画像「通用 AI 关注者」');

// ---- 3. 相关度（规则版） ----
section('1.3 collector: 目标相关度标注');
assert.strictEqual(relevanceScore('明星八卦', ['Agent', '大模型']), 0);
assert.ok(relevanceScore('大模型 Agent 动态', ['Agent', '大模型']) > 0);
ok('关键词命中率：无关=0，命中>0');

// ---- 4. collector：手动收藏 + 去重 ----
section('1.3 collector: 手动收藏 → 去重 → L0');
const testPlan = { id: 'plan-test', user_id: 'default', sources: ['x'], topics: ['Agent', 'RAG', '工作流'], schedule: '0 * * * *', priorities: [], created_at: 'x', updated_at: 'x' };
const pipeline = new CollectorPipeline(db, contentStore);
const link = { url: 'https://example.com/x', title: 'Agent 实战', raw_content: '如何搭建 Agent 与 RAG 工作流', source: 'manual' };
const r1 = pipeline.collectLink(link, testPlan);
assert.strictEqual(r1.stored, 1);
assert.ok(r1.items[0].goal_relevance > 0);
const r2 = pipeline.collectLink(link, testPlan);
assert.strictEqual(r2.stored, 0);
assert.strictEqual(r2.skippedDuplicate, 1);
ok('手动收藏入 L0 + 重复内容哈希去重');

// ---- 5. collector：来源适配器采集（fixture，无网络） ----
section('1.3 collector: 来源适配器采集');
const fixtureAdapter = {
  name: 'fixture',
  async fetch() {
    return [
      { url: 'https://a.example/1', title: 'Agent 新动态', raw_content: '大模型 Agent 新动态', source: 'x' },
      { url: 'https://a.example/2', title: '无关内容', raw_content: '某明星八卦', source: 'x' },
    ];
  },
};

(async () => {
  const res3 = await pipeline.collectFromAdapter(fixtureAdapter, testPlan);
  assert.strictEqual(res3.stored, 2);
  const relAgent = res3.items.find((i) => i.url.includes('/1')).goal_relevance;
  const relGossip = res3.items.find((i) => i.url.includes('/2')).goal_relevance;
  assert.ok(relAgent > relGossip);
  ok('来源采集：命中话题高相关、无关低相关');

  // ---- 6. RSS 解析 ----
  section('1.3 collector: RSS 解析');
  const xml = `<?xml version="1.0"?>
<rss version="2.0"><channel><title>T</title>
  <item><title>第一条</title><link>https://r.example/1</link><description>内容一 Agent</description><pubDate>Tue, 20 Aug 2026 00:00:00 GMT</pubDate></item>
  <item><title>第二条</title><link>https://r.example/2</link><description>内容二 RAG</description></item>
</channel></rss>`;
  const items = parseRss(xml);
  assert.strictEqual(items.length, 2);
  assert.strictEqual(items[0].url, 'https://r.example/1');
  assert.strictEqual(items[0].source, 'rss');
  ok('RSS 2.0 解析为 2 条 CollectedItem');

  // ---- 7. transcriber 契约 ----
  section('1.2 transcriber: 转录契约');
  const ts = new TranscriberService(new FixtureTranscriber());
  const t = await ts.transcribe('https://youtu.be/abc');
  assert.strictEqual(t.videoUrl, 'https://youtu.be/abc');
  assert.ok(t.segments.length >= 1 && t.segments[0].start >= 0);
  validateTranscript(t);
  assert.throws(() => validateTranscript({ videoUrl: 'x', segments: [{ start: 5, end: 2, text: 'a' }] }), /时间戳/);
  ok('转录结果契约校验 + 非法时间戳拦截');

  // ---- 8. 端到端闭环 ----
  section('端到端: 引导 → 采集计划 → 采集 → L0 带相关度');
  const db2 = new core.Database(':memory:');
  db2.createTables();
  const ob2 = new OnboardingService(db2);
  ob2.run({ identity: 'AI 从业者', goal: '落地一个 Agent 项目', wantToTry: 'RAG 到 Agent' });
  const plan2 = new core.CollectionPlanRepo(db2).getByUser('default');
  const pl2 = new CollectorPipeline(db2, contentStore);
  const e2e = pl2.collectLink({ url: 'https://e2e.example/sop', title: 'RAG 到 Agent 实践', raw_content: '从 RAG 到 Agent 的落地 SOP', source: 'manual' }, plan2);
  assert.strictEqual(e2e.stored, 1);
  assert.ok(e2e.items[0].goal_relevance > 0);
  const l0 = new core.L0Repo(db2).list();
  assert.strictEqual(l0.length, 1);
  assert.ok(l0[0].goal_relevance >= 0 && l0[0].goal_relevance <= 1);
  ok('端到端：onboarding 生成采集计划 → collector 采入 L0 并带目标相关度');

  console.log('\n----------------------------------------');
  console.log('Phase 1 验收通过：' + passed + ' 组断言全部 PASS');
  console.log('----------------------------------------');
  process.exit(0);
})().catch((e) => {
  console.error('Phase 1 验收失败:', e);
  process.exit(1);
});
