const STEPS = [
  { id: 'fit',    step: 1, label: 'Fit Score',      shortLabel: 'Fit',    description: 'How well you match' },
  { id: 'tailor', step: 2, label: 'Tailor to Apply', shortLabel: 'Tailor', description: 'Align your language' },
  { id: 'brief',  step: 3, label: 'Prep Brief',      shortLabel: 'Brief',  description: 'Full interview prep' },
]

const TRACKER = { id: 'tracker', label: 'Tracker', shortLabel: 'Track', description: 'Your applications' }

export default function ModeSelector({ activeMode, onModeChange }) {
  const activeIndex = STEPS.findIndex((m) => m.id === activeMode)

  return (
    <div className="flex items-stretch gap-2">
      {/* Step tabs */}
      <div className="flex items-stretch flex-1 p-2 bg-slate-950/80 rounded-2xl border border-slate-700/50 shadow-xl shadow-black/30">
        {STEPS.map((mode, index) => {
          const isActive = activeMode === mode.id
          const isPast = index < activeIndex

          return (
            <div key={mode.id} className="flex items-center flex-1 min-w-0">
              <button
                onClick={() => onModeChange(mode.id)}
                className={`
                  flex-1 min-w-0 relative px-3 sm:px-5 py-3.5 sm:py-4 rounded-xl text-left transition-all duration-300 group overflow-hidden
                  ${isActive
                    ? 'bg-gradient-to-br from-slate-800/90 to-slate-900/90 border border-amber-500/40 shadow-lg shadow-amber-500/15'
                    : 'border border-transparent hover:bg-slate-800/50 hover:border-slate-700/50'}
                `}
              >
                {/* Active amber accent bar at bottom */}
                {isActive && (
                  <span className="absolute bottom-0 left-1/2 -translate-x-1/2 w-8 h-0.5 rounded-full bg-amber-500/70" />
                )}
                <div className="flex items-center gap-3 mb-1.5">
                  <span className={`
                    flex items-center justify-center rounded-full font-heading font-bold shrink-0 transition-all duration-300
                    ${isActive
                      ? 'w-7 h-7 text-sm bg-amber-500 text-[#080d1a] shadow-md shadow-amber-500/30'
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
                <p className={`hidden sm:block text-xs pl-9 transition-colors duration-300 ${isActive ? 'text-slate-400' : 'text-slate-600'}`}>
                  {mode.description}
                </p>
              </button>

              {index < STEPS.length - 1 && (
                <div className="shrink-0 px-1 flex items-center">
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
      <div className="p-2 bg-slate-950/80 rounded-2xl border border-slate-700/50 shadow-xl shadow-black/30">
        <button
          onClick={() => onModeChange(TRACKER.id)}
          className={`
            h-full px-3 sm:px-5 py-3.5 sm:py-4 rounded-xl text-left transition-all duration-300 group relative overflow-hidden
            ${activeMode === TRACKER.id
              ? 'bg-gradient-to-br from-slate-800/90 to-slate-900/90 border border-amber-500/40 shadow-lg shadow-amber-500/15'
              : 'border border-transparent hover:bg-slate-800/50 hover:border-slate-700/50'}
          `}
        >
          {activeMode === TRACKER.id && (
            <span className="absolute bottom-0 left-1/2 -translate-x-1/2 w-8 h-0.5 rounded-full bg-amber-500/70" />
          )}
          <div className="flex items-center gap-2.5 mb-1.5">
            <svg
              className={`w-4 h-4 shrink-0 transition-colors duration-300 ${activeMode === TRACKER.id ? 'text-amber-400' : 'text-slate-600 group-hover:text-slate-400'}`}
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
          <p className={`hidden sm:block text-xs transition-colors duration-300 ${activeMode === TRACKER.id ? 'text-slate-400' : 'text-slate-600'}`}>
            {TRACKER.description}
          </p>
        </button>
      </div>
    </div>
  )
}
