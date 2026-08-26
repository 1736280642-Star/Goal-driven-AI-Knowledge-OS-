# AGENTS.md — KariMind

## 当前权威定位

KariMind 是 AI 科技内容创作者的研究与生产工作台：把一个想法或收藏推进成有证据、可直接开工并进入发布的 Content Project。当前权威产品定义见 `PRD.md` v2.0；历史 Phase 文档只作为过程记录，不能覆盖当前定位。

## 不可妥协的产品原则

1. 前台同时只出现一个 Active Content Project 和一个 Next Action。
2. 系统承担资料整理、证据边界、流程推进；用户保留观点、事实采用和发布判断。
3. 事实必须绑定 `source_ids`，冲突与未支持断言必须显式暴露。
4. 不要求用户填写采用/拒绝/稍后及原因；优先记录自然行为。
5. 单次弱行为不改变长期偏好；状态必须可解释、可撤销、可重放。
6. 不为展示技术而扩平台、图谱或 Agent；所有功能服务“从信号到发布”。

## 当前主链路

`Capture → ResearchPack → ContentOutline → ReadinessGate → NextAction → Export/Publish → ActivityEvent → PersonalizationSnapshot → NextProject`

核心模块：

- `packages/core`：schema、SQLite、Repo。
- `packages/creator`：ContentProject、Research Pack、Readiness 和 Next Action。
- `packages/feedback`：自然行为、个性化快照和撤销重放。
- `packages/kernel`：服务编排与调度。
- `packages/api` / `packages/mcp` / `packages/ui`：用户和 Agent 触点。
- 采集、蒸馏、图谱、检索作为后台能力继续复用。

## 工作规则

1. 修改功能前先说明核心问题、用户目标、最简路径和负面影响。
2. 用户体验优先于架构完整；内部承载复杂逻辑，用户触点保持简单。
3. 需求无验收标准时先补契约和 case，再实现。
4. 重复三次以上的固定流程沉淀为脚本、模板、Skill 或 SOP。
5. 重要产品决策写入 `.agents/notes/YYYY-MM-DD-topic.md`。
6. 不擅自扩展范围、删除无关文件或覆盖用户改动。
7. 不读取、打印、写入或上传密钥、Token、隐私数据和敏感配置。
8. 公开结果严格区分构造用例、自动评测、人工复核和真实用户数据。

## 质量门槛

### MVP1

- 事实来源可回溯。
- 未支持断言、单一来源、冲突、缺判断、缺平台或缺受众不能进入 `ready_to_create`。
- 同一用户最多一个 Active Project。
- Next Action 唯一且指向当前第一个缺口。

### MVP2

- 打开、编辑和单次跳过保持中性。
- 强行为只做有上限的小幅更新。
- 重复负信号才降权。
- 快照保留来源事件；撤销后确定性重放。

### 评测

- runner 直接执行真实服务代码。
- 修改规则后保留 baseline，用同一数据集产生新版本复测。
- 自动化通过率不能写成用户满意度、选题准确率或业务增长。
- 生成报告只能由 runner 写入 `deliverables/karimind-project-review/eval/results/`。

## 验证顺序

```bash
npm run build
npm run verify:mvp1
npm run verify:mvp2
npm run eval:content-project
npm run check
```

涉及 UI 时额外运行 `npm run typecheck:ui` 和 `npm run build:ui`，并做人工冒烟。涉及 Collector 时验证真实页面、相关性过滤和平台合规。

## 任务交付格式

完成时固定说明：

1. 结论。
2. 修改明细及实现逻辑、底层原因、用户影响。
3. 验证结果。
4. 风险与下一步建议。
