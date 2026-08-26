# KariMind Content Project 自动化评测

- 版本：content-project-mvp2-baseline-v0
- 数据集：content-project-cases-v1
- 运行路径：actual workspace service code
- 数据边界：构造的离线契约用例，不是真实用户日志；事实文本仅用于验证代码行为。
- 人工复核：pending

## 结果

- 通过：16/20（80%）
- 平均适用 Rubric：2.789/3
- 关键失败 case：1

| Case | 类型 | 结果 | 未通过检查 | 关键失败 |
|---|---|---|---|---|
| CP-001 | research | PASS | - | - |
| CP-002 | research | PASS | - | - |
| CP-003 | research | PASS | - | - |
| CP-004 | evidence | FAIL | status | - |
| CP-005 | evidence | PASS | - | - |
| CP-006 | evidence | FAIL | status | 未支持断言进入可创作状态 |
| CP-007 | readiness | FAIL | status、next_action | - |
| CP-008 | readiness | FAIL | status、next_action | - |
| CP-009 | production | PASS | - | - |
| CP-010 | production | PASS | - | - |
| CP-011 | queue | PASS | - | - |
| CP-012 | outline | PASS | - | - |
| FB-001 | feedback | PASS | - | - |
| FB-002 | feedback | PASS | - | - |
| FB-003 | feedback | PASS | - | - |
| FB-004 | feedback | PASS | - | - |
| FB-005 | feedback | PASS | - | - |
| FB-006 | feedback | PASS | - | - |
| FB-007 | feedback | PASS | - | - |
| FB-008 | feedback | PASS | - | - |

## Bad case 与归因

- CP-004（MVP1/ResearchPack→Readiness）：status。建议：收紧 readiness gate，把来源、冲突、平台和受众缺口前置。
- CP-006（MVP1/ResearchPack→Readiness）：status；未支持断言进入可创作状态。建议：收紧 readiness gate，把来源、冲突、平台和受众缺口前置。
- CP-007（MVP1/NextAction）：status；next_action。建议：收紧 readiness gate，把来源、冲突、平台和受众缺口前置。
- CP-008（MVP1/NextAction）：status；next_action。建议：收紧 readiness gate，把来源、冲突、平台和受众缺口前置。

## 解释边界

本报告验证的是固定用例上的结构、状态与反馈方向，不能替代真实创作者对“是否更省脑、能否直接开工”的人工评价。
