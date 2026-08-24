# onboarding — 四问引导与画像

- **阶段**：Phase 1（Day 4–8，第一个闭环的入口）
- **优先级**：P0
- **复用策略**：自研（UI 交互参考 `dsh-memory-vault`）
- **依赖**：core、llm、preference
- **被依赖**：collector（读采集计划）、graph（读目标图谱种子）

**职责**
- 四问流程（身份/在做/想尝试/目标），每问可跳过、写「还没想好」，全部跳过有兜底画像
- LLM 生成：个人画像 + 目标图谱 + 信息采集计划 + 成长路线，写入 storageDomain
- 支持用户确认或一句话微调；画像/目标/偏好可随时编辑

**对外契约（DSH 工具）**：`onboard(answers)` → 生成并持久化 profile/goal_graph/collection_plan

**关键文件（待建）**
```
src/
├── intake.ts        # 四问流程
├── profile.ts       # 画像生成（LLM 编排）
├── goal-graph.ts    # 目标图谱 + 采集计划 + 成长路线生成
└── index.ts         # 工具注册
```

**复用来源**：自研；表单交互参考 `dsh-memory-vault`（npm）

**验收**：引导 < 5 分钟、完成率 > 90%；生成的目标图谱相关性 > 80%（人工抽检）。

> 边界：onboarding 只在 Day 0 引导一次，日常不参与循环；产出物供 collector/graph 长期消费。
