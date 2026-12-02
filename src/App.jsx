import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { DEFAULT_FILTERS, buildCalendar, groupBySlot, indexForDate, lessonsByDate, newId, sanitizeFilters, subjectColor, subjectName, validateSchedule } from './lib/schedule'
import { addWeek, mondayOf, nextWeekDefaults, removeLastWeek, setHoliday } from './lib/calendar'
import { addDays, almaty, dayNum, fmtDayMonth, fmtRange, fmtShortDate, useNow } from './lib/time'
import { oneOf, usePersistentState } from './lib/storage'
import { LANGS, LangContext, setLang, useT } from './lib/i18n'
import { useSchedule } from './lib/data'
import { downloadJson, endAdminSession, getToken, isAdminSession, publishDraft, startAdminSession } from './lib/admin'
import DayPanel from './components/DayPanel'
import SettingsSheet from './components/SettingsSheet'
import LessonEditor from './components/LessonEditor'
import AdminLogin from './components/AdminLogin'
import DeutschTrainer from './components/DeutschTrainer'
import { ArrowBackIcon, BookIcon, GearIcon } from './components/icons'

export default function App() {
  const [lang, setLangState] = usePersistentState('lang', 'ru', oneOf(LANGS))
  setLang(lang) // plain helpers (dates, durations, errors) read it during this render
  return (
    <LangContext.Provider value={lang}>
      <Root lang={lang} setLang={setLangState} />
    </LangContext.Provider>
  )
}

function Root({ lang, setLang }) {
  const { t } = useT()
  const sched = useSchedule()
  const [theme, setTheme] = usePersistentState('theme', 'dark', oneOf(['dark', 'light']))

  useEffect(() => {
    document.documentElement.dataset.theme = theme
    document.querySelector('meta[name=theme-color]')?.setAttribute('content', theme === 'light' ? '#F2F2F7' : '#000000')
  }, [theme])

  if (!sched.published) {
    return (
      <div className="grid h-[100dvh] place-items-center px-10 text-center">
        {sched.error ? (
          <div>
            <div className="text-[44px]">📡</div>
            <div className="mt-3 text-[19px] font-semibold">{t('load.fail')}</div>
            <div className="mt-1 text-[14px] text-label2">{t('load.failHint')}</div>
            <button className="primary-btn press mt-5 px-6" onClick={sched.reload}>
              {t('load.retry')}
            </button>
          </div>
        ) : (
          <div className="spinner" aria-label={t('load.loading')} />
        )}
      </div>
    )
  }
  return <Schedule sched={sched} theme={theme} setTheme={setTheme} lang={lang} setLang={setLang} />
}

function Schedule({ sched, theme, setTheme, lang, setLang }) {
  const { t } = useT()
  const { published, setPublished, draft, draftBase, setDraft } = sched
  const [filters, setFilters] = usePersistentState('filters', DEFAULT_FILTERS, sanitizeFilters)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [deutschOpen, setDeutschOpen] = useState(false)
  const [isAdmin, setIsAdmin] = useState(isAdminSession)
  const [loginOpen, setLoginOpen] = useState(false)
  const [editor, setEditor] = useState(null)
  const [pubStatus, setPubStatus] = useState(null)
  const [busy, setBusy] = useState(false)

  const f = useMemo(() => sanitizeFilters(filters), [filters])
  const group = f.group
  const data = isAdmin && draft ? draft : published
  const { days, weeks } = useMemo(() => buildCalendar(data, lang), [data, lang])
  const byDate = useMemo(() => lessonsByDate(data, f), [data, f])

  const now = useNow(5000)
  const today = almaty(now)
  const todayIdx = days.findIndex((d) => d.date === today.iso)
  const homeIdx = indexForDate(days, today.iso, today.dow)

  const [selRaw, setSel] = useState(homeIdx)
  const sel = Math.min(selRaw, days.length - 1)
  const selRef = useRef(sel)
  selRef.current = sel
  const pagerRef = useRef(null)
  const lockUntil = useRef(0)
  const rafRef = useRef(0)
  const clamp = useCallback((i) => Math.max(0, Math.min(days.length - 1, i)), [days.length])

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
  }, [clamp])

  const goTo = useCallback(
    (target) => {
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
    },
    [clamp],
  )

  const lastHome = useRef(homeIdx)
  useEffect(() => {
    if (lastHome.current !== homeIdx) {
      lastHome.current = homeIdx
      goTo(homeIdx)
    }
  }, [homeIdx, goTo])

  // ---------- derived ----------
  const day = days[sel]
  const week = weeks.find((w) => w.week === day.week)
  const weekDays = days.slice(week.firstIndex, week.firstIndex + week.count)
  const filtersActive = ['lab', 'kaz', 'deu'].some((k) => f[k] !== DEFAULT_FILTERS[k])
  const rel = day.date === today.iso ? t('rel.today') : day.date === addDays(today.iso, 1) ? t('rel.tomorrow') : day.date === addDays(today.iso, -1) ? t('rel.yesterday') : null
  const pairsCount = groupBySlot(byDate.get(day.date) || []).length

  const chipRefs = useRef({})
  useEffect(() => {
    chipRefs.current[day.week]?.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' })
  }, [day.week])

  // hidden admin entry: triple tap on the "group · week" line
  const taps = useRef([])
  const onOverlineTap = () => {
    const t = performance.now()
    taps.current = [...taps.current.filter((x) => t - x < 700), t]
    if (taps.current.length >= 3) {
      taps.current = []
      if (!isAdmin) setLoginOpen(true)
      else setSettingsOpen(true)
    }
  }

  // ---------- admin actions ----------
  const change = useCallback(
    (fn) => setDraft(fn(draft || published), draft ? draftBase : published),
    [draft, draftBase, published, setDraft],
  )
  const mutate = useCallback((fn) => change((d) => ({ ...d, lessons: fn(d.lessons) })), [change])

  // jump to a date once it exists in the calendar (e.g. right after adding a week)
  const [jumpTo, setJumpTo] = useState(null)
  useEffect(() => {
    if (!jumpTo) return
    const i = days.findIndex((d) => d.date === jumpTo)
    if (i < 0) return
    const t = setTimeout(() => {
      goTo(i)
      setJumpTo(null)
    }, 350)
    return () => clearTimeout(t)
  }, [jumpTo, days, goTo])

  const onAddWeek = (options) => {
    try {
      change((d) => addWeek(d, options, newId))
    } catch (e) {
      return e.message
    }
    setSettingsOpen(false)
    setJumpTo(mondayOf(options.monday))
    return null
  }
  const onRemoveWeek = () => {
    const w = weeks[weeks.length - 1]
    const count = data.lessons.filter((l) => l.date >= w.start && l.date <= w.end).length
    if (!confirm(t('admin.removeWeekConfirm', w.week, fmtRange(w.start, w.end), count))) return
    change(removeLastWeek)
  }
  const onToggleHoliday = useCallback(
    (date) => {
      if (data.days.find((d) => d.date === date)?.holiday) return change((d) => setHoliday(d, date, null))
      const name = prompt(t('admin.holidayPrompt', fmtDayMonth(date)), t('holiday.default'))
      if (name === null) return
      const count = data.lessons.filter((l) => l.date === date).length
      if (count && !confirm(t('admin.holidayConfirm', count))) return
      change((d) => setHoliday(d, date, name.trim().slice(0, 80) || t('holiday.default')))
    },
    [data, change, t],
  )
  const onAdd = useCallback((date) => setEditor({ mode: 'new', lesson: { date, groups: [group] } }), [group])
  const onEdit = useCallback((l) => setEditor({ mode: 'edit', lesson: data.lessons.find((x) => x.id === l.id) || l }), [data])
  const onDuplicate = useCallback((l) => setEditor({ mode: 'duplicate', lesson: data.lessons.find((x) => x.id === l.id) || l }), [data])
  const onDelete = useCallback(
    (l) => {
      if (!confirm(t('admin.deleteConfirm'))) return
      mutate((ls) => ls.filter((x) => x.id !== l.id))
      setEditor(null)
    },
    [mutate, t],
  )
  const onSave = (lesson, mode) => {
    mutate((ls) => (mode === 'edit' ? ls.map((x) => (x.id === lesson.id ? lesson : x)) : [...ls, lesson]))
    setEditor(null)
    const idx = days.findIndex((d) => d.date === lesson.date)
    if (idx >= 0 && idx !== sel) setTimeout(() => goTo(idx), 350)
  }

  const describeConflict = (c) => {
    if (c.kind === 'day') return t('conflict.day', fmtShortDate(c.date))
    const l = c.lesson
    return t('conflict.lesson', fmtShortDate(l.date), l.slot, subjectName(l), l.groups.join(', '), c.kind === 'delete')
  }

  const onPublish = async () => {
    const token = getToken()
    if (!token) return setPubStatus({ error: true, text: t('pub.needToken') })
    if (!draft) return setPubStatus({ text: t('pub.noDraft') })
    setBusy(true)
    setPubStatus({ text: t('pub.checking') })
    try {
      const r = await publishDraft({ base: draftBase, draft, token, onStep: (step) => setPubStatus({ text: t('pub.step', step) }) })
      if (r.status === 'ok') {
        setPublished(r.data)
        setDraft(null)
        setPubStatus({ text: t('pub.ok', r.data.meta.version, r.merged) })
      } else if (r.status === 'conflict') {
        // keep everything that merges cleanly in the draft, now based on the live version
        setPublished(r.remote)
        setDraft(r.data, r.remote)
        setPubStatus({
          error: true,
          text: t('pub.conflict', r.conflicts.map(describeConflict).join('\n')),
        })
      } else {
        setPubStatus({ error: true, text: t('pub.outdated') })
      }
    } catch (e) {
      setPubStatus({ error: true, text: t('pub.error', e.message) })
    } finally {
      setBusy(false)
    }
  }

  const adminApi = {
    status: pubStatus,
    busy,
    hasDraft: !!draft,
    siteChanged: !!draftBase && published.meta?.updatedAt !== draftBase.meta?.updatedAt,
    published,
    weeks,
    weekDefaults: nextWeekDefaults(data),
    onAddWeek,
    onRemoveWeek,
    onPublish,
    onDownload: () => downloadJson(data),
    onImport: (json) => {
      const bad = validateSchedule(json)
      if (bad) return alert(t('import.bad', bad))
      setDraft(json, published)
      setPubStatus({ text: t('import.ok', json.lessons.length) })
    },
    onDiscard: () => {
      if (!confirm(t('admin.discardConfirm'))) return
      setDraft(null)
      setPubStatus(null)
    },
    onLogout: () => {
      endAdminSession()
      setIsAdmin(false)
      setSettingsOpen(false)
    },
  }

  return (
    <div className="app">
      <header className="header glass shrink-0">
        <div className="mx-auto max-w-[560px]">
          <div className="flex items-end justify-between gap-3 px-4 pt-2.5">
            <div className="min-w-0">
              <div className="text-[13px] font-semibold tracking-wide text-label2" onClick={onOverlineTap}>
                <span className="text-accent">{group}</span> · {t('header.week', day.week)}
                {isAdmin && <span className="ml-2 rounded-md px-1.5 py-px text-[11px] font-bold text-white" style={{ background: 'var(--c-danger)' }}>ADMIN</span>}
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
                <span className="tnum">{pairsCount ? t('count.pairs', pairsCount) : day.holiday ? t('count.dayOff') : t('count.none')}</span>
              </div>
            </div>
            <div className="mb-1 flex shrink-0 gap-2">
            <button className="press grid h-10 w-10 place-items-center rounded-full border-0 bg-fill text-accent" aria-label={t('aria.deutsch')} title={t('aria.deutsch')} onClick={() => setDeutschOpen(true)}>
              <BookIcon />
            </button>
            <button className="press relative grid h-10 w-10 place-items-center rounded-full border-0 bg-fill text-accent" aria-label={t('aria.settings')} onClick={() => setSettingsOpen(true)}>
              <GearIcon />
              {(filtersActive || (isAdmin && draft)) && <span className="absolute top-1.5 right-1.5 h-2 w-2 rounded-full ring-2 ring-[var(--card)]" style={{ background: isAdmin && draft ? 'var(--c-danger)' : 'var(--accent)' }} />}
            </button>
            </div>
          </div>

          <div className="no-scrollbar mt-3 flex gap-2 overflow-x-auto px-4 pb-1">
            {weeks.map((w) => {
              const active = w.week === day.week
              return (
                <button
                  key={w.week}
                  ref={(n) => (chipRefs.current[w.week] = n)}
                  className={`press shrink-0 rounded-full border-0 px-3.5 py-1.5 text-left leading-tight ${active ? 'bg-label text-bg' : 'bg-fill text-label'}`}
                  onClick={() => goTo(w.firstIndex + Math.min(w.count - 1, sel - week.firstIndex))}
                >
                  <span className="text-[14px] font-semibold">{t('chip.week', w.week)}</span>
                  <span className={`ml-1.5 text-[12.5px] tnum ${active ? 'opacity-70' : 'text-label2'}`}>{fmtRange(w.start, w.end)}</span>
                </button>
              )
            })}
          </div>

          <div className="grid gap-1 px-3 pt-2 pb-2.5" style={{ gridTemplateColumns: `repeat(${weekDays.length}, minmax(0, 1fr))` }}>
            {weekDays.map((d, j) => {
              const idx = week.firstIndex + j
              const isSel = idx === sel
              const isToday = idx === todayIdx
              const slots = groupBySlot(byDate.get(d.date) || [])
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
                    {d.short}
                  </span>
                  <span className="text-[19px] font-semibold leading-tight tnum">{dayNum(d.date)}</span>
                  <span className="mt-0.5 flex h-[5px] items-center gap-[3px]">
                    {slots.map((g) => (
                      <i key={g.slot} className="block h-[5px] w-[5px] rounded-full" style={{ background: isSel ? 'currentColor' : subjectColor(g.lessons[0].subject), opacity: isSel ? 0.8 : 1 }} />
                    ))}
                    {d.holiday && !slots.length && <i className="block h-[5px] w-[5px] rounded-full" style={{ background: 'var(--label3)' }} />}
                  </span>
                </button>
              )
            })}
          </div>
        </div>
        {isAdmin && draft && (
          <button className="block w-full border-0 py-1.5 text-center text-[12.5px] font-semibold text-white" style={{ background: 'var(--c-danger)' }} onClick={() => setSettingsOpen(true)}>
            {t('admin.banner')}
          </button>
        )}
      </header>

      <main ref={pagerRef} className="pager no-scrollbar" onScroll={onScroll}>
        {days.map((d, i) => (
          <section key={d.date} className="panel no-scrollbar" aria-hidden={i !== sel}>
            <div className="panel-inner">
              <DayPanel
                day={d}
                lessons={byDate.get(d.date) || []}
                isToday={i === todayIdx}
                nowMin={i === todayIdx ? today.min : 0}
                group={group}
                admin={isAdmin}
                updatedAt={data.meta?.updatedAt}
                onAdd={onAdd}
                onEdit={onEdit}
                onDuplicate={onDuplicate}
                onDelete={onDelete}
                onToggleHoliday={onToggleHoliday}
              />
            </div>
          </section>
        ))}
      </main>

      <button
        className="fab glass press fixed left-1/2 z-20 flex items-center gap-1.5 rounded-full border-0 px-4 py-2.5 text-[15px] font-semibold text-accent"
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
        {todayIdx >= 0 ? t('fab.today') : t('fab.nearest')}
      </button>

      <SettingsSheet
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        filters={f}
        setFilters={setFilters}
        theme={theme}
        setTheme={setTheme}
        lang={lang}
        setLang={setLang}
        updatedAt={published.meta?.updatedAt}
        weeks={weeks}
        isAdmin={isAdmin}
        onAdminLogin={() => setLoginOpen(true)}
        admin={adminApi}
      />
      <DeutschTrainer open={deutschOpen} onClose={() => setDeutschOpen(false)} />
      <LessonEditor state={editor} days={days} slots={data.slots} onSave={onSave} onDelete={onDelete} onClose={() => setEditor(null)} />
      <AdminLogin
        open={loginOpen}
        onClose={() => setLoginOpen(false)}
        onSuccess={() => {
          startAdminSession()
          setIsAdmin(true)
          setLoginOpen(false)
        }}
      />
    </div>
  )
}
