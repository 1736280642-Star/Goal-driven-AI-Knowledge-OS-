# injector — 记忆检索与注入

- **阶段**：Phase 3（Day 13–15，横向贯穿，让对话「有记忆」）
- **优先级**：P0
- **复用策略**：复用 DSH 注入接缝（`systemPrompt.section` + `agent/pre-step`）+ 自研混合检索
- **依赖**：core、graph、preference
- **被依赖**：creator、proactive

**职责**
- 每轮对话前检索 Top-5 相关记忆（含图谱邻居）+ 画像 + 偏好，注入 System Prompt
- 混合检索：向量 0.6 + BM25 0.4（可被反馈动态调整）；注入 Token ≤ 上下文 15%；30 天未提及降权

**对外契约（DSH 接缝）**：注册 `systemPrompt.section`；监听 `agent/pre-step`（waterfall，改写进入该步的 messages）

**关键文件（待建）**
```
src/
├── retriever.ts     # 向量 + BM25 混合检索
├── neighbors.ts     # 图谱邻居扩展
└── injector.ts      # systemPrompt.section + agent/pre-step 挂载
```

**复用来源**：DSH 原生 `systemPrompt.section()`、`agent/pre-step`；混合检索思路参考 `dsh-layered-memory`

**验收**：Recall@5 > 80%；MRR > 0.7；检索延迟 < 200ms。

> 边界：injector 只「检索 + 注入」，不改记忆、不做生成；注入量有硬上限，不挤占对话上下文。
