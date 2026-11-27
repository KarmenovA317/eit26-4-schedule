import data from '../data/schedule.json'
import { addDays, toMin } from './time'

export const GROUP = data.group

/** Flat list of all days (Mon–Sat × weeks 13–17); index = pager position. */
export const DAYS = data.weeks.flatMap((w) => w.days.map((d) => ({ ...d, week: w.week })))

export const WEEKS = data.weeks.map((w) => ({
  week: w.week,
  start: w.start,
  end: w.end,
  firstIndex: DAYS.findIndex((d) => d.date === w.start),
}))

export const SUBJECTS = {
  EE: { name: 'Электротехника', short: 'EE' },
  STEM: { name: 'STEM', short: 'STEM' },
  HIS: { name: 'История Казахстана', short: 'HIS' },
  KAZ: { name: 'Казахский язык', short: 'KAZ' },
  DEU: { name: 'Немецкий язык', short: 'DEU' },
}

export const DEFAULT_FILTERS = { lab: 'all', kaz: 'all', deu: 'all' }

export function filterLessons(lessons, f) {
  return lessons.filter((l) => {
    if (l.labGroup && f.lab !== 'all' && l.labGroup !== f.lab) return false
    if (l.kazLevel && f.kaz !== 'all' && l.kazLevel !== f.kaz) return false
    if (l.deuLevel && l.deuLevel !== 'all' && f.deu !== 'all' && l.deuLevel !== f.deu) return false
    return true
  })
}

/** Groups lessons by time slot (parallel options for different levels/subgroups share a slot). */
export function groupBySlot(lessons) {
  const map = new Map()
  for (const l of lessons) {
    if (!map.has(l.slot)) map.set(l.slot, { slot: l.slot, start: l.start, end: l.end, s: toMin(l.start), e: toMin(l.end), lessons: [] })
    map.get(l.slot).lessons.push(l)
  }
  return [...map.values()].sort((a, b) => a.slot - b.slot)
}

/** Today (Almaty) → pager index. Sunday opens next Monday; out-of-range dates clamp to the nearest day. */
export function indexForDate(iso, dow) {
  const target = dow === 0 ? addDays(iso, 1) : iso
  const exact = DAYS.findIndex((d) => d.date === target)
  if (exact >= 0) return exact
  if (target < DAYS[0].date) return 0
  const next = DAYS.findIndex((d) => d.date > target)
  return next >= 0 ? next : DAYS.length - 1
}
