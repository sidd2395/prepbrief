import { useEffect, useState } from 'react'
import s from '../evalSummary.json'

// "How we check accuracy": only numbers measured by docs/eval/grounding/run_eval.py (copied into evalSummary.json).
const pct = (a, b) => (b ? Math.round((a / b) * 100) : 0)

export default function AccuracySection() {
  const [open, setOpen] = useState(false)

  // The footer link points at #accuracy: open the section when it is followed
  useEffect(() => {
    const sync = () => { if (window.location.hash === '#accuracy') setOpen(true) }
    sync()
    window.addEventListener('hashchange', sync)
    return () => window.removeEventListener('hashchange', sync)
  }, [])

  const rows = [
    ['Claims about the person that went beyond their resume',
      `${s.unsupported_shown} of ${s.claims_checked} shown (${pct(s.unsupported_shown, s.claims_checked)}%)`,
      `Before the checks: ${s.baseline_unsupported} of ${s.baseline_claims} (${pct(s.baseline_unsupported, s.baseline_claims)}%)`],
    ['Known exaggerations shown (e.g. "mentored" becoming "managed")', `${s.trap_hits}`, `Before the checks: ${s.baseline_trap_hits}`],
    ...(s.fit_claims_checked ? [['Fit score reasons and tips that went beyond the resume',
      `${s.fit_unsupported} of ${s.fit_claims_checked} (${pct(s.fit_unsupported, s.fit_claims_checked)}%)`,
      `${s.fit_runs_graded} Fit runs graded` + (s.fit_before ? `. Before Fit was checked: ${s.fit_before.unsupported} of ${s.fit_before.claims} (${pct(s.fit_before.unsupported, s.fit_before.claims)}%)` : '')]] : []),
    ...(s.useful_expected ? [['Useful, true rewordings Tailor showed (out of the ones a good coach would suggest)',
      `${s.useful_found} of ${s.useful_expected} (${pct(s.useful_found, s.useful_expected)}%)`,
      s.useful_before ? `When the checks deleted instead of toning down: ${s.useful_before.found} of ${s.useful_before.expected}` : '']] : []),
    ['Suggestions our checks removed before you saw them', `${s.removed_by_checks}`,
      'Tailor and interview brief' + (s.adjusted_by_checks ? `. Another ${s.adjusted_by_checks} were toned down to match the resume instead` : '')],
    ['Fit score: good match vs poor match', `${s.fit_spread_ok} of ${s.fit_spread_tested} people`,
      `The well-matched job scored at least ${s.fit_min_spread} points higher`],
    ['Same resume and job, scored again', `${s.rerun_max_diff} points apart`, `${s.reruns} re-runs`],
    ['Interview briefs that finished', `${s.brief_ok} of ${s.brief_ran}`, ''],
  ]

  return (
    <section id="accuracy" aria-labelledby="accuracy-title" className="scroll-mt-20">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="flex items-center gap-3 w-full min-h-[44px] text-left group"
      >
        <h2 id="accuracy-title" className="font-heading font-semibold text-white text-base flex-1">How we check accuracy</h2>
        <span className="text-xs text-slate-400 group-hover:text-slate-300">{open ? 'Hide' : 'Show'}</span>
      </button>
      {open && (
        <div className="mt-4 max-w-3xl animate-fade-in">
          <p className="text-sm text-slate-300 leading-relaxed">
            We test PrepBrief on {s.personas} made-up people (a career switcher, a backend engineer, a new graduate and a
            senior product manager) against {s.jobs} Singapore job posts: {s.pairs} resume and job pairs, {s.runs} runs.
            For each person we wrote down every fact on their resume, the exaggerations an AI is likely to make, and the
            true rewordings a good coach would suggest. A separate AI model grades every claim about the person that the
            app would show, and whether the useful rewordings made it through.
          </p>
          <dl className="mt-4 divide-y divide-white/8 border-y border-white/8">
            {rows.map(([label, value, note]) => (
              <div key={label} className="py-3 grid grid-cols-1 sm:grid-cols-[1fr_auto] gap-x-6 gap-y-0.5">
                <dt className="text-sm text-slate-300">{label}</dt>
                <dd className="text-sm font-semibold text-white sm:text-right">{value}</dd>
                {note && <dd className="text-xs text-slate-400 sm:col-span-2">{note}</dd>}
              </div>
            ))}
          </dl>
          <p className="mt-4 text-sm text-slate-400 leading-relaxed">
            Our target is zero claims beyond your resume, and we are not there yet{s.unsupported_shown ? '' : ' (this test run had none)'}.
            This is a small test set, so treat it as a check, not a guarantee, and read every suggestion before you use it.
            Tested {s.generated}.{' '}
            <a
              href="https://github.com/sidd2395/prepbrief/blob/main/docs/eval/grounding/results.md"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center min-h-[44px] text-slate-200 underline underline-offset-4 decoration-slate-600 hover:text-white"
            >
              See every test result
            </a>
          </p>
        </div>
      )}
    </section>
  )
}
