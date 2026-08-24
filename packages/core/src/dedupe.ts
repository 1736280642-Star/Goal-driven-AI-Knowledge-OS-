import { createHash } from 'node:crypto';

/**
 * 内容哈希去重：采集器入库前对原文计算 sha256，重复内容不入库。
 */
export function contentHash(content: string): string {
  return createHash('sha256').update(content, 'utf8').digest('hex');
}

export function isDuplicate(existingHash: string, candidateHash: string): boolean {
  return existingHash === candidateHash;
}
