// Admin operations on the calendar: add / remove weeks, set days off.
// Pure functions over the schedule data (each returns a new object).
import { addDays } from './time.js'

/** 0 = Monday … 6 = Sunday */
export const weekdayIndex = (iso) => (new Date(`${iso}T00:00:00Z`).getUTCDay() + 6) % 7
export const mondayOf = (iso) => addDays(iso, -weekdayIndex(iso))

/** Suggested values for the "add week" form: the week right after the last one. */
export function nextWeekDefaults(data) {
  const last = data.days[data.days.length - 1]
  return { monday: addDays(mondayOf(last.date), 7), week: last.week + 1 }
}

/**
 * Append a Monday–Saturday week. copyFrom = week number whose lessons are copied
 * (matched by weekday), or null for an empty week. Throws Error with a Russian message.
 */
export function addWeek(data, { monday, week, copyFrom = null }, makeId) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(monday || '') || Number.isNaN(Date.parse(monday))) throw new Error('Укажите дату начала недели.')
  const start = mondayOf(monday)
  const last = data.days[data.days.length - 1]
  if (start <= mondayOf(last.date)) throw new Error('Новая неделя должна начинаться позже последней в расписании.')
  if (!Number.isInteger(week) || week < 1) throw new Error('Номер недели — целое число от 1.')
  if (data.days.some((d) => d.week === week)) throw new Error(`Неделя с номером ${week} уже есть.`)

  const days = Array.from({ length: 6 }, (_, i) => ({ date: addDays(start, i), week }))
  let copies = []
  if (copyFrom != null) {
    const source = new Set(data.days.filter((d) => d.week === copyFrom).map((d) => d.date))
    copies = data.lessons
      .filter((l) => source.has(l.date) && weekdayIndex(l.date) < 6)
      .map((l) => ({ ...l, id: makeId(), groups: [...l.groups], date: addDays(start, weekdayIndex(l.date)), raw: null }))
  }
  return { ...data, days: [...data.days, ...days], lessons: [...data.lessons, ...copies] }
}

export function removeLastWeek(data) {
  const week = data.days[data.days.length - 1].week
  const days = data.days.filter((d) => d.week !== week)
  if (!days.length) return data
  const gone = new Set(data.days.filter((d) => d.week === week).map((d) => d.date))
  return { ...data, days, lessons: data.lessons.filter((l) => !gone.has(l.date)) }
}

/** name = day-off title (all lessons of that date are removed), or null to clear the mark. */
export function setHoliday(data, date, name) {
  const days = data.days.map((d) => {
    if (d.date !== date) return d
    const { holiday: _, ...rest } = d
    return name ? { ...rest, holiday: name } : rest
  })
  return { ...data, days, lessons: name ? data.lessons.filter((l) => l.date !== date) : data.lessons }
}
