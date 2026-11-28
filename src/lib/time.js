import { useEffect, useState } from 'react'

// Asia/Almaty = UTC+5 (fixed offset, no DST). Computed manually so old tzdata on devices can't break it.
export const TZ_OFFSET_MIN = 5 * 60

// Optional debug override: ?now=2026-11-27T10:45 (Almaty local time). Clock keeps ticking from there.
const debugShift = (() => {
  if (typeof location === 'undefined') return 0
  const q = new URLSearchParams(location.search).get('now')
  if (!q) return 0
  const t = Date.parse(`${q.length === 16 ? `${q}:00` : q}Z`)
  return Number.isNaN(t) ? 0 : t - TZ_OFFSET_MIN * 60000 - Date.now()
})()

export const nowMs = () => Date.now() + debugShift

export function almaty(ms) {
  const d = new Date(ms + TZ_OFFSET_MIN * 60000)
  return {
    iso: d.toISOString().slice(0, 10),
    min: d.getUTCHours() * 60 + d.getUTCMinutes() + d.getUTCSeconds() / 60,
    dow: d.getUTCDay(), // 0 = Sunday
  }
}

export function useNow(intervalMs = 5000) {
  const [now, setNow] = useState(nowMs)
  useEffect(() => {
    const tick = () => setNow(nowMs())
    const id = setInterval(tick, intervalMs)
    const onVis = () => document.visibilityState === 'visible' && tick()
    document.addEventListener('visibilitychange', onVis)
    window.addEventListener('focus', tick)
    return () => {
      clearInterval(id)
      document.removeEventListener('visibilitychange', onVis)
      window.removeEventListener('focus', tick)
    }
  }, [intervalMs])
  return now
}

export const toMin = (hhmm) => {
  const [h, m] = hhmm.split(':').map(Number)
  return h * 60 + m
}

export const fmtTime = (hhmm) => hhmm.replace(/^0/, '')

export function fmtDur(min) {
  const m = Math.max(1, Math.ceil(min - 1e-9))
  const h = Math.floor(m / 60)
  const r = m % 60
  if (!h) return `${r} мин`
  return r ? `${h} ч ${r} мин` : `${h} ч`
}

export function addDays(iso, n) {
  const d = new Date(`${iso}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}

const MONTHS_GEN = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря']
const MONTHS_SHORT = ['янв', 'фев', 'мар', 'апр', 'мая', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек']

export const dayNum = (iso) => Number(iso.slice(8, 10))
export const fmtDayMonth = (iso) => `${dayNum(iso)} ${MONTHS_GEN[Number(iso.slice(5, 7)) - 1]}`
export function fmtRange(a, b) {
  const ma = Number(a.slice(5, 7)) - 1
  const mb = Number(b.slice(5, 7)) - 1
  return ma === mb ? `${dayNum(a)}–${dayNum(b)} ${MONTHS_SHORT[mb]}` : `${dayNum(a)} ${MONTHS_SHORT[ma]} – ${dayNum(b)} ${MONTHS_SHORT[mb]}`
}

/** ISO timestamp → "28.11 в 14:05" in Almaty time. */
export function fmtUpdated(iso) {
  const t = Date.parse(iso)
  if (Number.isNaN(t)) return ''
  const d = new Date(t + TZ_OFFSET_MIN * 60000)
  const p = (n) => String(n).padStart(2, '0')
  return `${p(d.getUTCDate())}.${p(d.getUTCMonth() + 1)} в ${p(d.getUTCHours())}:${p(d.getUTCMinutes())}`
}

export const fmtShortDate = (iso) => `${iso.slice(8, 10)}.${iso.slice(5, 7)}`
