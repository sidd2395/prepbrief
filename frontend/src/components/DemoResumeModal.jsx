import { useEffect, useRef } from 'react'

// Full-screen on phones, centred dialog on larger screens.
export default function DemoResumeModal({ open, onClose, demo, error, onRetry, isActive, onUse }) {
  const dialogRef = useRef(null)
  const closeRef = useRef(null)

  useEffect(() => {
    if (!open) return
    const previouslyFocused = document.activeElement
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    closeRef.current?.focus()

    const onKey = (e) => {
      if (e.key === 'Escape') { e.preventDefault(); onClose() }
      if (e.key === 'Tab' && dialogRef.current) {
        const focusables = dialogRef.current.querySelectorAll('button, [href], [tabindex]:not([tabindex="-1"])')
        if (!focusables.length) return
        const first = focusables[0]
        const last = focusables[focusables.length - 1]
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus() }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus() }
      }
    }
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = prevOverflow
      previouslyFocused?.focus?.()
    }
  }, [open, onClose])

  if (!open) return null

  return (
    <div className="fixed inset-0 z-50 flex items-stretch sm:items-center justify-center sm:p-6">
      <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" onClick={onClose} aria-hidden="true" />
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="demo-resume-title"
        className="relative w-full sm:max-w-2xl sm:max-h-[85vh] flex flex-col bg-navy-900 sm:rounded-2xl border-0 sm:border border-white/10 shadow-2xl animate-fade-in"
      >
        <div className="flex items-start justify-between gap-4 px-4 sm:px-6 pt-4 sm:pt-5 pb-3 border-b border-white/8">
          <div className="min-w-0">
            <p className="text-xs text-indigo-300 font-medium mb-1">Demo resume</p>
            <h2 id="demo-resume-title" className="font-heading font-semibold text-white text-lg leading-tight">
              {demo ? `${demo.name}, ${demo.title}` : 'Demo resume'}
            </h2>
            <p className="text-slate-400 text-sm mt-1">
              This is exactly what we analyse when you choose the demo. It's a made-up profile.
            </p>
          </div>
          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            aria-label="Close demo resume"
            className="shrink-0 w-11 h-11 -mr-2 -mt-1 flex items-center justify-center rounded-xl text-slate-400 hover:text-white hover:bg-slate-800/60 transition-colors"
          >
            <svg className="w-4 h-4" fill="none" viewBox="0 0 16 16" aria-hidden="true">
              <path d="M3.5 3.5l9 9M12.5 3.5l-9 9" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
            </svg>
          </button>
        </div>

        <div className="flex-1 overflow-y-auto scrollbar-thin px-4 sm:px-6 py-4">
          {error ? (
            <div className="text-sm text-red-400">
              <p className="mb-3">We couldn't load the demo resume. Check your connection and try again.</p>
              <button type="button" onClick={onRetry} className="min-h-[44px] px-4 rounded-xl border border-white/15 text-slate-200">
                Try again
              </button>
            </div>
          ) : demo ? (
            <pre className="whitespace-pre-wrap break-words font-body text-sm text-slate-300 leading-relaxed">{demo.text}</pre>
          ) : (
            <p className="text-sm text-slate-400">Loading demo resume…</p>
          )}
        </div>

        <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 px-4 sm:px-6 py-3 border-t border-white/8">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] px-5 rounded-xl border border-white/10 hover:border-white/20 text-slate-300 text-sm font-medium transition-colors"
          >
            Close
          </button>
          {!isActive && (
            <button
              type="button"
              onClick={onUse}
              disabled={!demo}
              className="min-h-[44px] px-5 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:bg-amber-500/30 text-[#080d1a] font-heading font-semibold text-sm transition-colors"
            >
              Use this demo resume
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
