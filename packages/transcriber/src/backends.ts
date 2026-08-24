import { createHash } from 'node:crypto';
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import type { Transcript, TranscriptSegment, Transcriber } from './types';

export interface CommandResult {
  stdout: string;
  stderr: string;
}

export interface CommandRunner {
  run(command: string, args: string[], options?: { cwd?: string; timeoutMs?: number }): Promise<CommandResult>;
}

export class NodeCommandRunner implements CommandRunner {
  run(command: string, args: string[], options: { cwd?: string; timeoutMs?: number } = {}): Promise<CommandResult> {
    return new Promise((resolveRun, reject) => {
      const child = spawn(command, args, { cwd: options.cwd, windowsHide: true, shell: false });
      let stdout = '';
      let stderr = '';
      const maxOutput = 4_000_000;
      const append = (current: string, chunk: Buffer) => (current + chunk.toString('utf8')).slice(-maxOutput);
      child.stdout.on('data', (chunk: Buffer) => { stdout = append(stdout, chunk); });
      child.stderr.on('data', (chunk: Buffer) => { stderr = append(stderr, chunk); });
      const timer = setTimeout(() => {
        child.kill();
        reject(new Error(`${command} 执行超时`));
      }, options.timeoutMs ?? 30 * 60_000);
      child.on('error', (error) => {
        clearTimeout(timer);
        reject(new Error(`${command} 不可用: ${error.message}`));
      });
      child.on('close', (code) => {
        clearTimeout(timer);
        if (code === 0) resolveRun({ stdout, stderr });
        else reject(new Error(`${command} 执行失败（exit ${code ?? 'unknown'}）`));
      });
    });
  }
}

function seconds(value: string): number {
  const parts = value.split(':').map(Number);
  if (parts.some((part) => !Number.isFinite(part))) return 0;
  return parts.reduce((total, part) => total * 60 + part, 0);
}

export function parseVtt(vtt: string, videoUrl: string): Transcript | null {
  const segments: TranscriptSegment[] = [];
  const blocks = vtt.replace(/\r/g, '').split(/\n{2,}/);
  for (const block of blocks) {
    const lines = block.split('\n').filter(Boolean);
    const timingIndex = lines.findIndex((line) => line.includes('-->'));
    if (timingIndex < 0) continue;
    const [startRaw, endRaw] = lines[timingIndex].split('-->').map((part) => part.trim().split(' ')[0]);
    const text = lines.slice(timingIndex + 1).join(' ')
      .replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').trim();
    if (!text) continue;
    const start = seconds(startRaw.replace(',', '.'));
    const end = seconds(endRaw.replace(',', '.'));
    if (segments.at(-1)?.text === text) continue;
    segments.push({ start, end, text });
  }
  return segments.length ? { videoUrl, segments } : null;
}

function assertYoutubeUrl(raw: string): URL {
  const url = new URL(raw);
  const host = url.hostname.toLowerCase().replace(/^www\./, '');
  if (url.protocol !== 'https:' || !['youtube.com', 'm.youtube.com', 'youtu.be'].includes(host)) {
    throw new Error('目前只支持公开的 HTTPS YouTube 链接');
  }
  return url;
}

export interface WhisperOptions {
  ytDlpCommand?: string;
  pythonCommand?: string;
  model?: string;
  language?: string;
  device?: string;
  computeType?: string;
  maxDurationSeconds?: number;
  maxFileSize?: string;
  timeoutMs?: number;
  cacheDir?: string;
  runner?: CommandRunner;
}

/** 字幕优先；无字幕时下载 WAV，再交给 faster-whisper。 */
export class WhisperTranscriber implements Transcriber {
  readonly name = 'whisper';
  private readonly runner: CommandRunner;
  private readonly options: Required<Omit<WhisperOptions, 'runner' | 'language'>> & { language?: string };

  constructor(options: WhisperOptions = {}) {
    this.runner = options.runner ?? new NodeCommandRunner();
    this.options = {
      ytDlpCommand: options.ytDlpCommand ?? 'yt-dlp',
      pythonCommand: options.pythonCommand ?? 'python',
      model: options.model ?? 'small',
      language: options.language,
      device: options.device ?? 'auto',
      computeType: options.computeType ?? 'default',
      maxDurationSeconds: options.maxDurationSeconds ?? 7_200,
      maxFileSize: options.maxFileSize ?? '500M',
      timeoutMs: options.timeoutMs ?? 30 * 60_000,
      cacheDir: options.cacheDir ?? resolve(process.cwd(), '.data', 'transcripts'),
    };
  }

  async healthCheck(): Promise<{ ok: boolean; message: string }> {
    try {
      await this.runner.run(this.options.ytDlpCommand, ['--version'], { timeoutMs: 10_000 });
      await this.runner.run(this.options.pythonCommand, [this.pythonRunnerPath(), '--check'], { timeoutMs: 30_000 });
      return { ok: true, message: 'yt-dlp 与 faster-whisper 可用' };
    } catch {
      return { ok: false, message: '缺少 yt-dlp、Python 或 faster-whisper 运行时' };
    }
  }

  async transcribe(videoUrl: string): Promise<Transcript> {
    const normalizedUrl = assertYoutubeUrl(videoUrl).toString();
    const cachePath = this.cachePath(normalizedUrl);
    if (existsSync(cachePath)) {
      try {
        return JSON.parse(readFileSync(cachePath, 'utf8')) as Transcript;
      } catch {
        // 缓存损坏时重新生成。
      }
    }
    const workDir = mkdtempSync(join(tmpdir(), 'ai-knowledge-youtube-'));
    try {
      const subtitle = await this.trySubtitles(normalizedUrl, workDir);
      const transcript = subtitle ?? await this.transcribeAudio(normalizedUrl, workDir);
      mkdirSync(dirname(cachePath), { recursive: true });
      writeFileSync(cachePath, JSON.stringify(transcript), 'utf8');
      return transcript;
    } finally {
      rmSync(workDir, { recursive: true, force: true });
    }
  }

  private async trySubtitles(videoUrl: string, workDir: string): Promise<Transcript | null> {
    try {
      await this.runner.run(this.options.ytDlpCommand, [
        '--no-playlist', '--skip-download', '--write-subs', '--write-auto-subs',
        '--sub-langs', this.options.language ? `${this.options.language}.*` : 'zh.*,en.*',
        '--sub-format', 'vtt', '--match-filter', `duration <= ${this.options.maxDurationSeconds}`,
        '-o', join(workDir, 'subtitle.%(ext)s'), videoUrl,
      ], { cwd: workDir, timeoutMs: Math.min(this.options.timeoutMs, 120_000) });
      const file = readdirSync(workDir).find((name) => name.endsWith('.vtt'));
      return file ? parseVtt(readFileSync(join(workDir, file), 'utf8'), videoUrl) : null;
    } catch {
      return null;
    }
  }

  private async transcribeAudio(videoUrl: string, workDir: string): Promise<Transcript> {
    const result = await this.runner.run(this.options.ytDlpCommand, [
      '--no-playlist', '--match-filter', `duration <= ${this.options.maxDurationSeconds}`,
      '--max-filesize', this.options.maxFileSize, '-x', '--audio-format', 'wav', '--audio-quality', '0',
      '--print', 'after_move:filepath', '-o', join(workDir, 'audio.%(ext)s'), videoUrl,
    ], { cwd: workDir, timeoutMs: this.options.timeoutMs });
    const printed = result.stdout.trim().split(/\r?\n/).filter(Boolean).at(-1);
    const fallback = readdirSync(workDir).find((name) => name.endsWith('.wav'));
    const audioPath = printed && existsSync(printed) ? printed : fallback ? join(workDir, fallback) : '';
    if (!audioPath || !resolve(audioPath).startsWith(resolve(workDir))) throw new Error('yt-dlp 未生成有效音频文件');
    const args = [this.pythonRunnerPath(), audioPath, '--model', this.options.model, '--device', this.options.device, '--compute-type', this.options.computeType];
    if (this.options.language) args.push('--language', this.options.language);
    const transcribed = await this.runner.run(this.options.pythonCommand, args, { cwd: workDir, timeoutMs: this.options.timeoutMs });
    const parsed = JSON.parse(transcribed.stdout) as Omit<Transcript, 'videoUrl'>;
    return { ...parsed, videoUrl };
  }

  private cachePath(videoUrl: string): string {
    return join(this.options.cacheDir, `${createHash('sha256').update(videoUrl).digest('hex')}.json`);
  }

  private pythonRunnerPath(): string {
    return resolve(__dirname, '..', 'runtime', 'transcribe.py');
  }
}

export class FixtureTranscriber implements Transcriber {
  readonly name = 'fixture';

  async transcribe(videoUrl: string): Promise<Transcript> {
    return {
      videoUrl,
      language: 'zh',
      segments: [
        { start: 0, end: 2.5, text: '大家好，今天讲 DeepSeek Harness。' },
        { start: 2.5, end: 5.0, text: '它把模型的推理变成能干活的手。' },
        { start: 5.0, end: 7.2, text: '一切皆插件，按需拼装。' },
      ],
    };
  }
}
