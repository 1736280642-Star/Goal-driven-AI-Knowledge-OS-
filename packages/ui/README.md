# ui — KariMind 内容项目工作台

KariMind 前端围绕一个核心任务设计：把当前唯一的 Active Content Project 推进到发布。页面默认只突出一个 `Next Action`，证据、核心判断、内容结构和发布状态都围绕它展开。

## 当前用户旅程

`想法或链接 → 补充可回查证据 → 写下核心判断 → 确认平台与受众 → 编辑结构 → 准备素材 → 导出并发布`

- 首次创建只要求想法或链接，平台和受众在证据与判断明确后再确认。
- 事实来源以可点击按钮呈现，可查看来源 ID、摘要和原文链接。
- 保存动作彼此独立，失败时保留草稿并给出原因与下一步。
- 桌面端使用项目侧栏；移动端改为顶部栏和抽屉菜单，不保留固定窄侧栏。
- 图谱、原始偏好、模型配置和旧版引导统一放在“系统调试”，不参与主旅程。

## 技术结构

| 层 | 说明 |
|----|------|
| `App.tsx` | 响应式应用外壳、一级/二级导航、开发工具懒加载 |
| `ProjectWorkspace.tsx` | 当前项目、研究包、编辑草稿和异步动作编排 |
| `NextActionComposer.tsx` | 根据后端 `next_action.kind` 直接渲染当前操作控件 |
| `SourceDrawer.tsx` | 来源回查与原文跳转 |
| `useApi.ts` | 初次加载、陈旧数据和请求失败状态 |
| `useAsyncAction.ts` | 单个写操作的 pending/success/error 状态 |

技术栈为 React 18、TypeScript、Vite、Tailwind v4 和 shadcn 风格基础组件。生产构建会将素材收件箱和系统调试拆成独立 chunk，避免主工作台加载开发工具。

## 开发与验证

```bash
npm run dev:ui
npm run typecheck:ui
npm run build:ui
npm run verify:ui-journey
```

`verify:ui-journey` 是静态旅程契约检查，用于防止响应式外壳、Next Action 类型、来源回查、首次创建字段和开发工具分层在后续改动中回退；真实交互仍需配合桌面端与移动端人工冒烟。
