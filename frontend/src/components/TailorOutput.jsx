import { useState } from 'react'

const CATEGORY_LABELS = {
  skills: 'Skills',
  tools: 'Tools',
  responsibilities: 'Responsibilities',
  seniority_signals: 'Seniority Signals',
}

function SwapCard({ swap, index }) {
  return (
    <div
      className="rounded-xl bg-navy-800/60 border border-slate-800/60 overflow-hidden animate-fade-in-up transition-colors hover:border-slate-700/60"
      style={{ animationDelay: `${index * 40}ms` }}
    >
      <div className="flex items-stretch">
        <div className="flex-1 px-3 py-2.5 bg-slate-900/60 min-w-0">
          <div className="text-xs text-slate-600 uppercase tracking-wider mb-1">Before</div>
          <span className="text-slate-500 text-sm line-through decoration-red-500/40 decoration-2 break-words">
            {swap.your_phrase}
          </span>
        </div>

        <div className="flex items-center px-2 text-slate-700 shrink-0">
          <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 14 14">
            <path d="M2 7h10M8 3l4 4-4 4" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round"/>
          </svg>
        </div>

        <div className="flex-1 px-3 py-2.5 bg-amber-500/6 border-l border-amber-500/15 min-w-0">
          <div className="text-xs text-amber-600/70 uppercase tracking-wider mb-1">After</div>
          <span className="text-amber-300 text-sm font-medium break-words">{swap.jd_phrase}</span>
        </div>
      </div>

      <div className="px-3 py-2 border-t border-slate-800/50 bg-slate-900/30 space-y-1.5">
        <div className="flex items-start justify-between gap-3">
          <p className="text-slate-500 text-xs leading-relaxed">{swap.reason}</p>
          <span className="text-slate-700 text-xs shrink-0 whitespace-nowrap">skills + bullets</span>
        </div>
        {swap.resume_evidence && (
          <p className="text-slate-600 text-xs italic leading-relaxed">Based on: {swap.resume_evidence}</p>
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
      className="rounded-xl bg-navy-800/60 border border-slate-800/60 overflow-hidden animate-fade-in-up"
      style={{ animationDelay: `${index * 40}ms` }}
    >
      <div className="px-4 py-3 bg-slate-900/60 border-b border-slate-800/50">
        <div className="text-xs text-slate-600 uppercase tracking-wider mb-1.5">Original</div>
        <p className="text-slate-500 text-sm leading-relaxed line-through decoration-red-500/40 decoration-2">
          {rewrite.original_bullet}
        </p>
      </div>
      <div className="px-4 py-3 bg-amber-500/5 border-b border-amber-500/15">
        <div className="text-xs text-amber-600/70 uppercase tracking-wider mb-1.5">Rewritten</div>
        <p className="text-amber-200 text-sm leading-relaxed">{rewrite.rewritten_bullet}</p>
      </div>
      <div className="px-4 py-2.5 bg-slate-900/30 flex items-center justify-between gap-3">
        <p className="text-slate-500 text-xs leading-relaxed">{rewrite.reason}</p>
        <button
          onClick={handleCopy}
          className="shrink-0 flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-800/70 border border-slate-700/50 hover:border-slate-600/60 text-slate-400 hover:text-slate-200 text-xs transition-colors"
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

export default function TailorOutput({ data }) {
  const { swaps, resume_rewrites = [], important_note } = data

  const categories = Object.entries(CATEGORY_LABELS).filter(
    ([key]) => swaps[key] && swaps[key].length > 0
  )

  const totalCount = categories.reduce((sum, [key]) => sum + swaps[key].length, 0)

  return (
    <div className="space-y-4 animate-fade-in-up">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="font-heading font-semibold text-slate-200 text-sm pl-4 border-l-2 border-amber-500/40">Language swaps</h3>
          <p className="text-xs text-slate-600 mt-1">Language changes that help your resume pass automated screening filters. Each swap only suggests rewording experience you already have.</p>
        </div>
        <span className="text-xs text-slate-500 bg-navy-800/60 px-3 py-1.5 rounded-full border border-slate-800/60 self-start">
          {totalCount} {totalCount === 1 ? 'suggestion' : 'suggestions'}
        </span>
      </div>

      <div className="space-y-5">
        {categories.map(([key, label]) => (
          <div key={key}>
            <h4 className="text-xs font-medium text-slate-500 uppercase tracking-wider mb-2">{label}</h4>
            <div className="space-y-2">
              {swaps[key].map((swap, i) => (
                <SwapCard key={i} swap={swap} index={i} />
              ))}
            </div>
          </div>
        ))}
      </div>

      {resume_rewrites.length > 0 && (
        <div className="space-y-3">
          <div>
            <h3 className="font-heading font-semibold text-slate-200 text-sm pl-4 border-l-2 border-amber-500/40">Suggested Bullet Rewrites</h3>
            <p className="text-xs text-slate-600 mt-1">These are suggested rewrites for your strongest matching bullets. Review each one before using.</p>
          </div>
          <div className="space-y-2">
            {resume_rewrites.map((rw, i) => (
              <RewriteCard key={i} rewrite={rw} index={i} />
            ))}
          </div>
        </div>
      )}

      <div className="p-3.5 rounded-xl border border-slate-700/40 bg-slate-800/25 flex gap-3">
        <svg className="w-4 h-4 text-slate-500 shrink-0 mt-0.5" fill="none" viewBox="0 0 16 16">
          <path d="M8 1.5a6.5 6.5 0 100 13 6.5 6.5 0 000-13zM8 5v3.5M8 10.5v.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/>
        </svg>
        <p className="text-slate-500 text-xs leading-relaxed">{important_note}</p>
      </div>
    </div>
  )
}
