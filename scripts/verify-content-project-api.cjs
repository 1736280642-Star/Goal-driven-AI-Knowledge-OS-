'use strict';

/** HTTP/UI 冒烟：验证 Content Project MVP2 的 API 路由和构建后的工作台入口。 */
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const core = require('@ai-knowledge-os/core');
const { startServer } = require('@ai-knowledge-os/api');

(async () => {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'karimind-content-project-api-'));
  const started = startServer({ port: 0, dbPath: path.join(tempDir, 'memory.db'), scheduler: false, seed: false, silent: true });
  try {
    if (!started.server.listening) await new Promise((resolve) => started.server.once('listening', resolve));
    const address = started.server.address();
    const base = `http://127.0.0.1:${address.port}`;

    const l1 = new core.L1Repo(started.ctx.db);
    l1.insert({ id: 'api-f1', l0_id: 'api-l0-1', content: 'Agent 工作流需要记录任务推进状态', source_ids: ['api-source-1'], confidence: 0.9, verified: true, created_at: core.nowIso() });
    l1.insert({ id: 'api-f2', l0_id: 'api-l0-2', content: 'Agent 工作流需要保留失败恢复路径', source_ids: ['api-source-2'], confidence: 0.9, verified: true, created_at: core.nowIso() });

    const createdResponse = await fetch(`${base}/api/content-projects`, {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ signal: 'Agent 工作流', platform: 'wechat', audience: 'AI 产品经理', coreJudgment: '工作流价值在于持续推进任务。' }),
    });
    assert.strictEqual(createdResponse.status, 201);
    const created = await createdResponse.json();
    assert.strictEqual(created.project.status, 'ready_to_create');
    assert.strictEqual(created.project.next_action.kind, 'edit_outline');

    const active = await (await fetch(`${base}/api/content-projects/active`)).json();
    assert.strictEqual(active.project.id, created.project.id);

    const producing = await (await fetch(`${base}/api/content-projects`, {
      method: 'PUT', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ id: created.project.id, status: 'producing' }),
    })).json();
    assert.strictEqual(producing.project.next_action.kind, 'prepare_assets');

    const activity = await (await fetch(`${base}/api/content-projects/activity`, {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ projectId: created.project.id, type: 'project_published' }),
    })).json();
    assert.strictEqual(activity.snapshot.state.topic_affinity['agent 工作流'], 0.2);

    const page = await fetch(base);
    assert.strictEqual(page.status, 200);
    assert.ok((await page.text()).includes('<div id="root">'));
    console.log('PASS Content Project API 创建/读取/推进/发布/快照 + UI 静态入口');
  } finally {
    await new Promise((resolve) => started.server.close(resolve));
    started.ctx.db.close();
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
})().catch((error) => {
  console.error(error);
  process.exit(1);
});
