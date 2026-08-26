import { useEffect, useRef } from 'react'
import type { CollectionItem } from '@/lib/api'
import { Button } from '@/components/ui/button'

function isWebUrl(value: string) {
  return /^https?:\/\//i.test(value)
}

function sourceHost(url: string) {
  try {
    return new URL(url).hostname.replace(/^www\./, '')
  } catch {
    return '来源记录'
  }
}

export function sourceLabel(sourceId: string, source?: CollectionItem) {
  if (source?.source) return `${source.source.toUpperCase()} · ${sourceHost(source.url)}`
  if (isWebUrl(sourceId)) return sourceHost(sourceId)
  return `来源 ${sourceId.slice(0, 8)}`
}

export function SourceDrawer({
  sourceId,
  source,
  onClose,
  onOpenCollections,
}: {
  sourceId: string | null
  source?: CollectionItem
  onClose: () => void
  onOpenCollections: () => void
}) {
  const closeRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (!sourceId) return
    closeRef.current?.focus()
    function closeOnEscape(event: KeyboardEvent) {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', closeOnEscape)
    return () => window.removeEventListener('keydown', closeOnEscape)
  }, [sourceId, onClose])

  if (!sourceId) return null

  const href = source?.url || (isWebUrl(sourceId) ? sourceId : null)
  const published = source?.published_at ? new Date(source.published_at).toLocaleDateString('zh-CN') : null
  const collected = source?.collected_at ? new Date(source.collected_at).toLocaleDateString('zh-CN') : null

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-foreground/20 backdrop-blur-[2px]" onMouseDown={onClose}>
      <aside
        role="dialog"
        aria-modal="true"
        aria-labelledby="source-drawer-title"
        className="h-full w-full max-w-md overflow-y-auto border-l border-border bg-background p-5 shadow-2xl sm:p-7"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="font-mono text-xs uppercase tracking-[0.14em] text-primary">证据来源</p>
            <h2 id="source-drawer-title" className="font-display mt-2 text-xl font-semibold">{sourceLabel(sourceId, source)}</h2>
          </div>
          <Button ref={closeRef} variant="ghost" size="sm" onClick={onClose} aria-label="关闭来源详情">关闭</Button>
        </div>

        <dl className="mt-8 space-y-5 text-sm">
          <div>
            <dt className="text-muted-foreground">来源标识</dt>
            <dd className="mt-1 break-all font-mono text-xs leading-5">{sourceId}</dd>
          </div>
          {published || collected ? (
            <div className="grid grid-cols-2 gap-4">
              {published ? <div><dt className="text-muted-foreground">原文日期</dt><dd className="mt-1">{published}</dd></div> : null}
              {collected ? <div><dt className="text-muted-foreground">采集日期</dt><dd className="mt-1">{collected}</dd></div> : null}
            </div>
          ) : null}
          <div>
            <dt className="text-muted-foreground">已保存摘要</dt>
            <dd className="mt-2 rounded-[10px] border border-border bg-muted/50 p-4 leading-6">
              {source?.summary || '本地素材库中没有找到这条来源的摘要。仍可通过下方入口查看原文或前往素材收件箱核对。'}
            </dd>
          </div>
        </dl>

        <div className="mt-8 flex flex-col gap-2 sm:flex-row">
          {href ? (
            <Button asChild>
              <a href={href} target="_blank" rel="noreferrer">查看原文</a>
            </Button>
          ) : null}
          <Button variant="outline" onClick={() => { onClose(); onOpenCollections() }}>打开素材收件箱</Button>
        </div>
      </aside>
    </div>
  )
}
