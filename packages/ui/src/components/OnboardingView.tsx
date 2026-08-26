import { FormEvent, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { api, toUserFacingError, type UserFacingError } from '@/lib/api'
import { useApi } from '@/hooks/useApi'
import { InlineError } from '@/components/feedback/AsyncFeedback'

interface OnboardingStatus {
  profile?: { identity: string; level: string; tech_stack: string[] }
  goal?: { text: string; deadline?: string }
  collectionPlan?: { topics: string[]; priorities: string[] }
}

interface OnboardingResult extends OnboardingStatus {
  growthRoute: Array<{ phase: string; description: string }>
}

const FIELDS = [
  { key: 'identity', label: '你是谁？', placeholder: '例如：AI 产品新人、AI 自媒体创作者' },
  { key: 'doing', label: '你正在做什么？', placeholder: '例如：在做 RAG 产品，同时运营公众号' },
  { key: 'wantToTry', label: '你想尝试什么？', placeholder: '例如：想开始做 YouTube 视频' },
  { key: 'goal', label: '你想达成什么目标？', placeholder: '例如：3 个月形成稳定的 AI 内容产出系统' },
] as const

export function OnboardingView() {
  const current = useApi<OnboardingStatus>('/api/onboarding')
  const [answers, setAnswers] = useState<Record<string, string>>({})
  const [deadline, setDeadline] = useState('')
  const [result, setResult] = useState<OnboardingResult | null>(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<UserFacingError | null>(null)

  async function submit(event: FormEvent) {
    event.preventDefault()
    setSaving(true)
    setError(null)
    try {
      const data = await api<OnboardingResult>('/api/onboard', {
        method: 'POST',
        body: JSON.stringify({ answers: { ...answers, deadline } }),
      })
      setResult(data)
      current.refetch()
    } catch (e) {
      setError(toUserFacingError(e, '生成旧版知识计划'))
    } finally {
      setSaving(false)
    }
  }

  const status = result ?? current.data
  return (
    <section className="rounded-2xl border border-border bg-card p-5 sm:p-6">
      <h2 className="font-display text-xl font-semibold tracking-tight">旧版四问引导</h2>
      <p className="mt-1 text-sm text-muted-foreground">只需说明当前状态与目标，系统会生成画像、知识缺口和采集计划。</p>

      <form onSubmit={submit} className="mt-7 grid gap-5 sm:grid-cols-2">
        {FIELDS.map((field) => (
          <label key={field.key} className="flex flex-col gap-2 text-sm">
            <span className="font-medium">{field.label}</span>
            <Input
              value={answers[field.key] ?? ''}
              placeholder={field.placeholder}
              onChange={(e) => setAnswers((old) => ({ ...old, [field.key]: e.target.value }))}
            />
          </label>
        ))}
        <label className="flex flex-col gap-2 text-sm">
          <span className="font-medium">期望时间（可选）</span>
          <Input type="date" value={deadline} onChange={(e) => setDeadline(e.target.value)} />
        </label>
        <div className="flex items-end">
          <Button type="submit" disabled={saving || !answers.identity?.trim() || !answers.goal?.trim()}>{saving ? '正在生成…' : '生成旧版知识计划'}</Button>
        </div>
      </form>
      {error ? <div className="mt-4"><InlineError error={error} /></div> : null}

      {status?.goal && (
        <div className="mt-8 divide-y divide-border rounded-xl border border-border">
          <StatusRow label="当前身份" value={status.profile?.identity ?? '—'} />
          <StatusRow label="当前目标" value={status.goal.text} />
          <StatusRow label="关注主题" value={status.collectionPlan?.topics?.join(' / ') || '待生成'} />
          <StatusRow label="知识重点" value={status.collectionPlan?.priorities?.join(' / ') || '待生成'} />
        </div>
      )}
      {result?.growthRoute && (
        <div className="mt-5 space-y-2">
          {result.growthRoute.map((item) => (
            <div key={item.phase} className="flex gap-4 border-l-2 border-primary pl-4 text-sm">
              <span className="w-20 shrink-0 font-mono text-muted-foreground">{item.phase}</span>
              <span>{item.description}</span>
            </div>
          ))}
        </div>
      )}
    </section>
  )
}

function StatusRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between px-5 py-3 text-sm">
      <span className="text-muted-foreground">{label}</span>
      <span className="max-w-xl text-right">{value}</span>
    </div>
  )
}
