# DSH 能力接缝验证记录（Phase 0.1）

> **验证方式**：对**当前运行中的 DSH 实例**（v0.1.0-rc.7）用 `cordis_inspect_list` + `cordis_inspect_query` 实查 Host `Service` / `Event` 目录，非猜测、非文档转述。
> **结论**：PRD §5.3 的 6 个「待验证」接缝中 **5 个真实存在且可直接用**；唯一与假设不符的是**「调度器」——DSH 没有 `ctx.scheduler` cron 服务，只有 `ctx.timer` 定时器**。

## 一、已确认可用（原生提供，直接用）

| 接缝 | PRD 假设 | 实测签名（节选） | 结论 |
|------|---------|----------------|------|
| 工具注册 `ctx.tools` | `ctx.tools.register` | `tools.register(definition)` / `get(name)` / `schemas()` / `execute(exec)` | ✅ 直接用 |
| 存储域 `ctx.storageDomain` | SQLite + 向量 | `storageDomain.open(spec)` / `get(name)` / `closeAll()`；另有 `storage.mount(form, facility)` | ✅ 域已存在；具体引擎（SQLite/向量）由我方 mount |
| 系统提示注入 | `ctx.systemPrompt.section()` | `systemPrompt.section(section)` / `context(ctx)` / `variable(name, provider)` / `tools(provider)` / `assemble(ctx)` | ✅ 直接用 |
| 前置事件 `agent/pre-step` | `ctx.on('agent/pre-step')` | `'agent/pre-step'(this, payload{messages,...}, next) => PreStepDecision`，**waterfall 模式，可「替换进入该步的 messages」** | ✅ 存在，且比 PRD 设想的 emit 更强（可直接改写每步输入） |
| Web 检索/抓取 | （PRD 未点名） | `web.search(request)` / `web.fetch(request)` / `registerSearchProvider` / `registerFetchProvider` | ✅ 采集器的搜索/抓取直接复用 |
| LLM 调用 | （隐含） | `llm.stream(options)` / `registerAdapter` / `listProviders` | ✅ 蒸馏/合成直接用 |
| 凭据隔离 | API Key 隔离 | `credentials.set(ref, value)` / `resolve(ref)` / `unset(ref)` | ✅ 各平台 Key 独立存储 |
| 进程执行 | 跑本地工具 | `subprocess.spawn(spec)` / `shell.run(spec)` | ✅ 跑 whisper/yt-dlp |
| Web 后端路由 | UI 后端 | `webServer.register(route)` / `registerUpgrade` / `tapIndex` | ✅ 驾驶舱/引导页后端 |
| 定时器 | — | `timer.timeout/interval/throttle/debounce` | ✅ 主动任务基础节拍 |
| 设置 | 可自定义 | `settings.register(ns, schema)` / `get(ns)` / `update` | ✅ `cordis.patch.yml` 落地 |

**额外确认**（PRD 未列但有用）：`fs`（读写）、`sessions` / `sessionPersistence` / `sessionQuery`（会话持久化与检索）、`skills`（技能注册）、`agents` / `subagents`（多 Agent 编排，Phase 2 用）、`goals`（目标服务）。

## 二、需修正 / 自建 / 外接

| 能力 | PRD 假设 | 实测结论 | Phase 0 处置 |
|------|---------|---------|-------------|
| **调度器** | `ctx.scheduler`（cron） | ❌ **无此服务**；只有 `timer`（interval/timeout，无 cron 语义、无持久化 schedule） | 自建：`ctx.timer.interval()` + 持久化 schedule，或引入 `node-cron`（Phase 1 collector/distiller/proactive 用） |
| 向量数据库 / embedding | Chroma/LanceDB | ❌ 无内建向量与嵌入服务 | 外接（Phase 1+ 需要 embedding 时接入）；Phase 0 存储引擎已抽象接口 |
| 图数据库 | SQLite 属性图 | ❌ 无内建图引擎 | 自建 SQLite 属性图（点表+边表），已在 core DDL 落表 |
| 平台采集器 | 公众号/X/YouTube | ❌ 无采集器 | 外接 RSS/官方 API/浏览器自动化（复用社区插件） |
| 视频转录 | Whisper | ❌ 无 ASR | 外接 faster-whisper/whisper.cpp + yt-dlp |

## 三、修正记录（对 DEVELOPMENT_PLAN / PRD 的同步）

1. **调度器**：PRD §5.3「调度器（`ctx.scheduler`）」标记为「已替代」——用 `timer` + 自建 cron 语义。
2. **前置事件**：`agent/pre-step` 确认为 **waterfall**，Injector 用「替换 messages」实现注入，而非简单监听。
3. **存储域语义澄清**：`ctx.storageDomain` 是「领域设施挂载层」，SQLite/向量引擎是我方 mount 进去的实现，不是 DSH 内置。

> 本记录是 Phase 0 验收证据的一部分；后续若 DSH 升级导致接缝变化，回写本文件。
