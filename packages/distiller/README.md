# distiller — 知识蒸馏（证据门控）

- **阶段**：Phase 2（Day 9–12）
- **优先级**：P0
- **复用策略**：参考（`dsh-layered-memory` 的 L0→L3）+ 自研证据门控
- **依赖**：core、llm、graph（写入实体/关系）
- **被依赖**：graph、synthesizer、proactive、creator

**职责**
- 定时（凌晨 2 点）把 L0 蒸馏为 L1 原子事实 → L2 场景整合 → L3 画像（周更）
- **证据门控（PRD 独有）**：每条事实挂 `source` + 置信度；`confidence < 0.7` 标记「待核实」不入库
- L1 单条 < 200 字；结果 ≥ 95% 可回溯原文

**对外契约（DSH 服务）**：`distill(L0Batch)` → L1/L2/L3 + 证据元数据

**关键文件（待建）**
```
src/
├── distiller.ts     # L0→L1→L2→L3 流水线
├── evidence-gate.ts # 证据门控（source + 置信度阈值）
└── index.ts
```

**复用来源**：参考 [dsh-layered-memory](https://github.com/JunNanLYS/dsh-layered-memory)（三层蒸馏骨架）、[StrataGate-AgentMemory](https://github.com/diqierjia/StrataGate-AgentMemory)（门控思想）

**验收**：观点提取准确率 > 80%；单条蒸馏 < 5 秒；事实可回溯率 ≥ 95%。

> 边界：distiller 只做「提炼」，不做图谱关系推理（那是 graph 的事）；门控是硬红线，不可绕过。
