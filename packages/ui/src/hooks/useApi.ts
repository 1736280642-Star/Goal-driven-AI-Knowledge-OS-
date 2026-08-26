import { useCallback, useEffect, useState } from 'react'
import { api, toUserFacingError, type UserFacingError } from '@/lib/api'

/** 拉取 JSON API，并显式区分首次加载、陈旧数据和失败状态。 */
export function useApi<T>(path: string, fallback?: T) {
  const [data, setData] = useState<T | undefined>(fallback)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<UserFacingError | null>(null)
  const [tick, setTick] = useState(0)

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    api<T>(path)
      .then((d) => {
        if (!cancelled) {
          setData(d)
          setError(null)
        }
      })
      .catch((e) => {
        if (!cancelled) setError(toUserFacingError(e))
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [path, tick])

  const refetch = useCallback(() => setTick((t) => t + 1), [])

  const hasData = data !== undefined
  const status = loading && !hasData
    ? 'loading'
    : error && hasData
      ? 'stale'
      : error
        ? 'error'
        : 'success'

  return { data, loading, error, status, hasData, refetch }
}
