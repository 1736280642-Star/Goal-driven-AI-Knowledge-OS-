# Phase 3 开发阶段总结

> **阶段**：Phase 3 — 检索 + 服务（对应 `DEVELOPMENT_PLAN.md` §2，第三个闭环：端到端打通）
> **状态**：✅ 已完成并验收通过（沙箱内确定性逻辑）
> **验收结论**：`verify-phase3.cjs` 5 组断言全部 PASS；Phase 0/1/2 回归通过（9/9、8/8、4/4，无破坏）。

---

## 一、目标回顾

Phase 3 交付三模块，打通「检索 → 注入 → 创作 → 主动服务」的端到端闭环：

| 模块 | 内容 | 复用策略 |
|------|------|---------|
| 3.1 injector | 混合检索（向量 0.6 + BM25 0.4）+ 图谱邻居 + 画像 + 偏好，注入 | 复用 DSH 注入接缝 |
| 3.2 creator | 推文大纲 / 脚本骨架 / 实践计划（带引用、贴口吻） | 复用 injector |
| 3.3 proactive | 主动服务编排：摘要/热点/素材+大纲/SOP 提醒/知识缺口 | 编排 1.1–3.2 |

## 二、完成内容

### 3.1 injector ✅
`packages/injector`：`tokenize`（中文字符 bigram + 拉丁词，无依赖）+ `Bm25Index`（手写，k1=1.5/b=0.75）+ `HybridRetriever`（0.6 向量替身 + 0.4 BM25）+ `InjectorService`（Top-K 检索 + 图谱邻居扩展 + 画像 + 偏好 + `toPromptSection` 渲染）。

### 3.2 creator ✅
`packages/creator`：`CreatorService.createOutline/createScript/createPlan`，基于检索结果组装，每个论点/分段/步骤挂 `source_ids`，口吻读自偏好。

### 3.3 proactive ✅
`packages/proactive`：`ProactiveService.composeDigest`，编排注入上下文 → 组装「今日摘要 / 目标热点（封顶 3）/ 素材+大纲 / SOP 提醒 / 知识缺口 / 偏好」，相关性优先于数量。

## 三、验收结果

`node scripts/verify-phase3.cjs`：

| # | 验收项 | 结果 |
|---|--------|------|
| 1 | 混合检索 Top-5 降序，最相关「大模型 Agent」排第一，相关事实命中 | ✅ |
| 2 | 注入上下文：Top-5 记忆 + 图谱邻居 + 画像 + 偏好 → prompt 片段 | ✅ |
| 3 | 大纲/脚本/计划均带 source 引用，口吻读自偏好 | ✅ |
| 4 | 主动服务：摘要/热点(≤3)/大纲/知识缺口/SOP 提醒/偏好 全部组装 | ✅ |
| 5 | 端到端：采集 → 蒸馏 → 图谱 → 合成 → 注入 → 创作 → 主动服务包 | ✅ |

**结论：Phase 3 沙箱内验收通过；Phase 0/1/2 回归通过。**

## 四、验收边界（如实说明）

PRD Phase 3 的指标依赖真实 embedding 与用户行为，**沙箱无法实测**：

| 指标 | 沙箱内 | 真实环境待测 |
|------|--------|-------------|
| Recall@5 > 80% / MRR > 0.7 | Top-K 排序确定性已验证 | 需真实 embedding + 50 条评测集 |
| 推送 Precision@5 > 80% / 采纳率 > 60% / 打扰率 < 20% | 相关性封顶逻辑已验证 | 需真实推送 + 用户赞踩埋点 |
| 端到端任务完成率 > 85% | 全链路编排已验证 | 需真实场景用例 |
| 大纲生成 < 15 秒 / 编辑率 < 40% | 规则版即时组装 | 需 LLM 生成 + 用户反馈 |

## 五、关键技术决策

| # | 决策 | 理由 |
|---|------|------|
| 1 | 混合检索 0.6「向量」用 Jaccard 词项重叠做确定性替身 | 沙箱无 embedding；真实 sqlite-vec/Chroma 以同一 `Retriever` 接口替换 |
| 2 | 中文分词用字符 bigram（无分词器依赖） | 中文无空格，bigram 近似词项，避免引入 jieba 等依赖 |
| 3 | BM25 手写、按 docId 打分、惰性重建索引 | 零依赖；事实数量变化（新蒸馏）时自动刷新 |
| 4 | 图谱邻居 = 命中事实/查询中的实体名 + 沿边取直接邻居 | 复用 Phase 2 已建图谱，MVP 点查不路径推理 |
| 5 | creator 规则版组装，LLM 版接口一致 | 确定性可测；真实 LLM 按口吻重写 |
| 6 | proactive 热点封顶 ≤3，相关性优先于数量 | 对齐 PRD「宁可少推不可打扰」 |
| 7 | 注入渲染为 `toPromptSection`，真实 DSH 经 `systemPrompt.section` + `agent/pre-step` | 接缝已在 Phase 0 实测，运行时挂载为 Phase 4 集成点 |

## 六、遗留与下一步（Phase 4 / 5 入口）

**Phase 4（闭环 + 发布）**：
1. `feedback`：赞/踩/编辑反哺采集、蒸馏、检索权重、画像、偏好。
2. `eval/`：基础 20 + 跨平台 15 + 资产 10 + 场景 15 条评测集 + runner。
3. 发布物料：README（一句话 + 30s Demo + 三场景截图）、npm 发布。

**Phase 5（UI，最后做）**：`ui` 认知驾驶舱（双图谱可视化、记忆/偏好管理、主动服务看板）。

**贯穿待办（真实运行时）**：
- 真实 embedding（sqlite-vec/Chroma）替换 Jaccard 向量分量。
- 真实 LLM：`LlmDistiller/LlmGraphBuilder/LlmSynthesizer` + LLM 创作/服务。
- 调度器：node-cron 实现「早 8 点」主动服务。
- DSH 服务注册：把各 Service 包装为 DSH 插件，真实挂载 `systemPrompt.section` + `agent/pre-step`。

## 七、本次产出文件清单

```
packages/injector/{package.json, tsconfig.json, src/{tokenize,bm25,retriever,service,index}.ts}
packages/creator/{package.json, tsconfig.json, src/{types,service,index}.ts}
packages/proactive/{package.json, tsconfig.json, src/{types,service,index}.ts}
scripts/verify-phase3.cjs
package.json（build/verify:phase3 脚本更新）
docs/phase3-summary.md（本文）
```

> 至此 **11 个包**（core/preference/onboarding/transcriber/collector/distiller/graph/synthesizer/injector/creator/proactive）全部构建通过，Phase 0–3 四个验收脚本（9+8+4+5 = 26 组断言）全绿。
