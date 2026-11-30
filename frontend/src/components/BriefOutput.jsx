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
      <h3 className={`font-heading font-semibold text-base pl-4 border-l-[3px] border-amber-500/50 ${accent || 'text-white'}`}>
        {label}
      </h3>
      {subtext && <p className="text-xs text-slate-400 mt-1.5 pl-4">{subtext}</p>}
    </div>
  )
}

function Card({ children, className = '' }) {
  return (
    <div className={`p-6 rounded-xl bg-slate-900/50 border border-white/8 ${className}`}>
      {children}
    </div>
  )
}

const RECENCY_STYLES = {
  current:    { label: 'Current',    className: 'text-emerald-400 bg-emerald-500/10 border-emerald-500/20' },
  dated:      { label: 'Dated',      className: 'text-slate-400 bg-slate-700/20 border-slate-700/40' },
  background: { label: 'Background', className: 'text-slate-500 bg-slate-700/30 border-slate-700/40' },
}

function CompanyContextPanel({ context }) {
  const recency = RECENCY_STYLES[context.news_recency] || RECENCY_STYLES.background

  const fields = [
    { label: 'What they do',   value: context.what_they_do },
    { label: 'Stage & size',   value: context.stage_and_size },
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

function InterviewFormatPanel({ format }) {
  return (
    <Card>
      <p className="text-slate-200 text-sm leading-relaxed">{format}</p>
    </Card>
  )
}

function InterviewQuestionCard({ question, rationale, talking_points, index, forceOpen }) {
  const [open, setOpen] = useState(false)
  const isOpen = open || forceOpen

  return (
    <div className="rounded-xl border border-slate-800/60 overflow-hidden h-fit">
      <button
        onClick={() => setOpen((v) => !v)}
        className="prepbrief-no-print w-full flex items-start gap-3 p-5 text-left hover:bg-slate-800/50 transition-colors group"
        aria-expanded={isOpen}
      >
        <span className="text-slate-500 font-heading font-semibold text-xs shrink-0 mt-0.5 w-6 text-center">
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
          {forceOpen && (
            <div className="pt-3 pb-2 border-b border-slate-800/50">
              <span className="text-slate-400 font-semibold text-xs">Q{index} </span>
              <span className="text-slate-200 text-sm leading-snug">{question}</span>
            </div>
          )}
          <div className={forceOpen ? '' : 'pt-3'}>
            <div className="text-xs text-slate-600 uppercase tracking-wider mb-1.5">Why they ask this</div>
            <p className="text-slate-400 text-xs leading-relaxed">{rationale}</p>
          </div>
          <div>
            <div className="text-xs text-slate-600 uppercase tracking-wider mb-2">Your talking points</div>
            {talking_points.length === 0 && (
              <p className="text-xs text-slate-400 leading-relaxed">No talking point from your resume for this one. Answer from your own experience.</p>
            )}
            <ul className="space-y-1.5">
              {talking_points.map((point, i) => (
                <li key={i} className="flex gap-2 text-xs text-slate-300 leading-relaxed">
                  <span className="text-slate-600 shrink-0 mt-0.5">&#8226;</span>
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

function HardQuestionsPanel({ questions }) {
  return (
    <div className="space-y-3">
      {questions.map((q, i) => (
        <div key={i} className="rounded-xl bg-slate-900/50 border border-rose-500/15 overflow-hidden">
          <div className="px-5 pt-5 pb-3">
            <div className="flex items-start gap-3">
              <span className="text-rose-400/70 font-heading font-bold text-xs shrink-0 mt-0.5 w-5 text-center">!</span>
              <p className="text-slate-200 text-sm leading-snug">{q.question}</p>
            </div>
          </div>
          <div className="px-5 pb-5 space-y-3 border-t border-slate-800/50 pt-3">
            <div>
              <div className="text-xs text-slate-600 uppercase tracking-wider mb-1.5">What they're probing for</div>
              <p className="text-slate-400 text-xs leading-relaxed">{q.why_they_ask}</p>
            </div>
            <div>
              <div className="text-xs text-slate-600 uppercase tracking-wider mb-1.5">How to answer it</div>
              <p className="text-slate-300 text-xs leading-relaxed">{q.how_to_answer}</p>
            </div>
          </div>
        </div>
      ))}
    </div>
  )
}

function QuestionsToAskPanel({ questions }) {
  return (
    <div className="space-y-2">
      {questions.map((q, i) => (
        <div key={i} className="flex gap-4 p-5 rounded-xl bg-slate-900/50 border border-white/8">
          <span className="text-slate-400 font-heading font-bold text-xs shrink-0 mt-0.5 w-5 text-center">
            {i + 1}
          </span>
          <p className="text-slate-200 text-sm leading-relaxed">{q}</p>
        </div>
      ))}
    </div>
  )
}

function CultureSignalsPanel({ signals }) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
      {signals.map((signal, i) => {
        const colonIdx = signal.indexOf(':')
        const label = colonIdx > -1 ? signal.slice(0, colonIdx).trim() : null
        const body  = colonIdx > -1 ? signal.slice(colonIdx + 1).trim() : signal
        return (
          <div key={i} className="flex gap-4 p-5 rounded-xl bg-slate-900/50 border border-white/8">
            <span className="text-slate-500 font-heading font-bold text-xs shrink-0 mt-0.5 w-5 text-center">{i + 1}</span>
            <div>
              {label && <p className="text-slate-200 text-xs font-semibold mb-1">{label}</p>}
              <p className="text-slate-400 text-sm leading-relaxed">{body}</p>
            </div>
          </div>
        )
      })}
    </div>
  )
}

export default function BriefOutput({ data, companyName, role }) {
  const [forcePrint, setForcePrint] = useState(false)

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
    interview_format,
    interview_questions,
    hard_questions = [],
    questions_to_ask,
    culture_signals = [],
    fallback,
    grounding,
  } = data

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

        {fallback && (
          <div role="note" className="p-4 rounded-xl border border-amber-500/30 bg-amber-500/10 text-sm text-amber-100 leading-relaxed">
            <p className="font-semibold mb-1">Short brief from the job post only</p>
            <p className="text-amber-100/80">We couldn't finish the full brief with your resume this time, so this version uses only the job post and company research. It has no talking points from your resume. Try again in a minute for the full brief.</p>
          </div>
        )}

        {grounding?.note && !fallback && (
          <div className="p-4 rounded-xl border border-emerald-500/20 bg-emerald-500/5 flex gap-3">
            <svg className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" fill="none" viewBox="0 0 16 16" aria-hidden="true">
              <path d="M3.5 8.5l3 3 6-7" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            <p className="text-slate-300 text-sm leading-relaxed">{grounding.note} Still read each one: only say what is true for you.</p>
          </div>
        )}

        {/* Row 1: Company Context + What to Expect */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 items-start animate-fade-in-up" style={{ animationDelay: '0ms' }}>
          <div id="r-company" className="scroll-mt-32">
            <SectionHeading
              label="Company Context"
              subtext="This is what we found about the company in the past six months. Use this to speak knowledgeably about their business, direction, and priorities in your interview."
            />
            <CompanyContextPanel context={company_context} />
          </div>
          <div>
            <SectionHeading
              label="What to Expect"
              subtext="Based on signals in the job post and what we know about the company. Use it to decide what to prepare."
            />
            <InterviewFormatPanel format={interview_format} />
          </div>
        </div>

        {/* Row 2: Interview Questions — 3 cols on large screens */}
        <div id="r-questions" className="scroll-mt-32 animate-fade-in-up" style={{ animationDelay: '100ms' }}>
          <SectionHeading
            label="Likely Interview Questions"
            subtext="These questions are generated from this specific job description and your actual resume. Tap a question to see why they might ask it and what from your background to use in your answer."
          />
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 items-start">
            {interview_questions.map((q, i) => (
              <InterviewQuestionCard key={i} {...q} index={i + 1} forceOpen={forcePrint} />
            ))}
          </div>
        </div>

        {/* Row 3: Hard Questions + Questions to Ask */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 items-start animate-fade-in-up" style={{ animationDelay: '200ms' }}>
          {hard_questions.length > 0 && <div id="r-hard" className="scroll-mt-32">
            <SectionHeading
              label="Questions That Will Be Hard"
              subtext="These target gaps or concerns the interviewer is likely to probe. Read each one and rehearse the suggested approach using your own words."
            />
            <HardQuestionsPanel questions={hard_questions} />
          </div>}
          <div id="r-ask" className="scroll-mt-32">
            <SectionHeading
              label="Questions to Ask Them"
              subtext="Asking smart questions signals genuine interest and research. These are based on what we found about the company. Pick two or three that feel natural to you."
            />
            <QuestionsToAskPanel questions={questions_to_ask} />
          </div>
        </div>

        {/* Row 4: Culture Fit Signals — 3 cols on large screens */}
        {culture_signals.length > 0 && <div className="animate-fade-in-up" style={{ animationDelay: '300ms' }}>
          <SectionHeading
            label="Culture Fit Signals"
            subtext="What the company seems to value, from the job post and our research, each paired with something from your resume that shows it."
          />
          <CultureSignalsPanel signals={culture_signals} />
        </div>}

        <div className="prepbrief-no-print pt-4 flex flex-col gap-4">
          <div className="section-divider" />
          <div className="flex justify-end"><button
            onClick={() => setForcePrint(true)}
            className="min-h-[44px] flex items-center gap-2 px-5 py-2.5 rounded-xl bg-slate-800/70 border border-slate-700/60 hover:border-slate-600/60 text-slate-300 hover:text-slate-100 text-sm font-medium transition-colors"
          >
            <svg className="w-4 h-4" fill="none" viewBox="0 0 16 16">
              <path d="M4 5.5V2.5a.5.5 0 01.5-.5h7a.5.5 0 01.5.5v3" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round"/>
              <rect x="1.5" y="5.5" width="13" height="6" rx="1" stroke="currentColor" strokeWidth="1.3"/>
              <path d="M4 9h8v4.5a.5.5 0 01-.5.5h-7a.5.5 0 01-.5-.5V9z" stroke="currentColor" strokeWidth="1.3"/>
              <path d="M4 7.5h1" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round"/>
            </svg>
            Download as PDF
          </button></div>
        </div>

      </div>
    </>
  )
}
