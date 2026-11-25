// "What to do next" block shown under every result. The advice and the main button depend on the
// result itself, so a weak fit never pushes you to tailor and an empty Tailor result never says "copy".
function contentFor(mode, data) {
  if (mode === 'fit') {
    const score = data?.fit_score ?? 0
    if (score < 40) {
      return {
        advice: 'This job is a long shot with your resume as it stands. Look for roles closer to your background, or close the critical gaps above before applying.',
        primary: { action: 'startOver', label: 'Try a different job' },
        secondary: [{ mode: 'tailor', label: 'Tailor my resume anyway', run: true }],
      }
    }
    return {
      advice: score < 70
        ? 'Worth applying if you can close the gaps above. Fix any you honestly can, then get the exact wording to use.'
        : 'A strong match. Get the exact wording to use, then prepare for the interview.',
      primary: { mode: 'tailor', label: 'Next: tailor my resume to this job', run: true },
      secondary: [{ mode: 'brief', label: 'Prep for the interview', run: true }],
    }
  }
  if (mode === 'tailor') {
    const shown = data?.grounding?.shown ?? (
      Object.values(data?.swaps || {}).reduce((n, v) => n + (v?.length || 0), 0) + (data?.resume_rewrites?.length || 0))
    return {
      advice: shown > 0
        ? 'Copy the swaps and rewrites you agree with into your resume, keeping only what is true for you. Then run Fit Score again to see if your score improves.'
        : 'There is nothing to change for this job post. Prepare for the interview, or check your fit score.',
      primary: { mode: 'brief', label: 'Next: prep for the interview', run: true },
      secondary: [{ mode: 'fit', label: 'Re-check my fit score', run: true }],
    }
  }
  if (mode === 'brief') {
    return {
      advice: 'Rehearse the tough questions out loud and pick two or three questions to ask them. This brief is saved in your Tracker, or download it as a PDF above.',
      primary: { mode: 'tracker', label: 'Open my Tracker' },
      secondary: [{ mode: 'fit', label: 'Check my fit score', run: true }],
    }
  }
  return null
}

export default function NextSteps({ mode, data, onSwitchMode, onStartOver }) {
  const c = contentFor(mode, data)
  if (!c) return null
  const go = (b) => (b.action === 'startOver' ? onStartOver() : onSwitchMode(b.mode, { run: !!b.run }))

  return (
    <section id="r-next" aria-labelledby="next-steps-title" className="scroll-mt-32 mt-10 p-5 sm:p-6 rounded-2xl border border-white/10 bg-slate-900/50">
      <h3 id="next-steps-title" className="font-heading font-semibold text-white text-base mb-1.5">What to do next</h3>
      <p className="text-sm text-slate-300 leading-relaxed mb-4 max-w-2xl">{c.advice}</p>
      <div className="flex flex-col sm:flex-row sm:flex-wrap gap-2">
        <button
          type="button"
          onClick={() => go(c.primary)}
          className="min-h-[44px] px-5 rounded-xl bg-slate-100 hover:bg-white text-slate-900 text-sm font-semibold transition-colors"
        >
          {c.primary.label} →
        </button>
        {c.secondary.map((s) => (
          <button
            key={s.label}
            type="button"
            onClick={() => go(s)}
            className="min-h-[44px] px-5 rounded-xl border border-white/15 hover:border-white/30 text-slate-200 text-sm font-medium transition-colors"
          >
            {s.label}
          </button>
        ))}
        {c.primary.action !== 'startOver' && (
          <button
            type="button"
            onClick={onStartOver}
            className="min-h-[44px] px-5 rounded-xl text-slate-400 hover:text-slate-200 text-sm font-medium underline underline-offset-4 decoration-slate-600 transition-colors"
          >
            Start over with a new job
          </button>
        )}
      </div>
    </section>
  )
}
