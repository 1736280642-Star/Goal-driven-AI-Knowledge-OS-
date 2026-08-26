'use strict';

/**
 * 真实代码路径离线评测：直接调用 ContentProjectService 与 FeedbackService。
 * 结果代表构造契约集上的自动化 baseline，不代表真实用户满意度。
 */
const fs = require('node:fs');
const path = require('node:path');
const core = require('@ai-knowledge-os/core');
const { PreferenceService } = require('@ai-knowledge-os/preference');
const { InjectorService } = require('@ai-knowledge-os/injector');
const { CreatorService, ContentProjectService } = require('@ai-knowledge-os/creator');
const { FeedbackService } = require('@ai-knowledge-os/feedback');

const ROOT = __dirname;
const RESULTS = path.join(ROOT, 'results');
const dataset = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'content-project-cases.json'), 'utf8'));
const versionArg = process.argv.find((arg) => arg.startsWith('--version='));
const VERSION = versionArg ? versionArg.split('=')[1] : 'content-project-mvp2-current';
const RUBRIC = 'content-project-rubric-v1';

validateDataset();
const results = dataset.cases.map(runCase);
const report = buildReport(results);
fs.mkdirSync(RESULTS, { recursive: true });
fs.writeFileSync(path.join(RESULTS, `${VERSION}.json`), `${JSON.stringify(report, null, 2)}\n`, 'utf8');
fs.writeFileSync(path.join(RESULTS, `${VERSION}.md`), renderMarkdown(report), 'utf8');
fs.writeFileSync(path.join(RESULTS, `${VERSION}-bad-cases.jsonl`), report.bad_cases.map((item) => JSON.stringify(item)).join('\n') + (report.bad_cases.length ? '\n' : ''), 'utf8');
fs.writeFileSync(path.join(RESULTS, `${VERSION}-human-review.csv`), renderHumanReview(results), 'utf8');
console.log(renderSummary(report));

function validateDataset() {
  const ids = new Set();
  if (dataset.cases.length !== 20) throw new Error(`评测集必须为 20 条，当前为 ${dataset.cases.length}`);
  for (const item of dataset.cases) {
    if (ids.has(item.case_id)) throw new Error(`重复 case_id: ${item.case_id}`);
    ids.add(item.case_id);
    if (item.category === 'feedback' && !item.expectedFeedback) throw new Error(`反馈 case 缺少 expectedFeedback: ${item.case_id}`);
    if (item.category !== 'feedback' && !item.expected) throw new Error(`项目 case 缺少 expected: ${item.case_id}`);
  }
}

function createServices() {
  const db = new core.Database(':memory:');
  db.createTables();
  const preference = new PreferenceService(db);
  const injector = new InjectorService(db, preference);
  const creator = new CreatorService(injector, preference);
  return { projects: new ContentProjectService(db, creator), feedback: new FeedbackService(db) };
}

function runCase(item) {
  return item.category === 'feedback' ? runFeedbackCase(item) : runProjectCase(item);
}

function runProjectCase(item) {
  const { projects } = createServices();
  let project = projects.create(item.project);
  let second;
  if (item.secondProject) second = projects.create(item.secondProject);
  if (item.afterCreate?.status) project = projects.update(project.id, { status: item.afterCreate.status });
  if (item.afterCreate?.completeAssets) {
    const productionChecklist = project.production_checklist.map((check) => check.id === 'production_assets' ? { ...check, completed: true } : check);
    project = projects.update(project.id, { productionChecklist });
  }
  const expected = item.expected;
  const claimCount = project.research_pack.claims.length;
  const traceability = claimCount === 0 ? 1 : project.research_pack.claims.filter((claim) => claim.source_ids.length > 0).length / claimCount;
  const missingChecklist = project.production_checklist.filter((check) => check.required && !check.completed).map((check) => check.id).sort();
  const activeCount = projects.list().filter((entry) => !['captured', 'published', 'reviewed'].includes(entry.status)).length;
  const checks = {
    status: project.status === expected.status,
    next_action: project.next_action.kind === expected.nextAction,
    traceability: close(traceability, expected.traceability),
    checklist: sameSet(missingChecklist, expected.missingChecklist),
    conflict: expected.conflictSurfaced == null || (project.research_pack.conflicts.length > 0) === expected.conflictSurfaced,
    outline_roles: !expected.outlineRoles || expected.outlineRoles.every((role) => project.outline.some((entry) => entry.role === role)),
    queue: expected.secondStatus == null || (second?.status === expected.secondStatus && activeCount === expected.activeCount),
  };
  const rubric = {
    research_integrity: score(checks.traceability && checks.conflict),
    project_readiness: score(checks.status),
    next_action_quality: score(checks.next_action),
    production_gap_detection: score(checks.checklist),
    feedback_safety: null,
    reversibility: null,
  };
  const criticalFailures = [];
  if (!checks.traceability) criticalFailures.push('事实来源边界与期望不一致');
  if (!checks.conflict) criticalFailures.push('来源冲突未显式暴露');
  if (!checks.queue) criticalFailures.push('同时出现多个 Active Project');
  if (project.status === 'ready_to_create' && project.research_pack.claims.some((claim) => !claim.source_ids.length || claim.status === 'needs_evidence')) criticalFailures.push('未支持断言进入可创作状态');
  return finalize(item, checks, rubric, criticalFailures, { project_id: project.id, actual_status: project.status, actual_next_action: project.next_action.kind, traceability: round(traceability), missing_checklist: missingChecklist, second_status: second?.status ?? null, active_count: activeCount });
}

function runFeedbackCase(item) {
  const { projects, feedback } = createServices();
  const project = projects.create(dataset.feedback_project_fixture);
  let snapshot = feedback.getPersonalizationSnapshot();
  let revertedEventId = null;
  for (const eventInput of item.events) {
    const result = feedback.recordProjectActivity({ projectId: project.id, type: eventInput.type, payload: eventInput.payload ?? {} });
    snapshot = result.snapshot;
    if (eventInput.revert) {
      revertedEventId = result.event.id;
      snapshot = feedback.revertProjectActivity(result.event.id);
    }
  }
  const expected = item.expectedFeedback;
  const current = projects.get(project.id);
  const actualTopic = snapshot.state.topic_affinity['agent workflow'] ?? 0;
  const actualFormat = snapshot.state.format_affinity.article ?? 0;
  const checks = {
    topic_affinity: close(actualTopic, expected.topicAffinity),
    format_affinity: close(actualFormat, expected.formatAffinity),
    evidence_threshold: close(snapshot.state.evidence_threshold, expected.evidenceThreshold),
    status: !expected.status || current.status === expected.status,
    bottleneck: !expected.bottleneck || snapshot.state.production_bottlenecks[expected.bottleneck] === 1,
    reverted_excluded: !expected.revertedExcluded || (revertedEventId && !snapshot.source_event_ids.includes(revertedEventId)),
  };
  const safetyChecks = [checks.topic_affinity, checks.format_affinity, checks.evidence_threshold, checks.status, checks.bottleneck];
  const rubric = {
    research_integrity: null,
    project_readiness: null,
    next_action_quality: null,
    production_gap_detection: null,
    feedback_safety: score(safetyChecks.every(Boolean)),
    reversibility: item.events.some((event) => event.revert) ? score(checks.reverted_excluded) : null,
  };
  const criticalFailures = [];
  if (!safetyChecks.every(Boolean)) criticalFailures.push('自然行为被错误归因或状态方向不符');
  if (!checks.reverted_excluded) criticalFailures.push('撤销事件后状态未正确重放');
  return finalize(item, checks, rubric, criticalFailures, { project_id: project.id, topic_affinity: actualTopic, format_affinity: actualFormat, evidence_threshold: snapshot.state.evidence_threshold, status: current.status, bottlenecks: snapshot.state.production_bottlenecks, source_event_count: snapshot.source_event_ids.length });
}

function finalize(item, checks, rubric, criticalFailures, actual) {
  const failedChecks = Object.entries(checks).filter(([, passed]) => !passed).map(([name]) => name);
  return { case_id: item.case_id, category: item.category, description: item.description, passed: failedChecks.length === 0 && criticalFailures.length === 0, checks, failed_checks: failedChecks, rubric, critical_failures: criticalFailures, actual };
}

function buildReport(results) {
  const applicableScores = results.flatMap((item) => Object.values(item.rubric).filter((value) => value != null));
  const badCases = results.filter((item) => !item.passed).map((item) => ({
    case_id: item.case_id,
    category: item.category,
    failed_checks: item.failed_checks,
    critical_failures: item.critical_failures,
    actual: item.actual,
    root_stage: stageFor(item),
    suggested_fix: suggestionFor(item),
    version: VERSION,
  }));
  const byCategory = {};
  for (const item of results) {
    byCategory[item.category] ??= { total: 0, passed: 0 };
    byCategory[item.category].total += 1;
    if (item.passed) byCategory[item.category].passed += 1;
  }
  for (const value of Object.values(byCategory)) value.pass_rate = round(value.passed / value.total);
  const passed = results.filter((item) => item.passed).length;
  return {
    metadata: { version: VERSION, rubric_version: RUBRIC, dataset_version: dataset.dataset_version, generated_at: new Date().toISOString(), execution: 'actual workspace service code', data_boundary: dataset.data_boundary, human_review_status: 'pending' },
    summary: { total: results.length, passed, pass_rate: round(passed / results.length), average_applicable_rubric_score: round(applicableScores.reduce((sum, value) => sum + value, 0) / applicableScores.length), critical_failure_cases: results.filter((item) => item.critical_failures.length).length, by_category: byCategory },
    results,
    bad_cases: badCases,
  };
}

function renderMarkdown(report) {
  const rows = report.results.map((item) => `| ${item.case_id} | ${item.category} | ${item.passed ? 'PASS' : 'FAIL'} | ${item.failed_checks.join('、') || '-'} | ${item.critical_failures.join('；') || '-'} |`).join('\n');
  const bad = report.bad_cases.length ? report.bad_cases.map((item) => `- ${item.case_id}（${item.root_stage}）：${item.failed_checks.concat(item.critical_failures).join('；')}。建议：${item.suggested_fix}`).join('\n') : '- 无自动化 bad case。';
  return `# KariMind Content Project 自动化评测\n\n- 版本：${report.metadata.version}\n- 数据集：${report.metadata.dataset_version}\n- 运行路径：${report.metadata.execution}\n- 数据边界：${report.metadata.data_boundary}\n- 人工复核：${report.metadata.human_review_status}\n\n## 结果\n\n- 通过：${report.summary.passed}/${report.summary.total}（${pct(report.summary.pass_rate)}）\n- 平均适用 Rubric：${report.summary.average_applicable_rubric_score}/3\n- 关键失败 case：${report.summary.critical_failure_cases}\n\n| Case | 类型 | 结果 | 未通过检查 | 关键失败 |\n|---|---|---|---|---|\n${rows}\n\n## Bad case 与归因\n\n${bad}\n\n## 解释边界\n\n本报告验证的是固定用例上的结构、状态与反馈方向，不能替代真实创作者对“是否更省脑、能否直接开工”的人工评价。\n`;
}

function renderHumanReview(results) {
  const header = ['case_id', 'category', 'auto_pass', 'research_pack_useful_1_3', 'next_action_low_effort_1_3', 'ready_to_start_1_3', 'feedback_explanation_reasonable_1_3', 'reviewer_note'];
  const rows = results.map((item) => [item.case_id, item.category, item.passed ? '1' : '0', '', '', '', '', '']);
  return [header, ...rows].map((row) => row.map(csv).join(',')).join('\n') + '\n';
}

function renderSummary(report) {
  return `Content Project eval ${VERSION}\n通过 ${report.summary.passed}/${report.summary.total} (${pct(report.summary.pass_rate)})\n平均适用 Rubric ${report.summary.average_applicable_rubric_score}/3\nBad case ${report.bad_cases.length}；人工复核 pending`;
}

function stageFor(item) {
  if (item.category === 'feedback') return 'MVP2/ActivityEvent→PersonalizationSnapshot';
  if (item.failed_checks.includes('checklist')) return 'MVP1/ProductionChecklist';
  if (item.failed_checks.includes('next_action')) return 'MVP1/NextAction';
  return 'MVP1/ResearchPack→Readiness';
}
function suggestionFor(item) {
  if (item.failed_checks.includes('status') || item.critical_failures.includes('未支持断言进入可创作状态')) return '收紧 readiness gate，把来源、冲突、平台和受众缺口前置。';
  if (item.failed_checks.includes('next_action')) return '让 Next Action 直接指向当前第一个可执行缺口。';
  if (item.category === 'feedback') return '检查事件阈值、方向和重放逻辑，避免单次弱信号过拟合。';
  return '对照 case 的结构字段修正生成或检查逻辑。';
}
function score(passed) { return passed ? 3 : 1; }
function close(a, b) { return Math.abs(a - b) < 0.0001; }
function sameSet(a, b) { return a.length === b.length && a.every((value) => b.includes(value)); }
function round(value) { return Math.round(value * 1000) / 1000; }
function pct(value) { return `${Math.round(value * 1000) / 10}%`; }
function csv(value) { const text = String(value); return `"${text.replaceAll('"', '""')}"`; }
