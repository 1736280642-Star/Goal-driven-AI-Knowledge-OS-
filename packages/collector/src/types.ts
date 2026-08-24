/** 一条待采集/已采集的内容（归一化后的中间表示）。 */
export interface CollectedItem {
  id?: string;
  url: string;
  title?: string;
  raw_content: string;
  source: string;
  published_at?: string;
  transcript_status?: 'n/a' | 'pending' | 'done' | 'failed';
}

/** 来源适配器：关注源 / 话题监控 / 平台采集统一此接口。 */
export interface SourceAdapter {
  readonly name: string;
  fetch(): Promise<CollectedItem[]>;
}

export interface CollectResult {
  stored: number;
  skippedDuplicate: number;
  items: Array<{ id: string; url: string; source: string; goal_relevance: number }>;
}
