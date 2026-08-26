import { useState } from 'react'
import { api, type CollectionItem } from '@/lib/api'
import { useApi } from '@/hooks/useApi'
import { useAsyncAction } from '@/hooks/useAsyncAction'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { InlineError, LoadingWorkspace, PageError } from '@/components/feedback/AsyncFeedback'

const SOURCE_LABEL: Record<string, string> = {
  x: 'X', youtube: 'YouTube', wechat: '公众号', rss: 'RSS', xiaohongshu: '小红书', douyin: '抖音', manual: '手动',
}

function isToday(iso: string) {
  const date = new Date(iso)
  const now = new Date()
  return date.getFullYear() === now.getFullYear() && date.getMonth() === now.getMonth() && date.getDate() === now.getDate()
}

export default function CollectionsView() {
  const collections = useApi<{ total: number; items: CollectionItem[] }>('/api/collections')
  const sources = useApi<{ items: Array<{ id: string; name: string; url: string; enabled: boolean }> }>('/api/sources')
  const sourceAction = useAsyncAction('更新采集来源')
  const videoAction = useAsyncAction('转录并采集视频')
  const runtimeAction = useAsyncAction('检查转录运行时')
  const [todayOnly, setTodayOnly] = useState(true)
  const [feedUrl, setFeedUrl] = useState('')
  const [youtubeUrl, setYoutubeUrl] = useState('')
  const [message, setMessage] = useState<string | null>(null)
  const [transcriberStatus, setTranscriberStatus] = useState<string | null>(null)

  const items = collections.data?.items ?? []
  const filtered = todayOnly ? items.filter((item) => isToday(item.collected_at)) : items

  async function addSource() {
    if (!feedUrl.trim()) return
    const result = await sourceAction.run(() => api('/api/sources', { method: 'POST', body: JSON.stringify({ url: feedUrl.trim() }) }))
    if (result.ok) {
      setFeedUrl('')
      setMessage('RSS 来源已添加。')
      sources.refetch()
    }
  }

  async function syncSources() {
    const result = await sourceAction.run(() => api<{ stored: number; skippedDuplicate: number; errors: unknown[] }>('/api/sources/sync', { method: 'POST' }))
    if (result.ok) {
      setMessage(`同步完成：新增 ${result.data.stored} 条，跳过 ${result.data.skippedDuplicate} 条，失败 ${result.data.errors.length} 个来源。`)
      collections.refetch()
    }
  }

  async function collectYoutube() {
    if (!youtubeUrl.trim()) return
    const result = await videoAction.run(() => api<{ stored: number; skippedDuplicate: number; segments: number }>('/api/youtube/collect', {
      method: 'POST', body: JSON.stringify({ url: youtubeUrl.trim() }),
    }))
    if (result.ok) {
      setYoutubeUrl('')
      setMessage(result.data.stored ? `YouTube 转录完成：${result.data.segments} 个分段已入库。` : '该视频已经采集，无需重复处理。')
      collections.refetch()
    }
  }

  async function testTranscriber() {
    const result = await runtimeAction.run(() => api<{ ok: boolean; message: string }>('/api/transcriber/test', { method: 'POST' }))
    if (result.ok) setTranscriberStatus(result.data.message)
  }

  if (collections.status === 'loading') return <LoadingWorkspace />
  if (collections.status === 'error' && collections.error) return <PageError error={collections.error} onRetry={collections.refetch} />

  return (
    <div className="mx-auto max-w-5xl px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
      <header className="flex flex-col gap-4 border-b border-border pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="font-mono text-xs font-semibold uppercase tracking-[0.14em] text-primary">二级入口</p>
          <h1 className="font-display mt-2 text-3xl font-semibold tracking-tight">素材收件箱</h1>
          <p className="mt-2 text-base text-muted-foreground">管理采集来源和原始材料。只有进入研究包的事实才会出现在当前项目。</p>
        </div>
        <Button variant="outline" size="sm" onClick={collections.refetch}>刷新素材</Button>
      </header>

      {collections.status === 'stale' && collections.error ? <div className="mt-5"><InlineError error={collections.error} onRetry={collections.refetch} /></div> : null}

      <div className="mt-7 grid gap-5 lg:grid-cols-2">
        <section className="rounded-2xl border border-border bg-card p-5 sm:p-6" aria-labelledby="rss-title">
          <div className="flex items-start justify-between gap-4">
            <div><h2 id="rss-title" className="font-display text-lg font-semibold">RSS 来源</h2><p className="mt-1 text-sm leading-6 text-muted-foreground">添加后按计划同步，也可以立即手动更新。</p></div>
            <Button variant="outline" size="sm" onClick={() => void syncSources()} disabled={sourceAction.pending}>立即同步</Button>
          </div>
          <label htmlFor="rss-url" className="mt-5 block text-sm font-semibold">Feed 地址</label>
          <div className="mt-2 flex flex-col gap-2 sm:flex-row">
            <Input id="rss-url" value={feedUrl} onChange={(event) => setFeedUrl(event.target.value)} placeholder="https://example.com/feed.xml" />
            <Button onClick={() => void addSource()} disabled={sourceAction.pending || !feedUrl.trim()}>添加来源</Button>
          </div>
          {sources.data?.items.length ? <ul className="mt-4 divide-y divide-border border-t border-border">{sources.data.items.map((source) => <li key={source.id} className="flex items-center justify-between gap-4 py-3 text-sm"><span className="min-w-0 truncate">{source.name || source.url}</span><span className={source.enabled ? 'text-success' : 'text-muted-foreground'}>{source.enabled ? '已启用' : '已停用'}</span></li>)}</ul> : null}
        </section>

        <section className="rounded-2xl border border-border bg-card p-5 sm:p-6" aria-labelledby="youtube-title">
          <div className="flex items-start justify-between gap-4">
            <div><h2 id="youtube-title" className="font-display text-lg font-semibold">YouTube 视频</h2><p className="mt-1 text-sm leading-6 text-muted-foreground">优先读取公开字幕，无字幕时使用本地转录。</p></div>
            <Button variant="outline" size="sm" onClick={() => void testTranscriber()} disabled={runtimeAction.pending}>检查运行时</Button>
          </div>
          {transcriberStatus ? <p className="mt-3 text-sm text-muted-foreground">{transcriberStatus}</p> : null}
          <label htmlFor="youtube-url" className="mt-5 block text-sm font-semibold">视频地址</label>
          <div className="mt-2 flex flex-col gap-2 sm:flex-row">
            <Input id="youtube-url" value={youtubeUrl} onChange={(event) => setYoutubeUrl(event.target.value)} placeholder="https://www.youtube.com/watch?v=..." />
            <Button onClick={() => void collectYoutube()} disabled={videoAction.pending || !youtubeUrl.trim()}>转录并采集</Button>
          </div>
        </section>
      </div>

      {sourceAction.error ? <div className="mt-5"><InlineError error={sourceAction.error} /></div> : null}
      {videoAction.error ? <div className="mt-5"><InlineError error={videoAction.error} /></div> : null}
      {runtimeAction.error ? <div className="mt-5"><InlineError error={runtimeAction.error} /></div> : null}
      {message ? <p className="mt-5 rounded-[10px] border border-success/25 bg-success/5 px-4 py-3 text-sm text-success" aria-live="polite">{message}</p> : null}

      <section className="mt-8" aria-labelledby="collection-list-title">
        <div className="flex items-center justify-between gap-4">
          <div><h2 id="collection-list-title" className="font-display text-xl font-semibold">已采集材料</h2><p className="mt-1 text-sm text-muted-foreground">共 {items.length} 条，今日 {items.filter((item) => isToday(item.collected_at)).length} 条</p></div>
          <Button variant="ghost" size="sm" onClick={() => setTodayOnly((value) => !value)}>{todayOnly ? '查看全部' : '仅看今日'}</Button>
        </div>
        <div className="mt-4 space-y-2">
          {filtered.length ? filtered.map((item) => (
            <article key={item.id} className="flex flex-col gap-3 rounded-[12px] border border-border bg-card p-4 sm:flex-row sm:items-center">
              <span className="w-fit rounded-full border border-border px-2.5 py-1 text-xs font-semibold text-muted-foreground">{SOURCE_LABEL[item.source] ?? item.source}</span>
              <p className="min-w-0 flex-1 text-sm leading-6">{item.summary || '这条材料还没有摘要。'}</p>
              <a href={item.url} target="_blank" rel="noreferrer" className="min-h-11 shrink-0 content-center text-sm font-semibold text-primary underline-offset-4 hover:underline">查看原文</a>
            </article>
          )) : <p className="rounded-[12px] border border-dashed border-border px-4 py-8 text-center text-sm text-muted-foreground">当前筛选下没有采集材料。</p>}
        </div>
      </section>
    </div>
  )
}
