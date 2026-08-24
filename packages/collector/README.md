# collector — 主动采集引擎

- **阶段**：Phase 1（Day 4–8）
- **优先级**：P0
- **复用策略**：复用（`web.search/fetch` 原生 + 浏览器自动化插件 + RSS `feedparser`）+ 自研平台适配器
- **依赖**：core、onboarding（采集计划）、preference、transcriber
- **被依赖**：distiller（消费 L0）、proactive

**职责**
- 读采集计划（话题/平台/来源/频率）→ 定时从关注源拉取更新
- 话题监控：目标相关关键词匹配（`web.search`）；全网搜索为进阶开关（默认关）
- 手动收藏兜底（≤ 2 次点击）
- 内容清洗/转录 → 存 L0，标注「目标相关度」，内容哈希去重

**对外契约（DSH 工具）**：`collect` / `collect_link`；服务 `source-registry`

**关键文件（待建）**
```
src/
├── source.ts        # 关注源管理（公众号/X/YouTube/小红书/抖音）
├── topic-monitor.ts # 话题监控（web.search 关键词匹配）
├── full-search.ts   # 全网搜索（进阶开关）
├── relevance.ts     # 目标相关度标注
├── adapters/        # 各平台适配器（rss.ts / x.ts / youtube.ts / wechat.ts ...）
└── index.ts
```

**复用来源**：DSH 原生 `web.search/fetch`；[dsh-browser](https://github.com/wqty123/dsh-browser)、`dsh-playwright-browser`（抓取兜底）；`feedparser`/`rss-parser`；`yt-dlp`

**验收**：公众号/X/YouTube 采集成功率 > 90%；单条采集延迟 < 3 秒；内容与目标相关度 > 70%。

> 边界：只采集公开源、遵守 robots/平台条款；低相关内容照存但不主动推送；个人数据与采集数据分离。
