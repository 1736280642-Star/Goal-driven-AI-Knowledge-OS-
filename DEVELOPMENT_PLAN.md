# AI 知识操作系统 — 开发顺序与边界说明

> **文档版本**：1.0 | **最后更新**：2026-08-20 | **对齐**：PRD v1.2、AGENTS.md v2.1
> **读者**：实现者、评审者、后续 Agent。
> **性质**：本文是「PRD 的工程落地契约」。它不重复产品定义，只回答三件事——**边界在哪（什么归 DSH / 复用 / 自研）、按什么顺序做、每个插件归谁负责什么**。

---

## 0. 一句话结论（TL;DR）

1. **DSH 的 6 个能力接缝中 5 个真实存在且可直接用**（工具注册、存储域、系统提示注入、前置事件、Web 检索/抓取）；唯一与 PRD 假设不符的是**「调度器」——DSH 没有 `ctx.scheduler` cron 服务，只有 `ctx.timer` 定时器，调度语义需自建**。
2. **复用策略三分**：① DSH 社区现成插件直接复用（浏览器自动化、分层记忆/图谱记忆参考、MCP 适配器）；② GitHub 开源项目复现（转录、视频下载、RSS、向量库）；③ 找不到现成的核心编排逻辑自研（四问引导、资产合成、主动服务、反馈闭环）。
3. **开发顺序是「地基 → 采集 → 整理 → 服务 → UI」五段式**，每段产出**一个可独立演示的最小闭环**，任一阶段可先发。
4. **前端 UI/UX 整体后置**（最后一段），前四段全部用 CLI/工具/日志驱动即可验证，不阻塞主线。
5. **边界红线**：本地优先、证据门控、相关性优先于数量、每插件单一职责、数据可导出可删除。

---

## 1. 边界总览（先划清，再动手）

边界有四层，任何实现前先对照本节。

### 1.1 系统边界：MVP 做什么 / 不做什么

| | 范围 |
|---|---|
| **做（MVP v1.2）** | 四问引导 → 画像 + 目标图谱 + 采集计划；主动采集（关注源 + 话题监控，全网搜索为进阶开关）；视频转录；L0→L3 蒸馏（证据门控）；双图谱（目标 + 实体）；资产合成（方法论/SOP/工作流）；主动服务（每日摘要/热点/素材+大纲/知识缺口）；偏好记忆；创作辅助；记忆检索注入；反馈闭环（P1）；认知驾驶舱（P1） |
| **不做（本期）** | 多 Agent 协作（P2）、团队/多人共享（P2）、移动端 App（P2，用 Share Sheet/转发 Bot 覆盖）、图路径推理（P2，MVP 仅「点查」） |
| **硬约束** | 个人数据本地存储 `~/.dsh-ai-os/`；主动采集只拉公开源；主动推送宁可少推不可打扰（打扰率 < 20%）；蒸馏事实必须挂 source + 置信度 |

### 1.2 DSH 能力边界：DSH 提供 / 自建 / 外接

> **本表已按当前运行中的 DSH 实例逐一实测**（非猜测）。这是 Phase 0 的核心产出，把 PRD §5.3 的「待验证」全部落定。

**① DSH 原生提供（直接用，不重复造）**

| 接缝 | PRD 假设 | 实测签名 | 本项目用途 |
|------|---------|---------|-----------|
| 工具注册 | `ctx.tools` | `tools.register(definition)` / `get()` / `execute()` / `schemas()` | 注册 `collect`、`search_memory`、`query_graph`、`synthesize`、`proactive_digest` 等工具 |
| 存储域 | `ctx.storageDomain` | `storageDomain.open(spec)` / `get(name)` / `closeAll()`；另有 `storage.mount(form, facility)` | 记忆/图谱/画像/偏好的持久化命名空间与领域设施 |
| 系统提示注入 | `ctx.systemPrompt.section()` | `systemPrompt.section(section)` / `context(ctx)` / `variable(name, provider)` / `tools(provider)` | 每轮注入画像、偏好、相关记忆、目标上下文 |
| 前置事件 | `ctx.on('agent/pre-step')` | `agent/pre-step` 是 **waterfall** 事件：`(payload{messages,...}, next) => PreStepDecision`，可**替换进入该步的 messages** | Injector 每轮对话前注入 Top-5 记忆 + 图谱邻居（比 PRD 设想的 emit 更强，可直接改写输入） |
| Web 检索/抓取 | （PRD 未点名） | `web.search(request)` / `web.fetch(request)` / `registerSearchProvider` / `registerFetchProvider` | Collector 的全网搜索、话题监控、正文抓取直接用 |
| LLM 调用 | （隐含） | `llm.stream(options)` / `registerAdapter` | 蒸馏、图谱抽取、资产合成、画像生成 |
| 凭据隔离 | API Key 隔离 | `credentials.set/resolve/unset` | 各平台 Key 独立存储 |
| 进程执行 | 跑本地工具 | `subprocess.spawn` / `shell.run` | 跑 whisper / yt-dlp / ffmpeg |
| Web 后端路由 | UI 后端 | `webServer.register(route)` / `tapIndex` | 驾驶舱、引导页的后端接口 |
| 定时器 | （PRD 写错成 scheduler） | `timer.timeout/interval/throttle/debounce` | 主动采集/蒸馏/服务的基础节拍 |
| 设置 | 可自定义 | `settings.register(ns, schema)` | `cordis.patch.yml` 可调参数的落地 |

**② DSH 不提供，需自建或外接（这是真正的「自研工作量」所在）**

| 能力 | 结论 | 方案 |
|------|------|------|
| **cron 调度器** | ❌ 无 `ctx.scheduler` | 自建：`ctx.timer.interval()` + 持久化 schedule（下次启动恢复），或引入 `node-cron` 做 cron 语义 |
| **向量数据库 / embedding** | ❌ 无内建向量与嵌入服务 | 外接：`sqlite-vec`（轻量，首选）或 Chroma/LanceDB + 本地/云端 embedding 模型 |
| **图数据库** | ❌ 无内建图引擎 | 自建：SQLite 属性图（点表 + 边表 + append-only 日志），MVP 不引 Neo4j |
| **平台采集器** | ❌ 无公众号/X/YouTube 采集 | 外接：RSS（feedparser）+ 官方 API + 浏览器自动化（复用 DSH 社区插件）+ yt-dlp |
| **视频转录** | ❌ 无 ASR | 外接：faster-whisper / whisper.cpp（本地档）+ 云端 ASR（可选档） |
| **图谱可视化** | ❌ 无图渲染 | 前端库：force-graph / vis-network / d3（最后阶段） |

> **关键结论**：DSH 是「编排 + 存储 + 注入 + 检索/抓取 + LLM」的成熟底座，真正要自研的是**产品编排逻辑（四问→画像/目标图谱→采集计划→蒸馏→合成→主动服务→反馈）与图/向量/调度三个外接点**。这大大缩小了自研面。

### 1.3 复用边界：复用 / 参考 / 自研 三分法

> 用户原则：**能用社区现成的就用现成的，能参考/复用 GitHub 的就复用，找不到才自研。** 每个插件必须先在「复用清单」里找，找不到才写新代码。

| 模块 | 策略 | 复用/参考来源 | 自研部分 |
|------|------|--------------|---------|
| **onboarding** | 自研为主 | UI 交互参考 `dsh-memory-vault` | 四问流程、画像/目标图谱/采集计划生成（LLM 编排，无现成） |
| **collector** | 复用 + 自研 | `dsh-browser-automation`/`dsh-browser`/`dsh-playwright-browser`（抓取）；`web.search/fetch`（DSH 原生）；RSS `feedparser`；`yt-dlp` | 平台适配器（公众号/X/YouTube）、话题监控、目标相关度标注、去重 |
| **transcriber** | 复用 | `faster-whisper`/`whisper.cpp`；`yt-dlp` 下载音频；`youtube-transcript-api` | 仅做 DSH 工具封装与队列编排 |
| **distiller** | 参考 | `dsh-layered-memory`（L0→L3 蒸馏）；`StrataGate-AgentMemory`（证据门控参考） | **证据门控（source + 置信度阈值）**是 PRD 独有要求，需在其上加门控 |
| **graph** | 参考 | `dsh-memory-toolkit`（`dsh-graph-memory` 图谱记忆） | 双图谱（目标图谱 + 实体图谱）、跨源合并、6 类关系限定 |
| **synthesizer** | 自研 | 无现成「目标驱动的资产合成」 | 方法论/SOP/工作流合成（纯 LLM 编排） |
| **proactive** | 自研 | 调度用 `timer`/`node-cron`；检索复用 injector | 主动服务编排（摘要/热点/素材+大纲/缺口） |
| **preference** | 参考 | `dsh-layered-memory` 的 persona 层 | 显式可编辑偏好 schema + 每服务前调用 |
| **creator** | 自研 | 检索注入复用 injector | 大纲/脚本/实践计划生成（带引用、贴口吻） |
| **injector** | 复用注入接缝 | `ctx.systemPrompt.section()` + `agent/pre-step`（DSH 原生）；混合检索参考 `dsh-layered-memory` | 向量+BM25 混合检索、Top-K + 图谱邻居 |
| **feedback** | 自研 | 无现成 | 赞/踩/编辑 → 反哺采集/蒸馏/检索/画像 |
| **ui（dashboard）** | 参考 | `dsh-memory-vault`（记忆管理 UI 参考） | 双图谱可视化、主动服务看板、记忆/偏好管理 |

### 1.4 数据边界：本地优先，个人数据与采集数据分离

| 数据 | 存储位置 | 外发？ |
|------|---------|--------|
| 个人画像 / 目标图谱 / 偏好 / 蒸馏记忆 | `~/.dsh-ai-os/`（SQLite + 本地向量） | ❌ 默认不外发 |
| 采集到的公开内容（L0 原文） | `~/.dsh-ai-os/` | 采集源本身就是公开的，仅本地落盘 |
| 蒸馏/合成所需的 LLM 调用 | 本地小模型 或 用户自备 Key | 云端档才外发，本地档零外发 |
| 转录音频 | 本地 Whisper 或 云端 ASR | 云端档才外发 |
| 用户数据用于训练 | — | ❌ 永不 |

### 1.5 插件边界：每插件单一职责 + 明确契约

每个插件是独立 DSH 插件（可被其他 DSH 用户单独安装），只通过**「工具（Tools）+ 服务（Services）+ 存储域（StorageDomain）」**与外界通信，不跨插件直接改对方的表。

| 插件 | 对外暴露（契约） | 依赖（消费） |
|------|----------------|-------------|
| `core` | 共享类型/schema、存储引擎封装（SQLite+向量）、配置、日志、去重、证据门控原语 | —（地基） |
| `onboarding` | 工具 `onboard`；写入 profile/goal_graph/collection_plan 到 storageDomain | core、llm |
| `collector` | 工具 `collect`、`collect_link`；服务 `source-registry`；写 L0 | core、onboarding（采集计划）、transcriber、web/browser |
| `transcriber` | 工具/服务 `transcribe(videoUrl)` → 带时间戳文字稿 | core、subprocess（whisper/yt-dlp） |
| `distiller` | 服务 `distill(L0)→L1/L2/L3`；证据门控 | core、llm、graph |
| `graph` | 工具 `query_graph`、`upsert_entity`、`merge_entity`；双图谱 CRUD | core、distiller（事实来源） |
| `synthesizer` | 工具 `synthesize`；写 Asset | core、llm、graph、distiller |
| `proactive` | 工具 `proactive_digest`；调度器 | core、collector、distiller、graph、synthesizer、preference、injector |
| `preference` | 服务 `get_preferences/set_preferences` | core |
| `creator` | 工具 `create_outline/create_script/create_plan` | core、llm、graph、preference、injector |
| `injector` | 注册 `systemPrompt.section` + 监听 `agent/pre-step`；检索服务 | core、graph、preference |
| `feedback` | 工具 `feedback(like/dislike/edit)`；事件反哺 | core、distiller、preference、injector |
| `ui` | Slot 挂载（引导页/驾驶舱/服务看板）；`webServer` 路由 | 所有插件（读侧） |

> **边界守则**：插件 A 不得 import 插件 B 的源码，只能调用 B 暴露的 DSH 工具/服务/存储域。跨插件的数据只走 `core` 定义的 schema。

---

## 2. 开发顺序（依赖驱动，五段式）

> 原则：**先打通一条「采集 → 蒸馏 → 图谱 → 合成 → 服务」的纵向切片**，再横向加宽。每段产出**一个可独立演示的最小闭环**，全部可用 CLI/工具调用验证，UI 不阻塞主线。

### 依赖关系图（决定顺序）

```
core ──► preference ──► onboarding ──► collector ──► distiller ──► graph ──► synthesizer ──► proactive
                                    │                ▲                              ▲
                                    └─► transcriber ─┘                              │
                                                                                    │
                          injector ◄──────────────────────────────────────────────┘（横向，贯穿）
                          creator  ◄── graph + injector + preference
                          feedback ◄──（P1，最后闭环）
                          ui       ◄──（P1，最后做，读所有插件）
```

---

### Phase 0 — 地基 + 接缝验证（Day 1–3）

**目标**：把「能否用 DSH 做出来」从假设变成事实；搭好骨架。

| 步骤 | 内容 | 产出 | 复用 |
|------|------|------|------|
| 0.1 接缝验证 | 逐项验证 §1.2 的 DSH 接缝（**本次已预验证 5/6 通过，1 处修正为自建调度**），写进 `docs/` | 接缝验证记录 | — |
| 0.2 环境锁定 | 锁定 DSH ≥ 0.1.0-rc.7、Node ≥ 22.16；pnpm workspace | `pnpm-workspace.yaml`、根 `package.json`、`tsconfig.base.json` | — |
| 0.3 `core` 包 | schema（Goal/SubGoal/Gap/Node/Edge/Preference/Asset/L0-L3）、存储引擎封装（SQLite `better-sqlite3` + `sqlite-vec`）、配置、日志、去重、证据门控原语 | `packages/core` | `better-sqlite3`、`sqlite-vec` |
| 0.4 `preference` 包 | 显式偏好 schema + `get/set/reset` 服务；每个后续服务前调用 | `packages/preference` | 参考 `dsh-layered-memory` persona |

**验收**：接缝清单全部「已用/已替代」；`core` 能建库建表写入读出；`preference` 可读写。

---

### Phase 1 — 引导 + 采集（Day 4–8）★ 第一个可演示闭环

**目标**：用户四问 → 系统主动采集 → 内容进库。演示「设定一次即自动运转」的第一步。

| 顺序 | 模块 | 内容 | 复用 |
|------|------|------|------|
| 1.1 | `onboarding` | 四问流程（可跳过）→ LLM 生成画像 + 目标图谱 + 采集计划 + 成长路线，写 storageDomain | 自研（UI 交互参考 `dsh-memory-vault`） |
| 1.2 | `transcriber` | 视频→音频→faster-whisper 转录→带时间戳文字稿 | 复用 `faster-whisper`/`yt-dlp`/`youtube-transcript-api` |
| 1.3 | `collector` | 读采集计划 → 关注源(RSS/X/YouTube) + 话题监控（`web.search`）+ 手动收藏兜底 → 清洗/转录 → 存 L0 + 目标相关度标签 + 去重 | 复用 `web.search/fetch`、`feedparser`、浏览器自动化插件、`transcriber` |

**验收**：引导 < 5 分钟、完成率 > 90%；公众号/X/YouTube 采集成功率 > 90%；内容带目标相关度入库。

---

### Phase 2 — 整理 + 合成（Day 9–12）★ 第二个闭环

**目标**：把 L0 变成「结构化知识 + 可执行资产」。

| 顺序 | 模块 | 内容 | 复用 |
|------|------|------|------|
| 2.1 | `distiller` | 凌晨 2 点定时：L0→L1 原子事实（**每条挂 source + 置信度，< 0.7 不入库**）→ L2 场景整合 → L3 画像（周更） | 参考 `dsh-layered-memory` + `StrataGate` 门控思想 |
| 2.2 | `graph` | 目标图谱（目标→子目标→缺口）+ 实体图谱（7 类实体 + 6 类关系）、跨源合并、append-only 日志 | 参考 `dsh-memory-toolkit` |
| 2.3 | `synthesizer` | 检测同主题多来源 → 提炼共性 → 合成方法论/SOP/工作流（每步挂 source、版本化） | 自研 |

**验收**：蒸馏观点准确率 > 80%、可回溯率 ≥ 95%；关系推理 > 75%；SOP 可执行率 > 70%。

---

### Phase 3 — 检索 + 服务（Day 13–15）★ 端到端闭环

**目标**：系统「记住并主动服务」，打通北极星指标链路。

| 顺序 | 模块 | 内容 | 复用 |
|------|------|------|------|
| 3.1 | `injector` | 混合检索（向量 0.6 + BM25 0.4）Top-5 + 图谱邻居 + 画像 + 偏好，经 `systemPrompt.section` + `agent/pre-step` 注入 | 复用 DSH 注入接缝 |
| 3.2 | `creator` | 基于检索+图谱+偏好，产出推文大纲/脚本骨架/实践计划（带引用、贴口吻） | 复用 injector |
| 3.3 | `proactive` | 早 8 点：读偏好 → 检索 → 生成「今日摘要/热点/素材+大纲/SOP 提醒/知识缺口」→ 推送 | 编排 1.1–3.2 全部 |

**验收**：Recall@5 > 80%；推送 Precision@5 > 80%、采纳率 > 60%、打扰率 < 20%；端到端任务完成率 > 85%。

---

### Phase 4 — 闭环 + 发布（Day 16–18）

| 顺序 | 模块 | 内容 | 复用 |
|------|------|------|------|
| 4.1 | `feedback` | 赞/踩/编辑 → 反哺采集源、蒸馏规则、检索权重、画像、偏好（仅本用户） | 自研 |
| 4.2 | 评测集 | `eval/` 基础 20 条 + 跨平台 15 条 + 资产 10 条 + 真实场景 15 条 | — |
| 4.3 | 发布 | README（一句话 + 30s Demo + 三场景截图）、npm 发布、文档 | — |

**验收**：发布 2 周 50 星标；7 日留存 > 40%。

---

### Phase 5 — 认知驾驶舱 UI（最后，P1，发布后 2 周）

> **前端 UI/UX 与视觉设计整体后置**，此处只列范围，不展开细节；前四段功能已可完整交付价值，UI 是「锦上添花的可视化入口」。

| 模块 | 范围（粗） | 复用 |
|------|-----------|------|
| `ui` | 四问引导页、认知驾驶舱（双图谱可视化）、记忆/偏好管理、主动服务看板；Slot 挂载 + `webServer` 路由 | 参考 `dsh-memory-vault`；图渲染 `force-graph`/`vis-network` |

**验收**：图谱 100 节点 < 2 秒加载；CRUD < 500ms。

> **为什么 UI 最后**：① 前四段的价值由「主动采集→蒸馏→合成→服务」产生，不依赖页面；② 图谱可视化依赖 graph 稳定，记忆/偏好管理依赖 schema 冻结；③ 符合「傻瓜式默认 = 结果，驾驶舱 = 进阶」的产品分层。

---

## 3. 目录结构（本次已创建骨架）

```
KariMind/
├── AGENTS.md                 # 产品与开发规范（已有）
├── PRD.md                    # 产品需求（已有）
├── DEVELOPMENT_PLAN.md       # 本文：开发顺序 + 边界
├── README.md                 # 项目入口（一句话 + 快速导航）
├── .gitignore                # 忽略 node_modules/dist/本地数据
├── .agents/
│   └── notes/                # 决策记录（按 AGENTS.md 规范）
├── references/               # 复用/参考的第三方清单与源码指针
├── eval/                     # 评测集（基础/跨平台/资产/场景）
├── packages/
│   ├── core/                 # 共享 schema/存储引擎/配置/证据门控原语
│   ├── preference/           # 偏好记忆
│   ├── onboarding/           # 四问引导与画像
│   ├── collector/            # 主动采集引擎
│   ├── transcriber/          # 视频转录
│   ├── distiller/            # 知识蒸馏（证据门控）
│   ├── graph/                # 双图谱（目标 + 实体）
│   ├── synthesizer/          # 资产合成器
│   ├── injector/             # 记忆检索与注入
│   ├── creator/              # 创作辅助
│   ├── proactive/            # 主动服务引擎
│   ├── feedback/             # 反馈闭环（P1）
│   └── ui/                   # 认知驾驶舱（P1，最后做）
```

> 注：AGENTS.md 旧「代码组织」把 storage/distiller/graph 合并为 `memory/`；本结构按 PRD「每功能模块一个独立插件」的原则拆开，`storage` 下沉为 `core` 的共享引擎封装，`distiller`、`graph` 各自独立。

---

## 4. 复用清单（含链接，实现前先查这里）

### 4.1 DSH 社区插件（直接复用 / 参考）

| 插件 | 用途 | 复用方式 | 来源 |
|------|------|---------|------|
| `dsh-layered-memory` | 对话自动蒸馏为事实/场景/画像三层记忆，每步召回注入 | **参考**（蒸馏 + 注入骨架，需加证据门控与目标图谱） | [GitHub](https://github.com/JunNanLYS/dsh-layered-memory) |
| `dsh-memory-toolkit`（`dsh-graph-memory`） | 跨会话知识图谱记忆 + token 优化 | **参考**（图谱记忆实现，需改造成「双图谱 + 6 类关系」） | [GitHub](https://github.com/123caiji/dsh-memory-toolkit) |
| `StrataGate-AgentMemory` | 证据门控记忆 | **参考**（门控思路，本项目门控是 PRD 独有要求） | [GitHub](https://github.com/diqierjia/StrataGate-AgentMemory) |
| `dsh-memory-vault` | 记忆管理 Web UI | **参考**（引导页/管理页交互，最后阶段） | npm |
| `dsh-browser-automation` / `dsh-browser` / `dsh-playwright-browser` | 网页内容自动抓取 | **复用**（Collector 的公众号/网页抓取兜底） | [dsh-browser](https://github.com/wqty123/dsh-browser)、[dsh-playwright-browser](https://socket.dev/npm/package/dsh-playwright-browser) |
| `dsh-mcp` / MCP 适配器 | 视频转录、搜索等 MCP 工具接入 | **复用**（接入 YouTube 等 MCP server） | npm / DSH 生态 |

### 4.2 GitHub / 开源项目（复现非 DSH 能力）

| 项目 | 用途 | 对应插件 |
|------|------|---------|
| `faster-whisper` / `whisper.cpp` | 本地语音转录（本地档） | transcriber |
| `yt-dlp` | 视频/音频下载（YouTube/抖音等） | transcriber、collector |
| `youtube-transcript-api` | YouTube 字幕直接拉取（零成本首选） | transcriber |
| `feedparser` / `rss-parser` | RSS 关注源采集 | collector |
| `better-sqlite3` + `sqlite-vec` | 结构化 + 向量一体存储（轻量首选） | core |
| Chroma / LanceDB | 备选向量库（若 sqlite-vec 不够） | core |
| `node-cron` | cron 语义调度（替代缺失的 scheduler） | proactive/distiller |
| `force-graph` / `vis-network` / `d3` | 图谱可视化（最后阶段） | ui |

### 4.3 DSH 原生接缝（已在 §1.2 实测，零依赖复用）

`tools` · `storageDomain`/`storage` · `systemPrompt` · `agent/pre-step` · `web.search/fetch` · `llm` · `credentials` · `timer` · `subprocess`/`shell` · `webServer` · `settings`。

---

## 5. 关键决策记录

| 决策 | 理由 | 依据 |
|------|------|------|
| **调度器自建**（DSH 无 `ctx.scheduler`，用 `timer` + 持久化 schedule 或 `node-cron`） | 实测 DSH 无 cron 服务，只有 interval/timeout | 本次接缝实测 |
| **`agent/pre-step` 是 waterfall，可改写输入 messages** | 注入比 PRD 设想的「监听」更强，直接改写每步输入 | 本次接缝实测 |
| **向量存储首选 `sqlite-vec`（SQLite 内嵌向量）** | 与结构化数据同库，单文件、零运维，契合「本地优先」；Chroma/LanceDB 作备选 | 成本/隐私分层 |
| **图存储用 SQLite 属性图，不引 Neo4j** | MVP 仅点查、无路径推理，单机零依赖；Neo4j 放 2.0 | PRD §5.4 |
| **蒸馏/图谱/合成/服务四大模块各自独立插件，storage 下沉 core** | 每功能模块独立插件可单独分发（Bundle 定位）；storage 是共享地基 | PRD §5.3 |
| **UI 整体后置到最后阶段** | 前四段价值不依赖页面；图谱可视化依赖 graph 稳定；符合傻瓜式分层 | 用户指令 + PRD |
| **复用三分法（社区 → GitHub → 自研）** | 最大化复用，最小化自研面 | 用户指令 |

---

## 6. 风险与边界守则（实现时对照）

| 守则 | 说明 |
|------|------|
| **本地优先** | 个人数据默认 `~/.dsh-ai-os/`，不外发；云端档是显式可选 |
| **证据门控** | 蒸馏/图谱/资产的每一条事实、实体、关系、步骤必须挂 source + 置信度；< 0.7 不入库，标记「待核实」 |
| **相关性优先于数量** | 主动推送宁少勿扰；每条推送标注「为什么与你有关」；打扰率 < 20% |
| **插件不越界** | 不跨插件改对方的表；只走 DSH 工具/服务/存储域契约 |
| **可回溯可删除** | 图谱 append-only 日志；用户可导出/删除全部数据 |
| **每段可独立演示** | 任一 Phase 完成即产出可演示闭环，不依赖后续阶段 |

---

## 7. 下一步（实现者从这里开始）

1. **Phase 0.2–0.4**：`pnpm init` workspace → 建 `core`（schema + SQLite/sqlite-vec 封装）→ 建 `preference`。
2. 每个插件开发前，先读对应 `packages/<name>/README.md`（已写明阶段/复用来源/契约/验收）。
3. 重要决策写入 `.agents/notes/YYYY-MM-DD-topic.md`。
4. 涉及 Collector 修改，需在真实平台页面/视频上测试；涉及主动采集验证相关性过滤与合规。
