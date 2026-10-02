import { useCallback, useEffect, useRef, useState } from 'react'
import { UnauthorizedError } from '@/api/http'

interface ApiState<T> {
  data: T | null
  error: string | null
  /** True only on the very first load. A refetch sets `isStale` instead, so
   *  the page holds its previous render rather than flashing a skeleton. */
  isLoading: boolean
  isStale: boolean
  refetch: () => void
}

/**
 * Runs `fetcher` whenever `deps` change, keeping the last good data on screen
 * while the next request is in flight.
 *
 * `fetcher` is held in a ref so callers can pass an inline arrow function
 * without it re-triggering the effect on every render — the dependency array
 * is the only thing that decides when to refetch.
 */
export function useApi<T>(fetcher: () => Promise<T>, deps: unknown[]): ApiState<T> {
  const [data, setData] = useState<T | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [isStale, setIsStale] = useState(false)
  const [nonce, setNonce] = useState(0)

  const fetcherRef = useRef(fetcher)
  fetcherRef.current = fetcher

  const hasData = useRef(false)

  useEffect(() => {
    let cancelled = false

    if (hasData.current) setIsStale(true)
    else setIsLoading(true)

    fetcherRef
      .current()
      .then((result) => {
        if (cancelled) return
        setData(result)
        setError(null)
        hasData.current = true
      })
      .catch((cause) => {
        if (cancelled) return
        // A 401 has already cleared the session and the guard is redirecting;
        // showing "your session expired" over the top of that is noise.
        if (cause instanceof UnauthorizedError) return
        setError(cause instanceof Error ? cause.message : 'Something went wrong')
      })
      .finally(() => {
        if (cancelled) return
        setIsLoading(false)
        setIsStale(false)
      })

    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, nonce])

  const refetch = useCallback(() => setNonce((value) => value + 1), [])

  return { data, error, isLoading, isStale, refetch }
}
