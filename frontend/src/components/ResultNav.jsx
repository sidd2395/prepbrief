import { useEffect, useState } from 'react'

// Sticky "jump to section" chips for long results. Only sections present on the page are shown.
const SECTIONS = {
  fit: [['r-score', 'Score'], ['r-why', 'Why'], ['r-gaps', 'Gaps'], ['r-next', 'Next']],
  tailor: [['r-checks', 'Checks'], ['r-swaps', 'Swaps'], ['r-rewrites', 'Rewrites'], ['r-next', 'Next']],
  brief: [['r-questions', 'Questions'], ['r-hard', 'Hard ones'], ['r-ask', 'Ask them']],
}

export default function ResultNav({ mode, dataKey }) {
  const [present, setPresent] = useState([])

  useEffect(() => {
    const id = requestAnimationFrame(() =>
      setPresent((SECTIONS[mode] || []).filter(([sid]) => document.getElementById(sid))))
    return () => cancelAnimationFrame(id)
  }, [mode, dataKey])

  if (present.length < 2) return null
  const jump = (sid) => document.getElementById(sid)?.scrollIntoView({ behavior: 'smooth', block: 'start' })

  return (
    <nav
      aria-label="Jump to section"
      className="sticky top-[60px] z-10 -mx-4 sm:-mx-8 md:-mx-16 lg:-mx-24 px-4 sm:px-8 md:px-16 lg:px-24 py-2 mb-4 border-b border-white/5"
      style={{ background: 'rgba(8,13,26,0.96)' }}
    >
      {/* Chips share the row on phones so they always fit (no sideways scrolling) */}
      <ul className="flex gap-1.5 sm:gap-2">
        {present.map(([sid, label]) => (
          <li key={sid} className="flex-1 min-w-0 sm:flex-none">
            <button
              type="button"
              data-target={sid}
              onClick={() => jump(sid)}
              className="w-full min-h-[44px] px-1 sm:px-4 rounded-full border border-white/12 bg-slate-900/70 hover:border-white/25 text-slate-200 text-xs sm:text-sm font-medium whitespace-nowrap overflow-hidden text-ellipsis transition-colors"
            >
              {label}
            </button>
          </li>
        ))}
      </ul>
    </nav>
  )
}
