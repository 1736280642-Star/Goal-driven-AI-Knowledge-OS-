import type { Transcript, Transcriber } from './types';

/** 校验转录结果：非空、字段类型合法、时间戳单调递增。 */
export function validateTranscript(t: Transcript): void {
  if (!t || !Array.isArray(t.segments) || t.segments.length === 0) {
    throw new Error('转录结果为空或缺少 segments');
  }
  let prev = -1;
  for (const s of t.segments) {
    if (typeof s.start !== 'number' || typeof s.end !== 'number' || typeof s.text !== 'string') {
      throw new Error('分段字段类型非法');
    }
    if (s.start < prev || s.end < s.start) {
      throw new Error('时间戳非单调递增或起止非法');
    }
    prev = s.start;
  }
}

export class TranscriberService {
  constructor(private backend: Transcriber) {}

  async healthCheck(): Promise<{ ok: boolean; message: string }> {
    return this.backend.healthCheck
      ? this.backend.healthCheck()
      : { ok: true, message: `${this.backend.name} 转录后端可用` };
  }

  async transcribe(videoUrl: string): Promise<Transcript> {
    const t = await this.backend.transcribe(videoUrl);
    validateTranscript(t);
    return t;
  }
}
