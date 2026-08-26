import { lazy, Suspense, useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'
import { ProjectWorkspace } from '@/components/project/ProjectWorkspace'
import { LoadingWorkspace } from '@/components/feedback/AsyncFeedback'

const CollectionsView = lazy(() => import('@/components/views/CollectionsView'))
const DeveloperView = lazy(() => import('@/components/views/DeveloperView'))

type View = 'workspace' | 'collections' | 'developer'

function initialDarkMode() {
  try {
    const saved = window.localStorage.getItem('karimind-theme')
    if (saved) return saved === 'dark'
  } catch {
    // 本地存储不可用时回退到系统偏好。
  }
  return window.matchMedia('(prefers-color-scheme: dark)').matches
}

export default function App() {
  const [view, setView] = useState<View>('workspace')
  const [dark, setDark] = useState(initialDarkMode)
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)

  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark)
    try { window.localStorage.setItem('karimind-theme', dark ? 'dark' : 'light') } catch { /* 无持久化时仍可切换当前会话 */ }
  }, [dark])

  function selectView(next: View) {
    setView(next)
    setMobileMenuOpen(false)
  }

  const content = view === 'workspace'
    ? <ProjectWorkspace onOpenCollections={() => selectView('collections')} />
    : view === 'collections'
      ? <CollectionsView />
      : <DeveloperView />

  return (
    <div className="flex h-dvh overflow-hidden bg-background text-foreground">
      <a href="#main-content" className="fixed left-3 top-3 z-[60] -translate-y-20 rounded-[10px] bg-foreground px-4 py-2 text-sm font-semibold text-background transition-transform focus:translate-y-0">跳到主要内容</a>

      <aside className="hidden w-60 shrink-0 flex-col border-r border-border bg-card md:flex">
        <button type="button" onClick={() => selectView('workspace')} className="flex h-18 items-center gap-3 px-5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring">
          <span className="brand-gradient h-7 w-7 shrink-0 rounded-[8px]" aria-hidden="true" />
          <span><span className="font-display block text-base font-semibold tracking-tight">KariMind</span><span className="block text-[11px] text-muted-foreground">内容项目工作台</span></span>
        </button>

        <nav aria-label="主要导航" className="px-3 py-3">
          <NavButton active={view === 'workspace'} onClick={() => selectView('workspace')} label="当前项目" description="处理唯一下一步" />
          <p className="mb-2 mt-7 px-3 font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">资料</p>
          <NavButton active={view === 'collections'} onClick={() => selectView('collections')} label="素材收件箱" description="采集与来源记录" />
        </nav>

        <div className="mt-auto space-y-2 border-t border-border p-3">
          <NavButton active={view === 'developer'} onClick={() => selectView('developer')} label="系统调试" description="图谱、偏好与旧版引导" subdued />
          <Button variant="ghost" size="sm" className="w-full justify-start" onClick={() => setDark((value) => !value)}>{dark ? '切换到浅色模式' : '切换到深色模式'}</Button>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-14 shrink-0 items-center justify-between border-b border-border bg-card px-4 md:hidden">
          <button type="button" onClick={() => selectView('workspace')} className="flex min-h-11 items-center gap-2 rounded-[8px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
            <span className="brand-gradient h-6 w-6 rounded-[7px]" aria-hidden="true" />
            <span className="font-display text-sm font-semibold">KariMind</span>
          </button>
          <Button variant="outline" size="sm" aria-expanded={mobileMenuOpen} aria-controls="mobile-navigation" onClick={() => setMobileMenuOpen((value) => !value)}>{mobileMenuOpen ? '关闭' : '菜单'}</Button>
        </header>

        {mobileMenuOpen ? (
          <div className="fixed inset-0 top-14 z-40 bg-foreground/20 md:hidden" onMouseDown={() => setMobileMenuOpen(false)}>
            <nav id="mobile-navigation" aria-label="移动端导航" className="ml-auto h-full w-[min(21rem,88vw)] border-l border-border bg-background p-4 shadow-2xl" onMouseDown={(event) => event.stopPropagation()}>
              <div className="space-y-2">
                <NavButton active={view === 'workspace'} onClick={() => selectView('workspace')} label="当前项目" description="处理唯一下一步" />
                <NavButton active={view === 'collections'} onClick={() => selectView('collections')} label="素材收件箱" description="采集与来源记录" />
              </div>
              <div className="mt-8 border-t border-border pt-4">
                <NavButton active={view === 'developer'} onClick={() => selectView('developer')} label="系统调试" description="图谱、偏好与旧版引导" subdued />
                <Button variant="ghost" className="mt-2 w-full justify-start" onClick={() => setDark((value) => !value)}>{dark ? '切换到浅色模式' : '切换到深色模式'}</Button>
              </div>
            </nav>
          </div>
        ) : null}

        <main id="main-content" className="min-h-0 min-w-0 flex-1 overflow-y-auto">
          <Suspense fallback={<LoadingWorkspace />}>{content}</Suspense>
        </main>
      </div>
    </div>
  )
}

function NavButton({
  active,
  onClick,
  label,
  description,
  subdued = false,
}: {
  active: boolean
  onClick: () => void
  label: string
  description: string
  subdued?: boolean
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-current={active ? 'page' : undefined}
      className={`w-full rounded-[10px] px-3 py-2.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${active ? 'bg-primary/8 text-primary' : subdued ? 'text-muted-foreground hover:bg-muted hover:text-foreground' : 'hover:bg-muted'}`}
    >
      <span className="block text-sm font-semibold">{label}</span>
      <span className="mt-0.5 block text-[11px] leading-4 text-muted-foreground">{description}</span>
    </button>
  )
}
