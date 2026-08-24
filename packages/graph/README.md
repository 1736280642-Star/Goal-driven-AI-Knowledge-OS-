# graph — 双图谱引擎（目标图谱 + 实体关系图谱）

- **阶段**：Phase 2（Day 9–12）
- **优先级**：P0
- **复用策略**：参考（`dsh-memory-toolkit`/`dsh-graph-memory`）+ 自研双图谱
- **依赖**：core、distiller（事实来源）、onboarding（目标图谱种子）
- **被依赖**：synthesizer、creator、injector、proactive、ui

**职责**
- 目标图谱：`Goal → SubGoal → Gap`（知识缺口）
- 实体图谱：7 类实体（人物/产品/机构/论文/概念/事件/工具）+ 6 类关系（related_to/competes_with/built_on/cites/founded_by/discussed_in）
- 跨源实体合并（保留高置信度属性、可回溯）；实体/关系置信度 > 0.7 才入库
- append-only 变更日志；MVP 仅「点查」，无路径推理

**对外契约（DSH 工具）**：`query_graph` / `upsert_entity` / `merge_entity`

**关键文件（待建）**
```
src/
├── goal.ts          # 目标图谱
├── entity.ts        # 实体图谱（点表 + 边表，SQLite 属性图）
├── merge.ts         # 跨源合并
└── index.ts
```

**复用来源**：参考 [dsh-memory-toolkit](https://github.com/123caiji/dsh-memory-toolkit)（图谱记忆实现）

**验收**：实体抽取 > 80%；关系推理 > 75%；跨源合并 > 85%。

> 边界：MVP 用 SQLite 属性图，不引 Neo4j；关系严格限定 6 类，不追求全关系；每个节点/边挂 source_ids。
