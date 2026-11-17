// "What now?" block shown under every result, so users always know the next move.
const CONTENT = {
  fit: {
    advice: 'Read the gaps above. Fix any you can honestly fix, then get the exact wording to use.',
    primary: { mode: 'tailor', label: 'Next: tailor my resume to this job' },
    secondary: [{ mode: 'brief', label: 'Prep for the interview' }],
  },
  tailor: {
    advice: 'Copy the swaps and rewrites you agree with into your resume, keeping only what is true for you. Then run Fit Score again to see if your score improves.',
    primary: { mode: 'brief', label: 'Next: prep for the interview' },
    secondary: [{ mode: 'fit', label: 'Re-check my fit score' }],
  },
  brief: {
    advice: 'Rehearse the tough questions out loud and pick two or three questions to ask them. This brief is saved in your Tracker, or download it as a PDF above.',
    primary: { mode: 'tracker', label: 'Open my Tracker' },
    secondary: [{ mode: 'fit', label: 'Check my fit score' }],
  },
}

export default function NextSteps({ mode, onSwitchMode, onStartOver }) {
  const c = CONTENT[mode]
  if (!c) return null

  return (
    <section aria-labelledby="next-steps-title" className="mt-10 p-5 sm:p-6 rounded-2xl border border-white/10 bg-slate-900/50">
      <h3 id="next-steps-title" className="font-heading font-semibold text-white text-base mb-1.5">What to do next</h3>
      <p className="text-sm text-slate-300 leading-relaxed mb-4 max-w-2xl">{c.advice}</p>
      <div className="flex flex-col sm:flex-row sm:flex-wrap gap-2">
        <button
          type="button"
          onClick={() => onSwitchMode(c.primary.mode)}
          className="min-h-[44px] px-5 rounded-xl bg-slate-100 hover:bg-white text-slate-900 text-sm font-semibold transition-colors"
        >
          {c.primary.label} →
        </button>
        {c.secondary.map((s) => (
          <button
            key={s.mode}
            type="button"
            onClick={() => onSwitchMode(s.mode)}
            className="min-h-[44px] px-5 rounded-xl border border-white/15 hover:border-white/30 text-slate-200 text-sm font-medium transition-colors"
          >
            {s.label}
          </button>
        ))}
        <button
          type="button"
          onClick={onStartOver}
          className="min-h-[44px] px-5 rounded-xl text-slate-400 hover:text-slate-200 text-sm font-medium underline underline-offset-4 decoration-slate-600 transition-colors"
        >
          Start over with a new job
        </button>
      </div>
    </section>
  )
}
