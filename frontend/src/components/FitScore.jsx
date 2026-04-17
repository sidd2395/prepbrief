import { useState, useEffect } from 'react'

function scoreConfig(score) {
  if (score >= 70) {
    return {
      color: 'text-emerald-400',
      stroke: '#34d399',
      ring: 'border-emerald-500/30',
      glow: 'from-emerald-500/10 to-transparent',
      badge: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30',
      bar: 'bg-emerald-500',
    }
  }
  if (score >= 40) {
    return {
      color: 'text-amber-400',
      stroke: '#f59e0b',
      ring: 'border-amber-500/30',
      glow: 'from-amber-500/10 to-transparent',
      badge: 'bg-amber-500/15 text-amber-400 border-amber-500/30',
      bar: 'bg-amber-500',
    }
  }
  return {
    color: 'text-red-400',
    stroke: '#f87171',
    ring: 'border-red-500/30',
    glow: 'from-red-500/10 to-transparent',
    badge: 'bg-red-500/15 text-red-400 border-red-500/30',
    bar: 'bg-red-500',
  }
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
        <span className="text-slate-600 text-xs font-medium mt-0.5">/ 100</span>
      </div>
    </div>
  )
}

export default function FitScore({ data }) {
  const { fit_score, verdict, summary, top_reasons, gaps, recommendation } = data
  const cfg = scoreConfig(fit_score)

  return (
    <div className="space-y-4 animate-fade-in-up">
      <p className="text-xs text-slate-600">Your overall match for this role based on your resume versus the job requirements.</p>
      <div className={`rounded-2xl border ${cfg.ring} bg-gradient-to-br ${cfg.glow} p-6 sm:p-8`}>
        <div className="flex flex-col sm:flex-row items-center gap-6">
          <CircularProgress score={fit_score} cfg={cfg} />
          <div className="flex flex-col items-center sm:items-start gap-2.5 flex-1">
            <span className={`px-3 py-1 rounded-full text-xs font-semibold border uppercase tracking-widest ${cfg.badge}`}>
              {verdict}
            </span>
            <p className="text-slate-300 text-sm sm:text-base leading-relaxed text-center sm:text-left">
              {summary}
            </p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div>
          <h3 className="font-heading font-semibold text-slate-200 text-sm pl-4 border-l-2 border-amber-500/40 mb-1">
            Why this score
          </h3>
          <p className="text-xs text-slate-600 mb-3 pl-4">The specific reasons behind your score, both positive and negative.</p>
          <div className="space-y-2">
            {top_reasons.map((reason, i) => (
              <div
                key={i}
                className="flex gap-3 p-4 rounded-xl bg-navy-800/60 border border-slate-800/60 animate-fade-in-up"
                style={{ animationDelay: `${i * 60}ms` }}
              >
                <span className="text-amber-500 font-heading font-bold text-sm shrink-0 mt-0.5 w-4 text-center">
                  {i + 1}
                </span>
                <p className="text-slate-300 text-sm leading-relaxed">{reason}</p>
              </div>
            ))}
          </div>
        </div>

        {gaps && gaps.length > 0 && (
          <div>
            <h3 className="font-heading font-semibold text-slate-200 text-sm pl-4 border-l-2 border-amber-500/40 mb-1">
              Gaps to address
            </h3>
            <p className="text-xs text-slate-600 mb-3 pl-4">Skills or experience missing or not clearly shown in your resume. Each gap includes a tip.</p>
            <div className="space-y-2">
              {gaps.map((g, i) => (
                <div
                  key={i}
                  className="flex gap-3 p-4 rounded-xl bg-red-500/5 border border-red-500/15 animate-fade-in-up"
                  style={{ animationDelay: `${i * 60}ms` }}
                >
                  <span className="text-red-400/70 shrink-0 mt-0.5 text-xs">-</span>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap mb-1">
                      <span className="text-sm text-slate-300 leading-relaxed">{g.gap}</span>
                      <span className="text-xs px-1.5 py-0.5 rounded bg-slate-800/80 border border-slate-700/50 text-slate-500 whitespace-nowrap">
                        {g.gap_type.replace(/_/g, ' ')}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 leading-relaxed">{g.coaching_tip}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      <div className="flex gap-3 p-4 rounded-xl bg-navy-800/50 border border-slate-700/50">
        <svg className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" fill="none" viewBox="0 0 16 16">
          <path d="M8 2L8 10M8 13v.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/>
        </svg>
        <div>
          <div className="text-xs uppercase tracking-widest text-slate-600 mb-1">Recommendation</div>
          <p className="text-slate-200 text-sm leading-relaxed">{recommendation}</p>
        </div>
      </div>
    </div>
  )
}
