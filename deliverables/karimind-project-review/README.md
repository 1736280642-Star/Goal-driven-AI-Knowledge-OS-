# KariMind MVP2 项目复盘与评测交付包

当前功能锚点：

> 面向 AI 科技内容创作者，把一个想法或收藏推进成有证据、可直接开工并进入发布的 Content Project。

## 阅读顺序

1. `stages/STAGE_0_PRODUCT_REFRAME.md`：为什么放弃“Top 3 选题审核”。
2. `stages/STAGE_1_MVP1_CONTENT_PROJECT.md`：Research Pack、唯一 Next Action 和项目队列。
3. `stages/STAGE_2_MVP2_NATURAL_FEEDBACK.md`：自然行为、保守推断和撤销重放。
4. `stages/STAGE_3_EVAL_AND_RESUME.md`：baseline、bad case、修复和复测。
5. `PROJECT_REVIEW_ARCHIVE.md`：完整链路和产品取舍。
6. `INTERVIEW_PREP.md`：简历两段式经历和面试讲法。

## 可执行资产

- MVP1 验收：`npm run verify:mvp1`
- MVP2 验收：`npm run verify:mvp2`
- 自动评测：`npm run eval:content-project`
- 全仓校验：`npm run check`

评测结果位于 `eval/results/`。`content-project-mvp2-baseline-v0` 是修复前 16/20 的真实代码结果；`content-project-mvp2-retest-v1` 是同集修复后 20/20 的结果。

## 证据边界

- 20 条 case 是构造的离线契约集，不是真实用户日志。
- 自动化 20/20 证明结构与状态契约通过，不证明真实用户满意度。
- 人工复核、目标创作者试用、内容效果和留存仍待完成。
