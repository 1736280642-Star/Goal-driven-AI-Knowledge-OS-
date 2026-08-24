# Contributing to KariMind

感谢你愿意改进 KariMind。提交代码前，请先搜索已有 Issue，避免重复工作；较大的功能建议先创建 Feature Request，说明用户问题、最小方案和验收标准。

## 本地开发

```bash
npm install
npm run check
```

需要验证 PostgreSQL 分布式任务时，请将 `DSH_AI_OS_POSTGRES_URL` 指向可丢弃的测试数据库，再运行 `npm run verify:cloud`。

## Pull Request 要求

- 一个 PR 只解决一个明确问题，避免夹带无关重构。
- 新功能需补充对应验证脚本或评测用例。
- 涉及知识写入时，必须保留来源、置信度和证据门控。
- 不得提交 `.env`、Token、用户数据库、原始私人内容或运行日志。
- PR 描述应说明：问题、实现逻辑、用户影响、验证结果和已知风险。

## Commit 建议

使用简洁的 Conventional Commits，例如：

```text
feat: add rss source scheduler
fix: block private redirect targets
docs: clarify cloud deployment
```

提交贡献即表示你同意该贡献按项目的 [MIT License](./LICENSE) 发布。
