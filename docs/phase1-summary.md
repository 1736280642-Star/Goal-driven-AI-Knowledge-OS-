# Phase 1 开发阶段总结

> **阶段**：Phase 1 — 引导 + 采集（对应 `DEVELOPMENT_PLAN.md` §2，第一个可演示闭环）
> **状态**：✅ 已完成并验收通过（沙箱内确定性逻辑）
> **验收结论**：`verify-phase1.cjs` 8 组断言全部 PASS；`verify-phase0.cjs` 回归通过（9/9，无破坏）。

---

## 一、目标回顾

Phase 1 交付三模块，打通「四问引导 → 生成采集计划 → 主动采集 → 内容带目标相关度入库」的第一个闭环：

| 模块 | 内容 | 复用策略 |
|------|------|---------|
| 1.1 onboarding | 四问 → 画像 + 目标图谱 + 采集计划 + 成长路线，落库 | 自研 |
| 1.2 transcriber | 视频 → 文字稿（带时间戳） | 复用 faster-whisper/yt-dlp（外部运行时） |
| 1.3 collector | 读采集计划 → 关注源/话题监控/手动收藏 → 清洗/去重/相关度 → 存 L0 | 复用 `web.search/fetch`、`feedparser`/`fast-xml-parser` |

## 二、完成内容

### core 扩展 ✅
新增 `CollectionPlanSchema` + `collection_plans` 表（12 张表），补齐 `SubGoalRepo / GapRepo / L3ProfileRepo / CollectionPlanRepo`（onboarding 的落库消费方）。

### 1.1 onboarding ✅
`packages/onboarding`：
- `FourAnswers`（四问，全可跳过）+ `ProfileGenerator` 接口
- `RuleBasedProfileGenerator`（确定性，零 LLM 依赖，兜底画像「通用 AI 关注者」）
- `OnboardingService.run(answers)` → 生成并落库画像/目标/子目标/知识缺口/采集计划，返回成长路线

### 1.2 transcriber ✅
`packages/transcriber`：
- `Transcript`（segments + 时间戳）/ `Transcriber` 接口
- `WhisperTranscriber`（外部 faster-whisper/yt-dlp 占位）+ `FixtureTranscriber`（验证契约）
- `validateTranscript`（时间戳单调递增校验）

### 1.3 collector ✅
`packages/collector`：
- `CollectorPipeline`：`collectFromAdapter` / `collectLink` / `startPolling`（disposer 语义）
- `relevanceScore`（规则版关键词命中率，[0,1]）
- `parseRss`（`fast-xml-parser` 解析 RSS 2.0/Atom）+ `RssSourceAdapter`（运行时 fetch）
- 入库前 sha256 去重 + 目标相关度标注

## 三、验收结果

`node scripts/verify-phase1.cjs`：

| # | 验收项 | 结果 |
|---|--------|------|
| 1 | 四问引导 → 画像/目标/子目标/缺口/采集计划落库并回读 | ✅ |
| 2 | 全跳过 → 兜底画像「通用 AI 关注者」 | ✅ |
| 3 | 目标相关度标注（无关=0、命中>0） | ✅ |
| 4 | 手动收藏入 L0 + 重复内容哈希去重 | ✅ |
| 5 | 来源适配器采集（命中话题高相关、无关低相关） | ✅ |
| 6 | RSS 2.0 解析为 CollectedItem | ✅ |
| 7 | 转录结果契约校验 + 非法时间戳拦截 | ✅ |
| 8 | 端到端：onboarding 生成采集计划 → collector 采入 L0 带相关度 | ✅ |

**结论：Phase 1 沙箱内验收通过；Phase 0 回归通过。**

## 四、验收边界（如实说明）

PRD Phase 1 的运行时指标**无法在沙箱内实测**，需真实环境补测：

| 指标 | 沙箱内 | 真实环境待测 |
|------|--------|-------------|
| 引导 < 5 分钟 / 完成率 > 90% | 确定性生成逻辑已验证 | 需真实四问 UI + 用户 |
| 公众号/X/YouTube 采集成功率 > 90% | 流水线 + RSS + 去重逻辑已验证 | 需真实平台（浏览器自动化/官方 API） |
| 内容带目标相关度入库 | ✅ 已验收 | — |

## 五、关键技术决策

| # | 决策 | 理由 |
|---|------|------|
| 1 | onboarding 用 `RuleBasedProfileGenerator`（确定性），`LlmProfileGenerator` 接口预留 | 沙箱无 LLM Key；真实 DSH 运行时包装 `ctx.llm`，接口不变 |
| 2 | 相关度用规则版关键词命中率，LLM 语义相关度接口预留 | 确定性可测；语义版后续替换 |
| 3 | transcriber 的 Whisper 后端为外部运行时占位，用 Fixture 验证契约 | faster-whisper/yt-dlp 属 Python 外部工具，真实环境经 `ctx.subprocess` 接入 |
| 4 | RSS 解析用 `fast-xml-parser`（纯 JS），X/公众号等平台适配器为外部运行时 | 避免原生依赖；平台采集走浏览器自动化/官方 API |
| 5 | collector 与 transcriber 解耦（运行时注入，非包级硬依赖） | 对齐「插件不越界」；build 顺序更简单 |
| 6 | npm 缓存被沙箱环境变量覆盖，install 须显式 `--cache` | 实测 `.npmrc` 的 `cache=` 被 `npm_config_cache` 环境变量覆盖（env > project），CLI flag 优先 |

## 六、遗留与下一步（Phase 2 入口）

1. **distiller**：L0 → L1（原子事实+证据门控）→ L2 → L3，消费 collector 的 L0。
2. **graph**：目标图谱 + 实体图谱（7 实体 + 6 关系），消费 distiller。
3. **synthesizer**：资产合成（方法论/SOP/工作流）。
4. **transcriber 真实后端**：接入 faster-whisper/yt-dlp（`ctx.subprocess`）。
5. **collector 平台适配器**：X/公众号（浏览器自动化/官方 API），接入 `web.search/fetch`。
6. **调度器**：`node-cron` 或 `ctx.timer` 包装 `startPolling`，实现定时主动采集。
7. **onboarding LLM 生成器**：`LlmProfileGenerator` 包装 `ctx.llm`。
8. **DSH 服务注册**：把 Preference/Onboarding/Collector 包装为 DSH 插件（`ctx.provide`/`ctx.get`）。

## 七、本次产出文件清单

```
packages/core/src/{schema,storage,repos}.ts（扩展：CollectionPlan + 4 个 repo）
packages/onboarding/{package.json, tsconfig.json, src/{types,generator,service,index}.ts}
packages/transcriber/{package.json, tsconfig.json, src/{types,backends,service,index}.ts}
packages/collector/{package.json, tsconfig.json, src/{types,relevance,rss,pipeline,index}.ts}
scripts/verify-phase1.cjs
package.json（build/verify:phase1 脚本更新）· .npmrc（修正）
docs/phase1-summary.md（本文）
```
