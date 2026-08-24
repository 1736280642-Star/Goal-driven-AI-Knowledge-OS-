export interface IndexedDoc {
  id: string;
  tokens: string[];
  length: number;
  tf: Map<string, number>;
}

/** 标准 BM25（k1=1.5, b=0.75），内存索引，按 docId 打分。 */
export class Bm25Index {
  private readonly k1 = 1.5;
  private readonly b = 0.75;
  private docs: IndexedDoc[];
  private byId = new Map<string, IndexedDoc>();
  private df = new Map<string, number>();
  private avgdl: number;

  constructor(docs: Array<{ id: string; tokens: string[] }>) {
    this.docs = docs.map((d) => {
      const tf = new Map<string, number>();
      for (const t of d.tokens) tf.set(t, (tf.get(t) ?? 0) + 1);
      return { id: d.id, tokens: d.tokens, length: d.tokens.length, tf };
    });
    for (const d of this.docs) this.byId.set(d.id, d);
    const total = this.docs.reduce((s, d) => s + d.length, 0);
    this.avgdl = this.docs.length ? total / this.docs.length : 0;
    for (const d of this.docs) {
      for (const t of d.tf.keys()) this.df.set(t, (this.df.get(t) ?? 0) + 1);
    }
  }

  score(queryTokens: string[], docId: string): number {
    const doc = this.byId.get(docId);
    if (!doc || this.avgdl === 0) return 0;
    const N = this.docs.length;
    let score = 0;
    for (const t of new Set(queryTokens)) {
      const df = this.df.get(t);
      if (!df) continue;
      const idf = Math.log((N - df + 0.5) / (df + 0.5) + 1);
      const tf = doc.tf.get(t) ?? 0;
      const denom = tf + this.k1 * (1 - this.b + this.b * (doc.length / this.avgdl));
      score += idf * ((tf * (this.k1 + 1)) / denom);
    }
    return score;
  }
}
