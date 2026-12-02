import { useEffect, useState } from 'react'

const PREFIX = 'eit264.'

/** Read a stored JSON value; anything missing, corrupted or rejected by `valid` gives null. */
export function readJson(key, valid = () => true) {
  try {
    const raw = localStorage.getItem(PREFIX + key)
    if (raw == null) return null
    const parsed = JSON.parse(raw)
    return valid(parsed) ? parsed : null
  } catch {
    return null
  }
}

export function writeJson(key, value) {
  try {
    localStorage.setItem(PREFIX + key, JSON.stringify(value))
  } catch {
    /* private mode / storage disabled / quota */
  }
}

const isPlainObject = (v) => !!v && typeof v === 'object' && !Array.isArray(v)

/**
 * useState that survives reloads.
 * sanitize(value, initial) → cleaned value; corrupted or foreign data falls back to `initial`.
 * For object state the stored object is merged over `initial`, so new fields get defaults.
 */
export function usePersistentState(key, initial, sanitize = (v) => v) {
  const [value, setValue] = useState(() => {
    const isObj = isPlainObject(initial)
    const stored = readJson(key, (v) => (isObj ? isPlainObject(v) : v != null))
    if (stored == null) return initial
    try {
      return sanitize(isObj ? { ...initial, ...stored } : stored, initial)
    } catch {
      return initial
    }
  })
  useEffect(() => writeJson(key, value), [key, value])
  return [value, setValue]
}

/** Keep `value` only if it is one of `allowed`. */
export const oneOf = (allowed) => (v, initial) => (allowed.includes(v) ? v : initial)
