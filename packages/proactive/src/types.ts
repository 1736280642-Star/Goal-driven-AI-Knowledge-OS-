import type { Gap } from '@ai-knowledge-os/core';
import type { Outline } from '@ai-knowledge-os/creator';

export interface HotTopic {
  text: string;
  source_ids: string[];
  reason: string;
}

export interface SopReminder {
  title: string;
  version: number;
}

export interface ProactiveDigest {
  generated_at: string;
  summary: string;
  hotTopics: HotTopic[];
  outline: Outline;
  sopReminders: SopReminder[];
  gaps: Gap[];
  preferences: Record<string, unknown>;
}
