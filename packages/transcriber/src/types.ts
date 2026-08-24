export interface TranscriptSegment {
  start: number;
  end: number;
  text: string;
}

export interface Transcript {
  videoUrl: string;
  language?: string;
  segments: TranscriptSegment[];
}

export interface Transcriber {
  readonly name: string;
  transcribe(videoUrl: string): Promise<Transcript>;
  healthCheck?(): Promise<{ ok: boolean; message: string }>;
}
