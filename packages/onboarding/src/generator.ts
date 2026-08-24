import { newId } from '@ai-knowledge-os/core';
import type { FourAnswers, OnboardingResult, ProfileGenerator, GrowthMilestone } from './types';
import type { Goal, SubGoal, Gap, L3Profile, CollectionPlan } from '@ai-knowledge-os/core';

/**
 * 确定性规则生成器（Phase 1 默认，零 LLM 依赖）。
 * 全部跳过时兜底为「通用 AI 关注者」，对齐「傻瓜式默认」。
 * 真实 LLM 生成器（LlmProfileGenerator）在 DSH 运行时包装 ctx.llm，接口一致。
 */

const STACK_HINTS: Array<[string, string[]]> = [
  ['自媒体', ['写作', '视频', '多模态']],
  ['博主', ['写作', '视频', '选题']],
  ['公众号', ['写作', '选题', '热点']],
  ['产品经理', ['RAG', 'Agent', '产品设计']],
  ['算法', ['深度学习', '大模型', '训练']],
  ['工程师', ['工程化', '推理', '部署']],
  ['转行', ['大模型基础', '项目实战']],
  ['学生', ['大模型基础', '学习路径']],
  ['研究', ['论文', '前沿', '评估']],
];

const DOMAIN_KEYWORDS = ['AI', '大模型', 'Agent', 'RAG', '多模态', '视频', '自媒体', '公众号', '安全', 'AGI', '深度学习', 'LLM', '写作', '脚本', '视频号'];

function inferTechStack(identity: string): string[] {
  for (const [kw, stack] of STACK_HINTS) {
    if (identity.includes(kw)) return stack;
  }
  return ['大模型', 'Agent'];
}

function inferLevel(identity: string): string {
  if (/(转行|在校|学生|入门|新手)/.test(identity)) return '入门';
  if (/(资深|专家|研究|算法|架构)/.test(identity)) return '进阶';
  return '通用';
}

function extractTopics(a: FourAnswers): string[] {
  const blob = [a.identity, a.doing, a.wantToTry, a.goal].filter(Boolean).join(' ');
  const lower = blob.toLowerCase();
  const matched = DOMAIN_KEYWORDS.filter((k) => lower.includes(k.toLowerCase()));
  const extra: string[] = [];
  if (a.goal && a.goal.trim()) extra.push(a.goal.trim());
  if (a.wantToTry && a.wantToTry.trim()) extra.push(a.wantToTry.trim());
  return Array.from(new Set([...matched, ...extra])).slice(0, 8);
}

function buildSubGoals(goalId: string, doing: string | undefined, wantToTry: string | undefined, goalText: string): SubGoal[] {
  const items: string[] = [];
  if (doing) items.push(`持续做好：${doing}`);
  if (wantToTry) items.push(`开始尝试：${wantToTry}`);
  items.push(`达成：${goalText}`);
  if (items.length < 3) {
    items.push('建立目标领域知识体系', '补齐知识缺口并实践');
  }
  return items.slice(0, 4).map((text) => ({ id: newId(), goal_id: goalId, text, status: 'active' }));
}

function buildGaps(goalId: string, techStack: string[]): Gap[] {
  const areas = techStack.length ? techStack : ['大模型基础', 'Agent'];
  return areas.map((a, i) => ({ id: newId(), goal_id: goalId, knowledge_area: a, level: 0, priority: areas.length - i }));
}

function buildGrowthRoute(identity: string, goalText: string): GrowthMilestone[] {
  return [
    { phase: '第 1 周', description: `围绕「${goalText}」建立采集源与知识基线` },
    { phase: '第 2-4 周', description: '补齐知识缺口，沉淀方法论与 SOP' },
    { phase: '第 2-3 月', description: `从当前身份「${identity}」向目标状态持续产出与迭代` },
  ];
}

export class RuleBasedProfileGenerator implements ProfileGenerator {
  readonly name = 'rule-based';

  generate(answers: FourAnswers = {}): OnboardingResult {
    const now = new Date().toISOString();
    const userId = 'default';
    const identity = answers.identity?.trim() || '通用 AI 关注者';
    const goalText = answers.goal?.trim() || '持续跟进 AI 前沿动态';
    const doing = answers.doing?.trim();
    const wantToTry = answers.wantToTry?.trim();

    const techStack = inferTechStack(identity);
    const goalId = newId();

    const profile: L3Profile = {
      id: newId(),
      user_id: userId,
      identity,
      level: inferLevel(identity),
      tech_stack: techStack,
      tone: 'auto',
      updated_at: now,
    };

    const goal: Goal = {
      id: goalId,
      text: goalText,
      deadline: answers.deadline?.trim() || undefined,
      status: 'active',
      parent_id: null,
    };

    const collectionPlan: CollectionPlan = {
      id: newId(),
      user_id: userId,
      sources: ['youtube', 'x'],
      topics: extractTopics(answers),
      schedule: '0 * * * *',
      priorities: techStack,
      created_at: now,
      updated_at: now,
    };

    return {
      profile,
      goal,
      subGoals: buildSubGoals(goalId, doing, wantToTry, goalText),
      gaps: buildGaps(goalId, techStack),
      collectionPlan,
      growthRoute: buildGrowthRoute(identity, goalText),
    };
  }
}
