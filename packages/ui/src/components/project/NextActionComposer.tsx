import type { ContentProject, UserFacingError } from '@/lib/api'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { InlineError } from '@/components/feedback/AsyncFeedback'

interface ActionFeedback {
  pending: boolean
  error: UserFacingError | null
}

interface Props {
  project: ContentProject
  feedback: ActionFeedback
  evidenceText: string
  sourceId: string
  judgmentDraft: string
  platform: string
  audience: string
  outlineDraft: string
  publishStep: 'export' | 'confirm'
  onEvidenceTextChange: (value: string) => void
  onSourceIdChange: (value: string) => void
  onJudgmentChange: (value: string) => void
  onPlatformChange: (value: string) => void
  onAudienceChange: (value: string) => void
  onOutlineChange: (value: string) => void
  onAddEvidence: () => void
  onResolveConflicts: () => void
  onSaveJudgment: () => void
  onSaveBrief: () => void
  onCompleteOutline: () => void
  onPrepareAssets: () => void
  onExport: () => void
  onPublished: () => void
}

export function NextActionComposer(props: Props) {
  const { project, feedback } = props
  const kind = project.next_action.kind

  return (
    <section className="evidence-spine rounded-2xl border border-primary/25 bg-card p-5 shadow-[0_18px_50px_-36px_rgba(67,56,202,0.55)] sm:p-7" aria-labelledby="next-action-title">
      <div data-spine-marker className="relative z-10">
        <p className="font-mono text-xs font-semibold uppercase tracking-[0.14em] text-primary">当前只做这一步</p>
        <h2 id="next-action-title" className="font-display mt-3 text-2xl font-semibold tracking-tight sm:text-[1.75rem]">{project.next_action.label}</h2>
        <p className="mt-2 max-w-2xl text-base leading-7 text-muted-foreground">{project.next_action.reason}</p>
      </div>

      <div className="relative z-10 mt-6">
        {kind === 'add_evidence' ? (
          <div className="space-y-4">
            <label className="block text-sm font-semibold" htmlFor="next-evidence-text">
              可核验事实
              <Textarea id="next-evidence-text" className="mt-2" value={props.evidenceText} onChange={(event) => props.onEvidenceTextChange(event.target.value)} placeholder="写下一条能由来源直接支持的事实" />
            </label>
            <label className="block text-sm font-semibold" htmlFor="next-source-id">
              来源链接或来源 ID
              <Input id="next-source-id" className="mt-2" value={props.sourceId} onChange={(event) => props.onSourceIdChange(event.target.value)} placeholder="粘贴原文链接，或输入素材库中的来源 ID" />
            </label>
            <Button className="w-full sm:w-auto" onClick={props.onAddEvidence} disabled={feedback.pending || !props.evidenceText.trim() || !props.sourceId.trim()}>
              {feedback.pending ? '正在加入研究包…' : '加入研究包并继续'}
            </Button>
          </div>
        ) : null}

        {kind === 'review_conflict' ? (
          <div>
            <ul className="mb-5 space-y-2 text-sm leading-6 text-destructive">
              {project.research_pack.conflicts.map((conflict) => <li key={conflict}>来源冲突：{conflict}</li>)}
            </ul>
            <Button className="w-full sm:w-auto" onClick={props.onResolveConflicts} disabled={feedback.pending}>
              {feedback.pending ? '正在更新边界…' : '已核对冲突，保留表达边界'}
            </Button>
          </div>
        ) : null}

        {kind === 'add_judgment' ? (
          <div>
            <label className="block text-sm font-semibold" htmlFor="next-core-judgment">
              你的核心判断
              <Textarea id="next-core-judgment" className="mt-2 min-h-36" value={props.judgmentDraft} onChange={(event) => props.onJudgmentChange(event.target.value)} placeholder="不是资料摘要，而是你真正想让读者记住的判断" />
            </label>
            <Button className="mt-4 w-full sm:w-auto" onClick={props.onSaveJudgment} disabled={feedback.pending || !props.judgmentDraft.trim()}>
              {feedback.pending ? '正在保存判断…' : '确认核心判断并继续'}
            </Button>
          </div>
        ) : null}

        {kind === 'set_brief' ? (
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block text-sm font-semibold" htmlFor="next-platform">
              发布平台
              <Input id="next-platform" className="mt-2" value={props.platform} onChange={(event) => props.onPlatformChange(event.target.value)} placeholder="例如：小红书、公众号、YouTube" />
            </label>
            <label className="block text-sm font-semibold" htmlFor="next-audience">
              目标受众
              <Input id="next-audience" className="mt-2" value={props.audience} onChange={(event) => props.onAudienceChange(event.target.value)} placeholder="例如：正在尝试 AI 产品的新手" />
            </label>
            <Button className="w-full sm:col-span-2 sm:w-auto" onClick={props.onSaveBrief} disabled={feedback.pending || !props.platform.trim() || !props.audience.trim()}>
              {feedback.pending ? '正在确认创作方向…' : '确认平台与受众'}
            </Button>
          </div>
        ) : null}

        {kind === 'edit_outline' ? (
          <div>
            <label className="block text-sm font-semibold" htmlFor="next-outline">
              内容结构，每行一个段落任务
              <Textarea id="next-outline" className="mt-2 min-h-56" value={props.outlineDraft} onChange={(event) => props.onOutlineChange(event.target.value)} />
            </label>
            <Button className="mt-4 w-full sm:w-auto" onClick={props.onCompleteOutline} disabled={feedback.pending || !props.outlineDraft.trim()}>
              {feedback.pending ? '正在保存并检查…' : '保存结构并进入制作'}
            </Button>
          </div>
        ) : null}

        {kind === 'prepare_assets' ? (
          <Button className="w-full sm:w-auto" onClick={props.onPrepareAssets} disabled={feedback.pending}>
            {feedback.pending ? '正在更新制作检查…' : '案例、配图或演示素材已准备'}
          </Button>
        ) : null}

        {kind === 'publish' ? (
          props.publishStep === 'export' ? (
            <Button className="w-full sm:w-auto" onClick={props.onExport} disabled={feedback.pending}>
              {feedback.pending ? '正在生成发布包…' : '导出 Markdown 发布包'}
            </Button>
          ) : (
            <div>
              <p className="mb-4 text-sm leading-6 text-success">发布包已导出。请在目标平台发布后，再记录完成。</p>
              <Button className="w-full sm:w-auto" onClick={props.onPublished} disabled={feedback.pending}>
                {feedback.pending ? '正在记录发布…' : '我已发布，完成当前项目'}
              </Button>
            </div>
          )
        ) : null}

        {kind === 'wait' || kind === 'review' ? (
          <p className="rounded-[10px] border border-border bg-muted/50 px-4 py-3 text-sm text-muted-foreground">当前没有需要提交的操作。系统会在状态变化后给出下一步。</p>
        ) : null}

        {feedback.error ? <div className="mt-4"><InlineError error={feedback.error} /></div> : null}
      </div>
    </section>
  )
}
