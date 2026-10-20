const STEPS = [
  { id: 'fit',    step: 1, label: 'Fit Score',      shortLabel: 'Fit',    description: 'How well you match',  tooltip: 'Find out how well your resume matches this role before you apply' },
  { id: 'tailor', step: 2, label: 'Tailor to Apply', shortLabel: 'Tailor', description: 'Align your language', tooltip: 'Get exact language changes that help your resume pass automated filters' },
  { id: 'brief',  step: 3, label: 'Prep Brief',      shortLabel: 'Brief',  description: 'Full interview prep', tooltip: 'Walk into your interview with personalised questions, answers, and company research' },
]

const TRACKER = {
  id: 'tracker',
  label: 'Tracker',
  shortLabel: 'Track',
  description: 'Your applications',
  tooltip: 'Track every role you have analysed and where you are in each application',
}

export default function ModeSelector({ activeMode, onModeChange }) {
  const activeIndex = STEPS.findIndex((m) => m.id === activeMode)

  return (
    <div className="flex items-stretch gap-2">
      {/* Step tabs */}
      <div className="flex items-stretch flex-1 min-w-0 p-2 bg-slate-950/80 rounded-2xl border border-white/8 shadow-xl shadow-black/30">
        {STEPS.map((mode, index) => {
          const isActive = activeMode === mode.id
          const isPast = index < activeIndex

          return (
            <div key={mode.id} className="flex items-center flex-1 min-w-0">
              {/* Tooltip wrapper */}
              <div className="relative group/tab flex-1 min-w-0">
                <button
                  onClick={() => onModeChange(mode.id)}
                  className={`
                    w-full min-w-0 relative px-1.5 sm:px-5 py-3 sm:py-4 rounded-xl text-center sm:text-left transition-all duration-300 group
                    ${isActive
                      ? 'bg-gradient-to-br from-slate-800/90 to-slate-900/90 border border-white/15 shadow-lg shadow-black/25'
                      : 'border border-transparent hover:bg-slate-800/50 hover:border-white/10'}
                  `}
                >
                  {isActive && (
                    <span className="absolute bottom-0 left-1/2 -translate-x-1/2 w-8 h-0.5 rounded-full bg-amber-500/70" />
                  )}
                  <div className="flex flex-col sm:flex-row items-center gap-1.5 sm:gap-3 sm:mb-1.5">
                    <span className={`
                      flex items-center justify-center rounded-full font-heading font-bold shrink-0 transition-all duration-300
                      ${isActive
                        ? 'w-7 h-7 text-sm bg-slate-100 text-slate-900 shadow-md shadow-black/20'
                        : isPast
                        ? 'w-6 h-6 text-xs bg-slate-700 text-slate-400'
                        : 'w-6 h-6 text-xs bg-slate-800 border border-slate-700 text-slate-500'}
                    `}>
                      {mode.step}
                    </span>
                    <span className={`font-heading font-semibold transition-colors duration-300 truncate ${isActive ? 'text-slate-100 text-sm' : 'text-sm text-slate-400 group-hover:text-slate-300'}`}>
                      <span className="hidden sm:inline">{mode.label}</span>
                      <span className="sm:hidden">{mode.shortLabel}</span>
                    </span>
                  </div>
                  <p className={`hidden sm:block text-xs pl-9 transition-colors duration-300 ${isActive ? 'text-slate-300' : 'text-slate-500'}`}>
                    {mode.description}
                  </p>
                </button>

                {/* Hover tooltip */}
                <div className="pointer-events-none hidden sm:block absolute bottom-full left-1/2 -translate-x-1/2 mb-2.5 w-52 px-3 py-2 rounded-lg bg-slate-800 border border-white/10 shadow-xl text-xs text-slate-300 leading-relaxed text-center opacity-0 group-hover/tab:opacity-100 transition-opacity duration-150 z-50 whitespace-normal">
                  {mode.tooltip}
                  <span className="absolute top-full left-1/2 -translate-x-1/2 border-4 border-transparent border-t-slate-800" />
                </div>
              </div>

              {index < STEPS.length - 1 && (
                <div className="shrink-0 px-0.5 sm:px-1 flex items-center">
                  <svg
                    width="10" height="10" viewBox="0 0 10 10" fill="none"
                    className={`transition-colors duration-300 ${index < activeIndex ? 'text-slate-500' : 'text-slate-600'}`}
                  >
                    <path d="M2 2l5 3-5 3" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round"/>
                  </svg>
                </div>
              )}
            </div>
          )
        })}
      </div>

      {/* Tracker tab — separated */}
      <div className="p-2 bg-slate-950/80 rounded-2xl border border-white/8 shadow-xl shadow-black/30">
        <div className="relative group/tab h-full">
          <button
            onClick={() => onModeChange(TRACKER.id)}
            className={`
              h-full px-1.5 sm:px-5 py-3 sm:py-4 rounded-xl text-center sm:text-left transition-all duration-300 group relative
              ${activeMode === TRACKER.id
                ? 'bg-gradient-to-br from-slate-800/90 to-slate-900/90 border border-white/15 shadow-lg shadow-black/25'
                : 'border border-transparent hover:bg-slate-800/50 hover:border-white/10'}
            `}
          >
            {activeMode === TRACKER.id && (
              <span className="absolute bottom-0 left-1/2 -translate-x-1/2 w-8 h-0.5 rounded-full bg-amber-500/70" />
            )}
            <div className="flex flex-col sm:flex-row items-center justify-center gap-1.5 sm:gap-2.5 sm:mb-1.5">
              <svg
                className={`w-4 h-4 shrink-0 transition-colors duration-300 ${activeMode === TRACKER.id ? 'text-slate-200' : 'text-slate-600 group-hover:text-slate-400'}`}
                fill="none" viewBox="0 0 16 16"
              >
                <path d="M3 2.5h10a.5.5 0 01.5.5v10a.5.5 0 01-.5.5H3a.5.5 0 01-.5-.5V3a.5.5 0 01.5-.5z" stroke="currentColor" strokeWidth="1.3"/>
                <path d="M5.5 6h5M5.5 8.5h5M5.5 11h3" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round"/>
              </svg>
              <span className={`font-heading font-semibold text-sm transition-colors duration-300 whitespace-nowrap ${activeMode === TRACKER.id ? 'text-slate-100' : 'text-slate-400 group-hover:text-slate-300'}`}>
                <span className="hidden sm:inline">{TRACKER.label}</span>
                <span className="sm:hidden">{TRACKER.shortLabel}</span>
              </span>
            </div>
            <p className={`hidden sm:block text-xs transition-colors duration-300 ${activeMode === TRACKER.id ? 'text-slate-300' : 'text-slate-500'}`}>
              {TRACKER.description}
            </p>
          </button>

          {/* Hover tooltip */}
          <div className="pointer-events-none hidden sm:block absolute bottom-full left-1/2 -translate-x-1/2 mb-2.5 w-52 px-3 py-2 rounded-lg bg-slate-800 border border-white/10 shadow-xl text-xs text-slate-300 leading-relaxed text-center opacity-0 group-hover/tab:opacity-100 transition-opacity duration-150 z-50 whitespace-normal">
            {TRACKER.tooltip}
            <span className="absolute top-full left-1/2 -translate-x-1/2 border-4 border-transparent border-t-slate-800" />
          </div>
        </div>
      </div>
    </div>
  )
}
