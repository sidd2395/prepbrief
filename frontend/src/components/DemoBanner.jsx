import { useRef } from 'react'
import { DEMO_PROFILE_LABEL } from '../demoData'

// Shown on the form and on every results view whenever the demo resume is in use.
// The upload button opens the file picker directly so it works from a tap on mobile.
export default function DemoBanner({ variant = 'results', onFile, onPreview, onExit }) {
  const fileRef = useRef(null)

  const lead = variant === 'results'
    ? <>You're viewing results for a demo profile ({DEMO_PROFILE_LABEL}).</>
    : <>You're using a demo profile ({DEMO_PROFILE_LABEL}). Results will be about her, not you.</>

  return (
    <div
      role="status"
      className="rounded-xl border border-indigo-400/30 bg-indigo-500/10 p-4 sm:p-5 flex flex-col gap-3"
    >
      <div className="flex gap-3">
        <svg className="w-5 h-5 text-indigo-300 shrink-0 mt-0.5" fill="none" viewBox="0 0 16 16" aria-hidden="true">
          <circle cx="8" cy="5.5" r="2.5" stroke="currentColor" strokeWidth="1.3" />
          <path d="M3 14c.6-2.6 2.6-4 5-4s4.4 1.4 5 4" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
        </svg>
        <p className="text-indigo-100 text-sm leading-relaxed">
          {lead} Upload your resume for your own results.
        </p>
      </div>

      <input
        ref={fileRef}
        type="file"
        accept=".pdf,.docx"
        className="hidden"
        onChange={(e) => { const f = e.target.files[0]; if (f) onFile(f); e.target.value = '' }}
      />
      <div className="flex flex-wrap items-center gap-2 sm:pl-8">
        <button
          type="button"
          onClick={() => fileRef.current?.click()}
          className="min-h-[44px] flex items-center gap-2 px-4 rounded-xl bg-slate-100 hover:bg-white text-slate-900 text-sm font-semibold transition-colors"
        >
          <svg className="w-4 h-4" fill="none" viewBox="0 0 16 16" aria-hidden="true">
            <path d="M8 10V2M4.5 5.5L8 2l3.5 3.5M2.5 11v2.5h11V11" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          Upload my resume
        </button>
        <button
          type="button"
          onClick={onPreview}
          className="min-h-[44px] px-4 rounded-xl border border-indigo-300/30 hover:border-indigo-200/50 text-indigo-100 text-sm font-medium transition-colors"
        >
          View demo resume
        </button>
        {onExit && (
          <button
            type="button"
            onClick={onExit}
            className="min-h-[44px] px-3 text-indigo-200/80 hover:text-indigo-100 text-sm underline underline-offset-4 transition-colors"
          >
            Paste my own instead
          </button>
        )}
      </div>
    </div>
  )
}
