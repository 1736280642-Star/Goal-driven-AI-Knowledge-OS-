import { XMLParser } from 'fast-xml-parser';
import type { CollectedItem, SourceAdapter } from './types';
import { htmlToText, ReadableArticleFetcher } from './article-fetcher';
import type { ArticleTextFetcher } from './article-fetcher';

function firstText(v: unknown): string | undefined {
  if (v == null) return undefined;
  if (typeof v === 'string') return v.trim() || undefined;
  if (typeof v === 'number') return String(v);
  if (typeof v === 'object') {
    const t = (v as any)['#text'];
    if (typeof t === 'string') return t.trim() || undefined;
    if (typeof t === 'number') return String(t);
  }
  return undefined;
}

function linkOf(it: any): string | undefined {
  const link = it.link;
  if (typeof link === 'string') return link.trim() || undefined;
  if (link && typeof link === 'object') {
    const href = link['@_href'] ?? link.href;
    if (typeof href === 'string') return href.trim() || undefined;
  }
  return undefined;
}

/** 解析 RSS 2.0 / Atom 为统一 CollectedItem 列表。 */
export function parseRss(xml: string): CollectedItem[] {
  let doc: any;
  try {
    doc = new XMLParser({ ignoreAttributes: false, trimValues: true }).parse(xml);
  } catch {
    return [];
  }
  const channel = doc?.rss?.channel ?? doc?.feed ?? {};
  const raw = channel.item ?? channel.entry ?? [];
  const list = Array.isArray(raw) ? raw : [raw];
  return list
    .map((it: any) => ({
      url: linkOf(it) ?? '',
      title: firstText(it.title),
      raw_content: htmlToText(firstText(it['content:encoded']) ?? firstText(it.description) ?? firstText(it.summary) ?? ''),
      source: 'rss',
      published_at: firstText(it.pubDate) ?? firstText(it.published) ?? firstText(it.updated),
    }))
    .filter((i: CollectedItem) => i.url && i.raw_content);
}

/** 真实 RSS 来源适配器：运行时 fetch 拉取；沙箱验证用本地 fixture，不走网络。 */
export class RssSourceAdapter implements SourceAdapter {
  readonly name = 'rss';

  constructor(private url: string, private articleFetcher: ArticleTextFetcher = new ReadableArticleFetcher()) {}

  async fetch(): Promise<CollectedItem[]> {
    const res = await fetch(this.url);
    if (!res.ok) throw new Error(`RSS fetch ${res.status}: ${this.url}`);
    const xml = await res.text();
    const items = parseRss(xml);
    const enriched: CollectedItem[] = [];
    const concurrency = 4;
    for (let offset = 0; offset < items.length; offset += concurrency) {
      const batch = items.slice(offset, offset + concurrency);
      enriched.push(...await Promise.all(batch.map(async (item) => {
        try {
          const article = await this.articleFetcher.fetchText(item.url);
          return article ? { ...item, raw_content: article } : item;
        } catch {
          return item;
        }
      })));
    }
    return enriched;
  }
}
