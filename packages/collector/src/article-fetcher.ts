import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';
import { Readability } from '@mozilla/readability';
import { JSDOM } from 'jsdom';

export interface ArticleTextFetcher {
  fetchText(url: string): Promise<string | null>;
}

export interface ArticleFetcherOptions {
  timeoutMs?: number;
  maxBytes?: number;
  maxRedirects?: number;
  minContentLength?: number;
  allowPrivateNetwork?: boolean;
  respectRobots?: boolean;
  userAgent?: string;
}

interface TextResponse {
  status: number;
  url: string;
  contentType: string;
  text: string;
}

function normalizeHost(hostname: string): string {
  return hostname.replace(/^\[/, '').replace(/\]$/, '').toLowerCase();
}

function isPrivateIp(address: string): boolean {
  const value = normalizeHost(address);
  if (value === '::1' || value === '::' || value.startsWith('fc') || value.startsWith('fd')) return true;
  if (/^fe[89ab]/i.test(value)) return true;
  const mapped = value.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/i)?.[1];
  if (mapped) return isPrivateIp(mapped);
  if (isIP(value) !== 4) return false;
  const [a, b] = value.split('.').map(Number);
  return a === 0
    || a === 10
    || a === 127
    || (a === 100 && b >= 64 && b <= 127)
    || (a === 169 && b === 254)
    || (a === 172 && b >= 16 && b <= 31)
    || (a === 192 && b === 168)
    || a >= 224;
}

function cleanText(value: string): string {
  return value
    .replace(/\r/g, '')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n[ \t]+/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function htmlToText(html: string): string {
  if (!html.trim()) return '';
  const dom = new JSDOM(`<body>${html}</body>`);
  return cleanText(dom.window.document.body.textContent ?? '');
}

function robotsAllows(text: string, pathname: string, userAgent: string): boolean {
  const groups: Array<{ agents: string[]; disallow: string[] }> = [];
  let current: { agents: string[]; disallow: string[] } | null = null;
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.replace(/#.*$/, '').trim();
    if (!line) continue;
    const colon = line.indexOf(':');
    if (colon < 0) continue;
    const field = line.slice(0, colon).trim().toLowerCase();
    const value = line.slice(colon + 1).trim();
    if (field === 'user-agent') {
      if (!current || current.disallow.length > 0) {
        current = { agents: [], disallow: [] };
        groups.push(current);
      }
      current.agents.push(value.toLowerCase());
    } else if (field === 'disallow' && current && value) {
      current.disallow.push(value);
    }
  }
  const agent = userAgent.toLowerCase();
  const matching = groups.filter((group) => group.agents.some((name) => name === '*' || agent.includes(name)));
  return !matching.some((group) => group.disallow.some((path) => pathname.startsWith(path)));
}

/**
 * RSS 链接正文抓取器。默认拒绝本机/私网地址，并对每次重定向重新做 DNS/IP 校验，
 * 防止用户添加的公开 Feed 通过文章链接访问内网资源。
 */
export class ReadableArticleFetcher implements ArticleTextFetcher {
  private readonly timeoutMs: number;
  private readonly maxBytes: number;
  private readonly maxRedirects: number;
  private readonly minContentLength: number;
  private readonly allowPrivateNetwork: boolean;
  private readonly respectRobots: boolean;
  private readonly userAgent: string;

  constructor(options: ArticleFetcherOptions = {}) {
    this.timeoutMs = options.timeoutMs ?? 12_000;
    this.maxBytes = options.maxBytes ?? 2_000_000;
    this.maxRedirects = options.maxRedirects ?? 3;
    this.minContentLength = options.minContentLength ?? 120;
    this.allowPrivateNetwork = options.allowPrivateNetwork ?? false;
    this.respectRobots = options.respectRobots ?? true;
    this.userAgent = options.userAgent ?? 'AIKnowledgeOSBot/0.1';
  }

  async fetchText(rawUrl: string): Promise<string | null> {
    const articleUrl = await this.validateTarget(rawUrl);
    if (this.respectRobots && !(await this.allowedByRobots(articleUrl))) return null;
    const response = await this.fetchLimited(articleUrl, this.maxBytes, this.timeoutMs);
    if (response.status < 200 || response.status >= 300) return null;
    if (!/^(text\/html|application\/xhtml\+xml)(?:;|$)/i.test(response.contentType)) return null;
    const dom = new JSDOM(response.text, { url: response.url });
    const parsed = new Readability(dom.window.document).parse();
    const text = cleanText(parsed?.textContent ?? '');
    return text.length >= this.minContentLength ? text : null;
  }

  private async allowedByRobots(articleUrl: URL): Promise<boolean> {
    try {
      const robotsUrl = new URL('/robots.txt', articleUrl.origin);
      const response = await this.fetchLimited(robotsUrl, 64_000, Math.min(this.timeoutMs, 4_000));
      if (response.status < 200 || response.status >= 300) return true;
      return robotsAllows(response.text, articleUrl.pathname || '/', this.userAgent);
    } catch {
      // robots.txt 不可用时不阻塞公开文章；文章请求本身仍受 SSRF/超时/大小限制。
      return true;
    }
  }

  private async validateTarget(rawUrl: string): Promise<URL> {
    const url = new URL(rawUrl);
    if (!['http:', 'https:'].includes(url.protocol)) throw new Error('文章链接只支持 http/https');
    if (url.username || url.password) throw new Error('文章链接不能包含凭证');
    const hostname = normalizeHost(url.hostname);
    if (hostname === 'localhost' && !this.allowPrivateNetwork) throw new Error('文章链接指向本机或私网');
    if (this.allowPrivateNetwork) return url;
    const addresses = isIP(hostname)
      ? [{ address: hostname }]
      : await lookup(hostname, { all: true, verbatim: true });
    if (addresses.length === 0 || addresses.some((entry) => isPrivateIp(entry.address))) {
      throw new Error('文章链接指向本机或私网');
    }
    return url;
  }

  private async fetchLimited(initialUrl: URL, maxBytes: number, timeoutMs: number): Promise<TextResponse> {
    let current = initialUrl;
    for (let redirects = 0; redirects <= this.maxRedirects; redirects += 1) {
      current = await this.validateTarget(current.toString());
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      try {
        const response = await fetch(current, {
          redirect: 'manual',
          signal: controller.signal,
          headers: { 'User-Agent': this.userAgent, Accept: 'text/html,application/xhtml+xml,text/plain;q=0.5' },
        });
        if ([301, 302, 303, 307, 308].includes(response.status)) {
          const location = response.headers.get('location');
          if (!location || redirects === this.maxRedirects) throw new Error('文章重定向次数过多');
          current = new URL(location, current);
          continue;
        }
        const declaredLength = Number(response.headers.get('content-length') ?? 0);
        if (declaredLength > maxBytes) throw new Error('文章正文超过大小限制');
        const chunks: Uint8Array[] = [];
        let size = 0;
        if (response.body) {
          const reader = response.body.getReader();
          while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            size += value.byteLength;
            if (size > maxBytes) {
              await reader.cancel();
              throw new Error('文章正文超过大小限制');
            }
            chunks.push(value);
          }
        }
        const body = new Uint8Array(size);
        let offset = 0;
        for (const chunk of chunks) {
          body.set(chunk, offset);
          offset += chunk.byteLength;
        }
        return {
          status: response.status,
          url: current.toString(),
          contentType: response.headers.get('content-type') ?? '',
          text: new TextDecoder().decode(body),
        };
      } finally {
        clearTimeout(timer);
      }
    }
    throw new Error('文章重定向次数过多');
  }
}
