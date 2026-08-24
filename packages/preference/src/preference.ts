import { Database } from '@ai-knowledge-os/core';

/**
 * 偏好记忆仓储层（显式偏好，本地存储，不上传云端）。
 * 7 个维度：tone / platforms / depth / output_format / digest_time / push_frequency / focus_areas
 */

export const DEFAULT_PREFERENCES: Record<string, unknown> = {
  tone: 'auto',
  platforms: ['youtube', 'x'],
  depth: 'digest',
  output_format: 'outline',
  digest_time: '08:00',
  push_frequency: 'daily',
  focus_areas: [],
};

export class PreferenceRepo {
  constructor(private db: Database) {}

  set(userId: string, key: string, value: unknown): void {
    this.db.run(
      'INSERT OR REPLACE INTO preferences (user_id, key, value, updated_at) VALUES (?, ?, ?, ?)',
      userId, key, JSON.stringify(value), new Date().toISOString(),
    );
  }

  get(userId: string, key: string): unknown | undefined {
    const r = this.db.get<{ value: string }>('SELECT value FROM preferences WHERE user_id = ? AND key = ?', userId, key);
    if (!r) return undefined;
    try {
      return JSON.parse(r.value);
    } catch {
      return r.value;
    }
  }

  all(userId: string): Record<string, unknown> {
    const out: Record<string, unknown> = { ...DEFAULT_PREFERENCES };
    for (const r of this.db.all<{ key: string; value: string }>('SELECT key, value FROM preferences WHERE user_id = ?', userId)) {
      try {
        out[r.key] = JSON.parse(r.value);
      } catch {
        out[r.key] = r.value;
      }
    }
    return out;
  }

  reset(userId: string): void {
    this.db.run('DELETE FROM preferences WHERE user_id = ?', userId);
  }
}
