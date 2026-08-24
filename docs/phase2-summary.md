# Phase 2 开发阶段总结

> **阶段**：Phase 2 — 整理 + 合成（对应 `DEVELOPMENT_PLAN.md` §2，第二个闭环）
> **状态**：✅ 已完成并验收通过（沙箱内确定性逻辑）
> **验收结论**：`verify-phase2.cjs` 4 组断言全部 PASS；Phase 0/1 回归通过（9/9、8/8，无破坏）。

---

## 一、目标回顾

Phase 2 交付三模块，打通「L0 → 蒸馏 → 图谱 → 资产合成」的第二个闭环：

| 模块 | 内容 | 复用策略 |
|------|------|---------|
| 2.1 distiller | L0→L1 原子事实（证据门控）→ L2 场景 → L3 画像 | 参考 `dsh-layered-memory` + `StrataGate` |
| 2.2 graph | 目标图谱 + 实体图谱（7 实体 + 6 关系）、跨源合并、append-only 日志 | 参考 `dsh-memory-toolkit` |
| 2.3 synthesizer | 同主题多来源 → 方法论/SOP/工作流（每步挂 source、版本化） | 自研 |

## 二、完成内容

### core 扩展 ✅
- `L0Item.distilled_at`（幂等蒸馏标记）+ `Asset.title`（版本化检索）
- 新增 `graph_log` 表（append-only）
- 补齐 `L2Repo / AssetRepo / GraphLogRepo`，扩展 `NodeRepo.findByName`、`EdgeRepo.find/listByNode`、`L0Repo.listUndistilled/markDistilled`
- 新增共享 `DOMAIN_KEYWORDS`

### 2.1 distiller ✅
`packages/distiller`：`RuleBasedDistiller`（按句切分 → 证据门控 source+置信度 < 0.7 拦截 → 主题聚合）+ `DistillerService`（L0→L1/L2→富化 L3→标记已蒸馏）。

### 2.2 graph ✅
`packages/graph`：`RuleBasedGraphBuilder`（词典实体抽取 + 同事实共现关系推理）+ `GraphService`（跨源合并 + 点查 + append-only 日志）。

### 2.3 synthesizer ✅
`packages/synthesizer`：`RuleBasedSynthesizer`（主题聚类，同主题 ≥2 来源才合成）+ `SynthesizerService`（落库 + 同名主题版本递增）。

## 三、验收结果

`node scripts/verify-phase2.cjs`：

| # | 验收项 | 结果 |
|---|--------|------|
| 1 | 蒸馏：证据门控 2 过 / 2 拦，事实挂 source+置信度，L2/L3 落库 | ✅ |
| 2 | 图谱：5 实体 / 3 关系（competes_with+built_on），跨源合并，点查邻居，append-only 日志 | ✅ |
| 3 | 合成：RAG 3 来源合成 SOP v1 → 无变化重跑保持 v1，每步挂 source | ✅ |
| 4 | 端到端：采集 1 条 → 蒸馏 2 事实 → 图谱 2+ 实体 → 合成 1 资产 | ✅ |

**结论：Phase 2 沙箱内验收通过；Phase 0/1 回归通过。**

## 四、验收边界（如实说明）

PRD Phase 2 的指标依赖 LLM 与人工评估，**规则版无法实测**：

| 指标 | 沙箱内 | 真实环境待测 |
|------|--------|-------------|
| 蒸馏观点准确率 > 80% / 可回溯率 ≥ 95% | 门控 + source 回挂逻辑已验证 | 需 LLM 蒸馏 + 人工评估 |
| 关系推理 > 75% | 规则版覆盖 3/6 类关系 | cites/founded_by/discussed_in 需 LLM 语义 |
| SOP 可执行率 > 70% | 多来源合成 + 版本化已验证 | 规则版是「事实罗列」级，真正可执行 SOP 需 LLM |

## 五、关键技术决策

| # | 决策 | 理由 |
|---|------|------|
| 1 | 蒸馏/图谱/合成均用「规则版 + LLM 接口预留」 | 沙箱无 LLM Key；确定性逻辑可测，LLM 版接口一致 |
| 2 | 证据门控在 distiller 内落地（source + 置信度 < 0.7 拦截，不入库） | PRD 红线：防蒸馏幻觉污染知识库 |
| 3 | **图谱 source_ids 回溯到 L0（fact.source_ids），而非 fact.id** | 可回溯到原文；初版误用 fact.id，验收发现并修复 |
| 4 | 规则版关系只覆盖 related_to / competes_with / built_on，其余 3 类留 LLM | 确定性可实现的最小集，不假装全关系 |
| 5 | 资产只对「同主题 ≥2 来源」合成 + 版本递增 | 对齐「多来源才合成」「来源更新提示新版本」 |
| 6 | `L0.distilled_at` 标记实现幂等蒸馏 | 避免重复蒸馏已处理内容 |
| 7 | 图谱 append-only 日志（graph_log 表） | 对齐 PRD「图谱 append-only 变更日志可回溯」 |

## 六、遗留与下一步（Phase 3 入口）

1. **injector**：混合检索（向量+BM25）+ 图谱邻居，`systemPrompt.section` + `agent/pre-step` 注入。
2. **creator**：大纲/脚本/实践计划（带引用、贴口吻）。
3. **proactive**：主动服务编排（摘要/热点/素材+大纲/缺口），调度器（node-cron）。
4. **LLM 三件套**：`LlmDistiller` / `LlmGraphBuilder` / `LlmSynthesizer` 包装 `ctx.llm`，替换规则版。
5. **关系补全**：cites / founded_by / discussed_in 三类关系（LLM 语义）。
6. **向量层**：injector 需要 embedding 时接入 `sqlite-vec` / Chroma / LanceDB。

## 七、本次产出文件清单

```
packages/core/src/{schema,storage,repos,constants,index}.ts（扩展）
packages/distiller/{package.json, tsconfig.json, src/{types,rule-distiller,service,index}.ts}
packages/graph/{package.json, tsconfig.json, src/{types,gazetteer,rule-graph-builder,service,index}.ts}
packages/synthesizer/{package.json, tsconfig.json, src/{types,rule-synthesizer,service,index}.ts}
scripts/verify-phase2.cjs
package.json（build/verify:phase2 脚本更新）
docs/phase2-summary.md（本文）
```
