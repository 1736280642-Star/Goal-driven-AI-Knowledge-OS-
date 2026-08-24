/**
 * 证据门控（PRD 独有红线）：事实/实体/关系必须挂 source + 置信度，
 * 低于阈值或缺失 source 不入库，防止 LLM 蒸馏幻觉污染知识库。
 */

export const DEFAULT_MIN_CONFIDENCE = 0.7;

export interface EvidenceGateResult {
  allowed: boolean;
  reason: 'ok' | 'low_confidence' | 'missing_source';
}

export function evidenceGate(
  confidence: number,
  sourceIds: string[],
  minConfidence: number = DEFAULT_MIN_CONFIDENCE,
): EvidenceGateResult {
  if (!sourceIds || sourceIds.length === 0) {
    return { allowed: false, reason: 'missing_source' };
  }
  if (confidence < minConfidence) {
    return { allowed: false, reason: 'low_confidence' };
  }
  return { allowed: true, reason: 'ok' };
}
