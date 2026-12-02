import { memo } from 'react'
import LessonCard from './LessonCard'
import { CoffeeIcon, ClockIcon } from './icons'
import { fmtDur, fmtTime, fmtUpdated } from '../lib/time'
import { groupBySlot, holidayName, subjectName } from '../lib/schedule'
import { useT } from '../lib/i18n'

function BreakRow({ from, to, s, e, next, live, nowMin, kind }) {
  const { t } = useT()
  const len = e - s
  const isWindow = len > 60
  if (!live) {
    return (
      <div className="flex items-center gap-3 px-1 py-1.5 text-[12.5px] font-medium text-label3 tnum">
        <span className="h-px flex-1 bg-sep" />
        <span>
          {isWindow ? t('break.window') : t('break.break')} {fmtDur(len)} · {fmtTime(from)}–{fmtTime(to)}
        </span>
        <span className="h-px flex-1 bg-sep" />
      </div>
    )
  }
  const progress = Math.min(1, Math.max(0, (nowMin - s) / len))
  const nextL = next.lessons[0]
  const title = kind === 'before' ? t('break.beforeStart') : isWindow ? t('break.window') : t('break.recess')
  return (
    <div className="card my-1" style={{ '--sc': 'var(--accent)' }}>
      <div className="flex items-center gap-3 p-3.5">
        <div className="grid h-10 w-10 shrink-0 place-items-center rounded-full text-accent" style={{ background: 'color-mix(in srgb, var(--accent) 16%, transparent)' }}>
          {kind === 'before' ? <ClockIcon /> : <CoffeeIcon />}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-[15px] font-semibold">
              {title}
              {kind !== 'before' && <span className="ml-1.5 font-normal text-label2 tnum">{fmtDur(len)}</span>}
            </span>
            <span className="text-[15px] font-semibold text-accent tnum">{t('break.in', fmtDur(e - nowMin))}</span>
          </div>
          <div className="mt-0.5 truncate text-[13px] text-label2">
            {t('break.next', subjectName(nextL), nextL.room, fmtTime(next.start))}
          </div>
          {kind !== 'before' && (
            <div className="progress mt-2">
              <i style={{ width: `${progress * 100}%` }} />
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

function EmptyDay({ holiday }) {
  const { t } = useT()
  return (
    <div className="mt-16 flex flex-col items-center px-8 text-center">
      <div className="text-[56px] leading-none">{!holiday ? '🌤️' : holiday.includes('Независимости') ? '🇰🇿' : '🎉'}</div>
      <div className="mt-4 text-[22px] font-bold tracking-tight">{holidayName(holiday) || t('day.noPairs')}</div>
      <div className="mt-1.5 text-[15px] text-label2">{holiday ? t('day.holidayHint') : t('day.freeHint')}</div>
    </div>
  )
}

function Timeline({ lessons, isToday, nowMin, cardProps }) {
  const { t } = useT()
  const groups = groupBySlot(lessons)
  const statusOf = (g) => (!isToday ? 'none' : nowMin < g.s ? 'future' : nowMin < g.e ? 'now' : 'past')
  const first = groups[0]
  const last = groups[groups.length - 1]
  const items = []
  if (isToday && nowMin < first.s) {
    items.push(<BreakRow key="before" kind="before" live from="" to={first.start} s={nowMin} e={first.s} next={first} nowMin={nowMin} />)
  }
  groups.forEach((g, i) => {
    const status = statusOf(g)
    items.push(
      <div key={`g${g.slot}`} className="flex flex-col gap-2">
        {g.lessons.length > 1 && <div className="px-1 text-[12px] font-semibold uppercase tracking-wide text-label3">{t('day.parallel', g.lessons.length)}</div>}
        {g.lessons.map((l) => (
          <LessonCard key={l.id} lesson={l} status={status} nowMin={nowMin} s={g.s} e={g.e} {...cardProps} />
        ))}
      </div>,
    )
    const next = groups[i + 1]
    if (next) {
      const live = isToday && nowMin >= g.e && nowMin < next.s
      items.push(<BreakRow key={`b${g.slot}`} kind="break" live={live} from={g.end} to={next.start} s={g.e} e={next.s} next={next} nowMin={nowMin} />)
    }
  })
  if (isToday && nowMin >= last.e) {
    items.push(
      <div key="done" className="mt-2 flex items-center justify-center gap-2 py-3 text-[14px] font-medium text-label2">
        <span>🎉</span> {t('day.done')}
      </div>,
    )
  }
  return items
}

function DayPanel({ day, lessons, isToday, nowMin, group, admin, updatedAt, onAdd, onEdit, onDuplicate, onDelete, onToggleHoliday }) {
  const { t } = useT()
  const empty = lessons.length === 0
  return (
    <div className="flex flex-col gap-2">
      {!empty && day.holiday && <div className="px-1 text-center text-[13px] font-semibold text-label2">🎉 {holidayName(day.holiday)}</div>}
      {empty ? <EmptyDay holiday={day.holiday} /> : <Timeline lessons={lessons} isToday={isToday} nowMin={nowMin} cardProps={{ group, admin, onEdit, onDuplicate, onDelete }} />}
      {admin && (
        <>
          <button className="add-btn press mt-2" onClick={() => onAdd(day.date)}>
            {t('admin.addPair')}
          </button>
          <button className="admin-btn press" onClick={() => onToggleHoliday(day.date)}>
            {day.holiday ? t('admin.removeHoliday') : t('admin.makeHoliday')}
          </button>
        </>
      )}
      {updatedAt && <div className="mt-6 text-center text-[11.5px] text-label3 tnum">{t('day.updated', fmtUpdated(updatedAt))}</div>}
    </div>
  )
}

export default memo(DayPanel)
