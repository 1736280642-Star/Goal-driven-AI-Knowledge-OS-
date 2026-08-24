# 复用 / 参考清单（references/）

> 实现任何插件前，先来这里找现成方案，找不到才自研。原则：**DSH 社区现成 → GitHub 开源 → 自研**。

## 1. DSH 社区插件

| 插件 | 用途 | 复用方式 | 链接 |
|------|------|---------|------|
| `dsh-layered-memory` | 对话蒸馏为事实/场景/画像三层记忆 + 每步召回注入 | 参考 | https://github.com/JunNanLYS/dsh-layered-memory |
| `dsh-memory-toolkit`（`dsh-graph-memory`） | 跨会话知识图谱记忆 + token 优化 | 参考 | https://github.com/123caiji/dsh-memory-toolkit |
| `StrataGate-AgentMemory` | 证据门控记忆 | 参考 | https://github.com/diqierjia/StrataGate-AgentMemory |
| `dsh-memory-vault` | 记忆管理 Web UI | 参考 | npm |
| `dsh-browser` / `dsh-playwright-browser` / `dsh-browser-automation` | 网页抓取 | 复用 | https://github.com/wqty123/dsh-browser |
| `dsh-mcp` / MCP 适配器 | 转录/搜索等 MCP 接入 | 复用 | npm / DSH 生态 |
| `awesome-dsh-plugin` | 插件目录（发现更多现成） | 检索 | https://github.com/Anil-matcha/awesome-dsh-plugin |

## 2. GitHub 开源项目（复现非 DSH 能力）

| 项目 | 用途 | 对应插件 |
|------|------|---------|
| `faster-whisper` / `whisper.cpp` | 本地语音转录 | transcriber |
| `yt-dlp` | 视频/音频下载 | transcriber / collector |
| `youtube-transcript-api` | YouTube 字幕拉取 | transcriber |
| `feedparser` / `rss-parser` | RSS 采集 | collector |
| `better-sqlite3` + `sqlite-vec` | 结构化 + 向量一体存储 | core |
| Chroma / LanceDB | 备选向量库 | core |
| `node-cron` | cron 调度 | proactive / distiller |
| `force-graph` / `vis-network` / `d3` | 图谱可视化 | ui |

## 3. DSH 原生接缝（零依赖，已在 DEVELOPMENT_PLAN §1.2 实测）

`tools` · `storageDomain`/`storage` · `systemPrompt` · `agent/pre-step` · `web.search/fetch` · `llm` · `credentials` · `timer` · `subprocess`/`shell` · `webServer` · `settings`

> **用法**：决定「复用/参考/自研」后，把对应插件的关键源码/README 摘要放到本目录子文件夹（如 `references/dsh-layered-memory/`），标注「取了哪部分、改了哪部分」，保证可回溯。
