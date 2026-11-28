import { memo } from 'react'
import { fmtDur, fmtTime } from '../lib/time'
import { subjectName } from '../lib/schedule'
import { PersonIcon, UsersIcon } from './icons'

const TYPE_COLOR = { lecture: 'var(--c-lecture)', practice: 'var(--c-practice)', lab: 'var(--c-lab)' }
const TYPE_LABEL = { lecture: 'Лекция', practice: 'Практика', lab: 'Лаб' }

function TypeChip({ l }) {
  if (l.type === 'lab') return <span className="chip" style={{ '--cc': TYPE_COLOR.lab }}>Лаб{l.labGroup ? ` ${l.labGroup === 'p1' ? 'п1' : 'п2'}` : ''}</span>
  if (TYPE_COLOR[l.type]) return <span className="chip" style={{ '--cc': TYPE_COLOR[l.type] }}>{TYPE_LABEL[l.type]}</span>
  return null
}

function metaLine(l, group) {
  if (l.teacher) return { icon: PersonIcon, text: l.teacher }
  const others = (l.groups || []).filter((g) => g !== group)
  if (l.subject !== 'DEU' && others.length) return { icon: UsersIcon, text: `Вместе с ${others.join(', ')}` }
  return null
}

function LessonCard({ lesson: l, status, nowMin, s, e, group, admin, onEdit, onDuplicate, onDelete }) {
  const meta = metaLine(l, group)
  const isNow = status === 'now'
  const progress = isNow ? Math.min(1, Math.max(0, (nowMin - s) / (e - s))) : 0
  const color = `var(--c-${l.subject}, var(--c-other))`
  return (
    <article className={`card ${admin ? '' : 'press'} ${isNow ? 'is-now' : ''} ${status === 'past' ? 'is-past' : ''}`} style={{ '--sc': color }}>
      <span className="stripe" />
      <div className="py-3.5 pl-[18px] pr-3.5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 text-[13px] font-semibold text-label2 tnum">
              <span>
                {fmtTime(l.start)}–{fmtTime(l.end)}
              </span>
              <span className="text-label3">·</span>
              <span className="font-medium text-label3">{l.slot} пара</span>
              {isNow && (
                <span className="ml-0.5 inline-flex items-center gap-1.5 text-[11px] font-bold tracking-wide" style={{ color: 'var(--sc)' }}>
                  <i className="live-dot" />
                  СЕЙЧАС ИДЁТ
                </span>
              )}
            </div>
            <h3 className="mt-1 text-[19px] font-semibold leading-tight tracking-[-0.01em]">
              {subjectName(l)}
              {l.subject && !l.title && <span className="ml-1.5 align-middle text-[12px] font-semibold text-label3">{l.subject}</span>}
            </h3>
          </div>
          <div className="room tnum" aria-label={`Аудитория ${l.room || 'не указана'}`}>
            {l.room || '—'}
          </div>
        </div>

        <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
          <TypeChip l={l} />
          {l.level && (
            <span className="chip" style={{ '--cc': color }}>
              Уровень {l.level}
            </span>
          )}
          {meta && (
            <span className="inline-flex min-w-0 items-center gap-1 text-[13.5px] text-label2">
              <meta.icon className="shrink-0 opacity-80" />
              <span className="truncate">{meta.text}</span>
            </span>
          )}
        </div>

        {isNow && (
          <div className="mt-3">
            <div className="progress">
              <i style={{ width: `${progress * 100}%` }} />
            </div>
            <div className="mt-1.5 flex justify-between text-[12.5px] font-medium tnum text-label2">
              <span>{Math.round(progress * 100)}%</span>
              <span style={{ color: 'var(--sc)' }} className="font-semibold">
                осталось {fmtDur(e - nowMin)}
              </span>
            </div>
          </div>
        )}

        {admin && (
          <div className="mt-3 grid grid-cols-3 gap-2 border-t border-sep pt-3">
            <button className="admin-btn press" onClick={() => onEdit(l)}>
              Изменить
            </button>
            <button className="admin-btn press" onClick={() => onDuplicate(l)}>
              Дублировать
            </button>
            <button className="admin-btn press" style={{ color: 'var(--c-danger)' }} onClick={() => onDelete(l)}>
              Удалить
            </button>
          </div>
        )}
      </div>
    </article>
  )
}

export default memo(LessonCard)
