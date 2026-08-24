export type FeedbackKind = 'like' | 'dislike' | 'edit';
export type FeedbackTargetType = 'memory' | 'push' | 'asset';

export interface FeedbackInput {
  userId?: string;
  kind: FeedbackKind;
  targetType: FeedbackTargetType;
  targetId: string;
  note?: string;
}

export interface ApplyResult {
  recorded: boolean;
  edited?: boolean;
  reopenedForDistill?: boolean;
  adjustedWeights?: { vector: number; bm25: number };
}
