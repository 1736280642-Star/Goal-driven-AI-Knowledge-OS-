import { useCallback, useEffect, useState } from 'react'
import { api } from '@/lib/api'

/**
 * 拉取 JSON API；未返回时用 fallback（mock）兜底，保证离线也能渲染。
 */
export function useApi<T>(path: string, fallback?: T) {
  const [data, setData] = useState<T | undefined>(fallback)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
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
        if (!cancelled) setError((e as Error).message)
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [path, tick])

  const refetch = useCallback(() => setTick((t) => t + 1), [])

  return { data, loading, error, refetch }
}
