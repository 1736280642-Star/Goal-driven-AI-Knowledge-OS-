# KariMind

> Goal-driven AI Knowledge OS — 一个会围绕你的目标，主动采集、整理并复用知识的个人 AI 系统。

KariMind 不是又一个聊天壳。它将 RSS、YouTube 和手动收藏转化为可追溯的事实、知识图谱与可执行资产，并在每次 Agent 工作前自动召回相关记忆。

## 它解决什么问题

- 信息散落在不同平台，收藏之后很少再次使用。
- 通用知识库只负责存储，不理解个人目标和偏好。
- LLM 能总结内容，但结果容易缺少证据和长期记忆。
- 知识沉淀停留在“看过”，没有转化为 SOP、方法论或行动计划。

KariMind 的核心路径是：**设定一次目标 → 系统持续采集 → 证据化整理 → 主动服务与产出**。

## 核心能力

| 能力 | 实现 |
|---|---|
| 目标驱动 | 四问引导生成个人画像、目标图谱和采集计划 |
| 主动采集 | RSS 正文提取、YouTube 字幕与 Whisper 回退、手动收藏 |
| 可信蒸馏 | OpenAI-compatible LLM + 来源引用 + 置信度证据门控 |
| 长期记忆 | L0–L3 分层记忆、实体关系图谱、偏好与反馈闭环 |
| 语义检索 | Embedding 余弦相似度 + BM25，向量按内容哈希缓存 |
| 主动产出 | 每日摘要、知识缺口、内容大纲、方法论、SOP 和工作流 |
| Agent 集成 | DSH 原生插件、MCP Tools、对话前自动记忆注入 |
| 可扩展运行 | 本地 SQLite 零配置运行；PostgreSQL + pg-boss 支持多 worker |

## 工作原理

```mermaid
flowchart LR
    A[四问引导] --> B[画像与目标图谱]
    B --> C[RSS / YouTube / 手动采集]
    C --> D[清洗与证据化蒸馏]
    D --> E[分层记忆与知识图谱]
    E --> F[语义检索与上下文注入]
    F --> G[摘要 / 大纲 / SOP / 提醒]
    G --> H[用户反馈]
    H --> B
```

## 技术栈

- **Runtime:** Node.js 22、TypeScript、npm workspaces
- **Frontend:** React、Vite、Tailwind CSS
- **Storage:** SQLite（本地）/ PostgreSQL（多实例）
- **AI:** OpenAI-compatible Chat & Embeddings、faster-whisper
- **Agent:** DeepSeek Harness plugin、MCP
- **Jobs:** pg-boss

## 快速开始

要求：Node.js `>= 22.16.0`。

```bash
npm install
npm run build
npm run build:ui
npm run serve
```

访问 [http://127.0.0.1:8787](http://127.0.0.1:8787)。首次启动为空知识库：先完成四问引导，再添加 RSS 来源或采集 YouTube 内容。

默认不需要模型配置，系统会使用规则蒸馏与本地词项检索。接入真实模型、Embedding、Whisper 或 PostgreSQL 时，按 [.env.example](./.env.example) 提供对应环境变量；程序不会记录或回显密钥。

### DSH 插件

```bash
dsh plugin --profile web add ./plugins/dsh-ai-knowledge-os
dsh web --profile web
```

插件会注册 `knowledge_*` Tools、在 Agent 每轮执行前注入相关记忆，并将驾驶舱挂载到 `/knowledge-os/`。

## 验证

```bash
npm run check                 # 构建、类型检查、端到端验证与检索评测
npm run verify:real           # 本地真实 HTTP/LLM-compatible 纵向链路
npm run verify:cloud          # 需要一次性 PostgreSQL 测试库
```

自动验收覆盖：四问引导、RSS 正文、证据门控、幂等刷新、语义检索、图谱、反馈、摘要、MCP、UI，以及双 worker 的分布式单例任务。

## 项目结构

```text
packages/
  core/          数据模型、SQLite、证据门控
  collector/     RSS 正文与采集管线
  distiller/     规则/LLM 知识蒸馏
  graph/         实体关系图谱
  injector/      混合检索与上下文注入
  transcriber/   YouTube 字幕与 Whisper
  api|mcp|ui/    对外接口与认知驾驶舱
  cloud/         PostgreSQL 数据面与分布式任务
plugins/         DSH Host 原生集成
eval/            检索与真实场景评测
```

更完整的设计与生产边界见 [PRD](./PRD.md)、[架构文档](./docs/architecture-v2.md) 和 [生产化说明](./docs/productionization-1-6.md)。

## 当前边界

- RSS、YouTube 和手动收藏已经接通；公众号、小红书、抖音等平台仍受开放接口与平台条款限制。
- Whisper、模型服务和 PostgreSQL 需要部署方提供实际运行环境。
- 本项目目前是个人作品与可运行原型，尚未承诺生产级 SLA。

## 参与项目

欢迎提交 Issue 或 Pull Request。开始前请阅读 [贡献指南](./CONTRIBUTING.md) 和 [安全策略](./SECURITY.md)。

## License

[MIT](./LICENSE) © 2026 Kari
