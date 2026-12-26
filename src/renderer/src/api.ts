import { useEffect, useState } from 'react'
import type { Bridge, DetailsResult } from '../../shared/types'

declare global {
  interface Window {
    wheel: Bridge
  }
}

export const api = window.wheel

export const posterUrl = (movieId: string, large = false): string =>
  `wob://poster/${encodeURIComponent(movieId)}${large ? '?large' : ''}`

/** Film details, or null while loading. `version` changes when the OMDb key does. */
export function useDetails(movieId: string, version: string): DetailsResult | null {
  const [result, setResult] = useState<DetailsResult | null>(null)
  useEffect(() => {
    let current = true
    setResult(null)
    void api.getDetails(movieId).then((r) => current && setResult(r))
    return () => {
      current = false
    }
  }, [movieId, version])
  return result
}

/** Title size that keeps the longest word on one line, as a share of the container width. */
export function titleSize(title: string): { fontSize: string } {
  const longest = Math.max(...title.split(/\s+/).map((word) => word.length))
  const cap = title.length > 60 ? 34 : title.length > 34 ? 42 : title.length > 22 ? 54 : 68
  return { fontSize: `min(${cap}px, ${(100 / (longest * 0.66)).toFixed(1)}cqw)` }
}

export const reducedMotion = (): boolean => matchMedia('(prefers-reduced-motion: reduce)').matches
