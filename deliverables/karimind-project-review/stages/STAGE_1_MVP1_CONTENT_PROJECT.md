# Stage 1：MVP1 — 有证据、可开工的 Content Project

## 本阶段完成了什么

实现 `ContentProjectService`，让想法、收藏或主动采集信号进入统一工作对象：

- `ResearchPack`：事实逐条绑定来源，显式记录冲突和缺失证据。
- `ContentOutline`：区分 `creator_judgment` 与 `evidence`，避免系统替用户制造观点。
- `ProductionChecklist`：在制作前暴露来源、受众、平台和素材缺口。
- `NextAction`：根据当前第一个缺口，只返回一个可执行动作。
- 项目队列：同时只允许一个 Active Project，新信号进入 `captured`。

同时完成 SQLite 表、Repo、Kernel、Scheduler、API、MCP 和 React 页面接入。界面默认进入“当前项目”，旧热点看板不再作为主入口。

## 验收结果

运行：

```bash
npm run verify:mvp1
```

结果：4 组验收全部通过，覆盖研究包可回溯、单 Active Project、制作缺口、发布下一步，以及补证据→补判断→确认平台受众→编辑结构的连续可执行性。

## 实现逻辑、原因和用户影响

- 实现逻辑：用状态机和 Readiness Gate 决定项目状态与唯一下一步。
- 底层原因：创作者的瓶颈不是缺更多候选，而是缺一个能继续推进的工作对象。
- 用户影响：用户不需要维护选题池，只需处理当前项目暴露的最小缺口。

## 下一阶段如何接

MVP2 不新增反馈表单，而是从实际创作行为中提取强弱信号，建立可解释、可撤销的个性化状态。
