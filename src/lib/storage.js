import { useEffect, useState } from 'react'

const PREFIX = 'eit264.'

export function usePersistentState(key, initial) {
  const [value, setValue] = useState(() => {
    try {
      const raw = localStorage.getItem(PREFIX + key)
      if (raw == null) return initial
      const parsed = JSON.parse(raw)
      return typeof initial === 'object' && initial ? { ...initial, ...parsed } : parsed
    } catch {
      return initial
    }
  })
  useEffect(() => {
    try {
      localStorage.setItem(PREFIX + key, JSON.stringify(value))
    } catch {
      /* private mode */
    }
  }, [key, value])
  return [value, setValue]
}
