# KariMind MVP2 交付清单

## Stage 0：产品重构

- [x] 目标用户收敛为 AI 科技内容创作者。
- [x] 核心任务改为“把信号推进到可发布”，而非“审核候选选题”。
- [x] 明确 AI 负责研究、组织、提示缺口；用户保留观点、事实采用和发布判断。
- [x] 旧 Top 3 选题数据、runner、报告和决策说明已删除或覆盖。
- [x] 阶段总结已归档。

## MVP1：Content Project

- [x] `ContentProject / ResearchPack / NextAction / ProductionChecklist` schema。
- [x] SQLite 表与 Repo。
- [x] `ContentProjectService` 创建、更新、状态门控和后台队列。
- [x] 同时只有一个 Active Project。
- [x] 事实与创作者判断分层。
- [x] API、MCP、Scheduler 与 UI 接入。
- [x] HTTP API 创建、读取、推进、发布、快照及 UI 静态入口冒烟通过。
- [x] `npm run verify:mvp1` 通过。
- [x] MVP1 总结已归档。

## MVP2：自然反馈

- [x] `ActivityEvent / PersonalizationSnapshot` schema、表与 Repo。
- [x] 弱信号中性、强信号小幅更新、重复负信号门槛。
- [x] 状态保留来源事件，支持撤销与确定性重放。
- [x] 发布后自动激活后台项目。
- [x] API 与 MCP 查询/记录能力。
- [x] `npm run verify:mvp2` 通过。
- [x] MVP2 总结已归档。

## Eval

- [x] 20 条构造契约 case：12 条项目链路 + 8 条反馈链路。
- [x] Rubric、runner、JSON/Markdown/JSONL/CSV 输出。
- [x] 首轮 baseline：16/20，4 个 bad case。
- [x] bad case 归因到 Readiness Gate。
- [x] 同集复测：20/20，自动化 bad case 0。
- [x] baseline 与 retest 均保留版本文件。
- [ ] Kari 至少人工复核 8 条 case。
- [ ] 邀请 1–3 名目标创作者完成真实项目试跑。
- [ ] 冻结真实用户验证集和结果版本。

## 简历与面试

- [x] 两段式 STAR 经历，分别突出用户洞察/流程设计和 AI 评测/优化。
- [x] 3 分钟讲述、追问、指标边界。
- [x] 项目取舍和 bad case 证据已归档。
- [ ] 在简历写入效果数字前，确认数字来自当前保留报告。
- [ ] 不把自动契约通过率写成用户满意度、选题准确率或业务增长。

## 最终验证

- [x] MVP1/MVP2 独立验收通过。
- [x] Eval 同集复测通过。
- [x] `npm run check` 全仓最终通过。
- [x] 敏感信息模式扫描通过。
- [x] API 与构建后 UI 静态入口自动冒烟通过。
- [ ] 浏览器内人工交互体验复核完成。
