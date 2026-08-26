'use strict';

/**
 * MVP2 验收：从自然行为生成保守、可解释、可撤销的个性化状态，
 * 不要求用户额外填写“采用/拒绝/原因”表单。
 */
const assert = require('node:assert');
const core = require('@ai-knowledge-os/core');
const { PreferenceService } = require('@ai-knowledge-os/preference');
const { InjectorService } = require('@ai-knowledge-os/injector');
const { CreatorService, ContentProjectService } = require('@ai-knowledge-os/creator');
const { FeedbackService } = require('@ai-knowledge-os/feedback');

let passed = 0;
const ok = (name) => { passed += 1; console.log('  PASS  ' + name); };
const section = (name) => console.log('\n== ' + name + ' ==');

const db = new core.Database(':memory:');
db.createTables();
const preference = new PreferenceService(db);
const injector = new InjectorService(db, preference);
const creator = new CreatorService(injector, preference);
const projects = new ContentProjectService(db, creator);
const feedback = new FeedbackService(db);

const project = projects.create({
  signal: '做一篇 AI Agent 工作流复盘',
  title: 'AI Agent 工作流复盘',
  topicKey: 'agent workflow',
  platform: 'wechat',
  audience: 'AI 产品经理',
  format: 'article',
  coreJudgment: '工作流设计应把复杂度留给系统，把判断权留给人。',
  evidence: [
    { text: '用户连续编辑大纲比点赞更接近真实创作意图。', sourceIds: ['behavior-note-01'] },
    { text: '发布行为是强信号，但不能单独解释具体成功原因。', sourceIds: ['behavior-note-02'] },
  ],
});
const queued = projects.create({
  signal: '继续研究 Agent 工作流案例',
  title: 'Agent 工作流案例集',
  topicKey: 'agent workflow',
  platform: 'wechat',
  audience: 'AI 产品经理',
  coreJudgment: '案例应该按任务推进方式组织。',
  evidence: [
    { text: '案例 A 使用单一下一步推进。', sourceIds: ['case-a'] },
    { text: '案例 B 将反馈写回项目状态。', sourceIds: ['case-b'] },
  ],
});

section('MVP2.1 弱信号只记录，不擅自改变偏好');
feedback.recordProjectActivity({ projectId: project.id, type: 'project_opened' });
feedback.recordProjectActivity({ projectId: project.id, type: 'outline_edited' });
feedback.recordProjectActivity({ projectId: project.id, type: 'project_skipped' });
let snapshot = feedback.getPersonalizationSnapshot();
assert.strictEqual(snapshot.state.topic_affinity['agent workflow'] ?? 0, 0);
assert.strictEqual(snapshot.state.format_affinity.article ?? 0, 0);
ok('打开、编辑、单次跳过不会被过度解释为长期偏好');

section('MVP2.2 强行为形成可解释状态，并自动衔接队列');
feedback.recordProjectActivity({ projectId: project.id, type: 'stage_changed', payload: { to: 'producing' } });
feedback.recordProjectActivity({ projectId: project.id, type: 'project_exported' });
feedback.recordProjectActivity({ projectId: project.id, type: 'project_published' });
snapshot = feedback.getPersonalizationSnapshot();
assert.strictEqual(snapshot.state.topic_affinity['agent workflow'], 0.3);
assert.strictEqual(snapshot.state.format_affinity.article, 0.1);
assert.ok(snapshot.state.recent_published_topics.includes('agent workflow'));
assert.strictEqual(projects.get(project.id).status, 'published');
const next = projects.activateNext();
assert.strictEqual(next.id, queued.id);
assert.notStrictEqual(next.status, 'captured');
ok('进入制作、导出和发布形成强信号；发布后自动激活下一个待处理项目');

section('MVP2.3 重复负信号才降权，且支持事件撤销与重放');
const firstAbandon = feedback.recordProjectActivity({ projectId: queued.id, type: 'project_abandoned' });
assert.strictEqual(firstAbandon.snapshot.state.topic_affinity['agent workflow'], 0.3);
const secondAbandon = feedback.recordProjectActivity({ projectId: queued.id, type: 'project_abandoned' });
assert.strictEqual(secondAbandon.snapshot.state.topic_affinity['agent workflow'], 0.2);
const reverted = feedback.revertProjectActivity(secondAbandon.event.id);
assert.strictEqual(reverted.state.topic_affinity['agent workflow'], 0.3);
assert.ok(!reverted.source_event_ids.includes(secondAbandon.event.id));
assert.ok(feedback.listProjectActivities(queued.id, true).some((event) => event.id === secondAbandon.event.id && event.reverted_at));
ok('第一次放弃保持中性；重复放弃才小幅降权；撤销后由未撤销事件确定性重放');

section('MVP2.4 重复补证只提升质量阈值，不替用户下结论');
feedback.recordProjectActivity({ projectId: queued.id, type: 'evidence_added' });
const evidenceSnapshot = feedback.recordProjectActivity({ projectId: queued.id, type: 'evidence_added' }).snapshot;
assert.strictEqual(evidenceSnapshot.state.evidence_threshold, 0.75);
assert.ok(evidenceSnapshot.source_event_ids.length >= 1);
ok('重复补证被解释为证据质量偏好，状态保留来源事件以便审计');

section('MVP2.5 行为事件不能绕过项目状态门槛');
assert.throws(
  () => feedback.recordProjectActivity({ projectId: queued.id, type: 'project_published' }),
  /不能记录为已发布/,
);
assert.notStrictEqual(projects.get(queued.id).status, 'published');
ok('未进入制作的项目不能通过行为接口直接标记发布，单 Active Project 状态机保持一致');

console.log('\n----------------------------------------');
console.log('Content Project MVP2 验收通过：' + passed + ' 组断言全部 PASS');
console.log('----------------------------------------');
