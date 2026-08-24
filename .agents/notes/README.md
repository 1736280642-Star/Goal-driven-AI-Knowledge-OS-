# 决策记录（.agents/notes/）

按 AGENTS.md 规范，重要决策写入 `YYYY-MM-DD-topic.md`。

已沉淀的决策摘要见 `DEVELOPMENT_PLAN.md §5 关键决策记录`，包括：

- 调度器自建（DSH 无 `ctx.scheduler`，实测只有 `ctx.timer`）
- `agent/pre-step` 是 waterfall，可改写每步输入 messages
- 向量存储首选 `sqlite-vec`（Chroma/LanceDB 备选）
- 图存储用 SQLite 属性图，不引 Neo4j
- 蒸馏/图谱/合成/服务各为独立插件，storage 下沉 core
- UI 整体后置到最后阶段
- 复用三分法（社区 → GitHub → 自研）
