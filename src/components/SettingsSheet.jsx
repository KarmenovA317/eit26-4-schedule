import { useEffect, useRef, useState } from 'react'
import { DEFAULT_FILTERS } from '../lib/schedule'
import { MoonIcon, SunIcon } from './icons'

function Segmented({ value, onChange, options, label }) {
  const idx = Math.max(0, options.findIndex((o) => o.value === value))
  return (
    <div className="seg" role="group" aria-label={label}>
      <span className="seg-thumb" style={{ width: `calc((100% - 4px) / ${options.length})`, transform: `translateX(${idx * 100}%)` }} />
      {options.map((o) => (
        <button key={o.value} type="button" aria-pressed={o.value === value} onClick={() => onChange(o.value)}>
          <span className="inline-flex items-center justify-center gap-1.5">
            {o.icon}
            {o.label}
          </span>
        </button>
      ))}
    </div>
  )
}

function Section({ title, footer, children }) {
  return (
    <section className="mb-6">
      <h3 className="mb-1.5 px-4 text-[13px] font-normal uppercase tracking-wide text-label2">{title}</h3>
      <div className="sheet-group p-3">{children}</div>
      {footer && <p className="mt-1.5 px-4 text-[12.5px] leading-snug text-label2">{footer}</p>}
    </section>
  )
}

export default function SettingsSheet({ open, onClose, filters, setFilters, theme, setTheme }) {
  const [drag, setDrag] = useState(0)
  const start = useRef(null)
  const sheetRef = useRef(null)

  useEffect(() => {
    if (!open) setDrag(0)
    const onKey = (e) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])

  const onTouchStart = (e) => {
    if (sheetRef.current && sheetRef.current.scrollTop > 0) return
    start.current = e.touches[0].clientY
  }
  const onTouchMove = (e) => {
    if (start.current == null) return
    setDrag(Math.max(0, e.touches[0].clientY - start.current))
  }
  const onTouchEnd = () => {
    if (start.current == null) return
    start.current = null
    if (drag > 110) onClose()
    setDrag(0)
  }

  const set = (k) => (v) => setFilters((f) => ({ ...f, [k]: v }))
  const isDefault = Object.keys(DEFAULT_FILTERS).every((k) => filters[k] === DEFAULT_FILTERS[k])

  return (
    <>
      <div className="backdrop" style={{ opacity: open ? 1 : 0, pointerEvents: open ? 'auto' : 'none' }} onClick={onClose} />
      <div
        ref={sheetRef}
        className="sheet"
        role="dialog"
        aria-modal="true"
        aria-label="Настройки"
        aria-hidden={!open}
        style={{
          transform: open ? `translateY(${drag}px)` : 'translateY(105%)',
          transition: drag ? 'none' : undefined,
        }}
        onTouchStart={onTouchStart}
        onTouchMove={onTouchMove}
        onTouchEnd={onTouchEnd}
      >
        <div className="mx-auto max-w-[560px]">
          <div className="flex justify-center pt-2 pb-1">
            <span className="h-[5px] w-9 rounded-full bg-label3" />
          </div>
          <div className="flex items-center justify-between px-4 pt-1 pb-4">
            <button className="press min-w-16 border-0 bg-transparent p-0 text-left text-[17px] text-accent disabled:opacity-30" disabled={isDefault} onClick={() => setFilters(DEFAULT_FILTERS)}>
              Сбросить
            </button>
            <h2 className="text-[17px] font-semibold">Настройки</h2>
            <button className="press min-w-16 border-0 bg-transparent p-0 text-right text-[17px] font-semibold text-accent" onClick={onClose}>
              Готово
            </button>
          </div>

          <div className="px-4">
            <Section title="Подгруппа EE · лабораторные" footer="Лабы делятся на подгруппы п1 и п2.">
              <Segmented
                label="Подгруппа"
                value={filters.lab}
                onChange={set('lab')}
                options={[
                  { value: 'all', label: 'Все' },
                  { value: 'p1', label: 'Подгруппа 1' },
                  { value: 'p2', label: 'Подгруппа 2' },
                ]}
              />
            </Section>
            <Section title="Казахский язык">
              <Segmented
                label="Казахский"
                value={filters.kaz}
                onChange={set('kaz')}
                options={[
                  { value: 'all', label: 'Все' },
                  { value: 'A2', label: 'A2' },
                  { value: 'B1/B2', label: 'B1/B2' },
                ]}
              />
            </Section>
            <Section title="Немецкий язык" footer="«Все» показывает пары всех уровней, чтобы ничего не пропало до настройки.">
              <Segmented
                label="Немецкий"
                value={filters.deu}
                onChange={set('deu')}
                options={[
                  { value: 'all', label: 'Все' },
                  { value: 'A2', label: 'A2' },
                  { value: 'B1/B2', label: 'B1/B2' },
                ]}
              />
            </Section>
            <Section title="Оформление">
              <Segmented
                label="Тема"
                value={theme}
                onChange={setTheme}
                options={[
                  { value: 'dark', label: 'Тёмная', icon: <MoonIcon /> },
                  { value: 'light', label: 'Светлая', icon: <SunIcon /> },
                ]}
              />
            </Section>
            <p className="px-4 pb-2 text-center text-[12px] leading-relaxed text-label3">
              EIT26-4 · недели 13–17 · 23 ноября – 26 декабря 2026
              <br />
              Время — Алматы (UTC+5) · работает офлайн
            </p>
          </div>
        </div>
      </div>
    </>
  )
}
