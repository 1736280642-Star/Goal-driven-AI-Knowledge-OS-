import { useCallback, useState } from 'react'
import { toUserFacingError, type UserFacingError } from '@/lib/api'

export type ActionStatus = 'idle' | 'pending' | 'success' | 'error'

export function useAsyncAction(actionLabel: string) {
  const [status, setStatus] = useState<ActionStatus>('idle')
  const [error, setError] = useState<UserFacingError | null>(null)

  const run = useCallback(async <T,>(task: () => Promise<T>) => {
    setStatus('pending')
    setError(null)
    try {
      const data = await task()
      setStatus('success')
      return { ok: true as const, data }
    } catch (cause) {
      const nextError = toUserFacingError(cause, actionLabel)
      setError(nextError)
      setStatus('error')
      return { ok: false as const, error: nextError }
    }
  }, [actionLabel])

  const reset = useCallback(() => {
    setStatus('idle')
    setError(null)
  }, [])

  return { status, error, pending: status === 'pending', run, reset }
}
