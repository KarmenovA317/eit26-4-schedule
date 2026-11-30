// Three-way merge of schedule data: what the admin changed (base → draft) is
// re-applied on top of whatever is on the site now (theirs), so publishing an old
// draft never wipes newer changes.
// Lessons are matched by CONTENT, not by id: ids are reassigned whenever the
// schedule is regenerated from a PDF. Keep this file free of imports (tested in Node).

const norm = (v) => (v === undefined || v === '' ? null : v)

export function lessonKey(l) {
  const rest = ['subject', 'title', 'type', 'labGroup', 'level', 'teacher', 'room'].map((k) => norm(l[k]))
  return JSON.stringify([l.date, Number(l.slot), [...(l.groups || [])].sort(), ...rest])
}

const sameDay = (a, b) => (a && b ? a.week === b.week && norm(a.holiday) === norm(b.holiday) : !a && !b)

function countByKey(lessons) {
  const m = new Map()
  for (const l of lessons) m.set(lessonKey(l), (m.get(lessonKey(l)) || 0) + 1)
  return m
}

/**
 * @returns {{data: object, conflicts: Array<{kind: 'edit'|'delete'|'day', lesson?: object, date?: string}>}}
 * A conflicting change is NOT applied: the site version stays and the conflict is reported.
 */
export function mergeSchedule(base, mine, theirs) {
  const conflicts = []

  // my operations (ids are stable between a draft and the version it started from)
  const baseIds = new Set(base.lessons.map((l) => l.id))
  const mineById = new Map(mine.lessons.map((l) => [l.id, l]))
  const changed = [] // { from, to | null }
  for (const from of base.lessons) {
    const to = mineById.get(from.id)
    if (!to) changed.push({ from, to: null })
    else if (lessonKey(to) !== lessonKey(from)) changed.push({ from, to })
  }
  const added = mine.lessons.filter((l) => !baseIds.has(l.id))

  // apply them to the site version
  const pool = new Map() // key -> site lessons not matched yet
  for (const l of theirs.lessons) {
    const k = lessonKey(l)
    if (!pool.has(k)) pool.set(k, [])
    pool.get(k).push(l)
  }
  const inBase = countByKey(base.lessons)
  const newOnSite = new Map([...countByKey(theirs.lessons)].map(([k, n]) => [k, n - (inBase.get(k) || 0)]))
  const alreadyOnSite = (l) => {
    const k = lessonKey(l)
    if (!(newOnSite.get(k) > 0)) return false
    newOnSite.set(k, newOnSite.get(k) - 1)
    return true
  }

  const removed = new Set()
  const replaced = new Map()
  for (const { from, to } of changed) {
    const hit = pool.get(lessonKey(from))?.shift()
    if (hit) {
      if (to) replaced.set(hit, { ...to, id: hit.id })
      else removed.add(hit)
    } else if (!(to && alreadyOnSite(to))) {
      conflicts.push({ kind: to ? 'edit' : 'delete', lesson: to || from })
    }
  }

  const lessons = theirs.lessons.filter((l) => !removed.has(l)).map((l) => replaced.get(l) || l)
  const ids = new Set(lessons.map((l) => l.id))
  for (const l of added) {
    if (alreadyOnSite(l)) continue
    let id = l.id
    while (ids.has(id)) id += 'x'
    ids.add(id)
    lessons.push({ ...l, id })
  }

  // days: new weeks, removed weeks, holidays
  const byDate = (list) => new Map(list.map((d) => [d.date, d]))
  const bd = byDate(base.days)
  const md = byDate(mine.days)
  const days = byDate(theirs.days)
  const dayConflicts = new Set()
  for (const date of new Set([...bd.keys(), ...md.keys()])) {
    const b = bd.get(date)
    const m = md.get(date)
    const t = days.get(date)
    if (sameDay(b, m) || sameDay(m, t)) continue
    if (!sameDay(b, t)) dayConflicts.add(date)
    else if (m) {
      days.set(date, m)
      // I made it a holiday, but someone added a lesson there meanwhile
      if (m.holiday && !b?.holiday && lessons.some((l) => l.date === date) && !mine.lessons.some((l) => l.date === date)) dayConflicts.add(date)
    } else days.delete(date)
  }
  // never leave a lesson without its day (e.g. I removed a week that got new lessons)
  for (const l of lessons) {
    if (days.has(l.date)) continue
    const d = byDate(theirs.days).get(l.date) || md.get(l.date) || bd.get(l.date)
    if (d) days.set(l.date, d)
    dayConflicts.add(l.date)
  }
  for (const date of [...dayConflicts].sort()) conflicts.push({ kind: 'day', date })

  const mineOr = (k) => (JSON.stringify(mine[k]) !== JSON.stringify(base[k]) ? mine[k] : theirs[k])
  return {
    data: { ...theirs, groups: mineOr('groups'), slots: mineOr('slots'), days: [...days.values()].sort((a, b) => a.date.localeCompare(b.date)), lessons },
    conflicts,
  }
}
