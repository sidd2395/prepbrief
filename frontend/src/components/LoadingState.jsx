import { useState, useEffect } from 'react'

// Each step becomes "current" after `at` seconds. These are estimates of what the
// backend is doing; Brief's research→writing switch is driven by the real `stage`.
const STEPS = {
  fit: {
    estimate: 'Usually takes 15 to 25 seconds.',
    steps: [
      { at: 0, label: 'Reading your resume' },
      { at: 3, label: 'Comparing it against the job' },
      { at: 9, label: 'Scoring your fit' },
    ],
  },
  tailor: {
    estimate: 'Usually takes 30 to 45 seconds.',
    steps: [
      { at: 0, label: 'Reading your resume' },
      { at: 3, label: 'Comparing your wording with the job post' },
      { at: 10, label: 'Writing suggested swaps' },
    ],
  },
  brief: {
    estimate: 'Usually takes about a minute.',
    steps: [
      { stage: 'researching', label: 'Researching the company online' },
      { stage: 'generating', label: 'Writing your interview brief' },
    ],
  },
}

export default function LoadingState({ mode, stage }) {
  const [seconds, setSeconds] = useState(0)

  useEffect(() => {
    const id = setInterval(() => setSeconds(s => s + 1), 1000)
    return () => clearInterval(id)
  }, [])

  const cfg = STEPS[mode] || STEPS.fit
  const currentIndex = mode === 'brief'
    ? Math.max(0, cfg.steps.findIndex((s) => s.stage === stage))
    : cfg.steps.reduce((idx, s, i) => (seconds >= s.at ? i : idx), 0)

  let note = cfg.estimate
  if (seconds >= 90) note = 'Still working. Thanks for your patience, it should finish shortly.'
  else if (seconds >= 60) note = 'This is taking longer than usual, possibly due to high demand. Please keep this page open.'
  else if (seconds >= 30) note = mode === 'brief'
    ? `Still working (${seconds}s). The brief is long, so this step often takes a minute. Please keep this page open.`
    : `Still working (${seconds}s). Checking every suggestion against your resume takes a little longer. Please keep this page open.`

  return (
    <div role="status" aria-live="polite" className="flex flex-col items-center gap-6 py-12 animate-fade-in">
      <div className="relative w-14 h-14 flex items-center justify-center" aria-hidden="true">
        <span className="absolute inset-0 rounded-full border border-white/10 animate-ping" style={{ animationDuration: '2s' }} />
        <span className="absolute inset-1.5 rounded-full border border-white/15 animate-pulse" style={{ animationDuration: '2.5s' }} />
        <span className="w-3 h-3 rounded-full bg-slate-200/80" />
      </div>

      <ol className="flex flex-col gap-2.5 w-full max-w-xs">
        {cfg.steps.map((s, i) => {
          const done = i < currentIndex
          const current = i === currentIndex
          return (
            <li key={s.label} className={`flex items-center gap-3 text-sm transition-colors ${
              current ? 'text-slate-100' : done ? 'text-slate-400' : 'text-slate-600'
            }`}>
              <span className="w-4 h-4 shrink-0 flex items-center justify-center" aria-hidden="true">
                {done ? (
                  <svg className="w-4 h-4 text-emerald-400" fill="none" viewBox="0 0 16 16">
                    <path d="M3.5 8.5l3 3 6-7" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                ) : (
                  <span className={`w-1.5 h-1.5 rounded-full ${current ? 'bg-slate-100 animate-pulse' : 'bg-slate-700'}`} />
                )}
              </span>
              <span>
                {s.label}{current ? '…' : ''}
                {done && <span className="sr-only"> (done)</span>}
              </span>
            </li>
          )
        })}
      </ol>

      <p key={note} className="text-slate-400 text-xs text-center max-w-xs animate-fade-in">{note}</p>
    </div>
  )
}
