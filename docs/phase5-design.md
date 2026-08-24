# Phase 5 — 认知驾驶舱：Design Read 与设计底座

> **状态**：Step 1（Design Read + shadcn/ui 底座）已定稿；Step 2（图谱可视化）、Step 3（taste-skill 视觉统一）待做；landing page 画风由用户后续单独定义。

---

## 0. 一句话结论

**认知驾驶舱是一个「工具型 dashboard」，不是 landing page。** 用 shadcn/ui + Tailwind v4 + Vite + React 做成**独立 Web 应用**，由 DSH Host 插件通过 `webServer` 路由服务，数据走 JSON API；视觉上用 taste-skill 的「反 AI 味」基因，但**拨到 cockpit 这一端**（高密度、低动效、单 accent、明暗双模）。

---

## 1. 技术架构决策（为什么这么选）

DSH 的浏览器 UI 是一条插槽树（`sidebar` / `conversation` / `details` / `shell.overlay`）。其中 `conversation.view` 是列表插槽，可以新增视图标签页。但动态 Client 插槽只接受 `React.createElement`（无 JSX、无 bundler），与 shadcn/ui + Tailwind 的构建管线冲突。

**决策**：

| 方案 | 结论 |
|------|------|
| A. DSH 动态 Client 插槽（React.createElement） | ❌ 无法用 shadcn/ui/Tailwind/bundler |
| B. DSH 静态 client 插件（需在 DSH checkout 的 `apps/web` 里构建） | ⏳ 作为「深度集成」后续路径（embed 成视图标签页），非 MVP |
| **C. 独立 React 应用 + `webServer` 路由 + JSON API（MVP 首选）** | ✅ 本阶段 |

- `packages/ui` = 独立 Vite + React + Tailwind v4 + shadcn/ui 应用，**完全在我们自己的 workspace**。
- 一个薄薄的 DSH **Host 插件**用 `ctx.webServer.register` 服务构建产物 + 暴露 JSON API（复用 12 个后端包：`onboarding/graph/preference/proactive/feedback/...`）。
- 后端包已在 Phase 0–4 把读侧契约暴露好（`graph.queryNeighbors`、`proactive.composeDigest`、`preference.get/set` 等），UI 只做可视化，不改业务逻辑。

> 底座 = **Vite + React 18 + TypeScript + Tailwind v4（`@tailwindcss/vite`，无 postcss 配置）+ shadcn/ui（Radix primitives + `cn()`）**。

---

## 2. Design Read（dials 与方向）

**Design Read**（一句话）：

> *「这是一个面向 AI 创作者/从业者的个人认知驾驶舱——工具型 dashboard，数据密度高、动效克制、单一 accent 的明暗双模，底座 shadcn/ui + Tailwind v4。」*

**三个 dials**（对照 taste-skill，驾驶舱刻意偏离营销页默认值）：

| Dial | 营销页默认 | **驾驶舱锁定** | 理由 |
|------|-----------|---------------|------|
| `VISUAL_DENSITY` | 4 | **8（cockpit）** | 数据密集：1px 分隔线、数字一律 `font-mono`、数据区不套卡片盒 |
| `MOTION_INTENSITY` | 6 | **2（static）** | 工具界面不 cinematic，只留 `:hover`/`:active` + 状态过渡 |
| `DESIGN_VARIANCE` | 8 | **4（可预测网格）** | 稳定 12 列网格，不艺术化不对称 |

**配色（单 accent + 中性，明暗双模）**：

- 中性底：**Zinc**（浅灰阶），暗色用 off-black（`zinc-950` 系），不用纯 `#000`/`#fff`。
- **单一 accent**：去饱和**电光蓝** `hsl(224 70% 52%)`（占位，landing 画风确定后全局替换）——锁死一色，全站唯一。
- ❌ 不用 AI 紫/蓝光渐变、不堆玻璃拟态、不用 neon glow。

**字体**：

- UI 正文：**Geist Sans**（不用 Inter）。
- 数据/数字/实体：**Geist Mono**（cockpit 硬规则：数字 `font-mono`）。

**布局**：

- 工具型三栏：左窄导航（单行、高 ≤ 64px）+ 主内容 + 可选右侧详情。
- 12 列稳定网格，`max-w` 容器，分区用 `divide-y`/1px 线而非卡片盒（数据区）。

---

## 3. 视觉 Token（CSS 变量 → Tailwind v4 `@theme inline`）

```
--background       浅: zinc-50 附近 off-white  / 暗: zinc-950
--foreground       浅: zinc-900  / 暗: zinc-100
--muted / --muted-foreground
--accent           hsl(224 70% 52%)（单一 accent，占位）
--accent-foreground
--border / --ring
--card / --card-foreground（仅非数据区使用卡片）
```

实现方式见 `packages/ui/src/index.css`（`:root` + `.dark` + `@theme inline`）。

---

## 4. 页面 → 后端契约映射（后端已就绪）

| 视图 | 数据来源（已有） | 视觉要点 |
|------|----------------|---------|
| **四问引导** | `onboarding.run(answers)` | 无障碍表单（label 在上、error 在下）、单 accent CTA、反 AI 味文案 |
| **双图谱可视化**（Step 2 硬核点） | `graph.queryNeighbors` + `NodeRepo/EdgeRepo` | 7 类实体按色、6 类关系按线型；`force-graph`/`vis-network`；100 节点 < 2s；数字 `font-mono` |
| **记忆 / 偏好管理** | `preference.get/set/reset`、`L1Repo` | 高密度 table/`divide-y`；硬删除二次确认 |
| **主动服务看板** | `proactive.composeDigest` | 摘要/热点(≤3)/缺口/资产；单 accent 强调，明暗双模 |

---

## 5. 分阶段落地

1. ✅ **Step 1**：Design Read + shadcn/ui + Tailwind v4 底座，最小 App 壳。
2. ✅ **Step 2**：双图谱可视化（`d3-force` + SVG：7 实体分色 / 6 关系分线型 + 箭头、拖拽、滚轮缩放、点选高亮 + 邻居详情、`prefers-reduced-motion`）。
3. ✅ **Step 3**：taste-skill 视觉统一（见下方审计清单）。

> landing page 画风（hero/dials/bento 等）由用户**后续单独定义**，与驾驶舱的 cockpit 调性分离。

## 6. taste-skill 反 AI 味审计清单（Step 3 已应用）

| 规则 | 落地 |
|------|------|
| 不用 AI 紫/蓝光渐变 | ✅ Zinc 中性底 + 单一去饱和电光蓝 accent，无 neon glow、无渐变字 |
| 单一 accent 锁死 | ✅ `--accent` 一色，全站唯一（数据分类色除外，见下） |
| 不用 Inter | ✅ Geist Sans / Geist Mono（`--font-sans` / `--font-mono`） |
| 数字一律 `font-mono` | ✅ 指标、置信度、相关度均 `tabular-nums` |
| 明暗双模 | ✅ `:root` + `.dark` + 手动 toggle；off-black/off-white，无纯 `#000/#fff` |
| eyebrow 克制（≤1/3 分区） | ✅ 仅页头一处 mono 小标，非每节都加 |
| CTA 对比度 | ✅ accent 底 + `accent-foreground` 文字；outline/ghost 有 border/hover |
| 无 emoji / 图标统一一家 | ✅ 暂未用图标，后续统一 Phosphor |
| 空态 / 加载态 | ✅ `EmptyState`（引导/记忆视图）+ 点选前提示 |
| reduced-motion | ✅ 图 force 布局在 `prefers-reduced-motion: reduce` 时同步收敛（无动画） |
| 数据区不套卡片盒 | ✅ 指标用 `divide-y` + 1px 边框，而非卡片 |
| 数据分类色 ≠ 品牌 accent | ✅ 7 实体类型用去饱和分类色（功能必需），品牌 accent 仍是电光蓝 |

> 未覆盖（留待真实运行时）：图标库、真实图片、`prefers-reduced-transparency`、暗色模式逐段实测。
