# KariMind 前端完整用户旅程审查

目的：按 Senior UI/UX Product Designer Skill 的 Mode 2 全量审查与 Mode 10 实施 Brief，给出当前前端从首访到发布后的整改方向。

## 1. 审查范围与边界

- 产品依据：`PRD.md` v2.0，核心是一个 Active Content Project 和一个 Next Action。
- 代码范围：`packages/ui` 的页面、基础组件、图谱、数据请求与状态处理。
- 运行态范围：使用隔离临时数据库和构造内容，跑通首访、创建项目、补两条证据、补核心判断、进入制作、确认素材、采集、图谱、偏好、引导、390px 移动端和 API 离线恢复。
- 自动验证：`npm run typecheck:ui` 通过。
- 限制：未读取真实用户数据，未做真实用户研究，未做屏幕阅读器实测，未做完整键盘人工验收，未做 200% 缩放人工验收。评分是启发式专家判断，不是用户满意度或业务指标。

## 2. Product Understanding

KariMind 是 AI 科技内容创作者的研究与生产工作台。用户的核心任务不是管理知识图谱或配置系统，而是把一个想法或收藏推进为有证据、可开工、可发布的 Content Project。

主用户是同时做研究、写作和发布的个人创作者。她通常时间碎片化，不想学习内部状态机，也不希望审核一组选题。产品最重要的体验承诺是：打开后只理解当前项目，并完成一个清楚的下一步。

## 3. Assumptions

- Assumption: 当前 UI 是内部可运行原型，不是公开营销站。
- Assumption: 桌面是当前主要生产场景，移动端至少需要支持捕获、查看 Next Action 和完成轻量确认。
- Assumption: 图谱、模型连接和偏好 JSON 是后台能力，不应成为主旅程的同级入口。
- Assumption: 用户需要查看来源原文或来源详情，才能完成事实采用判断。

## 4. 5-Second First Impression

| 问题 | 首访判断 |
|---|---|
| 这是什么 | 能看出是 KariMind，但五个并列导航更像通用知识管理后台，不能立即确认它是内容项目工作台。 |
| 为谁服务 | 首屏没有明确写出 AI 科技内容创作者，只有创建卡片中的示例提供弱线索。 |
| 我现在能做什么 | 可以创建内容项目，但同时看到采集、图谱、偏好、引导，主任务被分散。 |
| 什么最先吸引注意 | 桌面端是空白面积和页面标题，不是创建入口或 Next Action。 |
| 是否足够可信 | 证据意识和“创作者保留判断”的文案有可信基础，但内部英文状态、不可点击来源、原始错误会削弱信任。 |

## 5. Scores

| 维度 | 分数 | Band | 一句话原因 |
|---|---:|---|---|
| UX | 54 | Failing | 离线时把失败误呈现成“暂无项目”，Next Action 也没有直接承载动作。 |
| UI | 71 | Weak | 组件基础一致，但大面积空白、过密小字、等权卡片和原始状态让产品仍像工程原型。 |
| Visual Hierarchy | 57 | Failing | 五个主导航与多张等权卡片竞争，唯一下一步没有成为唯一视觉和操作焦点。 |
| Mobile | 28 | Failing | 390px 下 224px 固定侧栏保留，主内容被压缩到约 166px，核心任务不可用。 |
| Accessibility | 48 | Failing | 核心输入依赖 placeholder，图谱只能指针操作，多个状态色低于 4.5:1，触控目标偏小。 |
| Trust and Credibility | 55 | Failing | 来源不可直接回查、保存值伪装为 placeholder、失败状态误报为空状态。 |
| Conversion | 56 | Failing | 首次激活要求同时理解项目、平台、受众和五个模块，主链路的下一步不够直接。 |
| Design System | 68 | Weak | 已有语义色和基础组件，但缺少 textarea、状态、导航、来源、空态和响应式规范。 |
| Interaction Design | 43 | Failing | 多数 mutation 无可恢复错误反馈，离线状态错误，缺少脏状态、保存成功、撤销和明确加载状态。 |
| Modern UI Style Fit | 64 | Weak | 中性底色方向合适，但“认知驾驶舱 + AI 紫色”仍覆盖了内容生产和证据工作台的定位。 |
| Overall Readiness | 49 | Failing | 移动端和离线恢复存在 Critical，核心来源回查与 Next Action 仍未形成可交付闭环。 |

## 6. Executive Summary

当前 UI 已经把后端 Content Project 能力接到了页面上，但前端信息架构仍停留在历史“认知驾驶舱”。这不是简单的视觉不统一，而是产品定位和导航模型不一致。

最先整改的不是换色或增加动效，而是四件事：

1. 把首页收敛为一个 Active Project 和一个可直接完成的 Next Action。
2. 修复移动端与离线状态，避免主任务不可用或状态被误判。
3. 把来源、创作者判断、AI 组织内容做成可辨认、可回查的信任界面。
4. 把采集、图谱、偏好、模型连接降级为后台能力或二级入口。

## 7. What Already Works

- “系统负责材料组织，创作者保留观点判断”与 PRD 的人机边界一致，应保留并强化。
- Readiness Gate 的缺口能以自然语言暴露，没有伪装成“已就绪”。
- 研究包、核心判断、内容结构、生产检查已覆盖主链路的关键对象。
- 基础色使用 CSS 语义变量，按钮、输入框和卡片已有复用入口。
- 暗色模式、`prefers-reduced-motion` 图谱处理和明确的 API 演示状态说明，体现了状态意识。
- 构造用例可以从创建推进到 `producing`，说明服务契约和主状态机已有可用基础。

## 8. Critical Problems

### C1. 移动端核心旅程不可用

- 位置：应用壳的固定侧栏与主内容布局。
- 问题：390px 视口仍保留 224px 固定侧栏，主内容只剩约 166px。标题断裂，卡片、输入框、来源地址和 CTA 被压缩。
- 影响：移动端用户不能可靠查看或完成 Next Action，直接阻断捕获和轻量推进。
- 修复：小于 768px 时移除固定侧栏，改为 56px 顶栏和底部单一主操作。主内容宽度为 100%，左右 padding 16px。Next Action 固定在底部但不得覆盖内容。
- 严重度：Critical。
- 置信度：Observed。

### C2. 请求失败被误呈现为“暂无 Active Project”

- 位置：`ContentProjectView` 的 `data?.project ?? null` 与错误渲染。
- 问题：API 离线后，页面展示创建空状态和原始 `Failed to fetch`。用户无法区分“没有项目”和“项目读取失败”。
- 影响：破坏状态可信度。用户可能重复创建、以为数据丢失，或不知道如何恢复。
- 修复：为 `loading / success-empty / success-data / error / stale-data` 建立互斥状态。错误态保留上次成功数据，显示“无法连接本地服务，当前内容未更新”，提供“重试”和诊断指引，不展示创建空态。
- 严重度：Critical。
- 置信度：Observed。

### C3. 事实“有 source_ids”但界面不可有效回查

- 位置：研究与证据卡片的事实状态和来源文本。
- 问题：来源以 11px 原始字符串拼接展示，不是链接、来源卡片或可展开详情。若 source_id 是内部 ID，用户无法从 UI 回到证据。
- 影响：产品最重要的“事实可追溯”承诺在用户触点没有完成，创作者不能做事实采用判断。
- 修复：每条 claim 增加来源 chips，至少显示站点名、标题、日期和“查看原文”。点击打开来源抽屉，呈现摘录、来源 URL、冲突和被哪些大纲项引用。无来源时显示明确阻断状态。
- 严重度：Critical。
- 置信度：Observed。

## 9. High Impact Findings

### H1. Next Action 是提示，不是动作容器

- 位置：项目顶部的“唯一下一步”卡片与页面下方表单和按钮。
- 问题：Next Action 只显示 label 和 reason。真正操作有时在下方证据卡，有时在大纲卡，有时在页面底部。例如“检查并编辑内容结构”时，用户还需要自行找到 textarea 和“进入制作”。
- 影响：把系统已经做出的流程判断重新交给用户定位，违背一个 Next Action 的核心承诺。
- 修复：Next Action 卡直接渲染对应控件和一个主 CTA。其他模块默认折叠为摘要。完成后卡片原地切换到下一个 Action，并保留“查看刚才修改”的可撤销入口。
- 严重度：High Impact。
- 置信度：Observed。

### H2. 首次创建提前替用户“确认”平台和受众

- 位置：无项目创建卡的默认平台和受众输入。
- 问题：平台和受众预填具体值，创建时直接提交。用户只输入想法也会被系统视为已确认 brief。
- 影响：Readiness Gate 的“已确认平台和受众”可能只是默认值，不是用户判断，造成错误的 ready 状态和不合适的大纲。
- 修复：首次创建只要求想法或链接。平台和受众作为后续 Next Action，让用户确认建议值，明确“系统建议”和“已确认”的区别。
- 严重度：High Impact。
- 置信度：Observed。

### H3. 保存后的核心判断被放进 placeholder

- 位置：核心判断 textarea。
- 问题：保存后 `value` 被清空，已保存内容成为 placeholder。看起来像已有可编辑文本，实际聚焦后必须从头重写。
- 影响：用户可能误以为内容仍在输入框中，修改时丢失上下文，也无法判断保存状态。
- 修复：textarea 始终绑定已保存值和草稿值。显示 `已保存 / 保存中 / 未保存 / 保存失败`。支持撤销到上个版本，不用 placeholder 展示持久化内容。
- 严重度：High Impact。
- 置信度：Observed。

### H4. 历史信息架构覆盖当前主链路

- 位置：主导航的“当前项目、采集、图谱、记忆与偏好、引导”。
- 问题：五个入口被赋予相同权重，其中三个是后台能力或一次性流程。
- 影响：新用户需要先理解系统结构，才能理解内容项目。产品从“一个下一步”退回通用后台。
- 修复：一级入口收敛为“工作台”。把快速捕获放在全局输入，把素材收件箱和历史放到二级抽屉，把图谱隐藏为来源关系视图，把引导改成首访状态，把模型和偏好放入设置。
- 严重度：High Impact。
- 置信度：Observed。

### H5. 交互失败和保存结果缺少可恢复反馈

- 位置：保存判断、保存 brief、补证据、保存大纲、更新状态、偏好保存。
- 问题：多数 mutation 只有 `finally`，没有可见错误处理。共享 `busy` 让多个无关按钮一起 disabled。成功反馈也不一致。
- 影响：本地服务或模型失败时，用户不知道什么已保存、什么可重试，容易重复操作或放弃。
- 修复：每个 action 使用独立 mutation 状态。错误文案包含“发生了什么、已保留什么、下一步怎么做”。保留用户输入，提供原位重试。成功使用内联状态，不依赖短暂 toast。
- 严重度：High Impact。
- 置信度：Observed。

### H6. 图谱只能用指针交互

- 位置：`GraphCanvas` 的 SVG `<g>` 节点。
- 问题：节点没有 button、tabIndex、role、可访问名称或键盘事件，拖动和平移也没有等价控制。
- 影响：键盘和屏幕阅读器用户无法使用图谱。移动端手势也缺乏可发现的替代操作。
- 修复：图谱不再作为主导航。若保留，提供可键盘操作的节点列表、搜索、方向键或按钮式邻居导航，并让可视图谱作为增强视图。
- 严重度：High Impact。
- 置信度：Observed from code。

### H7. 偏好页面鼓励编辑内部数据格式

- 位置：`Object.entries(prefs)` 生成的英文 key 和 JSON 字符串输入框。
- 问题：用户看到 `tone / platforms / digest_time` 等内部字段，需要理解并编辑 JSON。
- 影响：与“从自然行为学习，不制造反馈表单”冲突，也容易产生格式错误。
- 修复：默认不展示原始偏好。改成“系统目前这样理解你”，以中文说明结论、证据事件、置信度和撤销入口。只有明确可控项使用选择控件，调试 JSON 放到开发模式。
- 严重度：High Impact。
- 置信度：Observed。

## 10. Medium Impact Findings

### M1. 首访引导与项目创建彼此平行

- 位置：永久“引导”导航与当前项目空状态。
- 问题：用户不知道先做四问还是先创建项目，四问表单空值也可提交。
- 影响：增加激活路径分叉，生成空画像的风险较高。
- 修复：移除永久引导入口。首次创建后只在需要时询问一项上下文。若保留完整引导，至少要求核心字段、显示步骤和跳过后果。
- 严重度：Medium Impact。
- 置信度：Observed。

### M2. 卡片全部等权，核心内容没有工作区层级

- 位置：项目页面四张全宽 Card。
- 问题：项目摘要、研究、判断和检查使用相同边框与视觉权重，Next Action 与历史信息同时展开。
- 影响：扫描成本高，桌面端在 4xl 宽屏产生大面积空白，长页面仍需要频繁滚动。
- 修复：桌面改为 720px 主任务列和 320px 上下文列。主列只展开当前任务，上下文列放项目状态、证据摘要和完成条件。
- 严重度：Medium Impact。
- 置信度：Observed。

### M3. 内部状态码和微小等宽字暴露工程实现

- 位置：`researching · v1`、`supported`、来源字符串、10px 和 11px 元信息。
- 问题：用户需要翻译状态码，重要来源和状态信息字号过小。
- 影响：降低可读性和完成感，移动端尤其明显。
- 修复：状态改为“研究中、可开工、制作中、已发布”。版本号进入活动记录。元信息桌面不低于 13px，移动端正文不低于 16px。
- 严重度：Medium Impact。
- 置信度：Observed。

### M4. 状态颜色不满足正文对比度

- 位置：白底上的 amber-600、rose-500、emerald-500 和 green-600 文本。
- 问题：实算对比度约为 3.19:1、3.67:1、2.54:1、3.30:1，低于正文 4.5:1。
- 影响：低视力和强光环境用户难以读取错误、冲突和成功信息。
- 修复：使用更深的语义色，并始终配合图标和文字标签。颜色不作为唯一状态信号。
- 严重度：Medium Impact。
- 置信度：Observed from tokens and calculated。

### M5. 发布后没有完成闭环

- 位置：“记录已发布”后的项目切换。
- 问题：发布事件会激活下一个项目或回到空状态，但 UI 没有完成摘要、发布记录、撤销或下一项目解释。
- 影响：用户不知道刚才的项目去了哪里，也看不到系统从哪些行为学习。
- 修复：发布后展示短暂 Completion State：已记录、导出物、学习事件、可撤销时间窗、下一项目被激活的原因。然后进入新的唯一 Next Action。
- 严重度：Medium Impact。
- 置信度：Likely from code path。

## 11. Polish Findings

- Card 默认 hover 阴影，但大多数 Card 不可点击，会产生错误的交互暗示。
- 按钮同时混用 pill 和 medium radius，没有以层级或用途解释差异。
- 主题切换不读取系统偏好，也没有持久化用户选择。
- 页面刷新按钮的必要性过高，正常工作流应由 mutation 后的确定性状态更新承担。
- Logo 的 AI 渐变可以保留，但不要继续扩展为大面积紫色渐变或“sparkle”视觉。

## 12. 完整用户旅程整改

| 阶段 | 当前体验 | 目标体验 | 最小整改 |
|---|---|---|---|
| 首访 | 五个主导航，创建与四问并列 | 一眼知道这是内容项目工作台 | 只展示一个捕获输入和两种示例，不要求平台受众 |
| Capture | 当前项目创建与采集页割裂 | 想法或链接都进入同一入口 | 全局捕获框识别文本或 URL，系统路由到 Active 或后台队列 |
| Research | 手填事实和 source_id，来源不可回查 | 每条事实可核验、冲突可处理 | 来源抽屉、claim 状态中文化、补证动作内嵌在 Next Action |
| Shape | 判断和大纲在同一大文本区 | 明确区分我的观点、证据、过渡 | 结构化 outline block，角色标签和来源绑定 |
| Ready | 检查项全部展开，多数 disabled | 只处理第一个真实缺口 | Next Action 直接呈现缺口控件，系统已验证项折叠 |
| Act | Next Action 与真正按钮分离 | 一个任务、一处操作、一种结果 | 顶部和移动底部共用一个 Action Composer |
| Publish | 导出与记录发布并列 | 先拿到发布包，再确认外部完成 | 导出发布包为主操作，记录发布为后续确认，也允许标注外部已发布 |
| Learn | 原始偏好 JSON | 可解释、可撤销的系统理解 | 展示自然语言推断、来源事件和撤销，不要求填原因 |
| Continue | 直接切换或回空态 | 清楚结束旧项目并解释新项目 | 完成摘要后激活下一项目，只展示新 Next Action |

## 13. Modern UI Style Fit

推荐方向：Editorial Minimalism 作为内容工作区基础，结合 Swiss Modernism 的网格纪律，再使用 AI-Native UI 的来源、生成状态和撤销模式。

选择理由：

- 内容和证据是主角，界面 chrome 应退后。
- 产品需要高信任和高可读性，平面色、清楚网格和稳定文字层级更适合。
- AI 感不应来自大面积紫色渐变，而应来自透明的生成状态、来源绑定、可撤销和人机边界。
- 视觉和布局应先分两次迁移：先修主链路和状态，再统一表层 token，降低回归风险。

应避免：

- Bento Grid 作为主工作流：线性任务会被网格切碎。
- Heavy Glassmorphism 或 Aurora：降低长文本可读性，并增加移动端性能成本。
- Cyberpunk 和过度 Dark Premium：会把研究工作台推向技术演示感。
- 大面积 AI 紫色渐变和 sparkle：会暗示能力，而不是证明来源与边界。

## 14. Design System Recommendations

### 14.1 Tokens

| Token | 建议值 | 角色 |
|---|---|---|
| `color-bg` | `#F7F8FA` | 页面背景 |
| `color-surface` | `#FFFFFF` | 任务和内容表面 |
| `color-text-primary` | `#111827` | 标题和正文 |
| `color-text-secondary` | `#4B5563` | 次要信息，白底满足 4.5:1 |
| `color-action` | `#4338CA` | 唯一主操作 |
| `color-action-hover` | `#3730A3` | 主操作 hover |
| `color-border` | `#D1D5DB` | 结构边界 |
| `color-success` | `#15803D` | 成功文字与图标 |
| `color-warning` | `#A16207` | 待确认文字与图标 |
| `color-danger` | `#B91C1C` | 错误与冲突 |

- 字体：单一 sans，`16 / 18 / 20 / 24 / 32` 为主要层级，元信息最低 13px。
- 间距：4px 基础，使用 `4 / 8 / 12 / 16 / 24 / 32 / 48`。
- 圆角：`6 / 10 / 16`，pill 仅用于状态 chip，不用于所有按钮。
- 阴影：默认无阴影，只有浮层和 sticky action 使用一个轻量 elevation。

### 14.2 Core Components

- `AppShell`: 桌面窄导航或无侧栏，移动端顶栏。
- `NextActionComposer`: 标题、原因、输入、单一 CTA、loading、error、success、undo。
- `ProjectHeader`: 项目名、中文阶段、保存状态，不展示内部版本号。
- `EvidenceClaim`: claim、状态、来源 chips、冲突、引用位置。
- `SourceDrawer`: 来源标题、站点、日期、摘录、原文链接。
- `OutlineBlock`: 角色、文本、source_ids、拖动替代按钮、错误状态。
- `ReadinessSummary`: 已满足折叠，当前缺口展开。
- `SystemStatus`: 离线、降级、规则模式，只在相关时出现。
- `CompletionState`: 发布记录、导出物、撤销和下一项目解释。

每个可交互组件至少定义 default、hover、focus-visible、active、disabled、loading、error 和 success 中适用的状态。

## 15. Improved Design Direction

### Desktop

1. 顶部 64px：KariMind、快速捕获、系统状态、设置。
2. 主体最大宽度 1120px：720px 主任务列，320px 上下文列，间距 32px。
3. 主任务列顶部固定 NextActionComposer，只展开当前任务所需控件。
4. 下方按当前阶段展示正在工作的内容，其他部分折叠为摘要。
5. 右侧显示项目阶段、完成条件、来源计数和最近保存，不提供平行主操作。

### Mobile

1. 顶部 56px，只显示项目名和更多菜单。
2. 单列，左右 16px，正文至少 16px。
3. Next Action 放在首屏，并提供 44px 以上主 CTA。
4. 长任务时底部 sticky CTA，高度不超过视口 12%，为内容保留安全区。
5. 采集使用全宽单输入，图谱和高级设置不出现在主导航。

### Information Architecture

- 一级：工作台。
- 全局动作：捕获想法或链接。
- 二级：素材收件箱、已发布、设置。
- 项目内部：当前任务、证据、结构、制作检查，通过渐进展开呈现。
- 调试入口：图谱、模型连接、原始偏好，仅在开发模式。

## 16. Universal Implementation Brief

### 16.1 Project Goal

把当前多模块知识后台改造成一个围绕 Active Content Project 和 Next Action 的内容生产工作台。

范围内：应用壳、当前项目、首访捕获、研究证据、结构、制作检查、错误状态、移动端、可解释偏好入口。

范围外：修改后端状态机、增加新平台、自动发布、重做图算法。

### 16.2 Target User

主要用户是个人 AI 科技内容创作者。桌面用于深度生产，手机用于快速捕获、查看下一步和轻量确认。用户理解内容创作，但不应理解内部 schema、版本号或状态码。

### 16.3 Screen Goal

工作台的单一任务：让用户看见并完成当前 Content Project 的第一个真实缺口。

### 16.4 Design Style

Editorial Minimalism 内容底座，Swiss 网格，AI-Native 来源与状态模式。避免装饰性 AI 视觉和多卡片 dashboard。

### 16.5 Information Architecture

内容分为：项目身份、唯一下一步、当前工作对象、完成条件、来源详情、系统状态。除当前下一步外的信息默认只读或折叠。

### 16.6 Section Order

1. Project Header。
2. Next Action Composer。
3. 当前阶段工作区。
4. Readiness Summary。
5. Activity 与撤销。
6. 二级来源详情或设置抽屉。

### 16.7 Component Requirements

| Component | Purpose | States | Behavior | Accessibility |
|---|---|---|---|---|
| NextActionComposer | 完成当前缺口 | default, focus, loading, error, success, disabled | 原地提交并切换到下一 action | h2 标题，错误与字段关联，成功用 live region |
| EvidenceClaim | 查看事实与证据边界 | supported, conflicting, needs-evidence, loading | 展开来源和引用位置 | 状态不只用颜色，来源是可聚焦链接 |
| OutlineBlock | 编辑结构项 | default, focus, dirty, saving, error, saved | 保留 role 和 source_ids | 真实 label，键盘可排序或提供上移下移 |
| StickyPrimaryAction | 移动端主操作 | default, active, loading, disabled | 不覆盖正文，提交防重复 | 44px 以上，focus 3:1 |
| ErrorState | 可恢复失败 | initial, stale-data, retrying, recovered | 保留数据和草稿，原位重试 | 自动聚焦摘要只用于提交失败 |

### 16.8 Design Tokens

使用 14.1 的颜色、字号、间距、圆角和 elevation。所有页面不得直接使用框架的 `amber-500 / rose-500 / emerald-500` 作为正文色。

### 16.9 Content Requirements

- `唯一下一步` 改为阶段化动词，例如“补一条独立来源”“确认这条核心判断”“检查并进入制作”。
- 状态码改为中文用户语言。
- 错误文案必须包含原因、已保留内容和下一步。
- 来源显示标题或站点，不把 URL 或内部 ID 当作主要标签。
- 已保存内容不能放在 placeholder。

### 16.10 Interaction States

- 所有 mutation 独立 loading，禁止重复提交但不锁死无关模块。
- 保存失败保留输入，提供重试。
- 离线时保留最后成功状态，禁止显示空态。
- 首次空态和搜索无结果、请求失败严格分开。
- 发布后展示 Completion State 和撤销入口。

### 16.11 Responsive Rules

| Breakpoint | 规则 |
|---|---|
| 360px | 单列，16px padding，16px 正文，44px 目标，无固定侧栏，无水平滚动 |
| 768px | 顶栏，主内容单列或窄上下文抽屉 |
| 1024px | 720px 主列加 280至320px 上下文列 |
| 1440px | 最大内容宽 1120px，正文行长 45至75 字符，不扩大空白卡片 |

### 16.12 Accessibility Requirements

- 正文 4.5:1，大字、控件和 focus 3:1，符合 WCAG 2.2 AA。
- 所有字段有持久可见 label 和程序关联。
- 所有交互可键盘完成，图谱有列表替代。
- 页面一个 h1，CardTitle 改为正确的 h2 或 h3。
- 移动端触控目标实际 44px，控件间至少 8px。
- 状态不只靠颜色；motion 尊重 `prefers-reduced-motion`。

### 16.13 Performance Considerations

- 工作台首屏不等待图谱渲染。
- Next Action 和项目摘要优先呈现，来源详情按需加载。
- 图谱与高级设置拆分 lazy route。
- 不引入重 blur、背景动画或大图资产。

### 16.14 QA Checklist

- [ ] 无项目、加载、离线、读取失败和有项目状态互斥。
- [ ] 360px、390px、768px、1024px、1440px 无水平滚动或内容遮挡。
- [ ] 当前 Next Action 在首屏可见，且真正控件和 CTA 在同一组件内。
- [ ] 两条事实均可从 claim 打开来源详情和原文。
- [ ] 判断和大纲保存显示 dirty、saving、saved、error。
- [ ] 核心流程可只用键盘完成。
- [ ] 完成屏幕阅读器、200% 缩放和灰度检查。
- [ ] 发布后能看到完成摘要、撤销和下一项目解释。

### 16.15 Acceptance Criteria

- [ ] 用户输入一个想法即可创建项目，不会因预填值自动确认平台和受众。
- [ ] 每个状态下只呈现一个高强调主 CTA，且与 `next_action.kind` 一致。
- [ ] API 离线时不出现“暂无 Active Project”，已有数据和草稿保持可见。
- [ ] 在 390px 宽度下主内容占满可用宽度，所有核心输入和按钮可正常使用。
- [ ] 所有 claim 至少显示一个可访问的来源入口；无来源 claim 被明确阻断。
- [ ] 核心判断保存后仍在 textarea 的 value 中，可直接继续编辑。
- [ ] 所有正文状态色达到 4.5:1，所有控件和 focus 达到 3:1。
- [ ] 图谱不阻塞首屏，并为键盘和屏幕阅读器提供等价列表路径。

## 17. Prioritized Rollout

### P0: 先恢复产品承诺

1. 修复移动壳和离线错误状态。
2. 把 Next Action 变成 action composer。
3. 修复核心判断 value、独立 mutation 状态和保存反馈。
4. 给来源建立可点击回查路径。
5. 首次创建只收想法或链接，平台和受众延后确认。

### P1: 收敛信息架构

1. 移除图谱、偏好、引导的一级入口。
2. 重构项目页为主任务列和上下文列。
3. 结构化 outline role 与 source_ids。
4. 增加发布 Completion State 和撤销说明。
5. 把偏好改成可解释推断，而不是 JSON 编辑器。

### P2: 统一视觉和质量门槛

1. 落地 token 与语义状态色。
2. 补齐组件状态、heading 语义和触控目标。
3. 完成键盘、屏幕阅读器、200% 缩放、灰度和真实手机测试。
4. 让 1至3 名真实创作者各完成 2至3 个项目，观察中断点，再决定是否保留图谱和完整引导。

## 18. 风险与验证建议

- 不要在同一版本同时大改信息架构和视觉表层。先做 P0 主链路，再迁移 token，便于定位回归。
- 不要把启发式评分当成真实用户结果。真正需要验证的是：首访是否知道先做什么、完成 Next Action 是否还会寻找按钮、证据是否足以支持采用判断、发布后是否理解系统学习了什么。
- 图谱可以作为后台能力继续复用，但当前没有证据表明它应该占用一级导航。
- 第一轮真实测试只需围绕三个任务：创建项目、补证据并形成结构、导出并记录发布。每次记录卡住位置和需要解释的内部词。
