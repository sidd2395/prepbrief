import { useState, useEffect } from 'react'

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
  const { fit_score, verdict, summary, top_reasons, gaps, recommendation } = data
  const cfg = scoreConfig(fit_score)

  return (
    <div className="space-y-6 animate-fade-in-up">
      <p className="text-xs text-slate-500">Your overall match for this role based on your resume versus the job requirements.</p>

      {/* Score hero card */}
      <div className={`rounded-2xl border ${cfg.ring} bg-gradient-to-br ${cfg.glow} p-8 sm:p-10`}>
        <div className="flex flex-col sm:flex-row items-center gap-8">
          <div className="flex flex-col items-center gap-2 shrink-0">
            <CircularProgress score={fit_score} cfg={cfg} />
            <p className="text-xs text-slate-500 text-center max-w-[160px] leading-snug">This score reflects how a recruiter screening your resume would rate your match for this specific role.</p>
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
      </div>

      {/* Reasons + Gaps two-col */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
        <div>
          <h3 className="font-heading font-semibold text-slate-100 text-base pl-4 border-l-[3px] border-amber-500/50 mb-2">
            Why this score
          </h3>
          <p className="text-xs text-slate-500 mb-4 pl-4">The specific reasons behind your score.</p>
          <div className="space-y-3">
            {top_reasons.map((reason, i) => (
              <div
                key={i}
                className="flex gap-4 p-5 rounded-xl bg-gradient-to-br from-slate-800/50 to-slate-900/60 border border-slate-700/50 animate-fade-in-up"
                style={{ animationDelay: `${i * 60}ms` }}
              >
                <span className="text-amber-500 font-heading font-bold text-sm shrink-0 mt-0.5 w-5 text-center">
                  {i + 1}
                </span>
                <p className="text-slate-200 text-sm leading-relaxed">{reason}</p>
              </div>
            ))}
          </div>
        </div>

        {gaps && gaps.length > 0 && (
          <div>
            <h3 className="font-heading font-semibold text-slate-100 text-base pl-4 border-l-[3px] border-amber-500/50 mb-2">
              Gaps to address
            </h3>
            <p className="text-xs text-slate-500 mb-4 pl-4">These are the areas where your resume falls short of what this role requires. Each gap includes a specific tip on whether to address it, how to address it, and what that means for your application decision.</p>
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
                      <span className={`inline-block text-xs px-2 py-0.5 rounded-full font-medium ${GAP_TYPE_PILL[g.gap_type] || 'bg-slate-800 text-slate-400 border border-slate-700'}`}>
                        {g.gap_type.replace(/_/g, ' ')}
                      </span>
                    </div>
                  </div>
                  <p className="text-xs text-slate-400 leading-relaxed pl-4 border-l border-slate-700/60">{g.coaching_tip}</p>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Recommendation */}
      <div className="flex gap-4 p-6 rounded-xl bg-gradient-to-br from-amber-500/8 to-slate-900/60 border border-amber-500/20">
        <svg className="w-5 h-5 text-amber-500 shrink-0 mt-0.5" fill="none" viewBox="0 0 16 16">
          <path d="M8 2L8 10M8 13v.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/>
        </svg>
        <div>
          <div className="text-xs uppercase tracking-widest text-amber-600/80 mb-1.5 font-medium">Recommendation</div>
          <p className="text-slate-100 text-sm leading-relaxed">{recommendation}</p>
        </div>
      </div>
    </div>
  )
}
