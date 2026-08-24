---
name: ai-knowledge-os
description: 主动式知识幕僚——连接个人「记忆 + 动态知识图谱」库。当你需要查自己收藏过的内容、相关知识记忆、知识图谱关联、今日摘要/热点、采集收藏链接、生成带引用的大纲/脚本/SOP，或读写个人偏好时使用。创作/回答前先 search_memory 查记忆，引用 source_ids 保证可回溯。
---

# AI Knowledge OS（主动式知识幕僚）

一个「记忆 + 动态数据库」：把你在各渠道（X/YouTube/公众号/小红书/抖音/RSS/手动）采集的内容，蒸馏成**原子事实 + 知识图谱 + 可执行资产**，供任意 Agent 共享。

## 怎么接上

MCP 配置（Claude Code / Cursor / 任意 MCP 客户端）指向本项目的 MCP server：

```json
{
  "mcpServers": {
    "ai-knowledge-os": {
      "command": "node",
      "args": ["<repo>/packages/mcp/dist/main.js"],
      "env": { "DSH_AI_OS_DB": "~/.dsh-ai-os/memory.db" }
    }
  }
}
```

所有 Agent 连的是**同一份 SQLite + content 文件**，所以「共享记忆与能力」成立。

## 可用工具

| 工具 | 用途 | 何时用 |
|------|------|--------|
| `search_memory(query, k)` | 混合检索 Top-K 相关事实（带 source_ids） | **创作/回答前必查**；用户问「我之前收藏过/相关内容」 |
| `get_graph(node_id?)` | 查知识图谱（7 类实体 + 6 类关系；给 node_id 查邻居） | 用户问「A 和 B 什么关系 / 谁基于谁」 |
| `get_digest(query?)` | 今日摘要 + 目标热点 + 知识缺口 + SOP 提醒 | 用户问「今天有什么 / 我的知识缺口」 |
| `collect_link(url, content, title?, source?)` | 手动收藏一条链接 | 用户说「记一下这个链接 / 收藏这篇」 |
| `add_rss_source(url, name?)` | 添加 RSS/Atom 真实来源 | 用户希望系统持续关注一个公开 feed |
| `sync_sources()` | 立即同步来源并刷新知识链路 | 添加来源后，或用户说“现在同步” |
| `list_collections(today?)` | 列出采集详情（概要 + 链接） | 用户问「我采了什么 / 今天的收藏」 |
| `create_outline/script/plan(query)` | 生成带引用的推文大纲 / 视频脚本 / 实践计划 | 用户要「写大纲 / 写脚本 / 做计划」 |
| `get/set_preference` | 读写偏好（口吻/平台/深度/输出形式/推送节奏） | 用户改偏好 |
| `feedback(kind, target_type, target_id, note?)` | 赞/踩/编辑反哺记忆 | 用户纠正或反馈某条内容 |
| `onboard(...)` | 四问引导生成画像 + 目标图谱 + 采集计划 | 首次使用 |
| `refresh()` | 蒸馏 → 图谱 → 合成全链路刷新 | 新采集后 |

## 工作流

1. **先查记忆**：接到创作/回答/决策请求，先 `search_memory(query)` 拿相关事实。
2. **带引用**：产出里引用 `source_ids`，保证可回溯、不编造。
3. **补采集**：用户给内容就 `collect_link`；持续来源用 `add_rss_source` + `sync_sources`，新内容自动刷新进图谱。
4. **对齐偏好**：产出前 `get_preferences` 看口吻/平台/输出形式。

## 原则

- **证据门控**：事实都挂 source + 置信度；拿到的记忆已通过门控，可直接引用。
- **本地优先**：数据默认在 `~/.dsh-ai-os/`，不外发。
- **相关性优先于数量**：`get_digest` 的热点已按目标相关性过滤、封顶。
