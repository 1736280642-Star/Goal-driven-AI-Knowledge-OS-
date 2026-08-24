export interface ChatClient {
  readonly name: string;
  readonly model?: string;
  complete(system: string, user: string): Promise<string>;
}

export interface OpenAICompatibleOptions {
  baseUrl: string;
  model: string;
  apiKey?: string;
  resolveApiKey?: () => Promise<string | undefined>;
  timeoutMs?: number;
}

/**
 * OpenAI-compatible chat/completions client。
 * 兼容 DeepSeek、OpenAI 及本地兼容服务；密钥只从调用方注入，不记录、不回显。
 */
export class OpenAICompatibleClient implements ChatClient {
  readonly name = 'openai-compatible';
  readonly model: string;

  constructor(private options: OpenAICompatibleOptions) {
    this.model = options.model;
  }

  async complete(system: string, user: string): Promise<string> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.options.timeoutMs ?? 60_000);
    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      const apiKey = this.options.resolveApiKey ? await this.options.resolveApiKey() : this.options.apiKey;
      if (apiKey) headers.Authorization = `Bearer ${apiKey}`;
      const endpoint = `${this.options.baseUrl.replace(/\/$/, '')}/chat/completions`;
      const response = await fetch(endpoint, {
        method: 'POST',
        headers,
        signal: controller.signal,
        body: JSON.stringify({
          model: this.options.model,
          temperature: 0.1,
          response_format: { type: 'json_object' },
          messages: [
            { role: 'system', content: system },
            { role: 'user', content: user },
          ],
        }),
      });
      if (!response.ok) {
        throw new Error(`LLM request failed: HTTP ${response.status}`);
      }
      const data = await response.json() as any;
      const content = data?.choices?.[0]?.message?.content;
      if (typeof content !== 'string' || !content.trim()) {
        throw new Error('LLM response missing choices[0].message.content');
      }
      return content;
    } finally {
      clearTimeout(timer);
    }
  }
}
