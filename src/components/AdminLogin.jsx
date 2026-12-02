import { useEffect, useRef, useState } from 'react'
import { checkPassword, loginWaitSeconds, registerLoginAttempt } from '../lib/admin'
import { useT } from '../lib/i18n'
import { LockIcon } from './icons'

export default function AdminLogin({ open, onClose, onSuccess }) {
  const [pw, setPw] = useState('')
  const [err, setErr] = useState(false)
  const [busy, setBusy] = useState(false)
  const [wait, setWait] = useState(0)
  const ref = useRef(null)
  const { t } = useT()

  useEffect(() => {
    if (!open) return
    setPw('')
    setErr(false)
    setWait(loginWaitSeconds())
    const id = setTimeout(() => ref.current?.focus(), 250)
    return () => clearTimeout(id)
  }, [open])

  // countdown while attempts are blocked
  useEffect(() => {
    if (!open || !wait) return
    const id = setTimeout(() => setWait(loginWaitSeconds()), 1000)
    return () => clearTimeout(id)
  }, [open, wait])

  const submit = async (e) => {
    e.preventDefault()
    if (loginWaitSeconds() || busy) return setWait(loginWaitSeconds())
    setBusy(true)
    const ok = await checkPassword(pw)
    registerLoginAttempt(ok)
    setBusy(false)
    if (ok) onSuccess()
    else {
      setErr(true)
      setPw('')
      setWait(loginWaitSeconds())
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
          <div className="text-[17px] font-semibold">{t('login.title')}</div>
          <div className="mt-1 text-[13px] text-label2">{t('login.prompt')}</div>
          <input
            ref={ref}
            className={`field mt-3 w-full text-center ${err ? 'shake' : ''}`}
            type="password"
            autoComplete="current-password"
            placeholder={t('login.placeholder')}
            value={pw}
            onChange={(e) => (setPw(e.target.value), setErr(false))}
          />
          {(err || wait > 0) && <div className="mt-2 text-[13px] text-[var(--c-danger)]">{wait > 0 ? t('login.wait', wait) : t('login.wrong')}</div>}
        </div>
        <div className="grid grid-cols-2 border-t border-sep text-[17px]">
          <button type="button" className="border-0 border-r border-sep bg-transparent py-3 text-accent" onClick={onClose}>
            {t('common.cancel')}
          </button>
          <button type="submit" className="border-0 bg-transparent py-3 font-semibold text-accent disabled:opacity-40" disabled={!pw || busy || wait > 0}>
            {t('login.enter')}
          </button>
        </div>
      </form>
    </div>
  )
}
