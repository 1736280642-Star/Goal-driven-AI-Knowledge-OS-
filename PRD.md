# KariMind PRD v2.0 — Content Project MVP2

| 项目 | 内容 |
|---|---|
| 产品 | KariMind |
| 版本 | v2.0 / MVP2 |
| 日期 | 2026-08-25 |
| 目标用户 | AI 科技内容创作者 |
| 状态 | 可运行原型，待真实用户验证 |

## 1. 产品定义

KariMind 是 AI 科技创作者的研究与生产工作台，把一个想法、收藏或主动采集信号推进成有证据、可直接开工并进入发布的 Content Project。

一句话价值：

> 用户不用审核一堆候选或学习复杂工作流；打开 KariMind，只看到当前内容项目和一个下一步。

## 2. 核心问题

目标用户不是缺灵感，而是：

- 收藏与想法无法快速形成可工作的内容对象。
- 查资料、辨来源、搭结构、准备案例或配图之间切换成本高。
- 传统选题工具要求审核、选择、填写原因，把系统判断成本转回用户。
- 单次跳过或编辑常被错误解释成长期偏好。

## 3. 产品原则

1. 系统承担复杂度，用户保留核心判断。
2. 前台只显示一个 Active Project 和一个 Next Action。
3. 事实必须可回溯；观点必须明确属于创作者。
4. 从自然行为学习，不额外制造反馈表单。
5. 个性化推断必须保守、可解释、可撤销。
6. 没有证据或开工条件时，宁可暴露缺口，不生成虚假的“已就绪”。

## 4. 用户链路

| 节点 | 用户动作 | 系统动作 | 产物 |
|---|---|---|---|
| Capture | 输入想法、收藏链接或接受主动信号 | 去重，路由到当前项目或后台队列 | `CapturedSignal` |
| Research | 查看或补充材料 | 逐条绑定来源，记录冲突和缺口 | `ResearchPack` |
| Shape | 补充核心判断、编辑结构 | 分离个人判断与事实证据 | `ContentOutline` |
| Ready | 确认平台、受众和素材 | 执行 Readiness Gate 与制作检查 | `ProductionChecklist` |
| Act | 处理唯一下一步 | 更新项目状态 | `NextAction` |
| Publish | 导出并由用户发布 | 记录完成行为 | `ActivityEvent` |
| Learn | 无额外表单 | 从有效事件重建状态 | `PersonalizationSnapshot` |
| Continue | 当前项目发布/归档 | 激活后台下一个项目 | Next `ContentProject` |

## 5. MVP1 需求

### FR-1 Content Project

- 所有创作信号进入统一对象。
- 同一用户最多一个 Active Project。
- 其他信号状态为 `captured`。

### FR-2 Research Pack

- 每条事实包含 `text / source_ids / confidence / status`。
- 支持 `supported / conflicting / needs_evidence`。
- 冲突与证据缺口必须显式显示。

### FR-3 人机边界

- 大纲项区分 `creator_judgment` 和 `evidence`。
- 系统不得把无来源事实或自动摘要包装成用户观点。

### FR-4 Readiness Gate

进入 `ready_to_create` 至少满足：

- 有事实材料；
- 不存在未支持断言；
- 至少两条来源；
- 无未处理冲突；
- 有创作者核心判断；
- 已确认平台和受众。

### FR-5 唯一 Next Action

按优先级返回当前第一个缺口：补证、处理冲突、补判断、确认平台/受众、编辑结构、准备素材、发布或复盘。

## 6. MVP2 需求

### FR-6 Activity Event

记录打开、补判断、编辑大纲、补证、进入制作、导出、发布、跳过、放弃和阻塞。事件不可静默覆盖，需保留时间、项目和 payload。

### FR-7 保守推断

- 打开、编辑、单次跳过：只留痕。
- 制作、导出、发布：小幅正向更新。
- 第一次放弃：中性；同主题重复放弃：小幅降权。
- 重复补证：提高证据阈值。
- 阻塞：记录生产瓶颈，不直接解释为主题厌恶。

### FR-8 可撤销重放

- 快照保留 `source_event_ids`。
- 事件可标记撤销。
- 快照由全部未撤销事件确定性重建。

## 7. 非功能要求

- 本地 SQLite 零配置运行。
- API、MCP 和 UI 使用同一 Kernel 服务，避免规则分叉。
- 错误信息包含原因和下一步。
- 不记录或输出密钥、Token 和隐私信息。
- 核心状态与评测可重复运行。

## 8. 验收

- `npm run verify:mvp1`：Research Pack、单 Active Project、制作缺口、唯一下一步。
- `npm run verify:mvp2`：强弱信号、重复负信号、撤销重放、证据阈值。
- `npm run eval:content-project`：20 条构造契约 case。
- 全仓 `npm run check` 通过。

当前自动评测：首轮 16/20；修复 Readiness Gate 后同集 20/20。人工体验复核尚未完成。

## 9. 成功指标

北极星候选：每周由 KariMind 推进至 `published` 的 Content Project 数。

真实试用阶段重点观察：捕获到制作的完成率、人工修改量、流程中断节点、事实来源覆盖、错误推断撤销率和用户主观认知负担。

## 10. 暂不包含

- 自动替用户决定观点或直接发布。
- Top 3 候选审核与强制采用/拒绝原因。
- 传播效果预测、增长承诺和生产级 SLA。
- 团队协作、多 Agent 辩论、全平台无约束采集。

## 11. 下一阶段

让 1–3 名 AI 科技创作者各跑通 2–3 个真实 Content Project。先验证是否更容易开工和完成，再决定是否扩平台、增强生成或调整个性化权重。
