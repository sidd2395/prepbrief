import { useState, useCallback } from 'react'

const STATUSES = ['Not Started', 'In Progress', 'Applied', 'Interview', 'Offer', 'Rejected', 'Did Not Apply']

const STATUS_STYLES = {
  'Not Started':    'text-slate-400 bg-slate-800/60',
  'In Progress':    'text-blue-400 bg-blue-500/10',
  'Applied':        'text-amber-400 bg-amber-500/10',
  'Interview':      'text-purple-400 bg-purple-500/10',
  'Offer':          'text-emerald-400 bg-emerald-500/10',
  'Rejected':       'text-red-400 bg-red-500/10',
  'Did Not Apply':  'text-slate-500 bg-slate-800/40',
}

function scoreColor(score) {
  if (score == null) return 'text-slate-500'
  if (score >= 70) return 'text-emerald-400'
  if (score >= 40) return 'text-amber-400'
  return 'text-red-400'
}

function scoreBadgeClass(score) {
  if (score == null) return 'bg-slate-800/60 border-slate-700/50 text-slate-500'
  if (score >= 70) return 'bg-emerald-500/10 border-emerald-500/25 text-emerald-400'
  if (score >= 40) return 'bg-amber-500/10 border-amber-500/25 text-amber-400'
  return 'bg-red-500/10 border-red-500/25 text-red-400'
}

function load() {
  try { return JSON.parse(localStorage.getItem('prepbrief_applications') || '[]') }
  catch { return [] }
}

function persist(apps) {
  localStorage.setItem('prepbrief_applications', JSON.stringify(apps))
}

const TrashIcon = () => (
  <svg className="w-4 h-4" fill="none" viewBox="0 0 16 16">
    <path d="M2 4h12M5 4V2.5a.5.5 0 01.5-.5h5a.5.5 0 01.5.5V4M6 7v5M10 7v5M3 4l.8 9.5a.5.5 0 00.5.5h7.4a.5.5 0 00.5-.5L13 4"
      stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round"/>
  </svg>
)

export default function Tracker() {
  const [apps, setApps] = useState(load)

  const update = useCallback((id, changes) => {
    setApps(prev => {
      const next = prev.map(a => a.id === id ? { ...a, ...changes } : a)
      persist(next)
      return next
    })
  }, [])

  const remove = useCallback((id) => {
    setApps(prev => {
      const next = prev.filter(a => a.id !== id)
      persist(next)
      return next
    })
  }, [])

  if (apps.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-20 text-center">
        <div className="w-12 h-12 rounded-2xl bg-navy-800/60 border border-slate-800/60 flex items-center justify-center mb-4">
          <svg className="w-6 h-6 text-slate-600" fill="none" viewBox="0 0 24 24">
            <path d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2"
              stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
          </svg>
        </div>
        <p className="text-slate-400 text-sm font-medium mb-1">No applications tracked yet</p>
        <p className="text-slate-600 text-xs max-w-xs leading-relaxed">
          Run a Fit Score or Prep Brief and your results will be saved here automatically.
        </p>
      </div>
    )
  }

  return (
    <div className="space-y-4 animate-fade-in-up">
      <div className="flex items-baseline justify-between">
        <h3 className="font-heading font-semibold text-slate-200">Applications</h3>
        <span className="text-xs text-slate-600">{apps.length} tracked</span>
      </div>

      {/* Desktop table */}
      <div className="hidden sm:block rounded-xl border border-slate-800/60 overflow-hidden">
        <table className="w-full text-sm table-fixed">
          <thead>
            <tr className="border-b border-slate-800/60 bg-navy-800/70">
              <th className="text-left px-4 py-2.5 text-xs text-slate-500 uppercase tracking-wider font-medium w-[22%]">Company / Role</th>
              <th className="text-left px-4 py-2.5 text-xs text-slate-500 uppercase tracking-wider font-medium w-10">Fit</th>
              <th className="text-left px-4 py-2.5 text-xs text-slate-500 uppercase tracking-wider font-medium w-24">Date</th>
              <th className="text-left px-4 py-2.5 text-xs text-slate-500 uppercase tracking-wider font-medium w-28">Status</th>
              <th className="text-left px-4 py-2.5 text-xs text-slate-500 uppercase tracking-wider font-medium">Notes</th>
              <th className="px-4 py-2.5 w-8" />
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/40">
            {apps.map((app) => (
              <tr key={app.id} className="bg-navy-800/30 hover:bg-navy-800/50 transition-colors group">
                <td className="px-4 py-3 min-w-0">
                  <div className="font-medium text-slate-200 truncate" title={app.company}>{app.company}</div>
                  <div className="text-slate-400 text-xs mt-0.5 truncate" title={app.role}>{app.role}</div>
                  {app.resumeName && (
                    <div className="text-slate-600 text-xs mt-0.5 truncate">Resume: {app.resumeName}</div>
                  )}
                </td>
                <td className="px-4 py-3 whitespace-nowrap">
                  {app.fitScore != null
                    ? <span className={`inline-flex items-center px-2 py-0.5 rounded-md text-xs font-bold border ${scoreBadgeClass(app.fitScore)}`}>{app.fitScore}</span>
                    : <span className="text-slate-600 text-xs">—</span>
                  }
                </td>
                <td className="px-4 py-3 text-slate-500 text-xs whitespace-nowrap">{app.date}</td>
                <td className="px-4 py-3">
                  <select
                    value={app.status}
                    onChange={(e) => update(app.id, { status: e.target.value })}
                    className={`text-xs px-2 py-1 rounded-lg border-0 cursor-pointer focus:outline-none focus:ring-1 focus:ring-slate-700 ${STATUS_STYLES[app.status] || STATUS_STYLES['Not Started']}`}
                  >
                    {STATUSES.map(s => <option key={s} value={s} className="bg-slate-900 text-slate-200">{s}</option>)}
                  </select>
                </td>
                <td className="px-4 py-3 min-w-0">
                  <input
                    type="text"
                    value={app.notes}
                    onChange={(e) => update(app.id, { notes: e.target.value })}
                    placeholder="e.g. recruiter name, interview date, follow up needed"
                    className="w-full bg-transparent text-slate-400 text-xs placeholder-slate-700 focus:outline-none focus:text-slate-300 border-b border-transparent focus:border-slate-700 transition-colors pb-0.5"
                  />
                </td>
                <td className="px-4 py-3">
                  <button
                    onClick={() => remove(app.id)}
                    className="text-slate-700 hover:text-red-400 transition-colors opacity-0 group-hover:opacity-100"
                    aria-label="Delete"
                  >
                    <TrashIcon />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Mobile cards */}
      <div className="sm:hidden space-y-2">
        {apps.map((app) => (
          <div key={app.id} className="p-4 rounded-xl bg-navy-800/60 border border-slate-800/60 space-y-3">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="text-slate-200 font-medium text-sm truncate">{app.company}</div>
                <div className="text-slate-400 text-xs mt-0.5 truncate">{app.role}</div>
                {app.resumeName && (
                  <div className="text-slate-600 text-xs mt-0.5 truncate">Resume: {app.resumeName}</div>
                )}
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {app.fitScore != null && (
                  <span className={`inline-flex items-center px-2 py-0.5 rounded-md text-xs font-bold border ${scoreBadgeClass(app.fitScore)}`}>
                    {app.fitScore}
                  </span>
                )}
                <button onClick={() => remove(app.id)} className="text-slate-600 hover:text-red-400 transition-colors" aria-label="Delete">
                  <TrashIcon />
                </button>
              </div>
            </div>
            <div className="flex items-center gap-3 flex-wrap">
              <select
                value={app.status}
                onChange={(e) => update(app.id, { status: e.target.value })}
                className={`text-xs px-2 py-1 rounded-lg border-0 cursor-pointer focus:outline-none ${STATUS_STYLES[app.status] || STATUS_STYLES['Not Started']}`}
              >
                {STATUSES.map(s => <option key={s} value={s} className="bg-slate-900 text-slate-200">{s}</option>)}
              </select>
              <span className="text-slate-600 text-xs">{app.date}</span>
            </div>
            <input
              type="text"
              value={app.notes}
              onChange={(e) => update(app.id, { notes: e.target.value })}
              placeholder="e.g. recruiter name, interview date, follow up needed"
              className="w-full bg-transparent text-slate-400 text-xs placeholder-slate-700 focus:outline-none focus:text-slate-300 border-b border-transparent focus:border-slate-700 transition-colors pb-0.5"
            />
          </div>
        ))}
      </div>
    </div>
  )
}
