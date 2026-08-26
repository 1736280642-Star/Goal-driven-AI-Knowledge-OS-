# 决策：KariMind 收敛到 Content Project MVP2

- 日期：2026-08-25
- 状态：已实现并通过自动化验收

## 决策

当前产品主线不再是“主动输出 Top 3 选题并要求采用/拒绝”，而是将一个创作信号推进为唯一 Active Content Project。

MVP1 交付 Research Pack、Readiness Gate、Production Checklist 和唯一 Next Action；MVP2 使用自然行为事件构建保守、可撤销的个性化状态。

## 原因

真实创作者的主要负担是从灵感到开工之间的研究、结构和制作切换。显式审核候选与填写反馈原因会把系统判断成本转移给用户。

## 验证

- `npm run verify:mvp1`：4/4 组通过。
- `npm run verify:mvp2`：5/5 组通过。
- Content Project baseline：16/20。
- 收紧 Readiness Gate 后同集复测：20/20。
- 人工体验复核仍为 pending，不对外声称真实用户效果。
