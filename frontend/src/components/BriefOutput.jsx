import { useState, useEffect } from 'react'

const PRINT_STYLES = `
@media print {
  body * { visibility: hidden !important; }
  #prepbrief-print-root,
  #prepbrief-print-root * { visibility: visible !important; }
  #prepbrief-print-root {
    position: absolute;
    top: 0; left: 0;
    width: 100%;
    padding: 2rem;
    box-sizing: border-box;
    background: white !important;
    color: black !important;
    font-family: system-ui, -apple-system, sans-serif;
  }
  #prepbrief-print-root * {
    color: black !important;
    background: transparent !important;
    background-color: transparent !important;
    border-color: #d1d5db !important;
    box-shadow: none !important;
    animation: none !important;
  }
  #prepbrief-print-root h3 { font-weight: 700; font-size: 0.7rem; letter-spacing: 0.08em; }
  #prepbrief-print-root p, #prepbrief-print-root li, #prepbrief-print-root span { font-size: 0.75rem; }
  .prepbrief-no-print { display: none !important; visibility: hidden !important; }
  .prepbrief-print-header { display: block !important; visibility: visible !important; }
}
`

function SectionHeading({ label, accent, subtext }) {
  return (
    <div className="mb-5">
      <h3 className={`font-heading font-semibold text-base pl-4 border-l-[3px] border-amber-500/50 ${accent || 'text-slate-100'}`}>
        {label}
      </h3>
      {subtext && <p className="text-xs text-slate-500 mt-1.5 pl-4">{subtext}</p>}
    </div>
  )
}

function Card({ children, className = '' }) {
  return (
    <div className={`p-6 rounded-xl bg-gradient-to-br from-slate-800/50 to-slate-900/60 border border-slate-700/50 ${className}`}>
      {children}
    </div>
  )
}

const RECENCY_STYLES = {
  current: { label: 'Current', className: 'text-emerald-400 bg-emerald-500/10 border-emerald-500/20' },
  dated: { label: 'Dated', className: 'text-amber-400 bg-amber-500/10 border-amber-500/20' },
  background: { label: 'Background', className: 'text-slate-500 bg-slate-700/30 border-slate-700/40' },
}

function CompanyContextPanel({ context }) {
  const recency = RECENCY_STYLES[context.news_recency] || RECENCY_STYLES.background

  const fields = [
    { label: 'What they do', value: context.what_they_do },
    { label: 'Stage & size', value: context.stage_and_size },
    {
      label: 'Recent news',
      value: context.recent_news,
      badge: <span className={`text-xs px-2 py-0.5 rounded-full border ${recency.className}`}>{recency.label}</span>,
    },
    { label: 'Culture signals', value: context.culture_signals },
  ]

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
      {fields.map((f) => (
        <Card key={f.label}>
          <div className="flex items-center gap-2 mb-2">
            <div className="text-xs text-slate-600 uppercase tracking-wider">{f.label}</div>
            {f.badge}
          </div>
          <p className="text-slate-200 text-sm leading-relaxed">{f.value}</p>
        </Card>
      ))}
    </div>
  )
}

function FitPanel({ fitSummary, strengths, gaps }) {
  return (
    <div className="space-y-4">
      <Card>
        <p className="text-slate-200 text-sm leading-relaxed">{fitSummary}</p>
      </Card>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="p-5 rounded-xl bg-gradient-to-br from-emerald-950/40 to-slate-900/60 border border-emerald-500/20">
          <div className="text-xs text-emerald-400 uppercase tracking-wider font-medium mb-1">Strengths</div>
          <p className="text-xs text-slate-500 mt-1 mb-4">These are your strongest selling points for this role. Lead with these in your cover letter and open your interview answers with them.</p>
          <ul className="space-y-3">
            {strengths.map((s, i) => (
              <li key={i} className="flex gap-3 text-sm text-slate-200 leading-relaxed">
                <span className="text-emerald-400 shrink-0 mt-0.5 text-xs font-bold">+</span>
                {s}
              </li>
            ))}
          </ul>
        </div>
        <div className="p-5 rounded-xl bg-gradient-to-br from-rose-950/40 to-slate-900/60 border border-rose-500/20">
          <div className="text-xs text-rose-400 uppercase tracking-wider font-medium mb-1">Gaps to address</div>
          <p className="text-xs text-slate-500 mt-1 mb-4">These are the areas where your resume falls short of what this role requires. Each gap includes a specific tip on whether to address it, how to address it, and what that means for your application decision.</p>
          <ul className="space-y-4">
            {gaps.map((g, i) => (
              <li key={i}>
                <div className="flex items-start gap-2.5 mb-1.5">
                  <span className="text-rose-400/70 shrink-0 mt-0.5 text-xs font-bold">—</span>
                  <div className="min-w-0">
                    <p className="text-sm text-slate-200 leading-relaxed mb-1.5">{g.gap}</p>
                    <span className={`inline-block text-xs px-2 py-0.5 rounded-full font-medium ${
                      g.gap_type === 'missing_experience' ? 'bg-rose-500/15 text-rose-300 border border-rose-500/25' :
                      g.gap_type === 'keyword_mismatch'   ? 'bg-sky-500/15 text-sky-300 border border-sky-500/25' :
                      'bg-violet-500/15 text-violet-300 border border-violet-500/25'
                    }`}>
                      {g.gap_type.replace(/_/g, ' ')}
                    </span>
                  </div>
                </div>
                <p className="text-xs text-slate-400 leading-relaxed pl-5 border-l border-slate-700/60">{g.coaching_tip}</p>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  )
}

function ResumeTipsPanel({ tips }) {
  return (
    <div className="space-y-2">
      {tips.map((tip, i) => (
        <div key={i} className="flex gap-4 p-5 rounded-xl bg-gradient-to-br from-slate-800/50 to-slate-900/60 border border-slate-700/50">
          <span className="text-amber-500 font-heading font-bold text-sm shrink-0 mt-0.5 w-5 text-center">
            {i + 1}
          </span>
          <p className="text-slate-200 text-sm leading-relaxed">{tip}</p>
        </div>
      ))}
    </div>
  )
}

function InterviewQuestionCard({ question, rationale, talking_points, index, forceOpen }) {
  const [open, setOpen] = useState(false)
  const isOpen = open || forceOpen

  return (
    <div className="rounded-xl border border-slate-800/60 overflow-hidden h-fit">
      {/* Interactive header — hidden during print */}
      <button
        onClick={() => setOpen((v) => !v)}
        className="prepbrief-no-print w-full flex items-start gap-3 p-5 text-left hover:bg-slate-800/50 transition-colors group"
        aria-expanded={isOpen}
      >
        <span className="text-amber-500 font-heading font-semibold text-xs shrink-0 mt-0.5 w-6 text-center">
          Q{index}
        </span>
        <span className="text-slate-200 text-sm leading-snug flex-1">{question}</span>
        <svg
          className={`w-3.5 h-3.5 text-slate-600 shrink-0 mt-0.5 transition-transform duration-200 ${isOpen ? 'rotate-180' : ''}`}
          fill="none" viewBox="0 0 12 12"
        >
          <path d="M2 4l4 4 4-4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
        </svg>
      </button>

      {isOpen && (
        <div className="px-5 pb-5 space-y-4 border-t border-slate-700/40 bg-slate-900/40 animate-fade-in">
          {/* Question repeated in print since the button above is hidden */}
          {forceOpen && (
            <div className="pt-3 pb-2 border-b border-slate-800/50">
              <span className="text-amber-500 font-semibold text-xs">Q{index} </span>
              <span className="text-slate-200 text-sm leading-snug">{question}</span>
            </div>
          )}
          <div className={forceOpen ? '' : 'pt-3'}>
            <div className="text-xs text-slate-600 uppercase tracking-wider mb-1.5">Why they ask this</div>
            <p className="text-slate-400 text-xs leading-relaxed">{rationale}</p>
          </div>
          <div>
            <div className="text-xs text-slate-600 uppercase tracking-wider mb-2">Your talking points</div>
            <ul className="space-y-1.5">
              {talking_points.map((point, i) => (
                <li key={i} className="flex gap-2 text-xs text-slate-300 leading-relaxed">
                  <span className="text-amber-500/60 shrink-0 mt-0.5">&#8226;</span>
                  {point}
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </div>
  )
}

function QuestionsToAskPanel({ questions }) {
  return (
    <div className="space-y-2">
      {questions.map((q, i) => (
        <div key={i} className="flex gap-4 p-5 rounded-xl bg-gradient-to-br from-amber-500/10 to-slate-900/60 border border-amber-500/25">
          <span className="text-amber-400 font-heading font-bold text-xs shrink-0 mt-0.5 w-5 text-center">
            {i + 1}
          </span>
          <p className="text-amber-100/90 text-sm leading-relaxed">{q}</p>
        </div>
      ))}
    </div>
  )
}

export default function BriefOutput({ data, companyName, role }) {
  const [forcePrint, setForcePrint] = useState(false)

  // Expand all accordions, wait for render, then print
  useEffect(() => {
    if (!forcePrint) return
    const timer = setTimeout(() => {
      window.print()
      setForcePrint(false)
    }, 80)
    return () => clearTimeout(timer)
  }, [forcePrint])

  const {
    company_context,
    fit_summary,
    strengths,
    gaps,
    resume_tips,
    interview_questions,
    questions_to_ask,
  } = data

  const sections = [
    {
      id: 'company',
      heading: 'Company Context',
      accent: 'text-amber-500',
      subtext: 'This is what we found about the company in the past six months. Use this to speak knowledgeably about their business, direction, and priorities in your interview.',
      content: <CompanyContextPanel context={company_context} />,
    },
    {
      id: 'fit',
      heading: 'Your Fit',
      subtext: 'Based on how a recruiter would screen your resume against this role. Your strengths are your key selling points; your gaps are the areas to address before applying.',
      content: <FitPanel fitSummary={fit_summary} strengths={strengths} gaps={gaps} />,
    },
    {
      id: 'resume',
      heading: 'Resume Tips for This Role',
      subtext: 'Specific edits to make to your resume before submitting this application. These are tailored to this exact role, not generic advice.',
      content: <ResumeTipsPanel tips={resume_tips} />,
    },
    {
      id: 'questions',
      heading: 'Likely Interview Questions',
      subtext: 'These questions are generated from this specific job description and your actual resume. They are not generic. Click each one to see why they might ask it and what from your background you should draw on to answer it.',
      content: (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 items-start">
          {interview_questions.map((q, i) => (
            <InterviewQuestionCard key={i} {...q} index={i + 1} forceOpen={forcePrint} />
          ))}
        </div>
      ),
    },
    {
      id: 'ask',
      heading: 'Questions to Ask Them',
      accent: 'text-amber-500',
      subtext: 'Asking smart questions signals genuine interest and research. These are based on what we found about the company. Pick two or three that feel natural to you.',
      content: <QuestionsToAskPanel questions={questions_to_ask} />,
    },
  ]

  return (
    <>
      <style>{PRINT_STYLES}</style>

      <div id="prepbrief-print-root" className="space-y-10 animate-fade-in-up">

        {/* Print-only header */}
        <div className="prepbrief-print-header hidden mb-6 pb-4" style={{ borderBottom: '2px solid #d1d5db' }}>
          <div style={{ fontSize: '0.65rem', textTransform: 'uppercase', letterSpacing: '0.1em', color: '#9ca3af', marginBottom: '0.25rem' }}>
            PrepBrief — Interview Prep
          </div>
          {companyName && (
            <div style={{ fontSize: '1.25rem', fontWeight: 700, color: '#111827' }}>{companyName}</div>
          )}
          {role && (
            <div style={{ fontSize: '0.85rem', color: '#4b5563', marginTop: '0.15rem' }}>{role}</div>
          )}
        </div>

        {sections.map((section, i) => (
          <div
            key={section.id}
            className="animate-fade-in-up"
            style={{ animationDelay: `${i * 100}ms` }}
          >
            <SectionHeading label={section.heading} accent={section.accent} subtext={section.subtext} />
            {section.content}
          </div>
        ))}

        <div className="prepbrief-no-print pt-4 border-t border-slate-800/40 flex justify-end">
          <button
            onClick={() => setForcePrint(true)}
            className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-slate-800/70 border border-slate-700/60 hover:border-slate-600/60 text-slate-300 hover:text-slate-100 text-sm font-medium transition-colors"
          >
            <svg className="w-4 h-4" fill="none" viewBox="0 0 16 16">
              <path d="M4 5.5V2.5a.5.5 0 01.5-.5h7a.5.5 0 01.5.5v3" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round"/>
              <rect x="1.5" y="5.5" width="13" height="6" rx="1" stroke="currentColor" strokeWidth="1.3"/>
              <path d="M4 9h8v4.5a.5.5 0 01-.5.5h-7a.5.5 0 01-.5-.5V9z" stroke="currentColor" strokeWidth="1.3"/>
              <path d="M4 7.5h1" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round"/>
            </svg>
            Download as PDF
          </button>
        </div>

      </div>
    </>
  )
}
