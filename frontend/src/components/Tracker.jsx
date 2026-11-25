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
  'Applied':              'text-slate-300 bg-slate-700/30',
  'Interview Scheduled':  'text-purple-400 bg-purple-500/10',
  'Interview Done':       'text-indigo-400 bg-indigo-500/10',
  'Offer':                'text-emerald-400 bg-emerald-500/10',
  'Rejected':             'text-red-400 bg-red-500/10',
  'Did Not Apply':        'text-slate-500 bg-slate-800/40',
}

const MODE_META = {
  fit:    { label: 'Fit Score', style: 'text-blue-400 bg-blue-500/10 border-blue-500/20' },
  tailor: { label: 'Tailor',     style: 'text-purple-400 bg-purple-500/10 border-purple-500/20' },
  brief:  { label: 'Brief',     style: 'text-slate-300 bg-slate-700/30 border-slate-700/40' },
}

function scoreBadgeClass(score) {
  if (score == null) return 'bg-slate-800/60 border-slate-700/50 text-slate-500'
  if (score >= 70) return 'bg-emerald-500/10 border-emerald-500/25 text-emerald-400'
  if (score >= 40) return 'bg-slate-700/30 border-slate-600/40 text-slate-300'
  return 'bg-red-500/10 border-red-500/25 text-red-400'
}

function groupKey(app) {
  if (app.jobKey) return app.jobKey
  return `${app.company.toLowerCase().trim()}::${app.role.toLowerCase().trim()}`
}

function groupByRole(apps) {
  const map = new Map()
  apps.forEach(app => {
    const key = groupKey(app)
    if (!map.has(key)) {
      map.set(key, { key, company: app.company, role: app.role, runs: [] })
    }
    map.get(key).runs.push(app)
  })

  return Array.from(map.values()).map(g => {
    // apps array is newest-first (saveApplication unshifts), so runs are already newest-first
    const fitRuns = g.runs.filter(r => r.mode === 'fit' && r.fitScore != null)
    const latestFitScore = fitRuns.length
      ? fitRuns[0].fitScore
      : (g.runs[0]?.fitScore ?? null)
    const firstFitScore = fitRuns.length > 1 ? fitRuns[fitRuns.length - 1].fitScore : null
    const scoreTrend =
      latestFitScore != null && firstFitScore != null && latestFitScore !== firstFitScore
        ? latestFitScore > firstFitScore ? 'up' : 'down'
        : null

    return {
      ...g,
      latestFitScore,
      scoreTrend,
      runCount: g.runs.length,
      lastDate: g.runs[0]?.date || '',
      status: g.runs[0]?.status || 'Researching',
      notes: g.runs[0]?.notes || '',
    }
  })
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
      <div
        className="fixed inset-0 z-40 bg-slate-900/70 backdrop-blur-sm transition-opacity duration-300"
        style={{ opacity: visible ? 1 : 0 }}
        onClick={handleClose}
      />
      <div
        className="fixed right-0 top-0 bottom-0 z-50 w-full sm:w-[42%] min-w-[320px] overflow-y-auto shadow-2xl border-l border-slate-800/60 transition-transform duration-300 ease-out"
        style={{ background: '#080d1a', transform: visible ? 'translateX(0)' : 'translateX(100%)' }}
      >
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
        <div className="px-5 py-6">
          {renderResult()}
        </div>
      </div>
    </>
  )
}

// Click-to-edit notes cell
function NotesCell({ notes, onSave }) {
  const [editing, setEditing] = useState(false)
  const [value, setValue] = useState(notes || '')
  const inputRef = useRef(null)

  useEffect(() => { setValue(notes || '') }, [notes])
  useEffect(() => { if (editing) inputRef.current?.focus() }, [editing])

  const commit = () => { setEditing(false); onSave(value) }

  if (!editing) {
    return (
      <button type="button" onClick={() => setEditing(true)} className="block w-full min-h-[44px] text-left text-sm sm:text-xs cursor-text" title="Tap to edit">
        {value
          ? <span className="text-slate-400">{value}</span>
          : <span className="text-slate-500 italic">Add note...</span>
        }
      </button>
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
      placeholder="e.g. recruiter name, follow up needed"
      className="w-full min-h-[44px] bg-transparent text-slate-300 text-base sm:text-xs focus:outline-none border-b border-slate-600 pb-0.5"
    />
  )
}

function ScoreBadge({ score }) {
  if (score == null) return <span className="text-slate-600 text-xs">—</span>
  return (
    <span className={`inline-flex items-center px-2 py-0.5 rounded-md text-xs font-bold border ${scoreBadgeClass(score)}`}>
      {score}
    </span>
  )
}

function TrendArrow({ trend }) {
  if (!trend) return null
  return trend === 'up'
    ? <span className="text-emerald-400 text-xs leading-none" title="Score improved">↑</span>
    : <span className="text-red-400 text-xs leading-none" title="Score dropped">↓</span>
}

// Expanded run timeline row
function RunRow({ run, onView }) {
  const modeMeta = MODE_META[run.mode] || { label: run.mode, style: 'text-slate-400 bg-slate-800/40 border-slate-700/40' }
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2.5 px-4 hover:bg-slate-800/30 transition-colors group/run">
      <div className="w-1.5 h-1.5 rounded-full bg-slate-700 shrink-0" />
      <span className={`text-xs px-1.5 py-0.5 rounded border shrink-0 ${modeMeta.style}`}>{modeMeta.label}</span>
      <span className="text-slate-500 text-xs shrink-0">{run.date}</span>
      {run.fitScore != null && (
        <span className={`text-xs px-1.5 py-0.5 rounded border font-medium shrink-0 ${scoreBadgeClass(run.fitScore)}`}>
          {run.fitScore}
        </span>
      )}
      <div className="flex-1" />
      {run.full_result && (
        <button
          onClick={() => onView(run)}
          className="lg:opacity-0 lg:group-hover/run:opacity-100 focus-visible:opacity-100 min-h-[44px] flex items-center gap-1 px-3 py-1 rounded-lg bg-slate-800/70 border border-slate-700/50 hover:border-slate-600/60 text-slate-400 hover:text-slate-200 text-xs transition-all"
        >
          <svg className="w-3 h-3" fill="none" viewBox="0 0 12 12">
            <path d="M1 6s2-4 5-4 5 4 5 4-2 4-5 4-5-4-5-4z" stroke="currentColor" strokeWidth="1.2"/>
            <circle cx="6" cy="6" r="1.5" stroke="currentColor" strokeWidth="1.2"/>
          </svg>
          View
        </button>
      )}
    </div>
  )
}

// Grouped company+role row
function GroupRow({ group, onUpdateGroup, onDeleteGroup, onViewRun }) {
  const [expanded, setExpanded] = useState(false)

  return (
    <div className="rounded-xl border border-slate-800/60 overflow-hidden">
      {/* Main row */}
      <div className="flex items-center gap-3 px-4 py-3.5 bg-navy-800/40 hover:bg-navy-800/60 transition-colors group">
        {/* Expand arrow */}
        <button
          onClick={() => setExpanded(v => !v)}
          className="shrink-0 w-11 h-11 -m-3 flex items-center justify-center text-slate-500 hover:text-slate-300 transition-colors"
          aria-label={expanded ? 'Collapse' : 'Expand'}
          aria-expanded={expanded}
        >
          <svg
            className={`w-3 h-3 transition-transform duration-200 ${expanded ? 'rotate-90' : ''}`}
            fill="none" viewBox="0 0 10 10"
          >
            <path d="M3 2l4 3-4 3" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round"/>
          </svg>
        </button>

        {/* Company + role — clickable to expand */}
        <button
          onClick={() => setExpanded(v => !v)}
          aria-expanded={expanded}
          className="flex-1 min-w-0 min-h-[44px] text-left"
        >
          <div className="font-medium text-slate-200 text-sm truncate">{group.company}</div>
          <div className="text-slate-500 text-xs truncate mt-0.5">{group.role}</div>
        </button>

        {/* Score + trend */}
        <div className="flex items-center gap-1.5 shrink-0">
          <ScoreBadge score={group.latestFitScore} />
          <TrendArrow trend={group.scoreTrend} />
        </div>

        {/* Run count badge */}
        <span className="shrink-0 text-xs px-2 py-0.5 rounded-full bg-slate-800/60 border border-slate-700/50 text-slate-500">
          {group.runCount} {group.runCount === 1 ? 'run' : 'runs'}
        </span>

        {/* Status dropdown */}
        <select
          value={STATUSES.includes(group.status) ? group.status : 'Researching'}
          onChange={e => onUpdateGroup(group.key, { status: e.target.value })}
          onClick={e => e.stopPropagation()}
          className={`hidden sm:block shrink-0 min-h-[44px] lg:min-h-0 text-base lg:text-xs px-2 py-1 rounded-lg border-0 cursor-pointer focus:outline-none focus:ring-1 focus:ring-slate-700 ${STATUS_STYLES[group.status] || STATUS_STYLES['Researching']}`}
        >
          {STATUSES.map(s => <option key={s} value={s} className="bg-slate-900 text-slate-200">{s}</option>)}
        </select>

        {/* Last date */}
        <span className="hidden sm:block shrink-0 text-slate-600 text-xs whitespace-nowrap">{group.lastDate}</span>

        {/* Delete group */}
        <button
          onClick={e => { e.stopPropagation(); onDeleteGroup(group.key) }}
          className="shrink-0 w-11 h-11 -my-2 -mr-2 flex items-center justify-center text-slate-500 hover:text-red-400 transition-colors lg:opacity-0 lg:group-hover:opacity-100 focus-visible:opacity-100"
          aria-label="Delete all runs"
        >
          <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 16 16">
            <path d="M2 4h12M5 4V2.5a.5.5 0 01.5-.5h5a.5.5 0 01.5.5V4M6 7v5M10 7v5M3 4l.8 9.5a.5.5 0 00.5.5h7.4a.5.5 0 00.5-.5L13 4"
              stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round"/>
          </svg>
        </button>
      </div>

      {/* Expanded: notes + run timeline */}
      {expanded && (
        <div className="border-t border-slate-800/50">
          {/* Notes row */}
          <div className="px-4 py-2.5 bg-slate-900/40 border-b border-slate-800/30 flex items-center gap-3">
            <span className="text-xs text-slate-600 shrink-0">Notes</span>
            <NotesCell notes={group.notes} onSave={val => onUpdateGroup(group.key, { notes: val })} />
          </div>

          {/* Mobile status */}
          <div className="sm:hidden px-4 py-2.5 bg-slate-900/40 border-b border-slate-800/30 flex items-center gap-3">
            <span className="text-xs text-slate-600 shrink-0">Status</span>
            <select
              value={STATUSES.includes(group.status) ? group.status : 'Researching'}
              onChange={e => onUpdateGroup(group.key, { status: e.target.value })}
              className={`min-h-[44px] text-base px-3 py-1 rounded-lg border-0 cursor-pointer focus:outline-none ${STATUS_STYLES[group.status] || STATUS_STYLES['Researching']}`}
            >
              {STATUSES.map(s => <option key={s} value={s} className="bg-slate-900 text-slate-200">{s}</option>)}
            </select>
          </div>

          {/* Timeline */}
          <div className="pl-8 border-l-2 border-slate-800/60 ml-4 my-2 divide-y divide-slate-800/30">
            {group.runs.map(run => (
              <RunRow key={run.id} run={run} onView={onViewRun} />
            ))}
          </div>
        </div>
      )}
    </div>
  )
}

export default function Tracker() {
  const [apps, setApps] = useState(load)
  const [panelRun, setPanelRun] = useState(null)

  const updateGroup = useCallback((key, changes) => {
    setApps(prev => {
      const next = prev.map(a =>
        groupKey(a) === key ? { ...a, ...changes } : a
      )
      persist(next)
      return next
    })
  }, [])

  const deleteGroup = useCallback((key) => {
    setApps(prev => {
      const next = prev.filter(a => groupKey(a) !== key)
      persist(next)
      return next
    })
    setPanelRun(r => (r && groupKey(r) === key ? null : r))
  }, [])

  const groups = groupByRole(apps)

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
          <span className="text-xs text-slate-600">
            {groups.length} {groups.length === 1 ? 'role' : 'roles'}, {apps.length} {apps.length === 1 ? 'run' : 'runs'}
          </span>
        </div>
        <button
          onClick={() => exportCSV(apps)}
          className="min-h-[44px] flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800/60 border border-slate-700/50 hover:border-slate-600/60 text-slate-400 hover:text-slate-200 text-xs transition-colors"
        >
          <svg className="w-3 h-3" fill="none" viewBox="0 0 12 12">
            <path d="M6 1v7M3 5l3 4 3-4M1 10h10" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round"/>
          </svg>
          Export CSV
        </button>
      </div>

      {/* Column headers (desktop) */}
      <div className="hidden sm:grid grid-cols-[2rem_1fr_5rem_5rem_10rem_6rem_2rem] gap-3 px-4 text-xs text-slate-600 uppercase tracking-wider">
        <div />
        <div>Role</div>
        <div>Fit</div>
        <div>Runs</div>
        <div>Status</div>
        <div>Updated</div>
        <div />
      </div>

      {/* Grouped rows */}
      <div className="space-y-2">
        {groups.map(group => (
          <GroupRow
            key={group.key}
            group={group}
            onUpdateGroup={updateGroup}
            onDeleteGroup={deleteGroup}
            onViewRun={setPanelRun}
          />
        ))}
      </div>

      {/* Detail panel */}
      {panelRun && <DetailPanel app={panelRun} onClose={() => setPanelRun(null)} />}

    </div>
  )
}
