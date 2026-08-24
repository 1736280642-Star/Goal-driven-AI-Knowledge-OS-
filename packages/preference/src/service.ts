import { Database, PREFERENCE_KEYS } from '@ai-knowledge-os/core';
import { PreferenceRepo, DEFAULT_PREFERENCES } from './preference';

/**
 * 偏好服务（Phase 0 为纯 TS 门面）。
 * 每次采集/蒸馏/服务/产出前由调用方主动 get；非法 key 拦截。
 * Phase 1+ 将其包装为 DSH 服务（ctx.provide / ctx.get('preference')）注册进 cordis。
 */
export class PreferenceService {
  private repo: PreferenceRepo;

  constructor(db: Database) {
    this.repo = new PreferenceRepo(db);
  }

  /** 读取偏好；未设置时回落到默认值（傻瓜式默认）。 */
  get(userId: string, key: string): unknown {
    const v = this.repo.get(userId, key);
    return v === undefined ? (DEFAULT_PREFERENCES[key] ?? undefined) : v;
  }

  /** 显式设置偏好；非法 key 抛错。 */
  set(userId: string, key: string, value: unknown): void {
    if (!(PREFERENCE_KEYS as readonly string[]).includes(key)) {
      throw new Error(`Unknown preference key: ${key}`);
    }
    this.repo.set(userId, key, value);
  }

  /** 返回该用户全部偏好（含默认值合并）。 */
  all(userId: string): Record<string, unknown> {
    return this.repo.all(userId);
  }

  /** 一键重置为该用户默认偏好。 */
  reset(userId: string): void {
    this.repo.reset(userId);
  }
}
