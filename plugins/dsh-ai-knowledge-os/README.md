# KariMind DSH Plugin

KariMind 的 DeepSeek Harness Host 插件。它在同一个 Kernel 上挂载：

- `knowledge_*` 原生工具；
- `agent/pre-step` 个人记忆与偏好注入；
- `systemPrompt` 使用策略；
- `timer` 主动同步与每日摘要；
- `credentials` 按操作解析模型密钥；
- `settings` 可视化配置；
- `webServer` 驾驶舱，默认地址 `/knowledge-os/`。

安装前先在仓库根目录运行 `npm run build && npm run build:ui`。然后运行：

```bash
dsh plugin --profile web add ./plugins/dsh-ai-knowledge-os
```

配置文件只保存 `DSH_AI_OS_LLM_API_KEY` 等凭据引用名，不保存真实密钥。真实值请通过 DSH Models/credentials 界面设置。
