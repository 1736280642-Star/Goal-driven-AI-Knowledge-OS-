# Phase 4 开发阶段总结

> **阶段**：Phase 4 — 闭环 + 发布（对应 `DEVELOPMENT_PLAN.md` §2）
> **状态**：✅ 已完成并验收通过（反馈闭环 + 评测 harness + 发布 README）
> **验收结论**：`verify-phase4.cjs` 2 组断言 PASS；`eval` 检索 Recall@5=1.000/MRR=1.000、三场景全 PASS；Phase 0–3 回归通过（9/8/4/5，无破坏）。

---

## 一、目标回顾

Phase 4 交付三件事：

| 项 | 内容 | 复用策略 |
|----|------|---------|
| 4.1 feedback | 赞/踩/编辑 → 反哺采集、蒸馏、检索权重、画像、偏好（仅本用户） | 自研 |
| 4.2 评测集 | `eval/` 检索 + 三场景端到端 runner | — |
| 4.3 发布 | README（一句话 + 快速开始 + 架构 + 包清单） | — |

## 二、完成内容

### core 扩展 ✅
新增 `feedback` 表 + `FeedbackRepo`；`L1Repo.get/updateContent/markVerified`。用户编辑作为已验证纠正保留，不再重新蒸馏原文覆盖。

### 4.1 feedback ✅
`packages/feedback`：`FeedbackService.record/apply`（赞/踩调整记忆信任、编辑更新内容 + 重新蒸馏）、`memoryAdjustments`（记忆级净信号供 injector 重排）、`adjustWeights`（由赞踩占比推导混合检索权重）。

### 4.2 评测集 ✅
`eval/`：`data/retrieval.json`（20 事实 × 4 主题 + 4 标注查询）+ `retrieval.cjs`（Recall@5/MRR）+ `scenarios.cjs`（PRD 三场景端到端）。

### 4.3 发布 ✅
根 `README.md` 扩写为一句话 + 核心原则 + 架构图 + 12 包清单 + 快速开始 + 文档导航。

## 三、验收结果

| 项 | 结果 |
|----|------|
| `verify-phase4.cjs`（反馈闭环） | 2 组断言 PASS |
| `eval/retrieval.cjs` | Recall@5 = 1.000，MRR = 1.000（合成语料） |
| `eval/scenarios.cjs` | 3 个真实场景 PASS |
| 全量回归 `npm run verify` | Phase 0–4 = 28 组断言全绿 |

## 四、验收边界（如实说明）

| 指标 | 沙箱内 | 真实环境 |
|------|--------|---------|
| 发布 2 周 50 星标 / 7 日留存 > 40% | 无法测（上线后指标） | 需真实发布 + 埋点 |
| Recall@5 > 80% | 合成语料 = 1.000（验证 harness） | 需真实 embedding + 噪声数据 |
| 端到端完成率 > 85% | 三场景逻辑跑通 | 需真实场景用例 |

## 五、关键技术决策

| # | 决策 | 理由 |
|---|------|------|
| 1 | 反馈闭环做「可观察副作用」：赞/踩改 `verified`，编辑改内容 + 重开蒸馏 | 反馈反哺可验证、可追溯 |
| 2 | 编辑记忆直接形成已验证纠正，不重新蒸馏原文 | 避免原始抽取覆盖用户判断或制造重复事实 |
| 3 | `adjustWeights` 由赞踩占比推导向量/BM25 权重 | 落地「反哺检索权重」，不喜欢多 → 倾向精确匹配 |
| 4 | 评测先做「合成 harness」（检索 Recall@5/MRR + 三场景） | 真实评测数据依赖真实 embedding/LLM，结构与格式先确立 |
| 5 | README 按「一句话 + 快速开始 + 包清单」组织 | 对齐 PRD GTM 发布物料要求 |

## 六、遗留与下一步（Phase 5 / 真实运行时）

**Phase 5（UI，最后做）**：`ui` 认知驾驶舱（双图谱可视化、记忆/偏好管理、主动服务看板）。

**贯穿待办（真实运行时）**：
- 真实 embedding（sqlite-vec/Chroma）替换 Jaccard 向量分量。
- 真实 LLM 五件套（`LlmProfileGenerator/LlmDistiller/LlmGraphBuilder/LlmSynthesizer` + LLM 创作/服务）。
- 调度器（node-cron「早 8 点」）+ 各 Service 包装为 DSH 插件，真实挂载 `systemPrompt.section` + `agent/pre-step`。
- 真实平台采集（X/公众号/YouTube）+ 视频转录（faster-whisper/yt-dlp）。
- 评测集扩充到 60 条（基础 20 / 跨平台 15 / 资产 10 / 场景 15）。

## 七、本次产出文件清单

```
packages/core/src/{storage,repos}.ts（扩展：feedback 表 + 反馈/记忆编辑方法）
packages/feedback/{package.json, tsconfig.json, src/{types,service,index}.ts}
eval/data/retrieval.json · eval/retrieval.cjs · eval/scenarios.cjs · eval/README.md（更新）
scripts/verify-phase4.cjs
package.json（build/verify/verify:phase4/eval:* 脚本）
README.md（发布物料） · docs/phase4-summary.md（本文）
```

> 至此 **12 个包**全部构建通过；Phase 0–4 五个验收脚本（9+8+4+5+2 = 28 组断言）全绿；检索 Recall@5/MRR 与三场景评测均可一键运行。MVP 主干（除 UI）完成。
