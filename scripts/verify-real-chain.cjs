'use strict';

const assert = require('node:assert');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const core = require('@ai-knowledge-os/core');
const { LlmDistiller, OpenAICompatibleClient } = require('@ai-knowledge-os/distiller');
const { ReadableArticleFetcher } = require('@ai-knowledge-os/collector');
const { OpenAICompatibleEmbeddingProvider } = require('@ai-knowledge-os/injector');
const { FixtureTranscriber, parseVtt } = require('@ai-knowledge-os/transcriber');
const { createKernel, KnowledgeScheduler } = require('@ai-knowledge-os/kernel');
const { buildTools } = require('@ai-knowledge-os/mcp');
const { startServer } = require('@ai-knowledge-os/api');

const xml = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0"><channel><title>AI Feed</title>
  <item><title>Agent 工具调用</title><link>__BASE__/article-a</link><pubDate>Mon, 01 Jan 2024 00:00:00 GMT</pubDate><description>Feed 中的短摘要 A。</description></item>
  <item><title>Agent 评估</title><link>__BASE__/article-b</link><pubDate>Tue, 02 Jan 2024 00:00:00 GMT</pubDate><description>Feed 中的短摘要 B。</description></item>
</channel></rss>`;

(async () => {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ai-knowledge-real-chain-'));
  const dbPath = path.join(tempDir, 'memory.db');
  let feedServer;
  let kernel;
  let apiStarted;
  try {
    feedServer = http.createServer((req, res) => {
      if (req.url === '/v1/embeddings' && req.method === 'POST') {
        let raw = '';
        req.on('data', (chunk) => { raw += chunk; });
        req.on('end', () => {
          const request = JSON.parse(raw);
          const vectorFor = (text) => /评估|反馈|质量|衡量/.test(text)
            ? [0, 1, 0]
            : /工具|执行|调用/.test(text)
              ? [1, 0, 0]
              : [0, 0, 1];
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ data: request.input.map((text, index) => ({ index, embedding: vectorFor(text) })) }));
        });
        return;
      }
      if (req.url === '/v1/chat/completions' && req.method === 'POST') {
        let raw = '';
        req.on('data', (chunk) => { raw += chunk; });
        req.on('end', () => {
          const request = JSON.parse(raw);
          const payload = JSON.parse(request.messages[1].content);
          if (payload.task === 'health_check') {
            res.writeHead(200, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ choices: [{ message: { content: JSON.stringify({ ok: true }) } }] }));
            return;
          }
          const quote = payload.content.trim();
          const content = JSON.stringify({ facts: [
            { content: quote, quote, confidence: 0.92, theme: 'Agent' },
            { content: '原文没有支持的断言', quote: '不存在的证据片段', confidence: 0.99, theme: 'Agent' },
          ] });
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ choices: [{ message: { content } }] }));
        });
        return;
      }
      if (req.url === '/robots.txt') {
        res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('User-agent: *\nDisallow:');
        return;
      }
      if (req.url === '/article-a' || req.url === '/article-b') {
        const content = req.url === '/article-a'
          ? 'Agent 调用工具执行真实任务，并通过明确的输入输出契约降低失败率。这是文章正文而不是 Feed 摘要。'
          : 'Agent 系统需要结合真实任务评估与用户反馈，持续修正检索权重和执行策略。这是第二篇文章的完整正文。';
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end(`<html><head><title>Fixture</title></head><body><article><h1>Agent 实践</h1><p>${content}</p></article></body></html>`);
        return;
      }
      res.writeHead(200, { 'Content-Type': 'application/rss+xml; charset=utf-8' });
      res.end(xml.replaceAll('__BASE__', `http://${req.headers.host}`));
    });
    await new Promise((resolve) => feedServer.listen(0, '127.0.0.1', resolve));
    const address = feedServer.address();
    const feedUrl = `http://127.0.0.1:${address.port}/feed.xml`;

    const articleFetcher = new ReadableArticleFetcher({ allowPrivateNetwork: true, minContentLength: 20 });
    const embeddingProvider = new OpenAICompatibleEmbeddingProvider({ baseUrl: `http://127.0.0.1:${address.port}/v1`, model: 'fixture-embedding' });
    const fixtureTranscriber = new FixtureTranscriber();
    kernel = createKernel(dbPath, {
      distiller: new LlmDistiller(new OpenAICompatibleClient({ baseUrl: `http://127.0.0.1:${address.port}/v1`, model: 'fixture-model' })),
      articleFetcher,
      embeddingProvider,
      transcriber: fixtureTranscriber,
    });

    // 1. 生产空库不再写入演示数据。
    assert.strictEqual(new core.GoalRepo(kernel.db).list().length, 0);
    assert.strictEqual(new core.L0Repo(kernel.db).list().length, 0);

    // 2. 真实四问只保留最新 active 目标。
    kernel.onboarding.run({ identity: 'AI 产品新人', doing: '做 RAG 产品', wantToTry: 'Agent', goal: '建立 Agent 实践体系' });
    kernel.onboarding.run({ identity: 'AI 产品新人', doing: '做 RAG 产品', wantToTry: 'Agent', goal: '每周产出一份 Agent 实践总结' });
    const goals = new core.GoalRepo(kernel.db).list();
    assert.strictEqual(goals.filter((g) => g.status === 'active').length, 1);
    assert.strictEqual(new core.GoalRepo(kernel.db).getActive().text, '每周产出一份 Agent 实践总结');

    // 3. 经真实 HTTP RSS 拉取；发布时间与进入系统时间分离。
    kernel.sources.addRss(feedUrl, '本地验收源');
    const synced = await kernel.sources.sync(kernel.getPlan());
    assert.strictEqual(synced.stored, 2);
    const collected = new core.L0Repo(kernel.db).list();
    assert.strictEqual(collected.length, 2);
    assert.ok(collected.every((item) => item.published_at?.startsWith('Mon,') || item.published_at?.startsWith('Tue,') || item.published_at?.startsWith('2024')));
    assert.ok(collected.every((item) => Date.now() - new Date(item.collected_at).getTime() < 10_000));
    assert.ok(collected.every((item) => kernel.contentStore.read(item.content_path).includes('文章')));
    assert.ok(collected.every((item) => !kernel.contentStore.read(item.content_path).includes('Feed 中的短摘要')));

    // 4. LLM 蒸馏必须有原文逐字证据；无证据候选被拦截。
    const firstRefresh = await kernel.refresh();
    assert.strictEqual(firstRefresh.distilled.factsStored, 2);
    assert.strictEqual(firstRefresh.distilled.gated, 2);
    assert.strictEqual(kernel.capabilities.distiller, 'llm');
    assert.strictEqual(kernel.capabilities.embeddings, 'semantic');
    assert.strictEqual(kernel.capabilities.transcriber, 'fixture');
    const llmHealth = await kernel.testLlm();
    assert.strictEqual(llmHealth.ok, true);
    assert.strictEqual(llmHealth.model, 'fixture-model');
    const semanticResults = await kernel.injector.retrieveAsync('怎样衡量智能体质量', 2);
    assert.ok(semanticResults[0].fact.content.includes('评估'));
    assert.strictEqual(new core.MemoryEmbeddingRepo(kernel.db).list().length, 2);

    // 5. 重复刷新不制造资产版本或图谱日志。
    const assets = new core.AssetRepo(kernel.db);
    const graphLog = new core.GraphLogRepo(kernel.db);
    assert.strictEqual(assets.list()[0].version, 1);
    const logCount = graphLog.list().length;
    const secondRefresh = await kernel.refresh();
    assert.strictEqual(secondRefresh.synthesis.updated, 0);
    assert.strictEqual(secondRefresh.synthesis.unchanged, 1);
    assert.strictEqual(assets.list()[0].version, 1);
    assert.strictEqual(graphLog.list().length, logCount);

    // 6. dislike 真正影响检索；用户纠正不会被原文重蒸馏覆盖。
    const facts = new core.L1Repo(kernel.db).list();
    const disliked = facts[0];
    assert.ok(kernel.injector.retrieve(disliked.content, 5).some((r) => r.fact.id === disliked.id));
    kernel.feedback.apply({ kind: 'dislike', targetType: 'memory', targetId: disliked.id });
    assert.ok(!kernel.injector.retrieve(disliked.content, 5).some((r) => r.fact.id === disliked.id));
    const corrected = facts[1];
    kernel.feedback.apply({ kind: 'edit', targetType: 'memory', targetId: corrected.id, note: 'Agent 评估需要结合真实任务反馈。' });
    await kernel.refresh();
    assert.strictEqual(new core.L1Repo(kernel.db).get(corrected.id).content, 'Agent 评估需要结合真实任务反馈。');

    // 7. 调度器同日只生成一次摘要，并持久化供 MCP 读取。
    kernel.preference.set('default', 'digest_time', '08:00');
    const scheduler = new KnowledgeScheduler(kernel, { rssIntervalMs: 24 * 60 * 60_000 });
    const now = new Date(2026, 7, 23, 9, 0, 0);
    const tick1 = await scheduler.runDue(now);
    const tick2 = await scheduler.runDue(now);
    assert.strictEqual(tick1.digest.generated, true);
    assert.strictEqual(tick2.digest, undefined);
    assert.ok(kernel.proactive.latest());

    // 8. MCP 使用同一内核检索与读取持久化摘要。
    const tools = buildTools(kernel);
    const search = tools.find((tool) => tool.name === 'search_memory');
    const digest = tools.find((tool) => tool.name === 'get_digest');
    assert.ok((await search.handler({ query: 'Agent 评估', k: 5 })).length >= 1);
    assert.ok((await digest.handler({})).summary);

    // 9. API/UI 面同样从空库开始，并能完成四问、来源同步与隐私化列表输出。
    apiStarted = startServer({
      port: 0,
      dbPath: path.join(tempDir, 'api-memory.db'),
      scheduler: false,
      distiller: new LlmDistiller(new OpenAICompatibleClient({ baseUrl: `http://127.0.0.1:${address.port}/v1`, model: 'fixture-model' })),
      articleFetcher,
      embeddingProvider,
      transcriber: fixtureTranscriber,
    });
    if (!apiStarted.server.listening) await new Promise((resolve) => apiStarted.server.once('listening', resolve));
    const apiPort = apiStarted.server.address().port;
    const base = `http://127.0.0.1:${apiPort}`;
    const health = await fetch(`${base}/api/health`).then((r) => r.json());
    assert.strictEqual(health.collections, 0);
    assert.strictEqual(health.capabilities.distiller, 'llm');
    assert.strictEqual(health.capabilities.embeddings, 'semantic');
    assert.strictEqual(health.capabilities.transcriber, 'fixture');
    const apiLlmHealth = await fetch(`${base}/api/llm/test`, { method: 'POST' }).then((r) => r.json());
    assert.strictEqual(apiLlmHealth.ok, true);
    assert.strictEqual(apiLlmHealth.model, 'fixture-model');
    await fetch(`${base}/api/onboard`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ answers: { identity: 'AI 产品新人', doing: '做知识产品', wantToTry: 'Agent', goal: '形成稳定输出' } }),
    });
    await fetch(`${base}/api/sources`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url: feedUrl, name: 'API 验收源' }),
    });
    const apiSync = await fetch(`${base}/api/sources/sync`, { method: 'POST' }).then((r) => r.json());
    assert.strictEqual(apiSync.stored, 2);
    const apiCollections = await fetch(`${base}/api/collections?today=1`).then((r) => r.json());
    assert.strictEqual(apiCollections.total, 2);
    assert.ok(!('content_path' in apiCollections.items[0]));
    assert.ok(!('hash' in apiCollections.items[0]));
    assert.strictEqual((await fetch(`${base}/`)).status, 200);
    const runtimeHealth = await fetch(`${base}/api/transcriber/test`, { method: 'POST' }).then((r) => r.json());
    assert.strictEqual(runtimeHealth.ok, true);
    const youtubeCollect = await fetch(`${base}/api/youtube/collect`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url: 'https://www.youtube.com/watch?v=fixture' }),
    }).then((r) => r.json());
    assert.strictEqual(youtubeCollect.stored, 1);
    assert.strictEqual(youtubeCollect.segments, 3);
    const youtubeItem = new core.L0Repo(apiStarted.ctx.db).listBySource('youtube')[0];
    assert.strictEqual(youtubeItem.transcript_status, 'done');
    assert.ok(apiStarted.ctx.l0Repo.list().length === 3);

    const parsedVtt = parseVtt('WEBVTT\n\n00:00:01.000 --> 00:00:03.000\n字幕测试', 'https://youtu.be/fixture');
    assert.strictEqual(parsedVtt.segments[0].start, 1);
    assert.strictEqual(parsedVtt.segments[0].text, '字幕测试');

    console.log('PASS 真实链路：四问 → HTTP RSS → LLM 证据蒸馏 → 幂等刷新 → 反馈检索 → 每日摘要 → MCP/API/UI');
  } finally {
    if (apiStarted) {
      await new Promise((resolve) => apiStarted.server.close(resolve));
      apiStarted.ctx.db.close();
    }
    if (kernel) kernel.db.close();
    if (feedServer) await new Promise((resolve) => feedServer.close(resolve));
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
