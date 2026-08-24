'use strict';
/**
 * Phase 0 验收脚本
 * 验证：建库建表 / 目标图谱读写 / 实体图谱读写 / L0-L1 读写 /
 *       去重 / 证据门控 / 配置 / 偏好读写 / 文件持久化
 */
const assert = require('node:assert');
const path = require('node:path');
const os = require('node:os');
const fs = require('node:fs');

const core = require('@ai-knowledge-os/core');
const { PreferenceService } = require('@ai-knowledge-os/preference');

let passed = 0;
const ok = (name) => { passed += 1; console.log('  PASS  ' + name); };
const section = (title) => console.log('\n== ' + title + ' ==');

// ---- 1. 建库建表 ----
section('0.3 core: 建库建表');
const db = new core.Database(':memory:');
db.createTables();
const tables = db.all('SELECT name FROM sqlite_master WHERE type = ?', 'table').map((r) => r.name);
const expectedTables = [
  'goals', 'sub_goals', 'gaps', 'nodes', 'edges', 'preferences', 'assets',
  'l0_items', 'l1_facts', 'l2_scenes', 'l3_profiles', 'collection_plans',
  'graph_log', 'feedback', 'collection_sources', 'daily_digests', 'job_runs',
];
for (const t of expectedTables) assert(tables.includes(t), 'missing table: ' + t);
ok(expectedTables.length + ' 张表全部创建（sqlite_master 实查 ' + tables.length + ' 张）');

// ---- 2. 目标图谱写入读出 ----
section('0.3 core: 目标图谱读写');
const goalRepo = new core.GoalRepo(db);
const goal = { id: core.newId(), text: '3个月成为细分头部博主', status: 'active', parent_id: null };
goalRepo.insert(goal);
assert.strictEqual(goalRepo.list().length, 1);
assert.strictEqual(goalRepo.get(goal.id).text, goal.text);
goalRepo.updateStatus(goal.id, 'done');
assert.strictEqual(goalRepo.get(goal.id).status, 'done');
ok('Goal 写入 / 读取 / 更新状态');

// ---- 3. 实体图谱读写 ----
section('0.3 core: 实体图谱读写（双图谱之一）');
const nodeRepo = new core.NodeRepo(db);
const edgeRepo = new core.EdgeRepo(db);
nodeRepo.insert({ id: 'n1', type: '产品', name: 'GPT-4o', aliases: ['gpt4o'], source_ids: ['s1'], confidence: 0.9, goal_relevance: 0.8, created_at: core.nowIso(), updated_at: core.nowIso() });
nodeRepo.insert({ id: 'n2', type: '产品', name: 'Claude 3.5', aliases: [], source_ids: ['s2'], confidence: 0.85, goal_relevance: 0.6, created_at: core.nowIso(), updated_at: core.nowIso() });
edgeRepo.insert({ from_id: 'n1', to_id: 'n2', type: 'competes_with', source_ids: ['s1', 's2'], confidence: 0.95, created_at: core.nowIso() });
assert.strictEqual(nodeRepo.list().length, 2);
assert.deepStrictEqual(nodeRepo.get('n1').aliases, ['gpt4o']);
assert.strictEqual(edgeRepo.list().length, 1);
assert.strictEqual(edgeRepo.list()[0].type, 'competes_with');
ok('Node/Edge 写入 / 读取（别名与 source_ids JSON 往返正确）');

// ---- 4. L0 / L1 读写 ----
section('0.3 core: L0 / L1 读写');
const l0Repo = new core.L0Repo(db);
const l1Repo = new core.L1Repo(db);
const content = 'DeepSeek 开源 Harness，发布一周 GitHub 超 16 万星';
const hash = core.contentHash(content);
l0Repo.insert({ id: 'l0-1', url: 'https://example.com/a', source: 'x', hash, summary: 'DeepSeek 开源 Harness', content_path: null, transcript_status: 'n/a', goal_relevance: 0.9, collected_at: core.nowIso(), distilled_at: null });
assert.strictEqual(l0Repo.findByHash(hash).url, 'https://example.com/a');
l1Repo.insert({ id: 'f1', l0_id: 'l0-1', content: 'DSH 一周 16 万星', source_ids: ['l0-1'], confidence: 0.95, verified: true, created_at: core.nowIso() });
assert.deepStrictEqual(l1Repo.list()[0].source_ids, ['l0-1']);
assert.strictEqual(l1Repo.list()[0].verified, true);
ok('L0 哈希去重查找 / L1 事实写入读取（source_ids + verified 往返）');

// ---- 5. 内容哈希去重 ----
section('0.3 core: 内容哈希去重');
assert.strictEqual(core.contentHash('hello'), core.contentHash('hello'));
assert.notStrictEqual(core.contentHash('hello'), core.contentHash('world'));
assert.strictEqual(core.isDuplicate(core.contentHash('hello'), core.contentHash('hello')), true);
ok('sha256 去重');

// ---- 6. 证据门控 ----
section('0.3 core: 证据门控（PRD 红线）');
assert.deepStrictEqual(core.evidenceGate(0.5, ['s1']).reason, 'low_confidence');
assert.deepStrictEqual(core.evidenceGate(0.9, []).reason, 'missing_source');
assert.strictEqual(core.evidenceGate(0.9, ['s1']).allowed, true);
ok('低置信度 / 缺来源拦截，达标放行');

// ---- 7. 配置 ----
section('0.3 core: 配置');
const cfg = core.loadConfig({ storage: { path: '/tmp/x.db' } });
assert.strictEqual(cfg.storage.path, '/tmp/x.db');
assert.strictEqual(cfg.distiller.evidenceGate.minConfidence, 0.7);
assert.strictEqual(cfg.collector.fullWebSearch, false);
assert.strictEqual(core.resolveStoragePath('~/x.db'), path.join(os.homedir(), 'x.db'));
ok('默认配置 + 深合并覆盖 + ~ 路径展开');

// ---- 8. 偏好读写 ----
section('0.4 preference: 偏好读写');
const pref = new PreferenceService(db);
assert.strictEqual(pref.get('u1', 'tone'), 'auto'); // 默认兜底
pref.set('u1', 'tone', '专业克制');
assert.strictEqual(pref.get('u1', 'tone'), '专业克制');
pref.set('u1', 'platforms', ['x', 'youtube']);
assert.deepStrictEqual(pref.get('u1', 'platforms'), ['x', 'youtube']);
assert.strictEqual(pref.all('u1').tone, '专业克制');
assert.throws(() => pref.set('u1', 'unknown_key', 1), /Unknown preference key/);
pref.reset('u1');
assert.strictEqual(pref.get('u1', 'tone'), 'auto'); // 重置回默认
ok('偏好 set / get / all / reset + 默认兜底 + 非法 key 拦截');

// ---- 9. 文件持久化 ----
section('0.3 core: 文件持久化');
const tmpFile = path.join(os.tmpdir(), 'dsh-ai-os-phase0-' + Date.now() + '.db');
const db2 = new core.Database(tmpFile);
db2.createTables();
new core.GoalRepo(db2).insert({ id: 'g-persist', text: 'persist', status: 'active', parent_id: null });
db2.close();
const db3 = new core.Database(tmpFile);
assert.strictEqual(new core.GoalRepo(db3).get('g-persist').text, 'persist');
db3.close();
fs.unlinkSync(tmpFile);
ok('文件持久化（关闭后重开仍可读）');

console.log('\n----------------------------------------');
console.log('Phase 0 验收通过：' + passed + ' 组断言全部 PASS');
console.log('----------------------------------------');
process.exit(0);
