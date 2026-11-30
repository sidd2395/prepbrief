import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react'

// Small "i" button that explains something. Works on tap (mobile) and click,
// opens on hover for mouse users, closes on outside tap or Escape.
// The button has a 44px hit area but a negative margin so it doesn't push layout around.
export default function InfoTip({ label, children, className = '' }) {
  const [open, setOpen] = useState(false)
  const [shift, setShift] = useState(0)
  const id = useId()
  const wrapRef = useRef(null)
  const popRef = useRef(null)
  const lastPointer = useRef('')

  useEffect(() => {
    if (!open) return
    const onDown = (e) => { if (!wrapRef.current?.contains(e.target)) setOpen(false) }
    const onKey = (e) => { if (e.key === 'Escape') setOpen(false) }
    document.addEventListener('pointerdown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('pointerdown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  // Keep the bubble inside the viewport on narrow screens
  useLayoutEffect(() => {
    if (!open || !popRef.current) { setShift(0); return }
    const r = popRef.current.getBoundingClientRect()
    const margin = 12
    const vw = document.documentElement.clientWidth
    if (r.right > vw - margin) setShift(vw - margin - r.right)
    else if (r.left < margin) setShift(margin - r.left)
  }, [open])

  return (
    <span ref={wrapRef} className={`relative inline-flex align-middle ${className}`}>
      <button
        type="button"
        aria-label={label}
        aria-expanded={open}
        aria-describedby={open ? id : undefined}
        onPointerDown={(e) => { lastPointer.current = e.pointerType }}
        // Mouse users already opened it by hovering; a click shouldn't close it again
        onClick={() => {
          const viaMouse = lastPointer.current === 'mouse'
          lastPointer.current = ''
          setOpen((v) => (viaMouse ? true : !v))
        }}
        onPointerEnter={(e) => { if (e.pointerType === 'mouse') setOpen(true) }}
        onPointerLeave={(e) => { if (e.pointerType === 'mouse') setOpen(false) }}
        className="w-11 h-11 -m-3 flex items-center justify-center rounded-full text-slate-500 hover:text-slate-200 focus:outline-none focus-visible:text-slate-200 transition-colors"
      >
        <svg className="w-4 h-4" fill="none" viewBox="0 0 16 16" aria-hidden="true">
          <circle cx="8" cy="8" r="6.5" stroke="currentColor" strokeWidth="1.3" />
          <path d="M8 7.2V11M8 5v.3" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
        </svg>
      </button>
      {open && (
        <span
          ref={popRef}
          id={id}
          role="tooltip"
          style={{ transform: `translateX(calc(-50% + ${shift}px))` }}
          className="absolute top-full left-1/2 mt-3 z-40 w-[min(18rem,calc(100vw-1.5rem))] px-3.5 py-2.5 rounded-lg bg-slate-800 border border-white/10 shadow-xl text-sm text-slate-200 leading-relaxed normal-case tracking-normal font-normal text-left animate-fade-in"
        >
          {children}
        </span>
      )}
    </span>
  )
}
