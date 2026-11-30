import { addDays, toMin } from './time'

export const APP_TITLE = 'Anhalt First Year Schedule'
export const GROUPS = ['EIT26-1', 'EIT26-2', 'EIT26-3', 'EIT26-4', 'BI26-1']
export const DEFAULT_GROUP = 'EIT26-4'

export const SUBJECTS = {
  EE: 'Электротехника',
  STEM: 'STEM',
  HIS: 'История Казахстана',
  KAZ: 'Казахский язык',
  DEU: 'Немецкий язык',
}
export const subjectName = (l) => l.title || SUBJECTS[l.subject] || l.subject

export const TYPES = [
  { value: 'lecture', label: 'Лекция' },
  { value: 'practice', label: 'Практика' },
  { value: 'lab', label: 'Лаб' },
  { value: 'language', label: 'Язык' },
  { value: 'class', label: 'Занятие' },
]

export const DAY_NAMES = ['Воскресенье', 'Понедельник', 'Вторник', 'Среда', 'Четверг', 'Пятница', 'Суббота']
export const DAY_SHORT = ['Вс', 'Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб']

export const DEFAULT_FILTERS = { group: DEFAULT_GROUP, lab: 'all', kaz: 'all', deu: 'all' }

/** Days (pager pages) + weeks from schedule data. */
export function buildCalendar(data) {
  const days = data.days.map((d) => {
    const dow = new Date(`${d.date}T00:00:00Z`).getUTCDay()
    return { ...d, dow, name: DAY_NAMES[dow], short: DAY_SHORT[dow] }
  })
  const weeks = []
  days.forEach((d, i) => {
    let w = weeks.find((x) => x.week === d.week)
    if (!w) weeks.push((w = { week: d.week, start: d.date, end: d.date, firstIndex: i, count: 0 }))
    w.end = d.date
    w.count++
  })
  return { days, weeks }
}

export function filterLesson(l, f) {
  if (!l.groups?.includes(f.group)) return false
  if (l.subject === 'DEU') {
    if (f.deu === 'none') return false
    if (f.deu !== 'all' && l.level && l.level !== f.deu) return false
    return true
  }
  if (l.labGroup && f.lab !== 'all' && l.labGroup !== f.lab) return false
  if (l.subject === 'KAZ' && l.level && f.kaz !== 'all' && l.level !== f.kaz) return false
  return true
}

/** date -> visible lessons (with start/end attached), sorted by slot. */
export function lessonsByDate(data, f) {
  const slots = Object.fromEntries(data.slots.map((s) => [s.n, s]))
  const map = new Map(data.days.map((d) => [d.date, []]))
  for (const l of data.lessons) {
    if (!filterLesson(l, f) || !map.has(l.date)) continue
    const s = slots[l.slot]
    if (!s) continue
    map.get(l.date).push({ ...l, start: s.start, end: s.end })
  }
  const order = { DEU: 1, KAZ: 0 }
  for (const arr of map.values()) arr.sort((a, b) => a.slot - b.slot || (order[a.subject] ?? -1) - (order[b.subject] ?? -1) || (a.level || '').localeCompare(b.level || ''))
  return map
}

export function groupBySlot(lessons) {
  const map = new Map()
  for (const l of lessons) {
    if (!map.has(l.slot)) map.set(l.slot, { slot: l.slot, start: l.start, end: l.end, s: toMin(l.start), e: toMin(l.end), lessons: [] })
    map.get(l.slot).lessons.push(l)
  }
  return [...map.values()].sort((a, b) => a.slot - b.slot)
}

/** Today (Almaty) → pager index. Sunday opens next Monday; out-of-range clamps to nearest day. */
export function indexForDate(days, iso, dow) {
  const target = dow === 0 ? addDays(iso, 1) : iso
  const exact = days.findIndex((d) => d.date === target)
  if (exact >= 0) return exact
  if (!days.length || target < days[0].date) return 0
  const next = days.findIndex((d) => d.date > target)
  return next >= 0 ? next : days.length - 1
}

export function validateSchedule(d) {
  if (!d || typeof d !== 'object') return 'Не JSON-объект'
  if (!Array.isArray(d.days) || !d.days.length) return 'Нет массива days'
  if (d.days.some((x) => !x?.date || !Number.isInteger(x.week))) return 'У дня должны быть date и week'
  if (!Array.isArray(d.lessons)) return 'Нет массива lessons'
  if (!Array.isArray(d.slots) || !d.slots.length) return 'Нет массива slots'
  for (const l of d.lessons) {
    if (!l.id || !l.date || !l.slot || !Array.isArray(l.groups)) return `Неверная пара: ${JSON.stringify(l).slice(0, 80)}`
  }
  return null
}

export const newId = () => `u${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`
