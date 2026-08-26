# Stage 0：从“选题推荐”重构为 Content Project

## 本阶段完成了什么

KariMind 的功能锚点从“每天给创作者 3 个选题并要求采用/拒绝”调整为：

> 把一个想法或收藏链接，推进成有证据、可直接开工并进入发布的 Content Project。

原因不是选题排序本身没有价值，而是旧流程把筛选和解释成本转移给了用户。创作者已经为“今天写什么、怎么写”消耗了大量判断力，再让他审核候选卡、选择状态、填写拒绝原因，会增加新的认知负担。

## 新链路

`Profile → Capture Signal → Research Pack → Content Shaping → Production Readiness → Export/Publish → Natural Activity → Reversible State → Next Project`

关键取舍：

- 前台一次只出现一个 Active Content Project；其他信号自动进入后台队列。
- 系统只给一个 Next Action，不让用户管理候选池。
- 事实与创作者判断分层，事实必须保留 `source_ids`。
- 不再强制“采用/拒绝/原因”，改用编辑、补证、进入制作、导出、发布、重复放弃等自然行为。
- 单次弱行为不改变长期偏好，核心判断权仍属于创作者。

## 本阶段产物

- 新的产品定位与 MVP 边界。
- `ContentProject / ResearchPack / NextAction / ActivityEvent / PersonalizationSnapshot` 数据契约。
- 旧“Top 3 选题”评测文件被新 Content Project 评测替换。

## 下一阶段如何接

MVP1 先验证最小价值：一个信号能否被组织成有证据、能直接开工的内容项目，并始终只给一个下一步。
