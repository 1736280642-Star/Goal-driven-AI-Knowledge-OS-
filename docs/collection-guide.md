# 采集指南：抓取不同渠道「当日收藏 / 转发」的文章 / 视频

> 对应 Phase 1 `collector`。本文讲「系统怎么把你在各渠道当天收藏/转发的文章、视频收进来」，以及哪些已可跑、哪些需接外部运行时。

---

## 0. 一句话结论

采集统一走 **`SourceAdapter` → `CollectorPipeline` → L0（带 `collected_at` 时间戳）**。每个渠道只需实现一个「把当日收藏/转发拉成 `CollectedItem` 列表」的适配器，去重、目标相关度、落库、当日过滤都由现有流水线完成。

## 1. 已实现的采集能力（代码就在本仓库）

| 能力 | 代码 | 状态 |
|------|------|------|
| 手动收藏（一键存链接） | `collector/src/pipeline.ts` 的 `collectLink` | ✅ 可跑 |
| RSS/Atom 关注源 | `collector/src/rss.ts` 的 `RssSourceAdapter` + `parseRss` | ✅ 可跑 |
| 定时主动采集 | `collector/src/pipeline.ts` 的 `startPolling` | ✅ 可跑（接 node-cron 实现「每小时/每日」） |
| 去重 + 目标相关度 | `collector/src/pipeline.ts` ingest（sha256 + 关键词相关度） | ✅ 可跑 |
| 当日过滤查询 | `api/src/server.ts` 的 `GET /api/collections?today=1` | ✅ 已通（见下） |

`CollectedItem` 契约（`collector/src/types.ts`）：
```ts
{ url: string; title?: string; raw_content: string; source: string; published_at?: string }
```

## 2. 各渠道「收藏/转发」怎么收进来

> 核心事实：**收藏/转发是你「主动给系统一个链接或授权」的动作**，系统据此拉原文 + 转录 + 入库。不同渠道的区别只在于「怎么拿到这些链接」。

| 渠道 | 收藏/转发动作 | 抓取方案 | 状态 |
|------|--------------|---------|------|
| **微信公众号** | 收藏 / 在看 / 转发 | ① 转发到 DSH 微信 Bot → webhook → `POST /api/collect`（手动收藏兜底，**已实现**）；② 浏览器自动化读「收藏」列表（复用 `dsh-browser`，外部运行时） | ①✅ ②待接 |
| **X（Twitter）** | 书签 / 喜欢 | ① 转发链接到微信（同通用通道）；② 浏览器自动化脚本抓 `x.com/i/bookmarks`（**已实现，见 §5**） | ①✅ ②✅ |
| **YouTube** | 稍后观看 / 喜欢 | YouTube Data API v3 `playlistItems` → 适配器 + `transcriber`（faster-whisper）转文字 | 待接（需 OAuth） |
| **小红书 / 抖音** | 收藏 / 点赞 | 无公开 API：浏览器自动化（`dsh-browser`/Playwright）读收藏列表，或转发给 Bot | 待接 |
| **RSS 关注源** | （订阅即自动） | `RssSourceAdapter` 轮询 feed 新条目 | ✅ 已实现 |

> 结论：**「手动收藏兜底」这条通道（转发链接给 Bot / 一键收藏 → `collectLink`）已经在跑**，任何渠道都能用；**平台原生「收藏列表」拉取**需要对应平台的 API Key 或浏览器自动化，属外部运行时接入（见 §4）。

## 3. 「当日」怎么过滤

- 采集时每条 L0 都落 `collected_at=nowIso()`，它只表示“进入本系统的时间”；渠道原始发布时间单独存 `published_at`。
- `GET /api/collections?today=1` 只返回 `collected_at >= 今天 00:00` 的条目（`api/src/server.ts` 的 `isToday`）。

因此今天收藏一篇旧文章仍会出现在“今日采集”中，不会被原文发布时间误过滤。

## 4. 新增一个渠道的步骤（代码路径）

1. 在 `collector/src/` 新建适配器，实现 `SourceAdapter`：
   ```ts
   // 例：X 书签适配器
   export class XBookmarkAdapter implements SourceAdapter {
     readonly name = 'x'
     async fetch(): Promise<CollectedItem[]> {
       // 调 X API v2 bookmarks → 映射成 CollectedItem[]
       return items
     }
   }
   ```
2. 用 `CollectorPipeline.collectFromAdapter(adapter, plan)` 一次性拉取，或 `startPolling(adapter, plan, intervalMs)` 定时拉。
3. 视频类渠道：拉到 `url` 后交给 `transcriber.transcribe(url)` 补文字稿（faster-whisper / yt-dlp，外部运行时）。
4. 触发「蒸馏→图谱→合成」刷新：`POST /api/refresh`。

流水线会自动：**sha256 去重**（同链接不重复入库）、**目标相关度标注**、**存 L0**（带时间戳）。

## 5. 完整链路

```
渠道收藏/转发 ──适配器/手动──► CollectorPipeline（去重+相关度）──► L0（collected_at）
        │                                                              │
        └──（视频）transcriber 转文字 ────────────────────────────────┘
                                                                       ▼
                                    POST /api/refresh → 蒸馏 → 图谱 → 合成 → 主动服务
                                                                       ▼
                                    驾驶舱：/api/graph · /api/digest · /api/collections?today=1
```

## 6. 沙箱内已可跑 vs 需真实环境

- ✅ **已可跑**：手动收藏 `POST /api/collect`、RSS 适配器、当日过滤、去重/相关度、蒸馏/图谱/合成、JSON API、UI 展示、X 书签同步脚本（本地）。
- ⏳ **需真实环境**：X/YouTube 的 API Key（OAuth）、公众号/小红书/抖音的浏览器自动化、faster-whisper 转录、node-cron 定时调度。

## 7. X 收藏夹同步脚本（`scripts/sync-x-bookmarks.cjs`）

> 方案 B（浏览器自动化）已实现：动态抓 `x.com/i/bookmarks`，发现新帖子/长文就抓取「未收录」的入库。

**用法（本地运行）**：

```bash
npm i -D playwright && npx playwright install chromium   # 一次性安装
npm run sync:x                                           # 首次会打开浏览器让你登录 X（会话缓存，之后免登）
```

**行为**：

1. 打开已登录的 `x.com/i/bookmarks`（浏览器用户数据缓存在 `~/.dsh-ai-os/x-profile`）。
2. 滚动加载 → 展开「显示更多」→ 提取每条书签的：帖子链接 + 正文 + 外链 + 作者 + 时间。
3. **按 tweet 链接去重**（`L0Repo.findByUrl`）：已收录的跳过，只存新帖子/长文。
4. 遇到「已收录」的帖子即视为同步边界，提前停止（书签按时间倒序）。
5. 走 `CollectorPipeline.collectLink`（相关度 + 存 L0，`source='x'`）。

**环境变量**：`DSH_AI_OS_DB`（默认 `~/.dsh-ai-os/memory.db`）、`X_PROFILE_DIR`、`X_MAX_SCROLLS`、`X_HEADLESS=1`。

**限制**：X 原生「Articles」长文与「点开外链拉全文」暂未做（需后续精化）；抓取到的外链记录在 `raw_content` 里，展示层只渲染「概要 + 链接」（见你上一步的决策）。

> 要「自动定时同步」，用 `node-cron` / 系统计划任务定时跑 `npm run sync:x` 即可，脚本本身幂等（靠 URL 去重）。
