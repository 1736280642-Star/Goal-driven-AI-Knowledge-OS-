import { PreferenceService } from '@ai-knowledge-os/preference';
import { InjectorService } from '@ai-knowledge-os/injector';
import type { Outline, Script, Plan, Cited } from './types';

/**
 * 创作辅助（Phase 3 规则版）：基于检索出的 Top-K 记忆组装大纲/脚本/计划，
 * 每个论点/分段/步骤都挂 source 引用，口吻读自偏好。
 * 真实 LLM 创作在 DSH 运行时用 ctx.llm 按同一接口生成，接口不变。
 */
export class CreatorService {
  constructor(private injector: InjectorService, private preference: PreferenceService) {}

  private tone(userId = 'default'): string {
    const v = this.preference.get(userId, 'tone');
    return typeof v === 'string' ? v : 'auto';
  }

  private cited(query: string, userId = 'default'): Cited[] {
    return this.injector.retrieve(query, 5).map((r) => ({ text: r.fact.content, source_ids: r.fact.source_ids }));
  }

  private async citedAsync(query: string, userId = 'default'): Promise<Cited[]> {
    return (await this.injector.retrieveAsync(query, 5, userId)).map((r) => ({ text: r.fact.content, source_ids: r.fact.source_ids }));
  }

  createOutline(query: string, userId = 'default'): Outline {
    return { kind: 'outline', title: query, tone: this.tone(userId), points: this.cited(query, userId) };
  }

  async createOutlineAsync(query: string, userId = 'default'): Promise<Outline> {
    return { kind: 'outline', title: query, tone: this.tone(userId), points: await this.citedAsync(query, userId) };
  }

  createScript(query: string, userId = 'default'): Script {
    const segments: Cited[] = [
      { text: `开场：今天聊「${query}」`, source_ids: [] },
      ...this.cited(query, userId),
      { text: '收尾：以上要点可据此展开成完整脚本', source_ids: [] },
    ];
    return { kind: 'script', title: query, tone: this.tone(userId), segments };
  }

  async createScriptAsync(query: string, userId = 'default'): Promise<Script> {
    const segments: Cited[] = [
      { text: `开场：今天聊「${query}」`, source_ids: [] },
      ...await this.citedAsync(query, userId),
      { text: '收尾：以上要点可据此展开成完整脚本', source_ids: [] },
    ];
    return { kind: 'script', title: query, tone: this.tone(userId), segments };
  }

  createPlan(query: string, userId = 'default'): Plan {
    const steps = this.cited(query, userId).map((c, i) => ({ text: `步骤 ${i + 1}: ${c.text}`, source_ids: c.source_ids }));
    return { kind: 'plan', title: query, tone: this.tone(userId), steps };
  }

  async createPlanAsync(query: string, userId = 'default'): Promise<Plan> {
    const steps = (await this.citedAsync(query, userId)).map((c, i) => ({ text: `步骤 ${i + 1}: ${c.text}`, source_ids: c.source_ids }));
    return { kind: 'plan', title: query, tone: this.tone(userId), steps };
  }
}
