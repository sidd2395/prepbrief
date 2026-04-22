import { useState, useEffect, useRef } from 'react'
import axios from 'axios'
import ModeSelector from './components/ModeSelector'
import InputForm from './components/InputForm'
import FitScore from './components/FitScore'
import TailorOutput from './components/TailorOutput'
import BriefOutput from './components/BriefOutput'
import LoadingState from './components/LoadingState'
import Tracker from './components/Tracker'

const API_BASE = import.meta.env.VITE_API_URL || 'http://localhost:8000'

const DEMO_JD = `Senior UX/Product Designer
PaySprint | Singapore (Hybrid)

About PaySprint
PaySprint is a Series B fintech building the payments infrastructure for Southeast Asia's gig economy. We process over $2B in annual payment volume across 8 markets and are scaling our platform to serve 10 million freelancers and SMEs by 2026.

The Role
We're looking for a Senior UX/Product Designer to lead the design of our merchant-facing dashboard and onboarding experience. You'll own the full design lifecycle from research through to production, work directly with our Head of Product and engineering leads, and help mature our nascent design system.

What You'll Do
- Lead UX research and design for our merchant dashboard: analytics, payouts, reconciliation, and KYC flows
- Evolve and maintain our Figma-based design system, ensuring consistency across web and mobile
- Run discovery workshops and usability testing with merchants across SEA
- Collaborate daily with product managers and engineers in an agile squad
- Present design rationale and research findings to founders and investors
- Mentor a junior designer joining the team in Q3

What We're Looking For
- 5+ years of UX/product design experience, ideally in fintech or payments
- Strong portfolio demonstrating complex workflow design and measurable outcomes
- Expert in Figma; experience with Protopie or Framer a plus
- Comfortable with both qualitative research (user interviews, usability testing) and quantitative signals (analytics, funnel data)
- Experience building or contributing to a design system at scale
- Strong communication skills for both technical and non-technical audiences
- Familiarity with AI-assisted design tools is a nice-to-have

What We Offer
- Competitive salary + equity
- Hybrid work (3 days in office, Orchard Road HQ)
- Annual learning budget of SGD 3,000
- Fast-moving, low-bureaucracy environment`

function relativeTime(date) {
  const mins = Math.floor((Date.now() - date.getTime()) / 60000)
  if (mins < 1) return 'just now'
  if (mins === 1) return '1 minute ago'
  if (mins < 60) return `${mins} minutes ago`
  const hrs = Math.floor(mins / 60)
  if (hrs === 1) return '1 hour ago'
  if (hrs < 24) return `${hrs} hours ago`
  return 'today'
}

export default function App() {
  const [mode, setMode] = useState('fit')
  const [fitScoreResult, setFitScoreResult] = useState(null)   // { data, timestamp }
  const [tailorResult, setTailorResult] = useState(null)        // { data, timestamp }
  const [briefResult, setBriefResult] = useState(null)          // { data, timestamp, companyName, role }
  const [sharedContext, setSharedContext] = useState(null)
  const [formKey, setFormKey] = useState(0)
  const [loading, setLoading] = useState(false)
  const [loadingStage, setLoadingStage] = useState('')
  const [error, setError] = useState(null)
  const [resumeText, setResumeText] = useState(() => localStorage.getItem('prepbrief_resume') || '')
  const [resumeFile, setResumeFile] = useState(null)
  const [, setTick] = useState(0)
  const [howItWorksOpen, setHowItWorksOpen] = useState(false)
  const [whyDifferentOpen, setWhyDifferentOpen] = useState(false)
  const [whyToolsOpen, setWhyToolsOpen] = useState(false)
  const stageTimerRef = useRef(null)
  const resultsRef = useRef(null)
  const howItWorksRef = useRef(null)
  const whyDifferentRef = useRef(null)
  const whyToolsRef = useRef(null)

  const scrollToAndOpen = (ref, setter) => {
    setter(true)
    setTimeout(() => {
      ref.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    }, 50)
  }

  // Tick every 30s so relative timestamps stay current
  useEffect(() => {
    const id = setInterval(() => setTick(t => t + 1), 30000)
    return () => clearInterval(id)
  }, [])

  const currentResult =
    mode === 'fit' ? fitScoreResult :
    mode === 'tailor' ? tailorResult :
    mode === 'brief' ? briefResult :
    null

  const clearCurrentResult = () => {
    if (mode === 'fit') setFitScoreResult(null)
    else if (mode === 'tailor') setTailorResult(null)
    else if (mode === 'brief') setBriefResult(null)
    setError(null)
    // Clear all role-specific persisted fields and remount the form
    ;['prepbrief_jd', 'prepbrief_jd_input_type', 'prepbrief_company',
      'prepbrief_job_title', 'prepbrief_company_location', 'prepbrief_company_url',
    ].forEach(k => localStorage.removeItem(k))
    setFormKey(n => n + 1)
  }

  function saveApplication(currentMode, formData, result) {
    const company = formData.companyName?.trim() || 'Unknown'
    const role = formData.roleTitle?.trim() || (company !== 'Unknown' ? `Role at ${company}` : 'Unknown Role')

    let resumeName = 'Demo Resume'
    if (formData.resumeFile) {
      resumeName = 'Uploaded Resume'
    } else if (formData.resumeText?.trim()) {
      const firstLine = formData.resumeText.trim().split('\n').map(l => l.trim()).find(l => l.length > 0)
      if (firstLine) resumeName = firstLine
    }

    const fitScore = result.fit_score ?? null
    let existing = []
    try { existing = JSON.parse(localStorage.getItem('prepbrief_applications') || '[]') } catch { existing = [] }
    const key = (c, r) => `${c.toLowerCase().trim()}::${r.toLowerCase().trim()}`
    const idx = existing.findIndex(e => key(e.company, e.role) === key(company, role))
    const entry = {
      id: idx >= 0 ? existing[idx].id : String(Date.now()),
      company,
      role,
      resumeName,
      fitScore,
      previousFitScore: idx >= 0 ? existing[idx].fitScore : null,
      date: new Date().toISOString().split('T')[0],
      mode: currentMode,
      status: idx >= 0 ? existing[idx].status : 'Researching',
      notes: idx >= 0 ? existing[idx].notes : '',
      full_result: result,
    }
    if (idx >= 0) { existing[idx] = entry } else { existing.unshift(entry) }
    localStorage.setItem('prepbrief_applications', JSON.stringify(existing))
  }

  const handleModeChange = (newMode) => {
    setMode(newMode)
    setError(null)
  }

  const handleSubmit = async (formData) => {
    setLoading(true)
    setError(null)

    if (stageTimerRef.current) {
      clearTimeout(stageTimerRef.current)
    }

    try {
      let response

      const buildForm = (fields) => {
        const fd = new FormData()
        Object.entries(fields).forEach(([k, v]) => { if (v != null) fd.append(k, v) })
        if (formData.resumeFile) fd.append('resume_file', formData.resumeFile)
        if (formData.jdImage) fd.append('jd_image', formData.jdImage)
        if (formData.jdFile) fd.append('jd_file', formData.jdFile)
        return fd
      }

      if (mode === 'fit') {
        setLoadingStage('fit')
        response = await axios.post(`${API_BASE}/api/v1/fit-score`, buildForm({
          job_description: formData.jobDescription,
          resume_text: formData.resumeText || null,
        }))
      } else if (mode === 'tailor') {
        setLoadingStage('tailor')
        response = await axios.post(`${API_BASE}/api/v1/tailor-resume`, buildForm({
          job_description: formData.jobDescription,
          resume_text: formData.resumeText || null,
          shared_context: sharedContext ? JSON.stringify(sharedContext) : null,
        }))
      } else if (mode === 'brief') {
        setLoadingStage('researching')
        stageTimerRef.current = setTimeout(() => {
          setLoadingStage('generating')
        }, 15000)
        response = await axios.post(`${API_BASE}/api/v1/generate-brief`, buildForm({
          job_description: formData.jobDescription,
          company_name: formData.companyName,
          company_location: formData.companyLocation,
          company_url: formData.companyUrl,
          resume_text: formData.resumeText || null,
          shared_context: sharedContext ? JSON.stringify(sharedContext) : null,
        }))
        clearTimeout(stageTimerRef.current)
      }

      const timestamp = new Date()
      if (mode === 'fit') {
        setFitScoreResult({ data: response.data, timestamp })
        setSharedContext({
          key_strengths: response.data.top_reasons || [],
          key_gaps: (response.data.gaps || []).map(g => g.gap),
          years_experience: null,
          seniority_level: response.data.verdict || '',
          industry_background: '',
        })
      } else if (mode === 'tailor') {
        setTailorResult({ data: response.data, timestamp })
      } else if (mode === 'brief') {
        const jdLines = (formData.jobDescription || '').split('\n').map(l => l.trim()).filter(Boolean)
        setBriefResult({
          data: response.data,
          timestamp,
          companyName: formData.companyName || '',
          role: jdLines[0] || '',
        })
      }

      saveApplication(mode, formData, response.data)

      setTimeout(() => {
        resultsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
      }, 100)
    } catch (err) {
      const status = err.response?.status
      const rawMsg = (
        err.response?.data?.error?.message ||
        err.response?.data?.detail?.message ||
        err.response?.data?.detail ||
        ''
      ).toString().toLowerCase()

      let msg
      if (
        status === 429 ||
        rawMsg.includes('rate limit') ||
        rawMsg.includes('too many requests') ||
        rawMsg.includes('high demand')
      ) {
        msg = 'We are experiencing high demand right now. Please wait a minute and try again.'
      } else if (rawMsg.includes('could not read that image')) {
        msg = 'We could not read that image. Please paste the job description text instead.'
      } else if (!err.response || err.code === 'ERR_NETWORK' || err.code === 'ECONNREFUSED') {
        msg = 'Unable to reach our servers. Please check your connection and try again.'
      } else {
        msg = 'Something went wrong. Please try again in a moment.'
      }
      setError(msg)
    } finally {
      setLoading(false)
      setLoadingStage('')
      if (stageTimerRef.current) clearTimeout(stageTimerRef.current)
    }
  }

  const showOutput = currentResult && !loading

  return (
    <div className="min-h-screen app-bg text-slate-100">
      <div className="noise-overlay" aria-hidden="true" />

      <div className="relative z-10">
        <header className="sticky top-0 z-20 border-b border-slate-800/50 bg-navy-900/80 backdrop-blur-md">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 py-4 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="w-7 h-7 rounded-lg bg-amber-500 flex items-center justify-center shrink-0">
                <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
                  <path d="M7 1L9 5.5H13.5L9.5 8.5L11 13L7 10L3 13L4.5 8.5L0.5 5.5H5L7 1Z" fill="#080d1a"/>
                </svg>
              </div>
              <span className="font-heading font-bold text-base tracking-tight text-slate-100">
                PrepBrief
              </span>
            </div>
            <p className="text-xs text-slate-600 hidden sm:block text-right leading-snug max-w-xs">
              Your data is sent to the Anthropic API and is not stored by this application.
            </p>
          </div>
        </header>

        <main className="max-w-6xl mx-auto px-4 sm:px-6 pt-6 sm:pt-10 pb-20">
          <div className="mb-6 sm:mb-8 relative">
            <div className="hero-dots absolute inset-0 pointer-events-none" aria-hidden="true" />
            <div
              className="absolute inset-0 pointer-events-none"
              style={{ background: 'radial-gradient(ellipse 55% 60% at 5% 45%, rgba(245,158,11,0.08), transparent)', zIndex: 0 }}
              aria-hidden="true"
            />
            <h1
              className="relative font-heading font-bold text-white leading-tight mb-3"
              style={{ fontSize: 'clamp(2.2rem, 5vw, 3.2rem)', zIndex: 1 }}
            >
              Know before you apply.
            </h1>
            <p className="relative text-slate-300 text-base sm:text-lg max-w-xl leading-relaxed" style={{ zIndex: 1 }}>
              Most job applications fail before a human ever reads them. PrepBrief helps you fix that.
            </p>
          </div>

          <ModeSelector activeMode={mode} onModeChange={handleModeChange} />

          {mode === 'tracker' ? (
            <div className="mt-8">
              <Tracker />
            </div>
          ) : showOutput ? (
            <div ref={resultsRef} className="mt-8">
              {/* Output header bar */}
              <div className="flex items-center justify-between mb-6">
                <div className="flex items-center gap-2 text-xs text-slate-600">
                  <svg className="w-3.5 h-3.5 text-slate-700 shrink-0" fill="none" viewBox="0 0 14 14">
                    <circle cx="7" cy="7" r="5.5" stroke="currentColor" strokeWidth="1.2"/>
                    <path d="M7 4v3.5l2 1.5" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round"/>
                  </svg>
                  Last analysed: {relativeTime(currentResult.timestamp)}
                </div>
                <button
                  onClick={clearCurrentResult}
                  className="flex items-center gap-2 px-4 py-2 rounded-xl bg-slate-800/60 border border-white/10 hover:border-white/20 hover:bg-slate-700/50 text-slate-300 hover:text-white text-xs font-medium transition-colors"
                >
                  <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 14 14">
                    <path d="M7 1v3M7 10v3M1 7h3M10 7h3M3.2 3.2l2.1 2.1M8.7 8.7l2.1 2.1M3.2 10.8l2.1-2.1M8.7 5.3l2.1-2.1" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round"/>
                  </svg>
                  Analyse a new role
                </button>
              </div>

              {/* Output content */}
              {mode === 'fit' && <FitScore data={currentResult.data} />}
              {mode === 'tailor' && <TailorOutput data={currentResult.data} />}
              {mode === 'brief' && (
                <BriefOutput
                  data={currentResult.data}
                  companyName={currentResult.companyName}
                  role={currentResult.role}
                />
              )}
            </div>
          ) : (
            <>
              <div className="mt-8">
                <InputForm
                  key={formKey}
                  mode={mode}
                  onSubmit={handleSubmit}
                  loading={loading}
                  demoJD={DEMO_JD}
                  resumeText={resumeText}
                  setResumeText={setResumeText}
                  resumeFile={resumeFile}
                  setResumeFile={setResumeFile}
                />
              </div>

              {loading && (
                <div className="mt-8">
                  <LoadingState mode={mode} stage={loadingStage} />
                </div>
              )}

              {error && !loading && (
                <div className="mt-8 p-4 rounded-xl border border-red-500/25 bg-red-500/8 flex gap-3 animate-fade-in">
                  <svg className="w-4 h-4 text-red-400 shrink-0 mt-0.5" fill="none" viewBox="0 0 16 16">
                    <path d="M8 1.5a6.5 6.5 0 100 13 6.5 6.5 0 000-13zM8 5v3.5M8 10.5v.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/>
                  </svg>
                  <p className="text-red-400 text-sm leading-relaxed">{error}</p>
                </div>
              )}

              {/* Discover more indicator — only on form view */}
              {!loading && (
                <div className="flex flex-col items-center gap-2 mt-14">
                  <button
                    onClick={() => scrollToAndOpen(howItWorksRef, setHowItWorksOpen)}
                    className="flex flex-col items-center gap-1.5 text-slate-600 hover:text-slate-400 transition-colors group"
                  >
                    <span className="text-xs tracking-widest uppercase">Discover more</span>
                    <svg className="w-4 h-4 animate-bounce" fill="none" viewBox="0 0 16 16">
                      <path d="M3 5l5 5 5-5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
                    </svg>
                  </button>
                </div>
              )}
            </>
          )}

          {/* ── Section 1: How it works ── */}
          <div ref={howItWorksRef} className="mt-16 border-t border-white/5 pt-8 scroll-mt-8">
            <button
              onClick={() => setHowItWorksOpen(v => !v)}
              className="flex items-center gap-3 w-full text-left group"
            >
              <span className="font-heading font-semibold text-white text-base flex-1">How it works</span>
              <span className="text-xs text-slate-400 group-hover:text-slate-300 transition-colors">
                {howItWorksOpen ? 'Hide' : 'Show'}
              </span>
              <svg
                className={`w-4 h-4 text-slate-500 group-hover:text-slate-300 transition-all duration-200 ${howItWorksOpen ? 'rotate-180' : ''}`}
                fill="none" viewBox="0 0 16 16"
              >
                <path d="M3 6l5 5 5-5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
              </svg>
            </button>
            {howItWorksOpen && (
              <div className="mt-6 animate-fade-in">
                <p className="text-slate-400 text-sm mb-6">Three tools, one workflow. Use them in order or jump to what you need.</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  {[
                    { step: '1', label: 'Fit Score', body: 'Paste a job description and your resume. PrepBrief analyses how well you match the role and gives you an honest score from 0 to 100. More importantly, it tells you exactly what is missing and what to do about each gap. Use this before you apply to decide if the role is worth your time.' },
                    { step: '2', label: 'Tailor to Apply', body: 'Before you apply, your resume needs to speak the same language as the job description. ATS systems scan for exact phrases, not meaning. This mode finds every place where your experience matches the role but your wording does not, and shows you exactly what to change. Nothing is fabricated.' },
                    { step: '3', label: 'Prep Brief', body: 'You got the interview. Now prepare properly. PrepBrief researches the company, maps your background against the role, generates the questions they are likely to ask you based on your specific resume, and gives you talking points drawn from your actual experience. This takes about 60 to 90 seconds.' },
                    { step: '✦', label: 'Tracker', body: 'Every time you run an analysis, your results are saved here automatically. Track which roles you have applied to, where you are in each process, and revisit any past analysis before an interview. Your data stays on your device and is never sent to our servers.' },
                  ].map((item) => (
                    <div key={item.step} className="p-5 rounded-xl bg-slate-900/50 border border-white/5">
                      <div className="flex items-center gap-2 mb-3">
                        <span className="w-6 h-6 flex items-center justify-center rounded-full bg-slate-800 border border-white/10 text-xs font-bold text-slate-300 shrink-0">{item.step}</span>
                        <span className="font-heading font-semibold text-white text-sm">{item.label}</span>
                      </div>
                      <p className="text-slate-400 text-xs leading-relaxed">{item.body}</p>
                    </div>
                  ))}
                </div>
                <button
                  onClick={() => scrollToAndOpen(whyDifferentRef, setWhyDifferentOpen)}
                  className="flex items-center gap-2 mt-8 mx-auto text-xs text-slate-600 hover:text-slate-400 transition-colors group"
                >
                  Continue reading
                  <svg className="w-3.5 h-3.5 animate-bounce" fill="none" viewBox="0 0 14 14">
                    <path d="M2 4l5 5 5-5" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round"/>
                  </svg>
                </button>
              </div>
            )}
          </div>

          {/* ── Section 2: What makes PrepBrief different ── */}
          <div ref={whyDifferentRef} className="mt-6 border-t border-white/5 pt-8 scroll-mt-8">
            <button
              onClick={() => setWhyDifferentOpen(v => !v)}
              className="flex items-center gap-3 w-full text-left group"
            >
              <span className="font-heading font-semibold text-white text-base flex-1">What makes PrepBrief different</span>
              <span className="text-xs text-slate-400 group-hover:text-slate-300 transition-colors">
                {whyDifferentOpen ? 'Hide' : 'Show'}
              </span>
              <svg
                className={`w-4 h-4 text-slate-500 group-hover:text-slate-300 transition-all duration-200 ${whyDifferentOpen ? 'rotate-180' : ''}`}
                fill="none" viewBox="0 0 16 16"
              >
                <path d="M3 6l5 5 5-5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
              </svg>
            </button>
            {whyDifferentOpen && (
              <div className="mt-6 animate-fade-in">
                <p className="text-slate-400 text-sm mb-6">Most tools answer a narrow question. PrepBrief connects the whole process.</p>
                <div className="p-6 rounded-2xl bg-slate-900/50 border border-white/20 relative overflow-hidden mb-4">
                  <div className="absolute top-0 left-0 right-0 h-px bg-gradient-to-r from-transparent via-white/30 to-transparent" />
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-6">
                    {[
                      { icon: <path d="M8 1l2 5h5l-4 3 1.5 5L8 11l-4.5 3L5 9 1 6h5z" stroke="currentColor" strokeWidth="1.3" strokeLinejoin="round"/>, label: 'Specific, not generic', body: 'Every output is tied to your actual resume and the actual role. Coaching tips reference your experience by name. Nothing is templated.' },
                      { icon: <><path d="M2 8h12M8 2v12" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round"/></>, label: 'Full journey, one tool', body: 'From deciding whether to apply, to tailoring your resume, to walking into the interview. No switching between tools or re-pasting your resume.' },
                      { icon: <><circle cx="8" cy="8" r="6" stroke="currentColor" strokeWidth="1.3"/><path d="M5.5 8l2 2 3-3" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round"/></>, label: 'Nothing fabricated', body: 'PrepBrief only suggests changes to experience you actually have. It never invents skills, roles, or results that are not in your resume.' },
                    ].map((item) => (
                      <div key={item.label}>
                        <div className="flex items-center gap-2 mb-2">
                          <svg className="w-4 h-4 text-slate-300 shrink-0" fill="none" viewBox="0 0 16 16">{item.icon}</svg>
                          <span className="font-heading font-semibold text-white text-sm">{item.label}</span>
                        </div>
                        <p className="text-slate-300 text-sm leading-relaxed">{item.body}</p>
                      </div>
                    ))}
                  </div>
                </div>
                <p className="text-slate-200 text-sm font-medium text-center max-w-2xl mx-auto mb-8">
                  The difference is specificity. Generic AI gives generic advice. PrepBrief only tells you things that are true about you.
                </p>
                <button
                  onClick={() => scrollToAndOpen(whyToolsRef, setWhyToolsOpen)}
                  className="flex items-center gap-2 mx-auto text-xs text-slate-600 hover:text-slate-400 transition-colors"
                >
                  Continue reading
                  <svg className="w-3.5 h-3.5 animate-bounce" fill="none" viewBox="0 0 14 14">
                    <path d="M2 4l5 5 5-5" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round"/>
                  </svg>
                </button>
              </div>
            )}
          </div>

          {/* ── Section 3: Why existing tools fall short ── */}
          <div ref={whyToolsRef} className="mt-6 border-t border-white/5 pt-8 scroll-mt-8">
            <button
              onClick={() => setWhyToolsOpen(v => !v)}
              className="flex items-center gap-3 w-full text-left group"
            >
              <span className="font-heading font-semibold text-white text-base flex-1">Why not just use AI or existing tools?</span>
              <span className="text-xs text-slate-400 group-hover:text-slate-300 transition-colors">
                {whyToolsOpen ? 'Hide' : 'Show'}
              </span>
              <svg
                className={`w-4 h-4 text-slate-500 group-hover:text-slate-300 transition-all duration-200 ${whyToolsOpen ? 'rotate-180' : ''}`}
                fill="none" viewBox="0 0 16 16"
              >
                <path d="M3 6l5 5 5-5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
              </svg>
            </button>
            {whyToolsOpen && (
              <div className="mt-6 animate-fade-in">
                <p className="text-slate-400 text-sm mb-6">Good question. Here is the honest answer.</p>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="p-6 rounded-2xl bg-slate-900/50 border border-white/5">
                    <div className="flex items-center gap-2 mb-3">
                      <svg className="w-4 h-4 text-slate-500 shrink-0" fill="none" viewBox="0 0 16 16">
                        <path d="M8 2a6 6 0 100 12A6 6 0 008 2z" stroke="currentColor" strokeWidth="1.3"/>
                        <path d="M8 5v4l2.5 2" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round"/>
                      </svg>
                      <h3 className="font-heading font-semibold text-white text-sm">Using general AI assistants</h3>
                    </div>
                    <p className="text-slate-400 text-sm leading-relaxed">You paste your resume, paste the job description, write a detailed prompt, get generic output, then do it all again for the next section. No structure, no validation, no memory across steps. Every application takes 20 to 30 minutes of prompt wrangling to get anything useful.</p>
                  </div>
                  <div className="p-6 rounded-2xl bg-slate-900/50 border border-white/5">
                    <div className="flex items-center gap-2 mb-3">
                      <svg className="w-4 h-4 text-slate-500 shrink-0" fill="none" viewBox="0 0 16 16">
                        <rect x="2" y="2" width="5" height="5" rx="0.8" stroke="currentColor" strokeWidth="1.3"/>
                        <rect x="9" y="2" width="5" height="5" rx="0.8" stroke="currentColor" strokeWidth="1.3"/>
                        <rect x="2" y="9" width="5" height="5" rx="0.8" stroke="currentColor" strokeWidth="1.3"/>
                        <rect x="9" y="9" width="5" height="5" rx="0.8" stroke="currentColor" strokeWidth="1.3"/>
                      </svg>
                      <h3 className="font-heading font-semibold text-white text-sm">Existing job tools</h3>
                    </div>
                    <p className="text-slate-400 text-sm leading-relaxed">Keyword matching tools score your resume against a job description but do not tell you what to do about gaps. Job platform tools give you salary data but no personalised prep. Resume builders format your document but do not analyse it against a specific role. None of them connect the dots across your full application process.</p>
                  </div>
                </div>
              </div>
            )}
          </div>

          <p className="mt-14 text-xs text-slate-700 text-center sm:hidden">
            Your data is sent to the Anthropic API and is not stored by this application.
          </p>
        </main>
      </div>
    </div>
  )
}
