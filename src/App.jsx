import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { DAYS, WEEKS, GROUP, DEFAULT_FILTERS, filterLessons, groupBySlot, indexForDate } from './lib/schedule'
import { addDays, almaty, dayNum, fmtDayMonth, fmtRange, useNow } from './lib/time'
import { usePersistentState } from './lib/storage'
import DayPanel from './components/DayPanel'
import SettingsSheet from './components/SettingsSheet'
import { ArrowBackIcon, GearIcon } from './components/icons'

const SHORT = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб']
const clamp = (i) => Math.max(0, Math.min(DAYS.length - 1, i))

export default function App() {
  const [filters, setFilters] = usePersistentState('filters', DEFAULT_FILTERS)
  const [theme, setTheme] = usePersistentState('theme', 'dark')
  const [settingsOpen, setSettingsOpen] = useState(false)

  const now = useNow(5000)
  const today = almaty(now)
  const todayIdx = DAYS.findIndex((d) => d.date === today.iso)
  const homeIdx = indexForDate(today.iso, today.dow)

  const [sel, setSel] = useState(homeIdx)
  const selRef = useRef(sel)
  selRef.current = sel
  const pagerRef = useRef(null)
  const lockUntil = useRef(0)
  const rafRef = useRef(0)

  // ---------- theme ----------
  useEffect(() => {
    document.documentElement.dataset.theme = theme
    document.querySelector('meta[name=theme-color]')?.setAttribute('content', theme === 'light' ? '#F2F2F7' : '#000000')
  }, [theme])

  // ---------- pager sync ----------
  useLayoutEffect(() => {
    const el = pagerRef.current
    el.scrollLeft = selRef.current * el.clientWidth
  }, [])

  useEffect(() => {
    const el = pagerRef.current
    const onResize = () => (el.scrollLeft = selRef.current * el.clientWidth)
    const onEnd = () => (lockUntil.current = 0)
    window.addEventListener('resize', onResize)
    el.addEventListener('scrollend', onEnd)
    return () => {
      window.removeEventListener('resize', onResize)
      el.removeEventListener('scrollend', onEnd)
    }
  }, [])

  const onScroll = useCallback(() => {
    if (rafRef.current) return
    rafRef.current = requestAnimationFrame(() => {
      rafRef.current = 0
      if (performance.now() < lockUntil.current) return
      const el = pagerRef.current
      const i = clamp(Math.round(el.scrollLeft / el.clientWidth))
      if (i !== selRef.current) setSel(i)
    })
  }, [])

  const goTo = useCallback((target) => {
    const i = clamp(target)
    const el = pagerRef.current
    const dist = Math.abs(i - selRef.current)
    setSel(i)
    if (dist === 0) return
    if (dist <= 2) {
      lockUntil.current = performance.now() + 600
      el.scrollTo({ left: i * el.clientWidth, behavior: 'smooth' })
    } else {
      lockUntil.current = performance.now() + 60
      el.scrollLeft = i * el.clientWidth
    }
  }, [])

  // Jump to the new "today" if the app stays open past midnight.
  const lastHome = useRef(homeIdx)
  useEffect(() => {
    if (lastHome.current !== homeIdx) {
      lastHome.current = homeIdx
      goTo(homeIdx)
    }
  }, [homeIdx, goTo])

  // ---------- data ----------
  const filtered = useMemo(() => DAYS.map((d) => filterLessons(d.lessons, filters)), [filters])
  const day = DAYS[sel]
  const week = WEEKS.find((w) => w.week === day.week)
  const weekDays = DAYS.slice(week.firstIndex, week.firstIndex + 6)
  const filtersActive = Object.keys(DEFAULT_FILTERS).some((k) => filters[k] !== DEFAULT_FILTERS[k])

  const rel = day.date === today.iso ? 'Сегодня' : day.date === addDays(today.iso, 1) ? 'Завтра' : day.date === addDays(today.iso, -1) ? 'Вчера' : null
  const pairsCount = groupBySlot(filtered[sel]).length

  // keep active week chip in view
  const chipRefs = useRef({})
  useEffect(() => {
    chipRefs.current[day.week]?.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' })
  }, [day.week])

  return (
    <div className="app">
      <header className="header glass shrink-0">
        <div className="mx-auto max-w-[560px]">
          {/* title */}
          <div className="flex items-end justify-between gap-3 px-4 pt-2.5">
            <div className="min-w-0">
              <div className="text-[13px] font-semibold tracking-wide text-label2">
                <span className="text-accent">{GROUP}</span> · Неделя {day.week}
              </div>
              <h1 className="mt-0.5 text-[31px] font-bold leading-[1.1] tracking-[-0.02em]">{day.name}</h1>
              <div className="mt-0.5 flex items-center gap-2 text-[15px] text-label2">
                <span>{fmtDayMonth(day.date)}</span>
                {rel && (
                  <span className="rounded-md px-1.5 py-px text-[12px] font-semibold" style={{ color: 'var(--accent)', background: 'color-mix(in srgb, var(--accent) 16%, transparent)' }}>
                    {rel}
                  </span>
                )}
                <span className="text-label3">·</span>
                <span className="tnum">{day.holiday ? 'выходной' : pairsCount ? `${pairsCount} ${plural(pairsCount, 'пара', 'пары', 'пар')}` : 'нет пар'}</span>
              </div>
            </div>
            <button
              className="press relative mb-1 grid h-10 w-10 shrink-0 place-items-center rounded-full border-0 bg-fill text-accent"
              aria-label="Настройки"
              onClick={() => setSettingsOpen(true)}
            >
              <GearIcon />
              {filtersActive && <span className="absolute top-1.5 right-1.5 h-2 w-2 rounded-full bg-accent ring-2 ring-[var(--card)]" />}
            </button>
          </div>

          {/* weeks */}
          <div className="no-scrollbar mt-3 flex gap-2 overflow-x-auto px-4 pb-1">
            {WEEKS.map((w) => {
              const active = w.week === day.week
              return (
                <button
                  key={w.week}
                  ref={(n) => (chipRefs.current[w.week] = n)}
                  className={`press shrink-0 rounded-full border-0 px-3.5 py-1.5 text-left leading-tight ${active ? 'bg-label text-bg' : 'bg-fill text-label'}`}
                  onClick={() => goTo(w.firstIndex + Math.min(5, sel - week.firstIndex))}
                >
                  <span className="text-[14px] font-semibold">Нед. {w.week}</span>
                  <span className={`ml-1.5 text-[12.5px] tnum ${active ? 'opacity-70' : 'text-label2'}`}>{fmtRange(w.start, w.end)}</span>
                </button>
              )
            })}
          </div>

          {/* day strip */}
          <div className="grid grid-cols-6 gap-1 px-3 pt-2 pb-2.5">
            {weekDays.map((d, j) => {
              const idx = week.firstIndex + j
              const isSel = idx === sel
              const isToday = idx === todayIdx
              const slots = d.holiday ? [] : groupBySlot(filtered[idx])
              return (
                <button
                  key={d.date}
                  className="day-btn flex flex-col items-center rounded-[14px] border-0 py-1.5"
                  style={{
                    background: isSel ? (isToday ? 'var(--accent)' : 'var(--label)') : 'transparent',
                    color: isSel ? (isToday ? '#fff' : 'var(--bg)') : isToday ? 'var(--accent)' : 'var(--label)',
                  }}
                  onClick={() => goTo(idx)}
                  aria-label={`${d.name}, ${fmtDayMonth(d.date)}`}
                  aria-current={isSel ? 'date' : undefined}
                >
                  <span className="text-[11.5px] font-semibold uppercase tracking-wide" style={{ opacity: isSel ? 0.75 : isToday ? 1 : 0.55 }}>
                    {SHORT[j]}
                  </span>
                  <span className="text-[19px] font-semibold leading-tight tnum">{dayNum(d.date)}</span>
                  <span className="mt-0.5 flex h-[5px] items-center gap-[3px]">
                    {slots.map((g) => (
                      <i
                        key={g.slot}
                        className="block h-[5px] w-[5px] rounded-full"
                        style={{ background: isSel ? 'currentColor' : `var(--c-${g.lessons[0].subject})`, opacity: isSel ? 0.8 : 1 }}
                      />
                    ))}
                    {d.holiday && <i className="block h-[5px] w-[5px] rounded-full" style={{ background: 'var(--label3)' }} />}
                  </span>
                </button>
              )
            })}
          </div>
        </div>
      </header>

      <main ref={pagerRef} className="pager no-scrollbar" onScroll={onScroll}>
        {DAYS.map((d, i) => (
          <section key={d.date} className="panel no-scrollbar" aria-hidden={i !== sel}>
            <div className="panel-inner">
              <DayPanel day={d} lessons={filtered[i]} isToday={i === todayIdx} nowMin={i === todayIdx ? today.min : 0} />
            </div>
          </section>
        ))}
      </main>

      <button
        className="fab glass press fixed left-1/2 z-20 flex items-center gap-1.5 rounded-full border-0 px-4 py-2.5 text-[15px] font-semibold text-accent shadow-lg"
        style={{
          bottom: 'calc(env(safe-area-inset-bottom) + 16px)',
          transform: `translateX(-50%) translateY(${sel !== homeIdx ? 0 : 120}px)`,
          opacity: sel !== homeIdx ? 1 : 0,
          pointerEvents: sel !== homeIdx ? 'auto' : 'none',
          boxShadow: '0 6px 24px rgba(0,0,0,.25), 0 0 0 .5px var(--sep)',
        }}
        onClick={() => goTo(homeIdx)}
      >
        <ArrowBackIcon />
        {todayIdx >= 0 ? 'Сегодня' : 'К ближайшему дню'}
      </button>

      <SettingsSheet
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        filters={filters}
        setFilters={setFilters}
        theme={theme}
        setTheme={setTheme}
      />
    </div>
  )
}

function plural(n, one, few, many) {
  const m10 = n % 10
  const m100 = n % 100
  if (m10 === 1 && m100 !== 11) return one
  if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return few
  return many
}
