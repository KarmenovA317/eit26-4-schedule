import { useState } from 'react'
import { Section } from './Sheet'
import { mondayOf } from '../lib/calendar'
import { addDays, fmtRange, fmtShortDate } from '../lib/time'
import { tr, useT } from '../lib/i18n'

/** Admin block: append a new week (empty or copied) and remove the last one. */
export default function WeekManager({ weeks, defaults, onAdd, onRemoveLast }) {
  const { t } = useT()
  const [form, setForm] = useState(null)
  const [error, setError] = useState(null)
  const last = weeks[weeks.length - 1]
  const set = (k) => (e) => {
    setError(null)
    setForm((f) => ({ ...f, [k]: e.target.value }))
  }

  const start = () => {
    setError(null)
    setForm({ monday: defaults.monday, week: String(defaults.week), copyFrom: '' })
  }
  const submit = () => {
    const problem = onAdd({ monday: form.monday, week: Number(form.week), copyFrom: form.copyFrom === '' ? null : Number(form.copyFrom) })
    if (problem) setError(problem)
    else setForm(null)
  }

  const monday = form?.monday ? mondayOf(form.monday) : null

  return (
    <Section title={t('weeks.title')} footer={t('weeks.footer', `${fmtShortDate(weeks[0].start)} – ${fmtShortDate(last.end)}`)}>
      {!form ? (
        <button className="admin-btn press w-full" onClick={start}>
          {t('weeks.add')}
        </button>
      ) : (
        <div>
          <div className="grid grid-cols-[1fr_96px] gap-2">
            <label className="block min-w-0">
              <span className="mb-1 block text-[12.5px] text-label2">{t('weeks.start')}</span>
              <input className="field w-full" type="date" value={form.monday} onChange={set('monday')} />
            </label>
            <label className="block">
              <span className="mb-1 block text-[12.5px] text-label2">{t('weeks.number')}</span>
              <input className="field w-full" type="number" inputMode="numeric" min="1" value={form.week} onChange={set('week')} />
            </label>
          </div>
          {monday && (
            <p className="mt-1.5 text-[12.5px] text-label2 tnum">
              {t('weeks.preview', `${tr('daysShort')[1]} ${fmtShortDate(monday)}`, `${tr('daysShort')[6]} ${fmtShortDate(addDays(monday, 5))}`)}
            </p>
          )}
          <label className="mt-3 block">
            <span className="mb-1 block text-[12.5px] text-label2">{t('weeks.fill')}</span>
            <select className="field w-full" value={form.copyFrom} onChange={set('copyFrom')}>
              <option value="">{t('weeks.empty')}</option>
              {[...weeks].reverse().map((w) => (
                <option key={w.week} value={w.week}>
                  {t('weeks.copy', w.week, fmtRange(w.start, w.end))}
                </option>
              ))}
            </select>
          </label>
          {error && <p className="mt-2 text-[13px] text-[var(--c-danger)]">{error}</p>}
          <div className="mt-3 grid grid-cols-2 gap-2">
            <button className="admin-btn press" onClick={() => setForm(null)}>
              {t('common.cancel')}
            </button>
            <button className="primary-btn press !h-9 !text-[14px]" onClick={submit}>
              {t('weeks.addBtn')}
            </button>
          </div>
        </div>
      )}
      {weeks.length > 1 && (
        <button className="admin-btn press mt-2 w-full" style={{ color: 'var(--c-danger)' }} onClick={onRemoveLast}>
          {t('weeks.remove', last.week, fmtRange(last.start, last.end))}
        </button>
      )}
    </Section>
  )
}
