/**
 * 无依赖分词：拉丁词（小写）+ 中文字符二元组（bigram）。
 * 中文无空格，用 bigram 近似词项，避免引入分词器依赖。
 */
export function tokenize(text: string): string[] {
  const tokens: string[] = [];
  const latin = text.toLowerCase().match(/[a-z0-9]+/g) ?? [];
  tokens.push(...latin);
  const han = text.match(/[\u4e00-\u9fff]+/g) ?? [];
  for (const seg of han) {
    if (seg.length === 1) {
      tokens.push(seg);
    } else {
      for (let i = 0; i < seg.length - 1; i++) tokens.push(seg.slice(i, i + 2));
    }
  }
  return tokens;
}

/** Jaccard 相似度（向量语义的确定性替身，真实 embedding 以同一接口替换）。 */
export function jaccard(a: string[], b: string[]): number {
  const sa = new Set(a);
  const sb = new Set(b);
  if (sa.size === 0 || sb.size === 0) return 0;
  let inter = 0;
  for (const t of sa) if (sb.has(t)) inter += 1;
  const union = new Set([...sa, ...sb]).size;
  return inter / union;
}
