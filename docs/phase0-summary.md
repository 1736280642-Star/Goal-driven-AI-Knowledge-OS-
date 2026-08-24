# Phase 0 开发阶段总结

> **阶段**：Phase 0 — 地基 + 接缝验证（对应 `DEVELOPMENT_PLAN.md` §2）
> **状态**：✅ 已完成并验收通过
> **验收结论**：`verify-phase0.cjs` 9 组断言全部 PASS；DSH 6 接缝 5 确认可用、1 修正为自建调度。

---

## 一、目标回顾

按开发文档，Phase 0 要完成：**0.1 接缝验证 → 0.2 环境锁定 → 0.3 core 包 → 0.4 preference 包**，验收标准为：

- 接缝清单全部「已用 / 已替代」
- core 能建库建表写入读出
- preference 可读写

## 二、完成内容

### 0.1 接缝验证 ✅
对当前运行中的 DSH（v0.1.0-rc.7）用 Inspect 工具实查 Host Service / Event 目录，产出 [`docs/seam-verification.md`](./seam-verification.md)。关键结论：

| 项 | 结果 |
|----|------|
| 工具注册 / 存储域 / 系统提示注入 / 前置事件 / Web 检索抓取 / LLM / 凭据 / 进程 / Web 路由 / 定时器 / 设置 | ✅ 11 项原生可用 |
| 调度器 `ctx.scheduler` | ❌ 不存在，改为 `ctx.timer` + 自建 cron 语义 |
| `agent/pre-step` | ✅ 实为 **waterfall**，可改写每步输入 messages |

### 0.2 环境锁定 ✅
| 项 | 版本/结论 |
|----|----------|
| Node.js | v24.15.0（满足 PRD ≥ 22.16） |
| DSH | 0.1.0-rc.7（满足 PRD ≥ 0.1.0-rc.7） |
| npm | 11.12.1（工作区管理；pnpm 未在 PATH，见决策 3） |
| git | 2.53.0.windows.1 |
| 工作区 | npm workspaces（`packages/*`），`pnpm-workspace.yaml` 已备 |

### 0.3 core 包 ✅
`packages/core`：schema（zod）+ 存储引擎（node:sqlite）+ 类型化仓储 + 配置 + 去重 + 证据门控 + 日志。产出 9 个源文件，构建零错误。

### 0.4 preference 包 ✅
`packages/preference`：偏好 schema + `PreferenceRepo`（set/get/all/reset）+ `PreferenceService`（默认兜底 + 非法 key 拦截）。构建零错误。

## 三、验收结果

运行 `node scripts/verify-phase0.cjs`：

| # | 验收项 | 结果 |
|---|--------|------|
| 1 | 建库建表（11 张表：goals/sub_goals/gaps/nodes/edges/preferences/assets/l0_items/l1_facts/l2_scenes/l3_profiles） | ✅ |
| 2 | 目标图谱读写（Goal 写入/读取/更新状态） | ✅ |
| 3 | 实体图谱读写（Node/Edge，别名与 source_ids JSON 往返） | ✅ |
| 4 | L0/L1 读写（哈希去重查找 + 事实写入） | ✅ |
| 5 | 内容哈希去重（sha256） | ✅ |
| 6 | 证据门控（低置信度/缺来源拦截，达标放行） | ✅ |
| 7 | 配置（默认 + 深合并覆盖 + `~` 路径展开） | ✅ |
| 8 | 偏好读写（set/get/all/reset + 默认兜底 + 非法 key 拦截） | ✅ |
| 9 | 文件持久化（关闭重开仍可读） | ✅ |

**结论：Phase 0 验收通过，9 组断言全部 PASS。**

## 四、关键技术决策（本次落定）

| # | 决策 | 理由 |
|---|------|------|
| 1 | **存储引擎用 Node 内置 `node:sqlite`**（非 better-sqlite3） | 零原生编译、零运维，契合「本地优先」；向量层 sqlite-vec/Chroma/LanceDB 以同一接口在 Phase 1+ 接入 |
| 2 | **TypeScript + tsc 编译到 CommonJS** | 与 AGENTS.md `.ts` 约定一致；CJS 输出 require 可靠，零 ESM 扩展名坑 |
| 3 | **npm workspaces（pnpm 未在 PATH，仅备 `pnpm-workspace.yaml`）** | npm 在 PATH 且可用；pnpm 后续可无缝切换 |
| 4 | **npm 缓存重定向到 workspace 内 `.npm-cache`** | 沙箱禁止写 `AppData\Local\npm-cache`（EPERM），`.npmrc` 固化 `cache=.npm-cache` |
| 5 | **数组字段以 JSON TEXT 存储，repo 层序列化** | SQLite 无原生数组，避免引入 JSON1 扩展复杂度 |
| 6 | **偏好默认兜底（get 未设置返回默认值）** | 对齐「傻瓜式默认」原则 |
| 7 | **Phase 0 仅实现最小 repo 集（Goal/Node/Edge/L0/L1），其余表 DDL 已建、repo 随消费方补齐** | 避免超前实现无人消费的代码 |

## 五、遗留与下一步（Phase 1 入口）

1. **调度器**：Phase 1 collector 引入 `node-cron`（或 `ctx.timer` + 持久化 schedule）。
2. **向量层**：Phase 1 distiller/injector 需要 embedding 时，接入 `sqlite-vec`（或 Chroma/LanceDB）。
3. **DSH 服务注册**：`PreferenceService` 目前是纯 TS 门面，Phase 1 包装为 DSH 服务（`ctx.provide`/`ctx.get('preference')`）挂进 cordis。
4. **补齐 repo**：sub_goals / gaps / assets / l2_scenes / l3_profiles 的 repo 随 Phase 1/2 消费方实现。
5. **首次引导闭环**：onboarding → 生成画像/目标图谱/采集计划 → 写 core 存储。

## 六、本次产出文件清单

```
package.json · tsconfig.base.json · pnpm-workspace.yaml · .npmrc · .gitignore（更新）
scripts/verify-phase0.cjs
docs/seam-verification.md · docs/phase0-summary.md（本文）
packages/core/{package.json, tsconfig.json, src/{schema,storage,repos,config,dedupe,evidence,log,util,index}.ts}
packages/preference/{package.json, tsconfig.json, src/{preference,service,index}.ts}
```
