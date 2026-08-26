import { GoalRepo, JobRunRepo, nowIso } from '@ai-knowledge-os/core';
import type { Kernel } from './kernel';

export interface SchedulerOptions {
  checkIntervalMs?: number;
  rssIntervalMs?: number;
}

export interface SchedulerTickResult {
  rss?: { stored: number; errors: number };
  digest?: { generated: boolean; query: string };
  project?: { created: boolean; id: string };
}

function localDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function isDue(lastRunAt: string | undefined, intervalMs: number, now: Date): boolean {
  if (!lastRunAt) return true;
  return now.getTime() - new Date(lastRunAt).getTime() >= intervalMs;
}

/**
 * 单进程持久化调度器：RSS 周期同步 + 用户指定时间的每日摘要。
 * job_runs 防止应用重启后同一天重复推送；多实例部署时应换成外部任务队列。
 */
export class KnowledgeScheduler {
  private timer: ReturnType<typeof setInterval> | undefined;
  private running = false;
  private jobs: JobRunRepo;
  private goals: GoalRepo;

  constructor(private kernel: Kernel, private options: SchedulerOptions = {}) {
    this.jobs = new JobRunRepo(kernel.db);
    this.goals = new GoalRepo(kernel.db);
  }

  start(): () => void {
    if (this.timer) return () => this.stop();
    void this.runDue().catch(() => undefined);
    this.timer = setInterval(() => void this.runDue().catch(() => undefined), this.options.checkIntervalMs ?? 60_000);
    return () => this.stop();
  }

  stop(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = undefined;
  }

  async runDue(now = new Date()): Promise<SchedulerTickResult> {
    if (this.running) return {};
    this.running = true;
    const out: SchedulerTickResult = {};
    try {
      const rssKey = 'rss-sync';
      const rssLast = this.jobs.get(rssKey);
      if (isDue(rssLast?.last_run_at, this.options.rssIntervalMs ?? 60 * 60_000, now)) {
        try {
          const sync = await this.kernel.sources.sync(this.kernel.getPlan());
          if (sync.stored > 0) await this.kernel.refresh();
          this.jobs.set({
            job_key: rssKey,
            last_run_at: now.toISOString(),
            status: sync.errors.length ? 'failed' : 'success',
            message: sync.errors.length ? `${sync.errors.length} source(s) failed` : null,
          });
          out.rss = { stored: sync.stored, errors: sync.errors.length };
        } catch (error) {
          this.jobs.set({ job_key: rssKey, last_run_at: now.toISOString(), status: 'failed', message: (error as Error).message });
          throw error;
        }
      }

      const digestTime = this.kernel.preference.get('default', 'digest_time');
      const target = typeof digestTime === 'string' && /^\d{2}:\d{2}$/.test(digestTime) ? digestTime : '08:00';
      const current = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
      const digestKey = `daily-digest:${localDateKey(now)}`;
      const activeGoal = this.goals.getActive();
      if (activeGoal && current >= target && !this.jobs.get(digestKey)) {
        const query = activeGoal.text;
        await this.kernel.refresh();
        let project = this.kernel.contentProjects.getActive('default') ?? this.kernel.contentProjects.activateNext('default');
        let created = false;
        if (!project) {
          project = await this.kernel.contentProjects.createAsync({
            signal: query,
            title: query,
            routeType: 'research',
            platform: String(this.kernel.preference.get('default', 'platforms') ?? ''),
          });
          created = true;
        }
        await this.kernel.proactive.generateDailyAsync(query, 'default', now);
        this.jobs.set({ job_key: digestKey, last_run_at: nowIso(), status: 'success', message: null });
        out.digest = { generated: true, query };
        out.project = { created, id: project.id };
      }
      return out;
    } finally {
      this.running = false;
    }
  }
}
