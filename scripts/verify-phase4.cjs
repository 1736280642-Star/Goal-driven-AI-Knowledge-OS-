'use strict';
/**
 * Phase 4 验收脚本：反馈闭环（赞/踩/编辑反哺 + 检索权重）。
 */
const assert = require('node:assert');
const core = require('@ai-knowledge-os/core');
const { FeedbackService } = require('@ai-knowledge-os/feedback');

let passed = 0;
const ok = (n) => { passed += 1; console.log('  PASS  ' + n); };
const section = (t) => console.log('\n== ' + t + ' ==');

const db = new core.Database(':memory:');
db.createTables();
const l0Repo = new core.L0Repo(db);
const l1Repo = new core.L1Repo(db);
const fb = new FeedbackService(db);

l0Repo.insert({ id: 'l0-x', url: 'https://x/1', source: 'x', hash: 'hx', summary: '大模型 Agent 应用爆发', content_path: null, transcript_status: 'n/a', goal_relevance: 0.9, collected_at: core.nowIso(), distilled_at: null });
l1Repo.insert({ id: 'f-x', l0_id: 'l0-x', content: '大模型 Agent 应用爆发', source_ids: ['l0-x'], confidence: 0.9, verified: true, created_at: core.nowIso() });
l0Repo.markDistilled('l0-x');

section('4.1 feedback: 赞/踩/编辑反哺记忆');
fb.apply({ kind: 'like', targetType: 'memory', targetId: 'f-x' });
assert.strictEqual(fb.memoryAdjustments().get('f-x'), 1);
fb.apply({ kind: 'dislike', targetType: 'memory', targetId: 'f-x' });
assert.strictEqual(l1Repo.get('f-x').verified, false);
fb.apply({ kind: 'edit', targetType: 'memory', targetId: 'f-x', note: '大模型 Agent 应用已爆发（修正）' });
assert.strictEqual(l1Repo.get('f-x').content, '大模型 Agent 应用已爆发（修正）');
assert.strictEqual(l1Repo.get('f-x').verified, true);
assert.strictEqual(l0Repo.listUndistilled().length, 0); // 用户纠正不再被原文重蒸馏覆盖
ok('赞/踩调整记忆信任，编辑作为用户纠正保留且不被原文覆盖');

section('4.1 feedback: 检索权重反哺');
assert.strictEqual(fb.adjustWeights().bm25, 0.5);   // like=1, dislike=1
assert.strictEqual(fb.adjustWeights().vector, 0.5);
fb.apply({ kind: 'dislike', targetType: 'push', targetId: 'p1' });
const w2 = fb.adjustWeights();
assert.ok(w2.bm25 > 0.4);                          // 不喜欢占比升 → BM25 权重升
ok('反馈信号推导混合检索权重（不喜欢多 → BM25 权重升）');

console.log('\n----------------------------------------');
console.log('Phase 4 验收通过：' + passed + ' 组断言全部 PASS');
console.log('----------------------------------------');
process.exit(0);
