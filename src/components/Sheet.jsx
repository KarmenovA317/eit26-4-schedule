import { useEffect, useRef, useState } from 'react'

/** iOS-style bottom sheet with drag-to-dismiss. */
export default function Sheet({ open, onClose, title, left, right, z = 50, children }) {
  const [drag, setDrag] = useState(0)
  const start = useRef(null)
  const ref = useRef(null)

  useEffect(() => {
    if (!open) return
    const onKey = (e) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])

  const onTouchStart = (e) => {
    if (ref.current?.scrollTop > 0 || e.target.closest('input,textarea,select')) return
    start.current = e.touches[0].clientY
  }
  const onTouchMove = (e) => start.current != null && setDrag(Math.max(0, e.touches[0].clientY - start.current))
  const onTouchEnd = () => {
    if (start.current == null) return
    start.current = null
    if (drag > 110) onClose()
    setDrag(0)
  }

  return (
    <>
      <div className="backdrop" style={{ zIndex: z - 1, opacity: open ? 1 : 0, pointerEvents: open ? 'auto' : 'none' }} onClick={onClose} />
      <div
        ref={ref}
        className="sheet"
        role="dialog"
        aria-modal="true"
        aria-label={title}
        aria-hidden={!open}
        inert={!open}
        style={{ zIndex: z, transform: open ? `translateY(${drag}px)` : 'translateY(105%)', transition: drag ? 'none' : undefined }}
        onTouchStart={onTouchStart}
        onTouchMove={onTouchMove}
        onTouchEnd={onTouchEnd}
      >
        <div className="mx-auto max-w-[560px]">
          <div className="flex justify-center pt-2 pb-1">
            <span className="h-[5px] w-9 rounded-full bg-label3" />
          </div>
          <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 px-4 pt-1 pb-4">
            <div className="justify-self-start">{left}</div>
            <h2 className="text-[17px] font-semibold">{title}</h2>
            <div className="justify-self-end">{right}</div>
          </div>
          <div className="px-4">{children}</div>
        </div>
      </div>
    </>
  )
}

export function Section({ title, footer, children, flush }) {
  return (
    <section className="mb-6">
      {title && <h3 className="mb-1.5 px-4 text-[13px] font-normal uppercase tracking-wide text-label2">{title}</h3>}
      <div className={`sheet-group ${flush ? '' : 'p-3'}`}>{children}</div>
      {footer && <p className="mt-1.5 px-4 text-[12.5px] leading-snug text-label2">{footer}</p>}
    </section>
  )
}

export function Segmented({ value, onChange, options, label }) {
  const idx = Math.max(0, options.findIndex((o) => o.value === value))
  return (
    <div className="seg" role="group" aria-label={label}>
      <span className="seg-thumb" style={{ width: `calc((100% - 4px) / ${options.length})`, transform: `translateX(${idx * 100}%)` }} />
      {options.map((o) => (
        <button key={String(o.value)} type="button" aria-pressed={o.value === value} onClick={() => onChange(o.value)}>
          <span className="inline-flex items-center justify-center gap-1.5">
            {o.icon}
            {o.label}
          </span>
        </button>
      ))}
    </div>
  )
}

/** iOS grouped list with a checkmark on the selected row. */
export function CheckList({ value, onChange, options }) {
  return (
    <div>
      {options.map((o, i) => (
        <button key={o.value} type="button" className="list-row press" aria-pressed={o.value === value} onClick={() => onChange(o.value)}>
          <span className="min-w-0 flex-1 text-left">
            <span className="block text-[16px]">{o.label}</span>
            {o.sub && <span className="block text-[12.5px] text-label2">{o.sub}</span>}
          </span>
          {o.value === value && (
            <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="var(--accent)" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
              <path d="M5 12.5 10 17.5 19 7" />
            </svg>
          )}
          {i < options.length - 1 && <span className="list-sep" />}
        </button>
      ))}
    </div>
  )
}
