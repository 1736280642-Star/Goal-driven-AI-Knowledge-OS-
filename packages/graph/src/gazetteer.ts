import type { NodeType } from './types';

/** 规则版实体词典（Phase 2 确定性抽取；真实 LLM 抽取走 LlmGraphBuilder）。 */
export interface GazetteerEntry {
  name: string;
  type: NodeType;
  aliases?: string[];
}

export const ENTITY_GAZETTEER: GazetteerEntry[] = [
  { name: 'GPT-4o', type: '产品', aliases: ['GPT4o', 'GPT4'] },
  { name: 'Claude 3.5', type: '产品', aliases: ['Claude'] },
  { name: 'DeepSeek', type: '机构' },
  { name: 'OpenAI', type: '机构' },
  { name: 'Anthropic', type: '机构' },
  { name: 'Transformer', type: '概念' },
  { name: 'Agent', type: '概念' },
  { name: 'RAG', type: '概念' },
  { name: '大模型', type: '概念' },
  { name: '多模态', type: '概念' },
  { name: '深度学习', type: '概念' },
  { name: 'AGI 安全', type: '概念' },
];
