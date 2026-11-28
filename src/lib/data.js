import { useCallback, useEffect, useRef, useState } from 'react'
import { validateSchedule } from './schedule'

const DRAFT_KEY = 'eit264.draft'
const DATA_URL = './data/schedule.json'

function readDraft() {
  try {
    const d = JSON.parse(localStorage.getItem(DRAFT_KEY))
    return d && !validateSchedule(d) ? d : null
  } catch {
    return null
  }
}

/**
 * Loads public/data/schedule.json at runtime (no rebuild needed for updates).
 * The service worker answers network-first, so online = always fresh, offline = cached copy.
 * Admin edits live in a local draft until published.
 */
export function useSchedule() {
  const [published, setPublished] = useState(null)
  const [draft, setDraftState] = useState(readDraft)
  const [error, setError] = useState(null)
  const lastFetch = useRef(0)

  const load = useCallback(async () => {
    lastFetch.current = Date.now()
    try {
      const res = await fetch(`${DATA_URL}?t=${Date.now()}`, { cache: 'no-store' })
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      const json = await res.json()
      const bad = validateSchedule(json)
      if (bad) throw new Error(bad)
      setPublished(json)
      setError(null)
    } catch (e) {
      setError(e.message || String(e))
    }
  }, [])

  useEffect(() => {
    load()
    const onVis = () => document.visibilityState === 'visible' && Date.now() - lastFetch.current > 120000 && load()
    document.addEventListener('visibilitychange', onVis)
    return () => document.removeEventListener('visibilitychange', onVis)
  }, [load])

  const setDraft = useCallback((d) => {
    setDraftState(d)
    try {
      if (d) localStorage.setItem(DRAFT_KEY, JSON.stringify(d))
      else localStorage.removeItem(DRAFT_KEY)
    } catch {
      /* quota */
    }
  }, [])

  return { published, setPublished, draft, setDraft, error, reload: load }
}
