const STEPS = [
  { id: 'fit',    step: 1, label: 'Fit Score',      shortLabel: 'Fit',    description: 'How well you match',
    what: 'Scores how well your resume matches the job (out of 100) and shows what is missing.',
    when: 'Start here to decide whether a role is worth applying for.' },
  { id: 'tailor', step: 2, label: 'Tailor to Apply', shortLabel: 'Tailor', description: 'Align your language',
    what: 'Finds places where your resume describes the same experience in different words from the job post, and suggests swaps.',
    when: 'Use it before you apply, so automated resume filters (applicant tracking systems, or ATS) recognise your experience.' },
  { id: 'brief',  step: 3, label: 'Prep Brief',      shortLabel: 'Brief',  description: 'Full interview prep',
    what: 'Researches the company and prepares you for the interview: likely questions, tough questions, and what to ask them.',
    when: 'Use it once you have an interview lined up. Takes about a minute.' },
]

const TRACKER = {
  id: 'tracker',
  label: 'Tracker',
  shortLabel: 'Track',
  description: 'Your applications',
  what: 'A list of every role you have analysed on this device, with status and notes.',
  when: 'Use it to keep track of where each application stands.',
}

export default function ModeSelector({ activeMode, onModeChange, compact = false }) {
  const activeIndex = STEPS.findIndex((m) => m.id === activeMode)
  const active = STEPS.find((m) => m.id === activeMode) || TRACKER

  return (
    <div>
    <div className="flex items-stretch gap-2" role="tablist" aria-label="Choose a tool">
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
                  role="tab"
                  aria-selected={isActive}
                  aria-controls="mode-help"
                  onClick={() => onModeChange(mode.id)}
                  className={`
                    w-full min-w-0 relative px-1.5 sm:px-5 py-3 sm:py-4 rounded-xl text-center sm:text-left transition-all duration-300 group focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/80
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
                      <span className="hidden lg:inline">{mode.label}</span>
                      <span className="lg:hidden">{mode.shortLabel}</span>
                    </span>
                  </div>
                  <p className={`hidden lg:block text-xs pl-9 transition-colors duration-300 ${isActive ? 'text-slate-300' : 'text-slate-500'}`}>
                    {mode.description}
                  </p>
                </button>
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
            role="tab"
            aria-selected={activeMode === TRACKER.id}
            aria-controls="mode-help"
            onClick={() => onModeChange(TRACKER.id)}
            className={`
              h-full px-1.5 sm:px-5 py-3 sm:py-4 rounded-xl text-center sm:text-left transition-all duration-300 group relative focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/80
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
                <span className="hidden lg:inline">{TRACKER.label}</span>
                <span className="lg:hidden">{TRACKER.shortLabel}</span>
              </span>
            </div>
            <p className={`hidden lg:block text-xs transition-colors duration-300 ${activeMode === TRACKER.id ? 'text-slate-300' : 'text-slate-500'}`}>
              {TRACKER.description}
            </p>
          </button>
        </div>
      </div>
    </div>

    {/* Once a result is on screen the tool description is hidden, so the result starts higher (phones) */}
    {!compact && <div id="mode-help" aria-live="polite" className="mt-3 px-1">
      <p className="text-sm text-slate-200 leading-relaxed">
        <span className="font-heading font-semibold text-white">{active.label}: </span>
        {active.what}
      </p>
      <p className="text-sm text-slate-400 leading-relaxed mt-0.5">{active.when}</p>
      {active.id !== 'tracker' && (
        <p className="text-xs text-slate-500 mt-1.5">
          The three tools work in any order. Your job and resume carry over when you switch.
        </p>
      )}
    </div>}
    </div>
  )
}