# preference — 偏好记忆

- **阶段**：Phase 0（Day 1–3，先做，被所有服务调用）
- **优先级**：P0
- **复用策略**：参考（`dsh-layered-memory` 的 persona 层）
- **依赖**：core
- **被依赖**：collector / distiller / synthesizer / proactive / creator / injector

**职责**
- 显式偏好 schema：`tone`(口吻) / `platforms`(平台) / `depth`(速览/深度) / `output_format`(推文/脚本/SOP) / `digest_time`(推送时间) / `push_frequency`(频率) / `focus_areas`(关注方向)
- 服务 `get_preferences / set_preferences / reset`；从引导与行为自动推断 + 用户显式可编辑
- 本地存储、不上传云端、用户可一键重置

**对外契约（DSH 服务）**：`preference.get()` / `preference.set(key, value)` / `preference.reset()`

**关键文件（待建）**
```
src/
├── preference.ts    # schema + CRUD + 推断规则
└── service.ts       # DSH 服务注册
```

**复用来源**：参考 `dsh-layered-memory` 的 persona 层设计（[GitHub](https://github.com/JunNanLYS/dsh-layered-memory)）

**验收**：覆盖 ≥ 6 类维度；编辑后次日服务即体现。

> 边界：preference 只存「用户偏好」，不存知识事实；每次服务前由调用方主动 `get`。
