# KariMind Content Project 评测

本目录验证新链路能否把一个想法或收藏推进为有证据、可开工、可发布的 Content Project，并验证自然行为反馈是否保守、可撤销。

## 文件

- `data/content-project-cases.json`：20 条构造契约 case；不冒充真实用户日志。
- `RUBRIC.md`：Research Pack、Readiness、Next Action、Production Checklist、Natural Feedback、Replay 的 1–3 分标准。
- `run-content-project-eval.cjs`：直接调用 workspace 真实服务的 runner。
- `results/<version>.json/.md`：版本化自动化结果。
- `results/<version>-bad-cases.jsonl`：节点归因与同集复测入口。
- `results/<version>-human-review.csv`：人工复核模板。

## 运行

```bash
npm run build
npm run eval:content-project
```

指定复测版本：

```bash
node deliverables/karimind-project-review/eval/run-content-project-eval.cjs --version=content-project-mvp2-retest-v1
```

## 解释

1. runner 先校验 20 条 case，再分别运行 `ContentProjectService` 与 `FeedbackService`。
2. case 是离线构造输入，适合回归测试，不等于真实创作者满意度。
3. 自动分只验证结构、状态、方向和撤销；体验价值必须人工复核。
4. 修改规则后用新版本名跑同一集合，保留 baseline 与 retest，比较 bad case 是否真正消失。
