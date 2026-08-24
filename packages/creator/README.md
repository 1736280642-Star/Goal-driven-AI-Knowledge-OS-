# creator — 创作辅助

- **阶段**：Phase 3（Day 13–15）
- **优先级**：P0
- **复用策略**：自研（复用 injector 的检索、preference 的口吻）
- **依赖**：core、llm、graph、preference、injector
- **被依赖**：proactive

**职责**
- 基于检索 + 图谱 + 画像 + 偏好，产出：推文大纲 / 脚本骨架 / 实践计划（带引用、贴用户口吻）
- 每个论点挂 source；应用口吻偏好；产出计入北极星埋点（`creation.user.accepted`）

**对外契约（DSH 工具）**：`create_outline` / `create_script` / `create_plan`

**关键文件（待建）**
```
src/
├── outline.ts       # 推文大纲
├── script.ts        # 视频脚本骨架
├── plan.ts          # 实践计划
└── index.ts
```

**复用来源**：自研（生成编排）；检索复用 injector

**验收**：大纲生成 < 15 秒；引用相关性 > 80%；用户采纳后编辑率 < 40%。

> 边界：creator 只在用户显式请求或 proactive 触发时产出，不主动打扰；产出必须可回溯到 source。
