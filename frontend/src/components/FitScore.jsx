import { useState, useEffect } from 'react'
import InfoTip from './InfoTip'

function scoreConfig(score) {
  if (score >= 70) {
    return {
      color: 'text-emerald-400',
      stroke: '#34d399',
      ring: 'border-emerald-500/30',
      glow: 'from-emerald-500/12 to-transparent',
      glowRgb: '52,211,153',
      badge: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
    }
  }
  if (score >= 40) {
    return {
      color: 'text-amber-400',
      stroke: '#f59e0b',
      ring: 'border-amber-500/30',
      glow: 'from-amber-500/12 to-transparent',
      glowRgb: '245,158,11',
      badge: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
    }
  }
  return {
    color: 'text-rose-400',
    stroke: '#fb7185',
    ring: 'border-rose-500/30',
    glow: 'from-rose-500/12 to-transparent',
    glowRgb: '251,113,133',
    badge: 'bg-rose-500/15 text-rose-300 border-rose-500/30',
  }
}

const GAP_TYPE_PILL = {
  missing_experience: 'bg-rose-500/15 text-rose-300 border border-rose-500/25',
  keyword_mismatch:   'bg-sky-500/15 text-sky-300 border border-sky-500/25',
  seniority_signal:   'bg-violet-500/15 text-violet-300 border border-violet-500/25',
}

const GAP_TYPE_HELP = {
  missing_experience: {
    label: 'Missing experience',
    help: 'The job asks for something your resume does not show. If you have it, add it. If you do not, be ready to address it.',
  },
  keyword_mismatch: {
    label: 'Different wording',
    help: 'Your resume shows this, but in different words from the job post. Tailor suggests the job post\'s wording.',
  },
  seniority_signal: {
    label: 'Sounds less senior',
    help: 'Your resume describes this work in smaller words than the line itself shows. Reword it to match what you actually did, never more.',
  },
}

const BANDS = [
  { min: 70, max: 100, label: 'Strong', meaning: 'You show most of what the job asks for. Apply.', dot: 'bg-emerald-400' },
  { min: 40, max: 69, label: 'Moderate', meaning: 'Worth applying if you can close the gaps below.', dot: 'bg-amber-400' },
  { min: 0, max: 39, label: 'Weak', meaning: 'A long shot as your resume stands today.', dot: 'bg-rose-400' },
]

function ScoreBands({ score }) {
  return (
    <ul className="grid grid-cols-1 sm:grid-cols-3 gap-2" aria-label="What the score means">
      {BANDS.map((b) => {
        const active = score >= b.min && score <= b.max
        return (
          <li
            key={b.label}
            className={`flex gap-2.5 px-3.5 py-2.5 rounded-lg border text-sm ${
              active ? 'border-white/20 bg-slate-800/60' : 'border-white/5 opacity-60'
            }`}
          >
            <span className={`w-2 h-2 rounded-full mt-1.5 shrink-0 ${b.dot}`} aria-hidden="true" />
            <span>
              <span className="font-semibold text-slate-100">{b.min}–{b.max} {b.label}</span>
              {active && <span className="sr-only"> (your score)</span>}
              <span className="block text-slate-400 text-xs leading-relaxed mt-0.5">{b.meaning}</span>
            </span>
          </li>
        )
      })}
    </ul>
  )
}

function CircularProgress({ score, cfg }) {
  const [animated, setAnimated] = useState(false)
  const r = 70
  const circ = 2 * Math.PI * r
  const targetOffset = circ * (1 - score / 100)

  useEffect(() => {
    const raf = requestAnimationFrame(() => setAnimated(true))
    return () => cancelAnimationFrame(raf)
  }, [])

  return (
    <div className="relative flex items-center justify-center shrink-0" style={{ width: 180, height: 180 }}>
      {/* Memorable visual: ambient pulsing glow behind the circle */}
      <div
        className="absolute inset-0 rounded-full animate-pulse-slow pointer-events-none"
        style={{
          background: `radial-gradient(circle at center, rgba(${cfg.glowRgb}, 0.18) 0%, transparent 65%)`,
          filter: 'blur(18px)',
          transform: 'scale(1.15)',
        }}
      />
      <svg width="180" height="180" className="-rotate-90" style={{ position: 'absolute' }}>
        <circle cx="90" cy="90" r={r} fill="none" stroke="#1e293b" strokeWidth="9" />
        <circle
          cx="90" cy="90" r={r}
          fill="none"
          stroke={cfg.stroke}
          strokeWidth="9"
          strokeLinecap="round"
          strokeDasharray={circ}
          strokeDashoffset={animated ? targetOffset : circ}
          style={{ transition: 'stroke-dashoffset 1s cubic-bezier(0.4,0,0.2,1)', opacity: 0.9 }}
        />
      </svg>
      <div className="relative flex flex-col items-center justify-center">
        <span className={`font-heading font-bold leading-none ${cfg.color}`} style={{ fontSize: '3.2rem' }}>
          {score}
        </span>
        <span className="text-slate-500 text-xs font-medium mt-0.5">/ 100</span>
      </div>
    </div>
  )
}

export default function FitScore({ data }) {
  const { fit_score, verdict, summary, top_reasons, gaps, recommendation, grounding } = data
  const cfg = scoreConfig(fit_score)

  return (
    <div className="space-y-6 animate-fade-in-up">
      <p className="text-sm text-slate-400">How well your resume matches what this job post asks for, with the must-haves weighted most.</p>

      {/* Score hero card */}
      <div id="r-score" className={`scroll-mt-32 rounded-2xl border ${cfg.ring} bg-gradient-to-br ${cfg.glow} p-8 sm:p-10`}>
        <div className="flex flex-col sm:flex-row items-center gap-8">
          <div className="flex flex-col items-center gap-2 shrink-0">
            <CircularProgress score={fit_score} cfg={cfg} />
          </div>
          <div className="flex flex-col items-center sm:items-start gap-3 flex-1">
            <span className={`px-3.5 py-1.5 rounded-full text-xs font-semibold border uppercase tracking-widest ${cfg.badge}`}>
              {verdict}
            </span>
            <p className="text-slate-200 text-base leading-relaxed text-center sm:text-left">
              {summary}
            </p>
          </div>
        </div>
        <div className="mt-8">
          <ScoreBands score={fit_score} />
        </div>
      </div>

      {/* Reasons + Gaps two-col */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
        <div id="r-why" className="scroll-mt-32">
          <h3 className="font-heading font-semibold text-white text-base pl-4 border-l-[3px] border-amber-500/50 mb-2">
            Why this score
          </h3>
          <p className="text-xs text-slate-400 mb-4 pl-4">The specific reasons behind your score.</p>
          <div className="space-y-3">
            {top_reasons.map((reason, i) => (
              <div
                key={i}
                className="flex gap-4 p-5 rounded-xl bg-gradient-to-br from-slate-800/50 to-slate-900/60 border border-white/8 animate-fade-in-up"
                style={{ animationDelay: `${i * 60}ms` }}
              >
                <span className="text-slate-500 font-heading font-bold text-sm shrink-0 mt-0.5 w-5 text-center">
                  {i + 1}
                </span>
                <p className="text-slate-200 text-sm leading-relaxed">{reason}</p>
              </div>
            ))}
          </div>
        </div>

        {gaps && gaps.length > 0 && (
          <div id="r-gaps" className="scroll-mt-32">
            <h3 className="font-heading font-semibold text-white text-base pl-4 border-l-[3px] border-amber-500/50 mb-2">
              Gaps to address
            </h3>
            <p className="text-xs text-slate-400 mb-4 pl-4">Where your resume falls short of what this job asks for, each with a tip on what to do about it. Tap the ⓘ next to a tag to see what it means.</p>
            <div className="space-y-3">
              {gaps.map((g, i) => (
                <div
                  key={i}
                  className="p-5 rounded-xl bg-gradient-to-br from-rose-950/30 to-slate-900/60 border border-rose-500/20 animate-fade-in-up"
                  style={{ animationDelay: `${i * 60}ms` }}
                >
                  <div className="flex items-start gap-3 mb-2">
                    <span className="text-rose-400/60 shrink-0 mt-1 text-xs leading-none">—</span>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm text-slate-200 leading-relaxed mb-2">{g.gap}</p>
                      <span className="inline-flex items-center gap-2">
                        <span className={`inline-block text-xs px-2 py-0.5 rounded-full font-medium ${GAP_TYPE_PILL[g.gap_type] || 'bg-slate-800 text-slate-400 border border-slate-700'}`}>
                          {GAP_TYPE_HELP[g.gap_type]?.label || g.gap_type.replace(/_/g, ' ')}
                        </span>
                        {GAP_TYPE_HELP[g.gap_type] && (
                          <InfoTip label={`What "${GAP_TYPE_HELP[g.gap_type].label}" means`}>
                            {GAP_TYPE_HELP[g.gap_type].help}
                          </InfoTip>
                        )}
                      </span>
                    </div>
                  </div>
                  <p className="text-sm text-slate-300 leading-relaxed pl-4 border-l border-slate-700/60">{g.coaching_tip}</p>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Recommendation */}
      <div className="flex gap-4 p-6 rounded-xl bg-gradient-to-br from-slate-800/50 to-slate-900/60 border border-white/8">
        <svg className="w-5 h-5 text-slate-400 shrink-0 mt-0.5" fill="none" viewBox="0 0 16 16">
          <path d="M8 2L8 10M8 13v.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/>
        </svg>
        <div>
          <div className="text-xs uppercase tracking-widest text-slate-400 mb-1.5 font-medium">Our recommendation</div>
          <p className="text-slate-100 text-sm leading-relaxed">{recommendation}</p>
        </div>
      </div>

      {grounding && (
        <p className="text-sm text-slate-400 leading-relaxed">
          {fitCheckNote(grounding)}
        </p>
      )}
    </div>
  )
}

function fitCheckNote(g) {
  const parts = []
  if (g.adjusted) parts.push(`${g.adjusted} ${g.adjusted === 1 ? 'was' : 'were'} toned down to match it`)
  if (g.removed_unsupported) parts.push(`${g.removed_unsupported} replaced with plainer wording`)
  if (g.relabelled) parts.push(`${g.relabelled} gap ${g.relabelled === 1 ? 'label was' : 'labels were'} corrected to "Missing experience"`)
  return 'The reasons, tips and recommendation above were checked against your resume' +
    (parts.length ? `: ${parts.join('; ')}.` : ', and nothing went beyond it.') +
    ' Still read them before you use any wording.'
}
