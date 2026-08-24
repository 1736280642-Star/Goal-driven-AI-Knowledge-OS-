import { homedir } from 'node:os';
import { join } from 'node:path';

/**
 * 配置层（对齐 AGENTS.md「配置示例」与「傻瓜式默认 + 可自定义」）。
 * Phase 0 只实现默认值 + 深合并 + 路径展开；
 * 后续通过 ctx.settings.register 绑定到 cordis.patch.yml。
 */

export interface Phase0Config {
  onboarding: { mode: 'guided' | 'manual' | 'skip' };
  collector: { sources: string[]; topics: string[]; fullWebSearch: boolean; schedule: string };
  storage: { path: string; vectorPath: string };
  distiller: { schedule: string; maxTokens: number; evidenceGate: { minConfidence: number } };
  graph: { maxNeighbors: number; relationTypes: string[] };
  synthesizer: { assetTypes: string[] };
  proactive: { digestTime: string; pushFrequency: string };
  preference: { tone: string; platforms: string[] };
  injector: { topK: number; includeNeighbors: boolean };
}

export const DEFAULT_CONFIG: Phase0Config = {
  onboarding: { mode: 'guided' },
  collector: { sources: ['youtube', 'x'], topics: [], fullWebSearch: false, schedule: '0 * * * *' },
  storage: { path: '~/.dsh-ai-os/memory.db', vectorPath: '~/.dsh-ai-os/vectors' },
  distiller: { schedule: '0 2 * * *', maxTokens: 8000, evidenceGate: { minConfidence: 0.7 } },
  graph: { maxNeighbors: 5, relationTypes: ['related_to', 'competes_with', 'built_on', 'cites', 'founded_by', 'discussed_in'] },
  synthesizer: { assetTypes: ['methodology', 'sop', 'workflow'] },
  proactive: { digestTime: '08:00', pushFrequency: 'daily' },
  preference: { tone: 'auto', platforms: ['youtube', 'x'] },
  injector: { topK: 5, includeNeighbors: true },
};

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function deepMerge<T>(base: T, patch: unknown): T {
  const out: any = { ...(base as any) };
  if (!isPlainObject(patch)) return out;
  for (const k of Object.keys(patch)) {
    const pv = (patch as any)[k];
    const bv = (out as any)[k];
    out[k] = isPlainObject(pv) && isPlainObject(bv) ? deepMerge(bv, pv) : pv;
  }
  return out;
}

export function loadConfig(overrides?: Partial<Phase0Config>): Phase0Config {
  return deepMerge(DEFAULT_CONFIG, overrides ?? {});
}

export function resolveStoragePath(p: string): string {
  if (p === '~' || p.startsWith('~/')) {
    return join(homedir(), p.slice(1));
  }
  return p;
}
