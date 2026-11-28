import { useEffect, useRef, useState } from 'react'
import { checkPassword } from '../lib/admin'
import { LockIcon } from './icons'

export default function AdminLogin({ open, onClose, onSuccess }) {
  const [pw, setPw] = useState('')
  const [err, setErr] = useState(false)
  const [busy, setBusy] = useState(false)
  const ref = useRef(null)

  useEffect(() => {
    if (open) {
      setPw('')
      setErr(false)
      setTimeout(() => ref.current?.focus(), 250)
    }
  }, [open])

  const submit = async (e) => {
    e.preventDefault()
    setBusy(true)
    const ok = await checkPassword(pw)
    setBusy(false)
    if (ok) onSuccess()
    else {
      setErr(true)
      setPw('')
    }
  }

  return (
    <div className="fixed inset-0 z-[90] grid place-items-center px-8" style={{ pointerEvents: open ? 'auto' : 'none' }}>
      <div className="backdrop" style={{ opacity: open ? 1 : 0, zIndex: 0 }} onClick={onClose} />
      <form
        onSubmit={submit}
        className="relative w-full max-w-[300px] rounded-[16px] bg-[var(--sheet)] text-center"
        style={{ opacity: open ? 1 : 0, transform: open ? 'scale(1)' : 'scale(1.1)', transition: 'all .25s cubic-bezier(.32,.72,0,1)' }}
      >
        <div className="px-4 pt-5 pb-4">
          <div className="mx-auto mb-2 grid h-10 w-10 place-items-center rounded-full bg-fill text-accent">
            <LockIcon width="20" height="20" />
          </div>
          <div className="text-[17px] font-semibold">Режим администратора</div>
          <div className="mt-1 text-[13px] text-label2">Введите пароль</div>
          <input
            ref={ref}
            className={`field mt-3 w-full text-center ${err ? 'shake' : ''}`}
            type="password"
            autoComplete="current-password"
            placeholder="Пароль"
            value={pw}
            onChange={(e) => (setPw(e.target.value), setErr(false))}
          />
          {err && <div className="mt-2 text-[13px] text-[var(--c-danger)]">Неверный пароль</div>}
        </div>
        <div className="grid grid-cols-2 border-t border-sep text-[17px]">
          <button type="button" className="border-0 border-r border-sep bg-transparent py-3 text-accent" onClick={onClose}>
            Отмена
          </button>
          <button type="submit" className="border-0 bg-transparent py-3 font-semibold text-accent disabled:opacity-40" disabled={!pw || busy}>
            Войти
          </button>
        </div>
      </form>
    </div>
  )
}
