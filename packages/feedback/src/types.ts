export type FeedbackKind = 'like' | 'dislike' | 'edit';
import type { ActivityEvent, ActivityEventType, PersonalizationSnapshot } from '@ai-knowledge-os/core';

export type FeedbackTargetType = 'memory' | 'push' | 'asset' | 'content_project';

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

export interface ProjectActivityInput {
  userId?: string;
  projectId: string;
  type: ActivityEventType;
  payload?: Record<string, unknown>;
  createdAt?: string;
}

export interface ProjectActivityResult {
  event: ActivityEvent;
  snapshot: PersonalizationSnapshot;
}
