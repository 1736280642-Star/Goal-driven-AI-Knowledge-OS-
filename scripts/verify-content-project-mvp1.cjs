'use strict';

/**
 * MVP1 验收：把一个创作信号变成有证据、可开工的 Content Project，
 * 并确保前台始终只有一个 Active Project 和一个 Next Action。
 */
const assert = require('node:assert');
const core = require('@ai-knowledge-os/core');
const { PreferenceService } = require('@ai-knowledge-os/preference');
const { InjectorService } = require('@ai-knowledge-os/injector');
const { CreatorService, ContentProjectService } = require('@ai-knowledge-os/creator');

let passed = 0;
const ok = (name) => { passed += 1; console.log('  PASS  ' + name); };
const section = (name) => console.log('\n== ' + name + ' ==');

const db = new core.Database(':memory:');
db.createTables();
const preference = new PreferenceService(db);
const injector = new InjectorService(db, preference);
const creator = new CreatorService(injector, preference);
const projects = new ContentProjectService(db, creator);

section('MVP1.1 信号 → Research Pack → 可创作项目');
const active = projects.create({
  signal: '想解释为什么 AI Agent 产品不能只做聊天框',
  title: 'AI Agent 产品不只是聊天框',
  topicKey: 'agent product workflow',
  platform: 'wechat',
  audience: 'AI 产品新人',
  format: 'article',
  coreJudgment: 'Agent 的产品价值来自持续推进任务，而不是再增加一个问答入口。',
  evidence: [
    { text: '创作者需要从灵感快速进入制作，而不是继续做复杂选择。', sourceIds: ['creator-report-01'], confidence: 0.88 },
    { text: '稳定的下一步提示能降低内容生产中的上下文切换。', sourceIds: ['workflow-study-01'], confidence: 0.84 },
  ],
});
assert.strictEqual(active.status, 'ready_to_create');
assert.strictEqual(active.next_action.kind, 'edit_outline');
assert.strictEqual(active.research_pack.source_ids.length, 2);
assert.ok(active.research_pack.claims.every((claim) => claim.source_ids.length > 0));
assert.ok(active.outline.some((item) => item.role === 'creator_judgment'));
assert.ok(active.outline.some((item) => item.role === 'evidence'));
ok('研究证据可回溯，创作者判断与事实证据分层，项目直接进入可创作状态');

section('MVP1.2 单一 Active Project + 单一 Next Action');
const queued = projects.create({
  signal: '收藏了一篇关于多模态模型的文章',
  title: '多模态模型资料待研究',
  topicKey: 'multimodal model',
  platform: 'bilibili',
  audience: 'AI 爱好者',
  evidence: [{ text: '当前只有一篇收藏材料。', sourceIds: ['bookmark-01'], confidence: 0.7 }],
});
assert.strictEqual(queued.status, 'captured');
assert.strictEqual(queued.next_action.kind, 'wait');
assert.strictEqual(projects.getActive().id, active.id);
assert.strictEqual(projects.list().filter((project) => !['captured', 'published', 'reviewed'].includes(project.status)).length, 1);
ok('新信号自动进入后台队列，不让用户在多个项目之间反复决策');

section('MVP1.3 制作缺口前置');
const producing = projects.update(active.id, { status: 'producing' });
assert.strictEqual(producing.next_action.kind, 'prepare_assets');
const checklist = producing.production_checklist.map((item) => item.id);
assert.deepStrictEqual(checklist, ['core_judgment', 'claim_sources', 'independent_source', 'audience_platform', 'production_assets']);
const completedChecklist = producing.production_checklist.map((item) => item.id === 'production_assets'
  ? { ...item, completed: true }
  : item);
const publishable = projects.update(active.id, { productionChecklist: completedChecklist });
assert.strictEqual(publishable.next_action.kind, 'publish');
ok('制作前暴露缺少的素材；补齐后只给出发布这一项下一步');

section('MVP1.4 每个 Next Action 都能在项目内完成');
const db2 = new core.Database(':memory:');
db2.createTables();
const preference2 = new PreferenceService(db2);
const creator2 = new CreatorService(new InjectorService(db2, preference2), preference2);
const projects2 = new ContentProjectService(db2, creator2);
let incomplete = projects2.create({
  signal: '整理一个待核验的 AI 产品观点',
  evidence: [{ text: '当前只有一条材料。', sourceIds: ['action-source-1'] }],
});
assert.strictEqual(incomplete.next_action.kind, 'add_evidence');
incomplete = projects2.update(incomplete.id, { addEvidence: [{ text: '第二个来源提供独立观察。', sourceIds: ['action-source-2'] }] });
assert.strictEqual(incomplete.next_action.kind, 'add_judgment');
incomplete = projects2.update(incomplete.id, { coreJudgment: '内容应解释产品解决了什么任务。' });
assert.strictEqual(incomplete.next_action.kind, 'set_brief');
incomplete = projects2.update(incomplete.id, { platform: 'wechat', audience: 'AI 产品新人' });
assert.strictEqual(incomplete.status, 'ready_to_create');
assert.strictEqual(incomplete.next_action.kind, 'edit_outline');
assert.ok(incomplete.outline.some((item) => item.text.includes('第二个来源')));
ok('补证据 → 补判断 → 确认平台受众 → 编辑结构可连续推进，不出现死路');

console.log('\n----------------------------------------');
console.log('Content Project MVP1 验收通过：' + passed + ' 组断言全部 PASS');
console.log('----------------------------------------');
