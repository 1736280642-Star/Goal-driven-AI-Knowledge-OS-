/**
 * 目标相关度标注（Phase 1 规则版：关键词命中率）。
 * 基于采集计划 topics + priorities 做子串匹配，返回 [0,1]。
 * Phase 1+ 可替换为 LLM 语义相关度（接口不变）。
 */
export function relevanceScore(text: string, topics: string[], priorities: string[] = []): number {
  const terms = Array.from(new Set([...topics, ...priorities].filter(Boolean)));
  if (terms.length === 0) return 0.5;
  const lower = text.toLowerCase();
  let hits = 0;
  for (const t of terms) {
    if (lower.includes(String(t).toLowerCase())) hits += 1;
  }
  return Math.round((hits / terms.length) * 100) / 100;
}
