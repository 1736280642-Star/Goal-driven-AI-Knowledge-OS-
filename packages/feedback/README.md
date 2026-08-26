# feedback — 反馈闭环

- **阶段**：Phase 4（Day 16–18）
- **优先级**：P1
- **复用策略**：自研（无现成）
- **依赖**：core、distiller、preference、injector
- **被依赖**：（闭环，反哺多插件）

**职责**
- 收集赞/踩/编辑 → 反哺：采集源、蒸馏规则、检索权重、画像、偏好
- 反馈仅影响本用户；编辑记忆触发重新蒸馏；数据用于个性化，不用于训练

**对外契约**：
- 旧记忆反馈：`feedback(like|dislike|edit)`；
- 内容项目行为：`recordProjectActivity(type, projectId, payload)`；
- 状态审计：`getPersonalizationSnapshot()` / `revertProjectActivity()`。

**关键文件（待建）**
```
src/
├── feedback.ts      # 赞/踩/编辑采集
├── routing.ts       # 反馈路由到各插件
└── index.ts
```

**复用来源**：自研

**验收**：用户修正后同类问题 Recall@5 提升可观测。

> 边界：单次打开、编辑、跳过不解释为长期偏好；发布、导出、进入制作和重复卡点才产生小幅状态变化。状态从未撤销事件重建，因此可解释、可回放、可撤销，不用于训练模型。
