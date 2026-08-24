# 架构 v2 — 一个内核，四个面

> 产品形态：**记忆 + 动态数据库**。用户下载后，任意 Agent 都能像读 skill 一样接上，共享同一份记忆与知识图谱；人看网页云端，Agent 调 MCP/API。

## 内核（唯一事实源）

12 个后端包（`core/preference/onboarding/collector/transcriber/distiller/graph/synthesizer/injector/creator/proactive/feedback`）只依赖 `node:sqlite` + `zod`，**零 DSH 依赖**。`packages/kernel` 的 `createKernel(dbPath)` 把它们统一为一个对象 + 一个 SQLite 文件 + 一个 `content/` 原文目录。

```
packages/kernel  createKernel(dbPath) → { db, contentStore, onboarding, collector, distiller,
                                            graph, synthesizer, preference, injector, creator,
                                            proactive, feedback, getPlan, refresh }
```

## 四个面（都是薄适配器，读写同一份 DB）

| 面 | 包 | 角色 | 状态 |
|----|----|------|------|
| **API** | `packages/api` | JSON API（health/graph/digest/preferences/onboard/collect/collections/refresh/feedback） | ✅ |
| **Web** | `packages/ui` | 认知驾驶舱（图谱/采集/看板/记忆偏好，shadcn/ui + Tailwind v4） | ✅ |
| **MCP** | `packages/mcp` | 把内核服务包成 15 个 MCP 工具（含 RSS 来源管理，stdio JSON-RPC） | ✅ |
| **Skill** | `SKILL.md`（根） | 教任意 Agent 怎么用这套工具 | ✅ 本次 |

```
                        ┌─ Web 面  packages/ui（人看）
  内核（packages/kernel）─┼─ API 面  packages/api（程序/网页数据）
  （12 包 + SQLite）      ├─ MCP 面  packages/mcp（Agent 调工具）
                        └─ Skill 面 SKILL.md（Agent 学会用法）
```

## 「任何 Agent 接上」链路

1. Agent 读 `SKILL.md` → 学会「创作前先 `search_memory`、产出带 `source_ids`」。
2. Agent 的 MCP 客户端连 `packages/mcp/dist/main.js`（stdio）→ 拿到 13 个工具。
3. Agent 调工具 → 读写同一份 `~/.dsh-ai-os/memory.db` → 与 Web/API 看到的完全一致。

**共享能力与记忆**：所有 Agent 连的是同一份 DB，所以多 Agent 共享同一套记忆、图谱、偏好、资产。

## MCP 工具清单

`search_memory` · `get_graph` · `get_digest` · `add_rss_source` · `sync_sources` · `collect_link` · `list_collections` · `create_outline` / `create_script` / `create_plan` · `get_preferences` / `set_preference` · `feedback` · `onboard` · `refresh`

API 进程还承载单进程持久化调度：周期同步启用的 RSS 来源，并在用户偏好 `digest_time` 到点后生成当天摘要。任务运行状态写入 `job_runs`，避免应用重启后同日重复生成。

## 本地 vs 云端

内核是部署无关的；这是部署选择、不是改架构：

- **本地（默认）**：`npm run serve`（API 8787）+ `npm run dev:ui`（Web 5173）+ MCP 由客户端拉起。
- **云端（可选档）**：同一套代码部署到 Vercel/Railway/妙搭，DB 换云端存储，网页随处可看、Agents 远程接上。账号/授权（各平台 Key）走已有 `credentials` 能力。

## 运行

```bash
npm install --ignore-scripts --cache .npm-cache   # 沙箱；本机直接 npm install
npm run build                                      # 构建 15 个包（12 内核 + kernel + api + mcp）
npm run serve                                      # API（8787）
npm run serve:mcp                                  # MCP（stdio，由 MCP 客户端启动）
npm run dev:ui                                     # Web（5173，代理 /api → 8787）
```
