import { useState } from 'react'

const CATEGORY_LABELS = {
  skills: 'Skills',
  tools: 'Tools',
  responsibilities: 'Responsibilities',
  seniority_signals: 'How senior you sound',
}

function SwapCard({ swap, index }) {
  return (
    <div
      className="rounded-xl bg-slate-900/50 border border-white/8 overflow-hidden animate-fade-in-up transition-colors hover:border-white/15"
      style={{ animationDelay: `${index * 40}ms` }}
    >
      <div className="flex flex-col sm:flex-row items-stretch">
        <div className="flex-1 px-4 py-3.5 bg-slate-900/50 min-w-0">
          <div className="text-xs text-slate-400 uppercase tracking-wider mb-1.5">Your resume says</div>
          <span className="text-slate-400 text-sm line-through decoration-rose-500/40 decoration-2 break-words">
            {swap.your_phrase}
          </span>
        </div>

        <div className="hidden sm:flex items-center px-2.5 text-slate-500 shrink-0" aria-hidden="true">
          <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 14 14">
            <path d="M2 7h10M8 3l4 4-4 4" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round"/>
          </svg>
        </div>

        <div className="flex-1 px-4 py-3.5 bg-slate-800/40 border-t sm:border-t-0 sm:border-l border-white/8 min-w-0">
          <div className="text-xs text-slate-400 uppercase tracking-wider mb-1.5">Change it to (job post wording)</div>
          <span className="text-slate-100 text-sm font-medium break-words">{swap.jd_phrase}</span>
        </div>
      </div>

      <div className="px-4 py-3 border-t border-slate-700/40 bg-slate-900/30 space-y-1.5">
        <p className="text-slate-300 text-xs leading-relaxed">{swap.reason}</p>
        {swap.resume_evidence && (
          <p className="text-slate-400 text-xs leading-relaxed">From your resume: <span className="italic">“{swap.resume_evidence}”</span></p>
        )}
      </div>
    </div>
  )
}

function RewriteCard({ rewrite, index }) {
  const [copied, setCopied] = useState(false)

  const handleCopy = () => {
    navigator.clipboard.writeText(rewrite.rewritten_bullet).then(() => {
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    })
  }

  return (
    <div
      className="rounded-xl bg-slate-900/50 border border-white/8 overflow-hidden animate-fade-in-up"
      style={{ animationDelay: `${index * 40}ms` }}
    >
      <div className="px-5 py-4 bg-slate-900/50 border-b border-slate-700/40">
        <div className="text-xs text-slate-400 uppercase tracking-wider mb-2">Original (from your resume)</div>
        <p className="text-slate-400 text-sm leading-relaxed line-through decoration-rose-500/40 decoration-2">
          {rewrite.original_bullet}
        </p>
      </div>
      <div className="px-5 py-4 bg-slate-800/40 border-b border-white/8">
        <div className="flex flex-wrap items-center gap-2 mb-2">
          <span className="text-xs text-slate-400 uppercase tracking-wider">Suggested rewrite</span>
          {rewrite.adjusted && (
            <span className="text-xs px-2 py-0.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 text-emerald-300">
              Toned down to match your resume
            </span>
          )}
        </div>
        <p className="text-slate-100 text-sm leading-relaxed">{rewrite.rewritten_bullet}</p>
      </div>
      <div className="px-5 py-3 bg-slate-900/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <p className="text-slate-400 text-xs leading-relaxed">{rewrite.reason}</p>
        <button
          onClick={handleCopy}
          className="shrink-0 self-start sm:self-auto min-h-[44px] flex items-center gap-1.5 px-4 rounded-lg bg-slate-800/70 border border-slate-700/50 hover:border-slate-600/60 text-slate-400 hover:text-slate-200 text-xs transition-colors"
        >
          {copied ? (
            <>
              <svg className="w-3 h-3 text-emerald-400" fill="none" viewBox="0 0 12 12">
                <path d="M2 6l3 3 5-5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
              </svg>
              <span className="text-emerald-400">Copied</span>
            </>
          ) : (
            <>
              <svg className="w-3 h-3" fill="none" viewBox="0 0 12 12">
                <rect x="4" y="4" width="7" height="7" rx="1" stroke="currentColor" strokeWidth="1.2"/>
                <path d="M8 4V2.5A.5.5 0 007.5 2h-5a.5.5 0 00-.5.5v5a.5.5 0 00.5.5H4" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round"/>
              </svg>
              Copy
            </>
          )}
        </button>
      </div>
    </div>
  )
}

function RemovedList({ removed }) {
  if (!removed?.length) return null
  return (
    <details className="group rounded-xl border border-white/8 bg-slate-900/40">
      <summary className="cursor-pointer list-none min-h-[44px] px-4 flex items-center justify-between gap-3 text-sm text-slate-300 hover:text-white">
        <span>Why {removed.length} {removed.length === 1 ? 'suggestion was' : 'suggestions were'} removed</span>
        <svg className="w-4 h-4 shrink-0 transition-transform group-open:rotate-180" fill="none" viewBox="0 0 16 16" aria-hidden="true">
          <path d="M4 6l4 4 4-4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </summary>
      <ul className="px-4 pb-4 space-y-3">
        {removed.map((r, i) => (
          <li key={i} className="text-sm leading-relaxed">
            <p className="text-slate-400">Your line: <span className="text-slate-200">{r.resume_line}</span></p>
            <p className="text-slate-400">Removed because: <span className="text-slate-300">{r.reason}</span></p>
          </li>
        ))}
      </ul>
    </details>
  )
}

function CheckedNote({ note }) {
  if (!note) return null
  return (
    <div className="p-4 rounded-xl border border-emerald-500/20 bg-emerald-500/5 flex gap-3">
      <svg className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" fill="none" viewBox="0 0 16 16" aria-hidden="true">
        <path d="M3.5 8.5l3 3 6-7" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      <p className="text-slate-300 text-sm leading-relaxed">{note}</p>
    </div>
  )
}

export default function TailorOutput({ data }) {
  const { swaps, resume_rewrites = [], removed = [], important_note } = data

  const categories = Object.entries(CATEGORY_LABELS).filter(
    ([key]) => swaps[key] && swaps[key].length > 0
  )

  const totalCount = categories.reduce((sum, [key]) => sum + swaps[key].length, 0)

  return (
    <div className="space-y-8 animate-fade-in-up">
      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
        <div>
          <h3 className="font-heading font-semibold text-white text-base pl-4 border-l-[3px] border-amber-500/50">Wording swaps</h3>
          <p className="text-sm text-slate-400 mt-2 pl-4 max-w-3xl leading-relaxed">
            Places where your resume and the job post describe the same thing in different words. Many companies use
            automated resume filters (applicant tracking systems, or ATS) that look for the job's exact phrases, so
            using their wording helps a human actually see your resume. Only change what is true for you.
          </p>
        </div>
        <span className="ml-4 sm:ml-0 text-xs text-slate-300 bg-slate-800/60 px-3.5 py-1.5 rounded-full border border-slate-700/60 self-start whitespace-nowrap">
          {totalCount} {totalCount === 1 ? 'suggestion' : 'suggestions'}
        </span>
      </div>

      <div id="r-checks" className="scroll-mt-32 space-y-3">
        <CheckedNote note={important_note} />
        <RemovedList removed={removed} />
      </div>

      {totalCount === 0 && (
        <p className="text-sm text-slate-300 p-5 rounded-xl border border-white/8 bg-slate-900/50">
          {resume_rewrites.length > 0
            ? 'No single-phrase swaps for this job post. See the suggested rewrites below.'
            : "No wording changes to suggest for this job post. Either your resume already uses its language, or the differences are things your resume doesn't show (see the gaps in Fit Score)."}
        </p>
      )}

      <div id={totalCount ? 'r-swaps' : undefined} className="space-y-8 scroll-mt-32">
        {categories.map(([key, label]) => (
          <div key={key}>
            <h4 className="text-xs font-semibold text-slate-400 uppercase tracking-widest mb-3 pl-1">{label}</h4>
            <div className="space-y-3">
              {swaps[key].map((swap, i) => (
                <SwapCard key={i} swap={swap} index={i} />
              ))}
            </div>
          </div>
        ))}
      </div>

      {resume_rewrites.length > 0 && (
        <div id="r-rewrites" className="space-y-4 scroll-mt-32">
          <div>
            <h3 className="font-heading font-semibold text-white text-base pl-4 border-l-[3px] border-amber-500/50">Suggested Bullet Rewrites</h3>
            <p className="text-sm text-slate-400 mt-2 pl-4 max-w-3xl leading-relaxed">Full rewrites of resume bullet points that are most relevant to this job. Same facts, clearer match. Copy the ones you like and adjust them to sound like you.</p>
          </div>
          <div className="space-y-3">
            {resume_rewrites.map((rw, i) => (
              <RewriteCard key={i} rewrite={rw} index={i} />
            ))}
          </div>
        </div>
      )}

    </div>
  )
}
