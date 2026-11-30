import { useCallback, useEffect, useRef, useState } from 'react'
import { validateSchedule } from './schedule'

const DRAFT_KEY = 'eit264.draft'
const BASE_KEY = 'eit264.draftBase' // published version the draft started from (needed to merge on publish)
const DATA_URL = './data/schedule.json'

function readStored(key) {
  try {
    const d = JSON.parse(localStorage.getItem(key))
    return d && !validateSchedule(d) ? d : null
  } catch {
    return null
  }
}

function store(key, value) {
  try {
    if (value) localStorage.setItem(key, JSON.stringify(value))
    else localStorage.removeItem(key)
  } catch {
    /* quota */
  }
}

/**
 * Loads public/data/schedule.json at runtime (no rebuild needed for updates).
 * The service worker answers network-first, so online = always fresh, offline = cached copy.
 * Admin edits live in a local draft until published.
 */
export function useSchedule() {
  const [published, setPublished] = useState(null)
  const [draft, setDraftState] = useState(() => readStored(DRAFT_KEY))
  const [draftBase, setDraftBase] = useState(() => readStored(BASE_KEY))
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
      // right after publishing the CDN may still serve the previous version for a minute
      setPublished((prev) => (prev && (json.meta?.version || 0) < (prev.meta?.version || 0) ? prev : json))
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

  const setDraft = useCallback((d, base = null) => {
    setDraftState(d)
    setDraftBase(d ? base : null)
    store(DRAFT_KEY, d)
    store(BASE_KEY, d ? base : null)
  }, [])

  return { published, setPublished, draft, draftBase, setDraft, error, reload: load }
}
