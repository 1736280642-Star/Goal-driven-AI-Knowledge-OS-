# proactive — 主动服务引擎

- **阶段**：Phase 3（Day 13–15，端到端编排，北极星指标落地处）
- **优先级**：P0
- **复用策略**：自研编排；调度用 `timer`/`node-cron`
- **依赖**：core、collector、distiller、graph、synthesizer、preference、injector、creator
- **被依赖**：ui（读看板）、feedback

**职责**
- 定时（默认早 8 点，可调）触发：读偏好 → 检索 → 生成「今日摘要 / 目标热点 / SOP 提醒 / 素材+大纲 / 知识缺口 / 行动建议」
- **相关性优先于数量**：每条推送标注「为什么与你有关」；宁可少推不可打扰
- 推送频率/时间遵循偏好；用户反馈实时调整

**对外契约（DSH 工具）**：`proactive_digest`；内部调度器（cron 语义）

**关键文件（待建）**
```
src/
├── digest.ts        # 每日定制摘要
├── notify.ts        # 推送/提醒/建议
├── scheduler.ts     # 调度（timer.interval + node-cron + 持久化 schedule）
└── index.ts
```

**复用来源**：自研编排；调度基于 DSH `timer` + [node-cron](https://github.com/node-cron/node-cron)

**验收**：推送 Precision@5 > 80%；采纳率 > 60%；打扰率 < 20%；端到端任务完成率 > 85%。

> 边界：proactive 是「服务编排者」，不自己采集/蒸馏/合成，只调用下层插件；主动推送是生命线，相关性红线不可破。
