import { useRef, useState } from 'react'
import Sheet, { CheckList, Section, Segmented } from './Sheet'
import { APP_TITLE, DEFAULT_FILTERS, GROUPS } from '../lib/schedule'
import { fmtShortDate, fmtUpdated } from '../lib/time'
import { getToken, setToken, GITHUB } from '../lib/admin'
import { LockIcon, MoonIcon, SunIcon } from './icons'
import WeekManager from './WeekManager'

function AdminSection({ admin }) {
  const [token, setTok] = useState(getToken)
  const [showPaste, setShowPaste] = useState(false)
  const [paste, setPaste] = useState('')
  const fileRef = useRef(null)
  const { status, busy, hasDraft, siteChanged, published, weeks, weekDefaults, onAddWeek, onRemoveWeek, onPublish, onDownload, onImport, onDiscard, onLogout } = admin

  const importText = (text) => {
    try {
      onImport(JSON.parse(text))
      setPaste('')
      setShowPaste(false)
    } catch (e) {
      alert(`Не удалось прочитать JSON: ${e.message}`)
    }
  }

  return (
    <>
      <WeekManager weeks={weeks} defaults={weekDefaults} onAdd={onAddWeek} onRemoveLast={onRemoveWeek} />
      <Section
        title="Администратор"
        footer={
          <>
            Опубликовано: v{published?.meta?.version ?? '—'} · {published?.meta?.updatedAt ? fmtUpdated(published.meta.updatedAt) : '—'}
            <br />
            {hasDraft ? 'Есть неопубликованные правки (видны только вам).' : 'Неопубликованных правок нет.'}
            {siteChanged && (
              <>
                <br />
                На сайте уже есть более новые изменения — при публикации они объединятся с вашими.
              </>
            )}
          </>
        }
      >
        <label className="mb-1.5 block text-[13px] text-label2" htmlFor="gh-token">
          GitHub Fine-Grained Token · {GITHUB.owner}/{GITHUB.repo}
        </label>
        <div className="flex gap-2">
          <input
            id="gh-token"
            className="field flex-1"
            type="password"
            autoComplete="off"
            placeholder="github_pat_…"
            value={token}
            onChange={(e) => setTok(e.target.value)}
            onBlur={() => setToken(token)}
          />
          <button className="admin-btn press px-3" onClick={() => setToken(token)}>
            Сохранить
          </button>
        </div>
        <p className="mt-1.5 text-[12px] text-label3">Хранится только в этом браузере.</p>

        <button className="primary-btn press mt-3 w-full" disabled={busy || !token || !hasDraft} onClick={() => (setToken(token), onPublish())}>
          {busy ? 'Публикую…' : 'Опубликовать для всех'}
        </button>
        {status && <p className={`mt-2 text-[13px] whitespace-pre-line ${status.error ? 'text-[var(--c-danger)]' : 'text-label2'}`}>{status.text}</p>}

        <div className="mt-3 grid grid-cols-2 gap-2">
          <button className="admin-btn press" onClick={onDownload}>
            Скачать файл
          </button>
          <button className="admin-btn press" onClick={() => fileRef.current?.click()}>
            Импорт файла
          </button>
          <button className="admin-btn press" onClick={() => setShowPaste((v) => !v)}>
            Вставить JSON
          </button>
          <button className="admin-btn press" style={{ color: 'var(--c-danger)' }} disabled={!hasDraft} onClick={onDiscard}>
            Отменить правки
          </button>
        </div>
        <input
          ref={fileRef}
          type="file"
          accept="application/json,.json"
          hidden
          onChange={async (e) => {
            const f = e.target.files?.[0]
            if (f) importText(await f.text())
            e.target.value = ''
          }}
        />
        {showPaste && (
          <div className="mt-3">
            <textarea className="field h-32 w-full font-mono text-[12px]" placeholder='{"meta":…,"days":[…],"lessons":[…]}' value={paste} onChange={(e) => setPaste(e.target.value)} />
            <button className="admin-btn press mt-2 w-full" disabled={!paste.trim()} onClick={() => importText(paste)}>
              Заменить расписание этим JSON
            </button>
          </div>
        )}
      </Section>
      <button className="press mb-4 w-full rounded-xl border-0 bg-card py-3 text-[16px] text-[var(--c-danger)]" onClick={onLogout}>
        Выйти из режима администратора
      </button>
    </>
  )
}

export default function SettingsSheet({ open, onClose, filters, setFilters, theme, setTheme, updatedAt, weeks, isAdmin, onAdminLogin, admin }) {
  const set = (k) => (v) => setFilters((f) => ({ ...f, [k]: v }))
  const isDefault = ['lab', 'kaz', 'deu'].every((k) => filters[k] === DEFAULT_FILTERS[k])

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Настройки"
      left={
        <button className="press border-0 bg-transparent p-0 text-[17px] text-accent disabled:opacity-30" disabled={isDefault} onClick={() => setFilters((f) => ({ ...DEFAULT_FILTERS, group: f.group }))}>
          Сбросить
        </button>
      }
      right={
        <button className="press border-0 bg-transparent p-0 text-[17px] font-semibold text-accent" onClick={onClose}>
          Готово
        </button>
      }
    >
      <Section title="Моя группа">
        <div className="grid grid-cols-5 gap-1.5">
          {GROUPS.map((g) => (
            <button key={g} className={`group-chip press ${filters.group === g ? 'is-on' : ''}`} onClick={() => set('group')(g)}>
              {g.replace('26-', '​26-')}
            </button>
          ))}
        </div>
      </Section>

      <Section title="Подгруппа EE · лабораторные">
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

      <Section title="Немецкий язык" flush footer="Немецкий идёт отдельными столбцами и показывается у всех групп. Преподаватели в PDF по неделям иногда меняются местами.">
        <CheckList
          value={filters.deu}
          onChange={set('deu')}
          options={[
            { value: 'all', label: 'Все группы', sub: 'Показывать оба уровня' },
            { value: 'A2', label: 'A2 (Лукас)' },
            { value: 'B1/B2', label: 'B1/B2 (Ержигит)' },
            { value: 'none', label: 'Без немецкого (A0 завершён)', sub: 'Скрыть все пары DEU' },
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

      {isAdmin && <AdminSection admin={admin} />}

      <div className="flex flex-col items-center gap-2 pb-2 text-center text-[12px] leading-relaxed text-label3">
        <span>
          {APP_TITLE}
          <br />
          {fmtShortDate(weeks[0].start)} – {fmtShortDate(weeks[weeks.length - 1].end)} · Алматы (UTC+5) · работает офлайн
          {updatedAt && (
            <>
              <br />
              Обновлено: {fmtUpdated(updatedAt)}
            </>
          )}
        </span>
        {!isAdmin && (
          <button className="press grid h-9 w-9 place-items-center rounded-full border-0 bg-transparent text-label3" aria-label="Вход для администратора" onClick={onAdminLogin}>
            <LockIcon />
          </button>
        )}
      </div>
    </Sheet>
  )
}
