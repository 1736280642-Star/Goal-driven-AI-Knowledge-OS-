'use strict';
/**
 * Phase 2 验收脚本
 * 验证：蒸馏（证据门控 + L2/L3）/ 图谱（实体抽取 + 关系推理 + 跨源合并 + 点查 + append-only 日志）/
 *       资产合成（多来源 + 版本化）/ 端到端（采集 → 蒸馏 → 图谱 → 合成）
 */
const assert = require('node:assert');
const path = require('node:path');
const os = require('node:os');
const core = require('@ai-knowledge-os/core');
const { DistillerService } = require('@ai-knowledge-os/distiller');
const { GraphService } = require('@ai-knowledge-os/graph');
const { SynthesizerService } = require('@ai-knowledge-os/synthesizer');
const { OnboardingService } = require('@ai-knowledge-os/onboarding');
const { CollectorPipeline } = require('@ai-knowledge-os/collector');

let passed = 0;
const ok = (name) => { passed += 1; console.log('  PASS  ' + name); };
const section = (t) => console.log('\n== ' + t + ' ==');

// ---- 1. 蒸馏 + 证据门控 ----
section('2.1 distiller: L0→L1（证据门控）→ L2 → L3');
const db = new core.Database(':memory:');
db.createTables();
const l0Repo = new core.L0Repo(db);
const l1Repo = new core.L1Repo(db);
const l2Repo = new core.L2Repo(db);
const profileRepo = new core.L3ProfileRepo(db);
// 先有画像（onboarding 会写；此处直接落一个）
profileRepo.insert({ id: 'p1', user_id: 'default', identity: 'AI 从业者', level: '通用', tech_stack: [], tone: 'auto', updated_at: core.nowIso() });

const contentStore = new core.ContentStore(path.join(os.tmpdir(), 'dsh-content-' + Date.now()));
l0Repo.insert({ id: 'l0-1', url: 'https://x/1', source: 'x', hash: 'h1', summary: '大模型 Agent 生态快速发展', content_path: contentStore.write('大模型 Agent 生态快速发展。RAG 是热门方向。今天天气不错适合散步。嗯。'), transcript_status: 'n/a', goal_relevance: 0.9, collected_at: core.nowIso(), distilled_at: null });

const distiller = new DistillerService(db, contentStore);
const dsum = distiller.run();
assert.strictEqual(dsum.processed, 1);
assert.strictEqual(dsum.factsStored, 2);        // 两条领域句通过
assert.strictEqual(dsum.gated, 2);              // 无领域句 + 过短句被拦截
assert.ok(dsum.scenesStored >= 1);
assert.ok(dsum.profileUpdated);

const facts = l1Repo.list();
assert.strictEqual(facts.length, 2);
for (const f of facts) {
  assert.ok(f.source_ids.length > 0);            // 每条挂 source
  assert.ok(f.confidence >= 0.7);                // 门控放行阈值
}
assert.strictEqual(l0Repo.listUndistilled().length, 0); // 已标记蒸馏
assert.ok(profileRepo.getByUser('default').tech_stack.length > 0); // L3 富化
ok('证据门控：2 过 / 2 拦，事实挂 source+置信度，L2/L3 落库');

// ---- 2. 图谱 ----
section('2.2 graph: 实体抽取 + 关系推理 + 跨源合并 + 点查');
const graph = new GraphService(db);
const gfacts = [
  { id: 'f1', l0_id: 'l0a', content: 'GPT-4o 与 Claude 3.5 竞争激烈', source_ids: ['s1'], confidence: 0.9, verified: true, created_at: 'x' },
  { id: 'f2', l0_id: 'l0b', content: 'Transformer 是大模型的底层基础', source_ids: ['s2'], confidence: 0.9, verified: true, created_at: 'x' },
  { id: 'f3', l0_id: 'l0c', content: 'GPT-4o 是 OpenAI 的产品', source_ids: ['s3'], confidence: 0.9, verified: true, created_at: 'x' },
];
const g1 = graph.run(gfacts);
assert.strictEqual(g1.entitiesUpserted, 5);      // GPT-4o/Claude 3.5/Transformer/大模型/OpenAI
assert.strictEqual(g1.edgesUpserted, 3);          // competes_with / built_on / related_to

const nodeRepo = new core.NodeRepo(db);
const edgeRepo = new core.EdgeRepo(db);
const gpt = nodeRepo.findByName('GPT-4o');
assert.deepStrictEqual(gpt.source_ids, ['s1', 's3']); // 同实体跨源 source 累积

const edgeList = edgeRepo.list();
const comp = edgeList.find((e) => e.type === 'competes_with');
const built = edgeList.find((e) => e.type === 'built_on');
assert.ok(comp && comp.from_id === gpt.id);
assert.ok(built);

// 点查
const q = graph.queryNeighbors(gpt.id);
assert.strictEqual(q.neighbors.length, 2);        // Claude 3.5 + OpenAI

// 再次构建触发 DB 级跨源合并
const g2 = graph.run([{ id: 'f4', l0_id: 'l0d', content: 'GPT-4o 支持多模态', source_ids: ['s4'], confidence: 0.9, verified: true, created_at: 'x' }]);
assert.ok(g2.merged >= 1);
assert.deepStrictEqual(nodeRepo.findByName('GPT-4o').source_ids, ['s1', 's3', 's4']); // 合并 source
assert.ok(new core.GraphLogRepo(db).list().length >= 4); // append-only 日志
ok('5 实体 / 3 关系，competes_with+built_on 推理，跨源合并，点查邻居，append-only 日志');

// ---- 3. 资产合成 ----
section('2.3 synthesizer: 同主题多来源 → 资产 → 版本化');
const synth = new SynthesizerService(db);
const sfacts = [
  { id: 'a1', l0_id: 'l1', content: '搭建 RAG 需要向量库', source_ids: ['s1'], confidence: 0.9, verified: true, created_at: 'x' },
  { id: 'a2', l0_id: 'l2', content: 'RAG 检索要用混合检索', source_ids: ['s2'], confidence: 0.9, verified: true, created_at: 'x' },
  { id: 'a3', l0_id: 'l3', content: 'RAG 评估要看召回率', source_ids: ['s3'], confidence: 0.9, verified: true, created_at: 'x' },
];
const s1 = synth.run(sfacts);
assert.strictEqual(s1.created, 1);
const assetRepo = new core.AssetRepo(db);
let asset = assetRepo.findByTitle('RAG 实践要点');
assert.ok(asset);
assert.strictEqual(asset.type, 'sop');
assert.strictEqual(asset.version, 1);
assert.strictEqual(asset.source_ids.length, 3);   // 多来源

const s2 = synth.run(sfacts);
assert.strictEqual(s2.updated, 0);
assert.strictEqual(s2.unchanged, 1);
asset = assetRepo.findByTitle('RAG 实践要点');
assert.strictEqual(asset.version, 1);            // 无变化不产生伪版本
ok('RAG 3 来源合成 SOP v1 → 重跑保持 v1（幂等），每步挂 source');

// ---- 4. 端到端闭环 ----
section('端到端: 采集 → 蒸馏 → 图谱 → 合成');
const db2 = new core.Database(':memory:');
db2.createTables();
const ob = new OnboardingService(db2);
ob.run({ identity: 'AI 从业者', goal: '落地 Agent 项目' });
const plan = new core.CollectionPlanRepo(db2).getByUser('default');
const pl = new CollectorPipeline(db2, contentStore);
pl.collectLink({ url: 'https://e2e/1', title: '大模型 演进', raw_content: '大模型技术正在快速演进。大模型 Agent 应用开始爆发。', source: 'manual' }, plan);
const dsum2 = new DistillerService(db2, contentStore).run();
assert.strictEqual(dsum2.factsStored, 2);
const facts2 = new core.L1Repo(db2).list();
const gsum = new GraphService(db2).run(facts2);
assert.ok(gsum.entitiesUpserted >= 2);           // 大模型 + Agent
const ssum = new SynthesizerService(db2).run(facts2);
assert.strictEqual(ssum.created, 1);             // 大模型 实践要点
assert.strictEqual(new core.AssetRepo(db2).list().length, 1);
ok('端到端：采集 1 条 → 蒸馏 2 事实 → 图谱 2+ 实体 → 合成 1 资产');

console.log('\n----------------------------------------');
console.log('Phase 2 验收通过：' + passed + ' 组断言全部 PASS');
console.log('----------------------------------------');
process.exit(0);
