# 生产化 1–6 实施与运维说明

本文记录六项生产边界的实现逻辑、底层原因、用户影响和降级路径，供后续部署、排错和迭代复用。

## 1. 真实 LLM 蒸馏

- 实现：OpenAI-compatible Chat Completions 客户端；蒸馏结果仍经过逐字证据与置信度门控；API/UI 提供不回显地址或密钥的健康检查。
- 原因：模型负责理解，证据门控负责约束事实，不能把“调用了模型”等同于“结果可信”。
- 用户影响：配置模型后获得语义蒸馏；未配置时明确显示规则模式，核心链路仍可使用。
- 运维：使用 `DSH_AI_OS_LLM_*`；凭证仅从进程环境或 DSH credential resolver 按调用解析，不入库、不进响应。

## 2. RSS 正文采集

- 实现：RSS/Atom 解析后并发抓取条目链接，使用 Readability 提取正文，失败自动回退 Feed 内容。
- 原因：Feed 摘要不足以支撑可靠蒸馏，但任一文章失败不能拖垮整个来源。
- 用户影响：知识内容更完整；遇到付费墙、反爬或正文异常时仍保留摘要。
- 安全：遵守 `robots.txt`，限制超时、大小和重定向；每次跳转重新做 DNS/私网检查，防止 SSRF。

## 3. 真实 Embedding

- 实现：OpenAI-compatible Embeddings；按 `fact_id + provider + model + content_hash` 缓存；真实余弦相似度与 BM25 混合排序。
- 原因：词项重叠不能冒充语义检索；内容哈希缓存可避免重复计费。
- 用户影响：配置后可命中无字面重合的相关事实；服务失败时自动回退词项检索，不阻断对话。
- 运维：使用 `DSH_AI_OS_EMBEDDING_*`，切换模型时会生成对应新缓存。

## 4. YouTube 与 Whisper

- 实现：`yt-dlp` 优先获取字幕；无字幕时下载受时长/大小限制的音频，调用内置 Python 入口和 `faster-whisper`；结果按 URL 缓存。
- 原因：字幕成本最低且速度最快，Whisper 只应作为回退；外部命令使用参数数组执行，避免 shell 注入。
- 用户影响：一个入口完成转录、采集、刷新；环境缺依赖时健康检查给出具体下一步。
- 运维：安装 `yt-dlp`、Python、`faster-whisper` 并设置 `DSH_AI_OS_TRANSCRIBER=whisper`；临时音频完成后删除。

## 5. DSH Host 深度集成

- 实现：原生 DSH 插件注册 `knowledge_*` tools；`agent/pre-step` 自动注入记忆；复用 DSH credential、timer、webServer，并将驾驶舱挂到 `/knowledge-os/`。
- 原因：薄 MCP 只能被主动调用，无法覆盖自动记忆注入、统一凭证和同进程生命周期。
- 用户影响：在 DSH 内无需手工拼接上下文或另开服务；设置变更按 DSH 生命周期重启生效。
- 运维：插件位于 `plugins/dsh-ai-knowledge-os`；本机 `web` profile 已安装。插件与嵌入 API 共用同一个 kernel，避免双写 SQLite。

## 6. PostgreSQL 与分布式调度

- 实现：`@ai-knowledge-os/cloud` 提供 PostgreSQL 共享数据面；`pg-boss` 提供来源扫描、单源采集、刷新、每日摘要四类队列。
- 原因：多实例不能只共享队列而各写本地 SQLite，否则任务不重复但知识会分叉。数据和调度必须一起共享。
- 用户影响：单机仍默认 SQLite；需要扩容时切换 cloud worker，多个实例竞争领取任务，不要求额外 Redis。
- 可靠性：事务级 advisory lock 保护迁移；任务使用单例键、指数退避、执行超时、死信队列和运行记录；新内容采集成功后自动排队刷新。
- 隔离：事实通过 L0 归属用户，图谱节点使用 `user_id + name` 唯一键，摘要、资产、来源和计划均按用户隔离。
- 运维：配置 `DSH_AI_OS_POSTGRES_*`、`DSH_AI_OS_*_CRON` 后运行 `npm start -w @ai-knowledge-os/cloud`。可用 `redriveDeadLetters()` 有界重放死信。

## 验收矩阵

| 边界 | 自动验收 | 仍需部署方确认 |
|---|---|---|
| LLM | 本地 OpenAI-compatible fixture + 证据门控 | 真实供应商额度、延迟、模型质量 |
| RSS | 本地 HTTP Feed/正文 + SSRF/回退路径 | 目标站点 robots、付费墙和许可 |
| Embedding | 无字面重合语义命中 + 缓存 | 真实模型维度、价格和吞吐 |
| YouTube | VTT 解析 + fixture 全链路 | 本机 `yt-dlp`/Whisper 性能、平台条款 |
| DSH Host | 真实 Host 启动、工具注册、页面与健康接口 | 长期运行稳定性和目标 profile 权限 |
| PostgreSQL | PostgreSQL 16 容器、幂等迁移、双 worker 单例执行 | 备份、监控、连接池和容量规划 |

## 常用验证

```bash
npm run typecheck
npm run verify
npm run eval:retrieval
npm run eval:scenarios
npm run build:ui
DSH_AI_OS_POSTGRES_URL=postgresql://... npm run verify:cloud
```

`verify:cloud` 必须指向可丢弃的测试数据库；它会创建随机 schema，不读取或打印连接凭证。
