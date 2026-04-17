import { useState, useCallback, useEffect, useRef } from 'react'
import FitScore from './FitScore'
import TailorOutput from './TailorOutput'
import BriefOutput from './BriefOutput'

const STATUSES = [
  'Researching',
  'Applied',
  'Interview Scheduled',
  'Interview Done',
  'Offer',
  'Rejected',
  'Did Not Apply',
]

const STATUS_STYLES = {
  'Researching':          'text-blue-400 bg-blue-500/10',
  'Applied':              'text-amber-400 bg-amber-500/10',
  'Interview Scheduled':  'text-purple-400 bg-purple-500/10',
  'Interview Done':       'text-indigo-400 bg-indigo-500/10',
  'Offer':                'text-emerald-400 bg-emerald-500/10',
  'Rejected':             'text-red-400 bg-red-500/10',
  'Did Not Apply':        'text-slate-500 bg-slate-800/40',
}

const MODE_META = {
  fit:    { label: 'Fit Score', style: 'text-blue-400 bg-blue-500/10 border-blue-500/20' },
  tailor: { label: 'ATS',       style: 'text-purple-400 bg-purple-500/10 border-purple-500/20' },
  brief:  { label: 'Brief',     style: 'text-amber-400 bg-amber-500/10 border-amber-500/20' },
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

function exportCSV(apps) {
  const headers = ['Company', 'Role', 'Mode', 'Fit Score', 'Date', 'Status', 'Notes']
  const rows = apps.map(a =>
    [a.company, a.role, a.mode, a.fitScore ?? '', a.date, a.status, a.notes]
      .map(v => `"${String(v ?? '').replace(/"/g, '""')}"`)
      .join(',')
  )
  const csv = [headers.join(','), ...rows].join('\n')
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = 'prepbrief-applications.csv'
  link.click()
  URL.revokeObjectURL(url)
}

// Score badge with optional trend arrow
function ScoreBadge({ score, previous }) {
  const trend =
    previous != null && score != null && previous !== score
      ? score > previous ? 'up' : 'down'
      : null

  return (
    <div className="flex items-center gap-1">
      {score != null
        ? <span className={`inline-flex items-center px-2 py-0.5 rounded-md text-xs font-bold border ${scoreBadgeClass(score)}`}>{score}</span>
        : <span className="text-slate-600 text-xs">—</span>
      }
      {trend === 'up'   && <span className="text-emerald-400 text-xs leading-none" title={`Improved from ${previous}`}>↑</span>}
      {trend === 'down' && <span className="text-red-400 text-xs leading-none"     title={`Dropped from ${previous}`}>↓</span>}
    </div>
  )
}

// Click-to-edit notes cell
function NotesCell({ notes, onSave }) {
  const [editing, setEditing] = useState(false)
  const [value, setValue] = useState(notes || '')
  const inputRef = useRef(null)

  useEffect(() => {
    if (editing) inputRef.current?.focus()
  }, [editing])

  const commit = () => { setEditing(false); onSave(value) }

  if (!editing) {
    return (
      <span
        onClick={() => setEditing(true)}
        className="block text-xs cursor-text"
        title="Click to edit"
      >
        {value
          ? <span className="text-slate-400">{value}</span>
          : <span className="text-slate-700 italic">Add note...</span>
        }
      </span>
    )
  }

  return (
    <input
      ref={inputRef}
      type="text"
      value={value}
      onChange={e => setValue(e.target.value)}
      onBlur={commit}
      onKeyDown={e => { if (e.key === 'Enter') commit() }}
      placeholder="e.g. recruiter name, interview date, follow up needed"
      className="w-full bg-transparent text-slate-300 text-xs focus:outline-none border-b border-slate-600 pb-0.5"
    />
  )
}

// Slide-out detail panel
function DetailPanel({ app, onClose }) {
  const [visible, setVisible] = useState(false)

  useEffect(() => {
    const id = requestAnimationFrame(() => setVisible(true))
    return () => cancelAnimationFrame(id)
  }, [])

  const handleClose = () => {
    setVisible(false)
    setTimeout(onClose, 280)
  }

  const modeMeta = MODE_META[app.mode] || { label: app.mode, style: 'text-slate-400 bg-slate-800/40 border-slate-700/40' }

  const renderResult = () => {
    if (!app.full_result) {
      return (
        <div className="flex flex-col items-center justify-center py-20 text-center">
          <p className="text-slate-400 text-sm">Full details not available for this entry.</p>
          <p className="text-slate-600 text-xs mt-2 max-w-xs leading-relaxed">
            Run this analysis again to save the full results here.
          </p>
        </div>
      )
    }
    if (app.mode === 'fit')    return <FitScore data={app.full_result} />
    if (app.mode === 'tailor') return <TailorOutput data={app.full_result} />
    if (app.mode === 'brief')  return <BriefOutput data={app.full_result} companyName={app.company} role={app.role} />
    return null
  }

  return (
    <>
      {/* Backdrop */}
      <div
        className="fixed inset-0 z-40 bg-slate-900/70 backdrop-blur-sm transition-opacity duration-300"
        style={{ opacity: visible ? 1 : 0 }}
        onClick={handleClose}
      />
      {/* Panel */}
      <div
        className="fixed right-0 top-0 bottom-0 z-50 w-full sm:w-[42%] min-w-[320px] overflow-y-auto shadow-2xl border-l border-slate-800/60 transition-transform duration-300 ease-out"
        style={{ background: '#080d1a', transform: visible ? 'translateX(0)' : 'translateX(100%)' }}
      >
        {/* Sticky header */}
        <div className="sticky top-0 z-10 flex items-center justify-between px-5 py-4 border-b border-slate-800/60 backdrop-blur-sm" style={{ background: 'rgba(8,13,26,0.95)' }}>
          <div className="min-w-0">
            <div className="font-heading font-semibold text-slate-100 truncate">{app.company}</div>
            <div className="text-xs text-slate-500 mt-0.5 truncate">{app.role}</div>
          </div>
          <div className="flex items-center gap-3 shrink-0 ml-4">
            <span className={`text-xs px-2 py-0.5 rounded-full border ${modeMeta.style}`}>{modeMeta.label}</span>
            <button
              onClick={handleClose}
              className="w-7 h-7 rounded-lg flex items-center justify-center bg-slate-800/60 hover:bg-slate-700/60 text-slate-400 hover:text-slate-200 transition-colors"
              aria-label="Close panel"
            >
              <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 14 14">
                <path d="M2 2l10 10M12 2L2 12" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/>
              </svg>
            </button>
          </div>
        </div>
        {/* Scrollable content */}
        <div className="px-5 py-6">
          {renderResult()}
        </div>
      </div>
    </>
  )
}

const TrashIcon = () => (
  <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 16 16">
    <path d="M2 4h12M5 4V2.5a.5.5 0 01.5-.5h5a.5.5 0 01.5.5V4M6 7v5M10 7v5M3 4l.8 9.5a.5.5 0 00.5.5h7.4a.5.5 0 00.5-.5L13 4"
      stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round"/>
  </svg>
)

const EyeIcon = () => (
  <svg className="w-3 h-3" fill="none" viewBox="0 0 12 12">
    <path d="M1 6s2-4 5-4 5 4 5 4-2 4-5 4-5-4-5-4z" stroke="currentColor" strokeWidth="1.2"/>
    <circle cx="6" cy="6" r="1.5" stroke="currentColor" strokeWidth="1.2"/>
  </svg>
)

export default function Tracker() {
  const [apps, setApps] = useState(load)
  const [panelApp, setPanelApp] = useState(null)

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
    if (panelApp?.id === id) setPanelApp(null)
  }, [panelApp])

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
          Run a Fit Score, Tailor to Apply, or Prep Brief and your results will appear here automatically.
        </p>
      </div>
    )
  }

  return (
    <div className="space-y-4 animate-fade-in-up">

      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-baseline gap-3">
          <h3 className="font-heading font-semibold text-slate-200">Applications</h3>
          <span className="text-xs text-slate-600">{apps.length} tracked</span>
        </div>
        <button
          onClick={() => exportCSV(apps)}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800/60 border border-slate-700/50 hover:border-slate-600/60 text-slate-400 hover:text-slate-200 text-xs transition-colors"
        >
          <svg className="w-3 h-3" fill="none" viewBox="0 0 12 12">
            <path d="M6 1v7M3 5l3 4 3-4M1 10h10" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round"/>
          </svg>
          Export CSV
        </button>
      </div>

      {/* Desktop table */}
      <div className="hidden sm:block rounded-xl border border-slate-800/60 overflow-hidden">
        <table className="w-full text-sm table-fixed">
          <thead>
            <tr className="border-b border-slate-800/60 bg-navy-800/70">
              <th className="text-left px-4 py-2.5 text-xs text-slate-500 uppercase tracking-wider font-medium w-[18%]">Company</th>
              <th className="text-left px-4 py-2.5 text-xs text-slate-500 uppercase tracking-wider font-medium w-[16%]">Role</th>
              <th className="text-left px-4 py-2.5 text-xs text-slate-500 uppercase tracking-wider font-medium w-[9%]">Mode</th>
              <th className="text-left px-4 py-2.5 text-xs text-slate-500 uppercase tracking-wider font-medium w-[9%]">Fit</th>
              <th className="text-left px-4 py-2.5 text-xs text-slate-500 uppercase tracking-wider font-medium w-[9%]">Date</th>
              <th className="text-left px-4 py-2.5 text-xs text-slate-500 uppercase tracking-wider font-medium w-[16%]">Status</th>
              <th className="text-left px-4 py-2.5 text-xs text-slate-500 uppercase tracking-wider font-medium">Notes</th>
              <th className="px-4 py-2.5 w-[12%]" />
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/40">
            {apps.map((app) => {
              const modeMeta = MODE_META[app.mode] || { label: app.mode, style: 'text-slate-400 bg-slate-800/40 border-slate-700/40' }
              return (
                <tr key={app.id} className="bg-navy-800/30 hover:bg-navy-800/50 transition-colors group">
                  <td className="px-4 py-3 min-w-0">
                    <div className="font-medium text-slate-200 truncate text-sm" title={app.company}>{app.company}</div>
                  </td>
                  <td className="px-4 py-3 min-w-0">
                    <div className="text-slate-400 text-xs truncate" title={app.role}>{app.role}</div>
                  </td>
                  <td className="px-4 py-3">
                    <span className={`text-xs px-1.5 py-0.5 rounded border whitespace-nowrap ${modeMeta.style}`}>{modeMeta.label}</span>
                  </td>
                  <td className="px-4 py-3">
                    <ScoreBadge score={app.fitScore} previous={app.previousFitScore} />
                  </td>
                  <td className="px-4 py-3 text-slate-500 text-xs whitespace-nowrap">{app.date}</td>
                  <td className="px-4 py-3">
                    <select
                      value={STATUSES.includes(app.status) ? app.status : 'Researching'}
                      onChange={e => update(app.id, { status: e.target.value })}
                      className={`text-xs px-2 py-1 rounded-lg border-0 cursor-pointer focus:outline-none focus:ring-1 focus:ring-slate-700 ${STATUS_STYLES[app.status] || STATUS_STYLES['Researching']}`}
                    >
                      {STATUSES.map(s => <option key={s} value={s} className="bg-slate-900 text-slate-200">{s}</option>)}
                    </select>
                  </td>
                  <td className="px-4 py-3 min-w-0">
                    <NotesCell notes={app.notes} onSave={val => update(app.id, { notes: val })} />
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2 justify-end opacity-0 group-hover:opacity-100 transition-opacity">
                      <button
                        onClick={() => setPanelApp(app)}
                        className="flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-800/70 border border-slate-700/50 hover:border-slate-600/60 text-slate-400 hover:text-slate-200 text-xs transition-colors whitespace-nowrap"
                      >
                        <EyeIcon />
                        View
                      </button>
                      <button
                        onClick={() => remove(app.id)}
                        className="text-slate-600 hover:text-red-400 transition-colors"
                        aria-label="Delete"
                      >
                        <TrashIcon />
                      </button>
                    </div>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>

      {/* Mobile cards */}
      <div className="sm:hidden space-y-2">
        {apps.map((app) => {
          const modeMeta = MODE_META[app.mode] || { label: app.mode, style: 'text-slate-400 bg-slate-800/40 border-slate-700/40' }
          return (
            <div key={app.id} className="p-4 rounded-xl bg-navy-800/60 border border-slate-800/60 space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-slate-200 font-medium text-sm truncate">{app.company}</div>
                  <div className="text-slate-400 text-xs mt-0.5 truncate">{app.role}</div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className={`text-xs px-1.5 py-0.5 rounded border ${modeMeta.style}`}>{modeMeta.label}</span>
                  <ScoreBadge score={app.fitScore} previous={app.previousFitScore} />
                </div>
              </div>
              <div className="flex items-center gap-3 flex-wrap">
                <select
                  value={STATUSES.includes(app.status) ? app.status : 'Researching'}
                  onChange={e => update(app.id, { status: e.target.value })}
                  className={`text-xs px-2 py-1 rounded-lg border-0 cursor-pointer focus:outline-none ${STATUS_STYLES[app.status] || STATUS_STYLES['Researching']}`}
                >
                  {STATUSES.map(s => <option key={s} value={s} className="bg-slate-900 text-slate-200">{s}</option>)}
                </select>
                <span className="text-slate-600 text-xs">{app.date}</span>
              </div>
              <NotesCell notes={app.notes} onSave={val => update(app.id, { notes: val })} />
              <div className="flex items-center gap-2 pt-1 border-t border-slate-800/40">
                <button
                  onClick={() => setPanelApp(app)}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800/60 border border-slate-700/50 text-slate-400 hover:text-slate-200 text-xs transition-colors"
                >
                  <EyeIcon />
                  View Details
                </button>
                <button
                  onClick={() => remove(app.id)}
                  className="text-slate-600 hover:text-red-400 transition-colors ml-auto"
                  aria-label="Delete"
                >
                  <TrashIcon />
                </button>
              </div>
            </div>
          )
        })}
      </div>

      {/* Detail panel */}
      {panelApp && <DetailPanel app={panelApp} onClose={() => setPanelApp(null)} />}

    </div>
  )
}
