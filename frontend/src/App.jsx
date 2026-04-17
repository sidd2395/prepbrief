import { useState, useRef } from 'react'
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

export default function App() {
  const [mode, setMode] = useState('fit')
  const [result, setResult] = useState(null)
  const [loading, setLoading] = useState(false)
  const [loadingStage, setLoadingStage] = useState('')
  const [error, setError] = useState(null)
  const [briefMeta, setBriefMeta] = useState({ companyName: '', role: '' })
  const [resumeText, setResumeText] = useState(() => localStorage.getItem('prepbrief_resume') || '')
  const [resumeFile, setResumeFile] = useState(null)
  const stageTimerRef = useRef(null)
  const resultsRef = useRef(null)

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
      date: new Date().toISOString().split('T')[0],
      mode: currentMode,
      status: idx >= 0 ? existing[idx].status : 'Not Started',
      notes: idx >= 0 ? existing[idx].notes : '',
    }
    if (idx >= 0) { existing[idx] = entry } else { existing.unshift(entry) }
    localStorage.setItem('prepbrief_applications', JSON.stringify(existing))
  }

  const handleModeChange = (newMode) => {
    setMode(newMode)
    setResult(null)
    setError(null)
  }

  const handleSubmit = async (formData) => {
    setLoading(true)
    setResult(null)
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
        }))
        clearTimeout(stageTimerRef.current)
      }

      setResult(response.data)
      if (mode === 'brief') {
        const jdLines = (formData.jobDescription || '').split('\n').map(l => l.trim()).filter(Boolean)
        setBriefMeta({ companyName: formData.companyName || '', role: jdLines[0] || '' })
      }
      if ((mode === 'fit' || mode === 'brief') && response.data.fit_score != null) {
        saveApplication(mode, formData, response.data)
      }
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

  return (
    <div className="min-h-screen app-bg text-slate-100">
      <div className="noise-overlay" aria-hidden="true" />

      <div className="relative z-10">
        <header className="sticky top-0 z-20 border-b border-slate-800/50 bg-navy-900/80 backdrop-blur-md">
          <div className="max-w-4xl mx-auto px-4 sm:px-6 py-4 flex items-center justify-between gap-4">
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

        <main className="max-w-4xl mx-auto px-4 sm:px-6 py-10 sm:py-14">
          <div className="mb-10 sm:mb-12">
            <h1 className="font-heading font-bold text-slate-100 leading-tight mb-3" style={{ fontSize: 'clamp(1.9rem, 5vw, 3rem)' }}>
              Know before you apply.
            </h1>
            <p className="text-slate-400 text-base sm:text-lg max-w-xl leading-relaxed">
              Score your fit, align your language, and walk into any interview prepared.
            </p>
          </div>

          <ModeSelector activeMode={mode} onModeChange={handleModeChange} />

          {mode === 'tracker' ? (
            <div className="mt-8">
              <Tracker />
            </div>
          ) : (
            <>
              <div className="mt-8">
                <InputForm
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

              {result && !loading && (
                <div ref={resultsRef} className="mt-12 pt-4 border-t border-slate-800/40">
                  {mode === 'fit' && <FitScore data={result} />}
                  {mode === 'tailor' && <TailorOutput data={result} />}
                  {mode === 'brief' && <BriefOutput data={result} companyName={briefMeta.companyName} role={briefMeta.role} />}
                </div>
              )}
            </>
          )}

          <p className="mt-14 text-xs text-slate-700 text-center sm:hidden">
            Your data is sent to the Anthropic API and is not stored by this application.
          </p>
        </main>
      </div>
    </div>
  )
}
