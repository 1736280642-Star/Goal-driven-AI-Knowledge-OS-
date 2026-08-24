import { homedir } from 'node:os';
import { join } from 'node:path';
import { request as httpRequest } from 'node:http';
import { once } from 'node:events';
import z from '@deepseek-ai/schemastery';
import { credentialRef } from '@deepseek-ai/dsh-credentials';
import { createUserMessage } from '@deepseek-ai/dsh-llm';
import { settingsNamespace } from '@deepseek-ai/dsh-settings';
import { defineTool } from '@deepseek-ai/dsh-tools';
import { startServer } from '@ai-knowledge-os/api';
import { LlmDistiller, OpenAICompatibleClient } from '@ai-knowledge-os/distiller';
import { OpenAICompatibleEmbeddingProvider } from '@ai-knowledge-os/injector';
import { createKernel, KnowledgeScheduler } from '@ai-knowledge-os/kernel';
import { buildTools } from '@ai-knowledge-os/mcp';
import { WhisperTranscriber } from '@ai-knowledge-os/transcriber';

export const name = 'dsh-ai-knowledge-os-plugin';
export const inject = ['tools', 'systemPrompt', 'webServer', 'timer'];

export const Config = z.object({
  dbPath: z.string().default(''),
  dashboardPath: z.string().default('/knowledge-os'),
  injectMemory: z.boolean().default(true),
  checkIntervalMs: z.number().default(60_000),
  llmBaseUrl: z.string().default(''),
  llmModel: z.string().default(''),
  llmApiKeyRef: z.string().default('DSH_AI_OS_LLM_API_KEY'),
  embeddingBaseUrl: z.string().default(''),
  embeddingModel: z.string().default(''),
  embeddingApiKeyRef: z.string().default('DSH_AI_OS_EMBEDDING_API_KEY'),
  whisperEnabled: z.boolean().default(false),
  whisperModel: z.string().default('small'),
});

const EXPOSED_TOOLS = new Set([
  'search_memory', 'get_graph', 'get_digest', 'add_rss_source', 'sync_sources',
  'collect_link', 'collect_youtube', 'create_outline', 'create_script', 'create_plan',
  'get_preferences', 'feedback', 'onboard', 'refresh', 'list_collections',
]);

function resolveCredential(ctx, refName) {
  return async () => {
    const credentials = ctx.get('credentials');
    return credentials ? (await credentials.resolve(credentialRef(refName)))?.value : undefined;
  };
}

function toParameters(inputSchema) {
  const required = new Set(inputSchema.required ?? []);
  return Object.fromEntries(Object.entries(inputSchema.properties ?? {}).map(([key, value]) => [
    key,
    required.has(key) ? { ...value, required: true } : { ...value },
  ]));
}

function registerTools(ctx, kernel) {
  for (const tool of buildTools(kernel)) {
    if (!EXPOSED_TOOLS.has(tool.name)) continue;
    ctx.tools.register(defineTool({
      name: `knowledge_${tool.name}`,
      description: tool.description,
      parameters: toParameters(tool.inputSchema),
      output: {
        schema: {
          type: 'object',
          additionalProperties: false,
          properties: { json: { type: 'string', required: true } },
        },
        render: (_args, value) => [{ type: 'text', text: value.json }],
      },
      async execute(args) {
        const result = await tool.handler(args);
        return { json: JSON.stringify(result) };
      },
    }));
  }
}

function messageText(messages) {
  for (let index = messages.length - 1; index >= 0; index -= 1) {
    const text = messages[index].content
      .filter((block) => block.type === 'text')
      .map((block) => block.text)
      .join('\n')
      .trim();
    if (text) return text;
  }
  return '';
}

function registerMemoryInjection(ctx, kernel) {
  ctx.systemPrompt.section({
    name: 'ai-knowledge-os:policy',
    order: 120,
    text: '回答、创作或决策前优先使用 knowledge_search_memory 检索个人记忆；引用结果中的 source_ids。用户要求收藏、同步或生成知识资产时，使用 knowledge_* 工具完成真实操作。',
  });
  ctx.on('agent/pre-step', async (_payload, next) => {
    const decision = await next();
    if (decision.kind === 'reject' || _payload.signal.aborted) return decision;
    const query = messageText(decision.messages);
    if (!query) return decision;
    const context = await kernel.injector.buildContextAsync(query);
    if (!context.memories.length && !context.profile && !Object.keys(context.preferences).length) return decision;
    const text = kernel.injector.toPromptSection(context);
    return {
      ...decision,
      messages: [...decision.messages, createUserMessage({
        content: [{ type: 'text', text }],
        source: { kind: 'plugin', plugin: name, form: 'recall' },
      })],
    };
  });
}

function proxyHandler(server, dashboardPath) {
  const ready = server.listening ? Promise.resolve() : once(server, 'listening');
  return async (req, res) => {
    await ready;
    const address = server.address();
    if (!address || typeof address === 'string') {
      res.writeHead(503).end('knowledge service unavailable');
      return;
    }
    const incoming = req.url ?? dashboardPath;
    const rewritten = incoming.slice(dashboardPath.length) || '/';
    const upstream = httpRequest({
      hostname: '127.0.0.1', port: address.port, method: req.method, path: rewritten,
      headers: { ...req.headers, host: `127.0.0.1:${address.port}` },
    }, (upstreamRes) => {
      res.writeHead(upstreamRes.statusCode ?? 502, upstreamRes.headers);
      upstreamRes.pipe(res);
    });
    upstream.on('error', () => {
      if (!res.headersSent) res.writeHead(502);
      res.end('knowledge service unavailable');
    });
    req.pipe(upstream);
  };
}

export function apply(ctx, rawConfig = {}) {
  const config = {
    dbPath: '', dashboardPath: '/knowledge-os', injectMemory: true, checkIntervalMs: 60_000,
    llmBaseUrl: '', llmModel: '', llmApiKeyRef: 'DSH_AI_OS_LLM_API_KEY',
    embeddingBaseUrl: '', embeddingModel: '', embeddingApiKeyRef: 'DSH_AI_OS_EMBEDDING_API_KEY',
    whisperEnabled: false, whisperModel: 'small',
    ...rawConfig,
  };
  if (!config.dashboardPath.startsWith('/') || config.dashboardPath.endsWith('/')) {
    throw new Error('dashboardPath 必须是无结尾斜杠的绝对路径');
  }
  const distiller = config.llmBaseUrl && config.llmModel
    ? new LlmDistiller(new OpenAICompatibleClient({
        baseUrl: config.llmBaseUrl,
        model: config.llmModel,
        resolveApiKey: resolveCredential(ctx, config.llmApiKeyRef),
      }))
    : undefined;
  const embeddingProvider = config.embeddingBaseUrl && config.embeddingModel
    ? new OpenAICompatibleEmbeddingProvider({
        baseUrl: config.embeddingBaseUrl,
        model: config.embeddingModel,
        resolveApiKey: resolveCredential(ctx, config.embeddingApiKeyRef),
      })
    : undefined;
  const transcriber = config.whisperEnabled ? new WhisperTranscriber({ model: config.whisperModel }) : undefined;
  const dbPath = config.dbPath || join(homedir(), '.dsh-ai-os', 'memory.db');
  const kernel = createKernel(dbPath, { distiller, embeddingProvider, transcriber });

  registerTools(ctx, kernel);
  if (config.injectMemory) registerMemoryInjection(ctx, kernel);

  ctx.inject(['settings'], (settingsCtx) => {
    settingsCtx.settings.register(settingsNamespace('ai-knowledge-os'), Config, { base: config, applies: 'restart' });
  });

  const scheduler = new KnowledgeScheduler(kernel);
  ctx.interval(() => void scheduler.runDue().catch((error) => {
    ctx.logger.warn('AI Knowledge OS scheduled run failed: %s', error instanceof Error ? error.message : String(error));
  }), config.checkIntervalMs);

  const embeddedApi = startServer({ port: 0, dbPath, kernel, scheduler: false, silent: true });
  const proxy = proxyHandler(embeddedApi.server, config.dashboardPath);
  ctx.effect(() => {
    const disposeExact = ctx.webServer.register({
      kind: 'exact', path: config.dashboardPath,
      handler: (_req, res) => { res.writeHead(302, { Location: `${config.dashboardPath}/` }); res.end(); },
    });
    const disposePrefix = ctx.webServer.register({ kind: 'prefix', path: config.dashboardPath, handler: proxy });
    return async () => {
      disposePrefix();
      disposeExact();
      await new Promise((resolveClose) => embeddedApi.server.close(resolveClose));
      kernel.db.close();
    };
  }, 'ai-knowledge-os: dashboard and kernel lifetime');
}
