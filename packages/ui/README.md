# ui — 认知驾驶舱（Phase 5）

- **阶段**：Phase 5（Step 1 底座已就绪；Step 2 图谱可视化 / Step 3 视觉统一待做）
- **优先级**：P1
- **架构**：独立 React 应用（Vite + Tailwind v4 + shadcn/ui），由 DSH Host 插件的 `webServer` 路由服务，数据走 JSON API（复用 12 个后端包）
- **设计方向**：见 [`docs/phase5-design.md`](../../docs/phase5-design.md)

## 技术栈

| 层 | 选型 |
|----|------|
| 框架 | React 18 + TypeScript + Vite |
| 样式 | Tailwind v4（`@tailwindcss/vite`，无 postcss 配置）+ 设计 token（CSS 变量 → `@theme inline`） |
| 组件 | shadcn/ui（Radix primitives + `cn()` + cva） |
| 图标 | 统一一家（后续 Step 2/3 接入，优先 Phosphor） |

## Design Read（dials）

`DENSITY 8 · MOTION 2 · VARIANCE 4` —— cockpit 调性：高密度（1px 分隔线、数字 `font-mono`）、低动效、可预测网格、单一 accent 明暗双模。

## 目录

```
src/
├── index.css            # Tailwind v4 + 设计 token（:root/.dark/@theme inline）
├── main.tsx · App.tsx   # 最小壳（侧栏 + 主面板，应用 token）
├── lib/utils.ts         # cn()
└── components/ui/       # shadcn 风格 Button / Card（后续按需加）
```

## 命令

```bash
npm run dev -w @ai-knowledge-os/ui      # 开发
npm run build -w @ai-knowledge-os/ui    # 构建（产出 dist/）
npm run typecheck -w @ai-knowledge-os/ui
```

> **沙箱运行注意**（本会话实测）：
> 1. 安装需 `npm install --ignore-scripts --cache .npm-cache`——跳过 esbuild 的 postinstall（`node install.js` 会 spawn 子进程，被沙箱 EPERM 拦截）。
> 2. `vite build` / `vite dev` 需要 esbuild 的 Go 二进制子进程（经管道通信），沙箱 `workspace-write` 模式会 `spawn EPERM`；**在普通终端跑即可**，或在沙箱内以 `danger-full-access` 一次性运行（已验证可产出 `dist/`）。
> 3. `tsc --noEmit` 类型检查在沙箱内可正常跑。

## 待做（Step 2 / 3）

- **Step 2**：双图谱可视化（`force-graph`/`vis-network`，7 实体 + 6 关系，`graph.queryNeighbors` 点查交互，100 节点 < 2s）。
- **Step 3**：taste-skill 视觉统一审计（单 accent 锁定、eyebrow 克制、CTA 对比度、明暗双模、`prefers-reduced-motion`）。
- 接入 DSH Host 插件的 `webServer` 路由 + JSON API。
- 落地 landing page 画风（用户后续单独定义，与 cockpit 调性分离）。
