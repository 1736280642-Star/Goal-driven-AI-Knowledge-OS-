# creator — 创作辅助

- **阶段**：Phase 3（Day 13–15）
- **优先级**：P0
- **复用策略**：自研（复用 injector 的检索、preference 的口吻）
- **依赖**：core、llm、graph、preference、injector
- **被依赖**：proactive

**职责**
- 基于检索 + 画像 + 偏好，把一个想法或链接组织成可持续推进的 `ContentProject`。
- 输出研究包、逐条证据、创作者判断位、大纲、生产检查清单和唯一 `NextAction`。
- 同一时间只激活一个内容项目；其余信号进入 `captured`，避免把选择负担转嫁给用户。
- 保留旧的大纲 / 脚本 / 计划接口作为底层组装能力，不再把一次性生成稿作为主产品交互。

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

**验收**：研究事实可追溯；前台只有一个 Active Project 和一个 Next Action；缺少证据或创作者判断时不得伪装成可发布内容。

> 边界：creator 只在用户显式请求或 proactive 触发时产出，不主动打扰；产出必须可回溯到 source。
