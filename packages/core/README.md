# core — 共享地基（schema / 存储引擎 / 配置 / 证据门控原语）

- **阶段**：Phase 0（Day 1–3）
- **优先级**：P0
- **复用策略**：复用（`better-sqlite3` + `sqlite-vec`）+ 自研 schema
- **依赖**：无（地基）
- **被依赖**：所有插件

**职责（只做共享，不做业务）**
- 类型与 schema：`Goal / SubGoal / Gap / Node / Edge / Preference / Asset / L0-L3`（对齐 PRD §5.4）
- 存储引擎封装：SQLite（结构化）+ `sqlite-vec`（向量，首选），Chroma/LanceDB 为备选实现同一接口
- 配置：`cordis.patch.yml` 参数解析（`ctx.settings.register`）
- 日志、内容哈希去重、证据门控原语（`confidence >= 0.7` 才准入库的通用判定）

**关键文件（待建）**
```
src/
├── schema.ts        # 数据模型 + zod 校验
├── storage.ts       # SQLite + 向量引擎封装（统一 StorageDomain 接口）
├── config.ts        # 配置解析与默认值
├── dedupe.ts        # 内容哈希去重
├── evidence.ts      # 证据门控原语
└── log.ts
```

**复用来源**：`better-sqlite3`、`sqlite-vec`；备选 [Chroma](https://github.com/chroma-core/chroma)、[LanceDB](https://github.com/lancedb/lancedb)

**验收**：能建库建表写入读出；schema 与 PRD 一致；证据门控原语可复用。

> 边界：core 不含任何业务逻辑，不 import 其他插件；其他插件只能通过 core 暴露的接口读写。
