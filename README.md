# KariMind

> AI 科技创作者的研究与生产工作台：把一个想法或收藏推进成有证据、可直接开工并进入发布的 Content Project。

KariMind 不是选题候选池，也不是自动写稿工具。它把主动采集和长期记忆放在后台，前台始终只呈现一个当前内容项目和一个下一步，让创作者保留观点与发布判断，把资料整理、证据边界和制作检查交给系统。

## 核心体验

```text
想法 / 收藏 / 主动信号
        ↓
Research Pack：事实、来源、冲突、证据缺口
        ↓
Content Outline：创作者判断与事实证据分层
        ↓
Readiness Gate：来源、受众、平台、制作素材
        ↓
唯一 Next Action → 导出 / 发布
        ↓
自然行为事件 → 保守、可解释、可撤销的状态
        ↓
自动激活下一个后台项目
```

## MVP2 能力

| 能力 | 当前实现 |
|---|---|
| 单一工作对象 | 同时只有一个 Active Content Project，其他信号进入后台队列 |
| 可信研究 | `ResearchPack` 逐条保留 `source_ids`，显式记录冲突和未支持断言 |
| 人机边界 | `creator_judgment` 与 `evidence` 分层，不替用户制造观点 |
| 开工门槛 | 两条来源、观点、平台、受众和无冲突才进入 `ready_to_create` |
| 制作检查 | 在进入发布前提示案例、配图、演示或拍摄素材缺口 |
| 低认知成本 | 根据当前第一个缺口只给一个 `NextAction` |
| 自然反馈 | 从编辑、补证、制作、导出、发布、重复放弃等行为学习 |
| 安全个性化 | 弱信号中性、重复负信号才降权、事件可撤销并确定性重放 |
| 对外接入 | React 工作台、HTTP API、MCP Tools、Scheduler |

已有的采集、蒸馏、知识图谱、混合检索和 DSH 插件继续作为后台基础能力，不再作为当前产品主叙事。

## 快速开始

要求 Node.js `>= 22.16.0`。

```bash
npm install
npm run build
npm run build:ui
npm run serve
```

访问 [http://127.0.0.1:8787](http://127.0.0.1:8787)，默认首页为“当前项目”。

## 验证与评测

```bash
npm run verify:mvp1            # Content Project 与唯一下一步
npm run verify:mvp2            # 自然行为、状态更新和撤销重放
npm run eval:content-project   # 20 条离线契约 baseline
npm run check                  # 全仓构建、类型、验收与既有评测
```

当前保留两份可复现结果：

- `content-project-mvp2-baseline-v0`：16/20，4 个 bad case。
- `content-project-mvp2-retest-v1`：修复 Readiness Gate 后 20/20。

这些是构造契约集上的自动化结果，不代表真实用户满意度或内容效果。完整证据和人工复核模板见 [交付包](./deliverables/karimind-project-review/README.md)。

## 项目结构

```text
packages/core/       ContentProject、ActivityEvent、SQLite 与 Repo
packages/creator/    Research Pack、Readiness、Next Action
packages/feedback/   自然行为、个性化快照和事件重放
packages/kernel/     服务编排和项目调度
packages/api/        HTTP API
packages/mcp/        Agent 工具接口
packages/ui/         当前项目工作台
packages/*           既有采集、蒸馏、图谱、检索等后台能力
scripts/             MVP1/MVP2 可执行验收
deliverables/        阶段总结、评测、复盘和面试材料
```

## 当前边界

- 目前是可运行原型，尚未完成真实创作者小样本验证。
- 国内平台采集受开放接口和平台条款限制。
- 行为权重是可解释的初始规则，需用真实行为数据校准。
- 系统不自动发布内容，最终观点、事实采用与发布权属于用户。

## License

[MIT](./LICENSE) © 2026 Kari
