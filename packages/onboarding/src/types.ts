import type { Goal, SubGoal, Gap, L3Profile, CollectionPlan } from '@ai-knowledge-os/core';

/** 四问答案（全部可空/可跳过）。 */
export interface FourAnswers {
  identity?: string;   // Q1 基本身份
  doing?: string;      // Q2 正在做的事
  wantToTry?: string;  // Q3 想尝试的事
  goal?: string;       // Q4 想达成的目标
  deadline?: string;   // Q4 期望时间（可空）
}

export interface GrowthMilestone {
  phase: string;
  description: string;
}

export interface OnboardingResult {
  profile: L3Profile;
  goal: Goal;
  subGoals: SubGoal[];
  gaps: Gap[];
  collectionPlan: CollectionPlan;
  growthRoute: GrowthMilestone[];
}

/**
 * 画像/目标图谱/采集计划生成器接口。
 * Phase 1 提供 RuleBasedProfileGenerator（确定性，无 LLM 依赖）；
 * 真实 DSH 运行时可用 LlmProfileGenerator 包装 ctx.llm。
 */
export interface ProfileGenerator {
  readonly name: string;
  generate(answers: FourAnswers): OnboardingResult;
}
