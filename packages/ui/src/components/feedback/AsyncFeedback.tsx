import type { ActionStatus } from '@/hooks/useAsyncAction'
import type { UserFacingError } from '@/lib/api'
import { Button } from '@/components/ui/button'

export function InlineError({ error, onRetry }: { error: UserFacingError; onRetry?: () => void }) {
  return (
    <div role="alert" className="rounded-[10px] border border-destructive/25 bg-destructive/5 px-4 py-3 text-sm">
      <p className="font-semibold text-destructive">{error.title}</p>
      <p className="mt-1 leading-6 text-foreground/75">{error.detail}</p>
      {onRetry ? <Button variant="outline" size="sm" className="mt-3" onClick={onRetry}>重新尝试</Button> : null}
    </div>
  )
}

export function PageError({ error, onRetry }: { error: UserFacingError; onRetry: () => void }) {
  return (
    <section className="mx-auto flex min-h-[55vh] max-w-xl items-center px-4 py-16 sm:px-6" aria-labelledby="page-error-title">
      <div className="w-full rounded-2xl border border-destructive/25 bg-card p-6 sm:p-8">
        <p className="font-mono text-xs uppercase tracking-[0.14em] text-destructive">连接中断</p>
        <h1 id="page-error-title" className="font-display mt-3 text-2xl font-semibold tracking-tight">{error.title}</h1>
        <p className="mt-3 text-base leading-7 text-muted-foreground">{error.detail}</p>
        <Button className="mt-6 w-full sm:w-auto" onClick={onRetry}>重新连接</Button>
      </div>
    </section>
  )
}

export function SaveStatus({ status, dirty, error }: { status: ActionStatus; dirty?: boolean; error?: UserFacingError | null }) {
  const text = status === 'pending'
    ? '保存中…'
    : status === 'error'
      ? '保存失败，内容仍在此处'
      : dirty
        ? '有未保存修改'
        : status === 'success'
          ? '已保存'
          : '内容已同步'

  return (
    <div aria-live="polite" className={status === 'error' ? 'text-sm text-destructive' : 'text-sm text-muted-foreground'}>
      <span>{text}</span>
      {error ? <span className="block mt-1">{error.detail}</span> : null}
    </div>
  )
}

export function LoadingWorkspace() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8" aria-busy="true" aria-label="正在加载当前内容项目">
      <div className="h-8 w-48 animate-pulse rounded bg-muted" />
      <div className="mt-8 grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="h-72 animate-pulse rounded-2xl bg-muted" />
        <div className="h-52 animate-pulse rounded-2xl bg-muted" />
      </div>
    </div>
  )
}
