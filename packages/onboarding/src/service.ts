import { Database, GoalRepo, SubGoalRepo, GapRepo, L3ProfileRepo, CollectionPlanRepo } from '@ai-knowledge-os/core';
import type { FourAnswers, OnboardingResult, ProfileGenerator } from './types';
import { RuleBasedProfileGenerator } from './generator';

/**
 * 四问引导服务：生成画像 + 目标图谱 + 采集计划 + 成长路线，并落库。
 * 引导 ≤ 4 问、全部可跳过；落库后 collector 读采集计划开始主动采集。
 */
export class OnboardingService {
  private generator: ProfileGenerator;
  private goalRepo: GoalRepo;
  private subGoalRepo: SubGoalRepo;
  private gapRepo: GapRepo;
  private profileRepo: L3ProfileRepo;
  private planRepo: CollectionPlanRepo;

  constructor(db: Database, generator?: ProfileGenerator) {
    this.generator = generator ?? new RuleBasedProfileGenerator();
    this.goalRepo = new GoalRepo(db);
    this.subGoalRepo = new SubGoalRepo(db);
    this.gapRepo = new GapRepo(db);
    this.profileRepo = new L3ProfileRepo(db);
    this.planRepo = new CollectionPlanRepo(db);
  }

  /** 四问引导：生成 + 落库，返回完整结果（含成长路线）。 */
  run(answers: FourAnswers = {}): OnboardingResult {
    const result = this.generator.generate(answers);
    // 单用户 MVP 同一时间只保留一个 active 目标，避免摘要随机命中旧目标。
    this.goalRepo.pauseAllActive();
    this.persist(result);
    return result;
  }

  private persist(r: OnboardingResult): void {
    this.profileRepo.insert(r.profile);
    this.goalRepo.insert(r.goal);
    for (const s of r.subGoals) this.subGoalRepo.insert(s);
    for (const g of r.gaps) this.gapRepo.insert(g);
    this.planRepo.insert(r.collectionPlan);
  }
}
