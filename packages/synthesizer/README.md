# synthesizer — 资产合成器（方法论 / SOP / 工作流）

- **阶段**：Phase 2（Day 9–12）
- **优先级**：P0
- **复用策略**：自研（无现成的「目标驱动资产合成」）
- **依赖**：core、llm、graph、distiller、preference
- **被依赖**：proactive、creator

**职责**
- 检测同主题多来源被蒸馏 → 提炼共性方法论与差异点 → 合成结构化资产（步骤/工具/验证/参考来源）
- 资产类型：`methodology / sop / workflow / plan / outline`
- 每步挂 source 引用；版本化，来源更新时提示「资产有新版本」；输出形式遵循偏好

**对外契约（DSH 工具）**：`synthesize(topic)` → Asset

**关键文件（待建）**
```
src/
├── asset.ts         # 资产合成编排（LLM）
└── index.ts
```

**复用来源**：自研（纯 LLM 编排，社区无同款）

**验收**：SOP 可直接上手执行率 > 70%（人工抽检）；每步可回溯 ≥ 90%。

> 边界：synthesizer 只产出「可执行资产」，不直接推送给用户（推送是 proactive 的事）；每步必须挂 source，防止幻觉。
