import { useState, useEffect, useRef } from 'react'
import axios from 'axios'
import ModeSelector from './components/ModeSelector'
import InputForm from './components/InputForm'
import FitScore from './components/FitScore'
import TailorOutput from './components/TailorOutput'
import BriefOutput from './components/BriefOutput'
import LoadingState from './components/LoadingState'
import Tracker from './components/Tracker'
import DemoBanner from './components/DemoBanner'
import DemoResumeModal from './components/DemoResumeModal'
import NextSteps from './components/NextSteps'
import ResultNav from './components/ResultNav'
import AccuracySection from './components/AccuracySection'

const API_BASE = import.meta.env.VITE_API_URL || 'http://localhost:8000'

// Turn an API failure into something a first-time user can act on.
// Returns { message, code, retry }: retry=true shows a "Try again" button inside the message.
function describeError(err) {
  if (!err.response || err.code === 'ERR_NETWORK' || err.code === 'ECONNREFUSED') {
    return { message: 'We could not reach our servers. Check your connection and try again.', retry: true }
  }
  const status = err.response.status
  const { code, message } = err.response.data?.error || {}

  if (code === 'VALIDATION_ERROR' && /job_description/.test(message || '')) {
    return { message: 'The job description is too short. If you uploaded an image or file, we could not read enough text from it, so try pasting the text instead.', code }
  }
  if (status === 429) {
    return { message: message || 'You have hit the hourly limit. The limit resets within an hour.', code: 'RATE_LIMITED' }
  }
  // Our own 4xx messages (missing or unreadable resume, wrong file type, unreadable image) are written for users
  if (status >= 400 && status < 500 && message && code !== 'VALIDATION_ERROR' && code !== 'HTTP_ERROR') {
    return { message, code }
  }
  if (code === 'LLM_ERROR') {
    return { message: 'Our AI service had a hiccup and could not finish. Your inputs are kept.', code, retry: true }
  }
  return { message: 'Something went wrong on our side. Your inputs are kept.', code, retry: true }
}

// Small stable hash of the job post text (whitespace and case ignored) for Tracker grouping
function jobKeyOf(text) {
  const t = text.toLowerCase().replace(/\s+/g, ' ').trim().slice(0, 4000)
  let h = 5381
  for (let i = 0; i < t.length; i++) h = ((h * 33) ^ t.charCodeAt(i)) >>> 0
  return `jd-${h.toString(36)}-${t.length}`
}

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
  const [useDemo, setUseDemo] = useState(false)
  const [demoResume, setDemoResume] = useState(null)       // { name, title, text } from the API
  const [demoError, setDemoError] = useState(false)
  const [demoModalOpen, setDemoModalOpen] = useState(false)
  const [, setTick] = useState(0)
  // Open by default on laptops, where there is room; collapsed on phones
  const [whyToolsOpen, setWhyToolsOpen] = useState(() => {
    try { return window.matchMedia('(min-width: 1024px)').matches } catch { return false }
  })
  const [sampleRequest, setSampleRequest] = useState(0)   // bumps when the hero "try a sample" button is used
  const stageTimerRef = useRef(null)
  const resultsRef = useRef(null)
  const errorRef = useRef(null)
  const loadingRef = useRef(null)
  const modeSelectorRef = useRef(null)

  const loadDemoResume = () => {
    setDemoError(false)
    axios.get(`${API_BASE}/api/v1/demo-resume`)
      .then((res) => setDemoResume(res.data))
      .catch(() => setDemoError(true))
  }

  const openDemoPreview = () => {
    setDemoModalOpen(true)
    if (!demoResume) loadDemoResume()
  }

  const [resumeFileError, setResumeFileError] = useState(null)
  const [resumeFocusRequest, setResumeFocusRequest] = useState(0)

  const rejectResumeFile = (message) => {
    setResumeFile(null)
    localStorage.removeItem('prepbrief_resume_filename')
    setResumeFileError(message)
    setResumeFocusRequest((n) => n + 1)
  }

  // Check the file can be read as soon as it is chosen (no AI call), so a scanned PDF is caught
  // before a run is spent on it.
  const handleResumeFile = (file) => {
    setResumeFile(file)
    setUseDemo(false)
    setResumeFileError(null)
    localStorage.setItem('prepbrief_resume_filename', file.name)
    const fd = new FormData()
    fd.append('resume_file', file)
    axios.post(`${API_BASE}/api/v1/parse-resume`, fd).catch((err) => {
      const e = err.response?.data?.error
      if (err.response?.status === 422 || e?.code === 'INVALID_FILE') rejectResumeFile(e?.message || 'We could not read that file. Paste your resume text instead.')
    })
  }

  const handleClearResumeFile = () => {
    setResumeFileError(null)
    setResumeFile(null)
    localStorage.removeItem('prepbrief_resume_filename')
  }

  // Results-page "Upload my resume": attach the file and return to this mode's form
  // with the job details kept, so the user just presses the button again.
  const handleResultsUpload = (file) => {
    handleResumeFile(file)
    if (mode === 'fit') setFitScoreResult(null)
    else if (mode === 'tailor') setTailorResult(null)
    else if (mode === 'brief') setBriefResult(null)
    setError(null)
  }

  useEffect(() => {
    if (error) errorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' })
  }, [error])

  // Fit-score gaps are passed to Tailor and Brief. They belong to one resume, so
  // drop them whenever the resume changes to avoid mixing profiles.
  useEffect(() => {
    setSharedContext(null)
  }, [useDemo, resumeFile, resumeText])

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

  // Start over = a new job: clear every tab's result, not just this one
  const clearAllResults = () => {
    setFitScoreResult(null)
    setTailorResult(null)
    setBriefResult(null)
    setError(null)
    setSharedContext(null)
    // Clear all role-specific persisted fields and remount the form
    ;['prepbrief_jd', 'prepbrief_jd_input_type', 'prepbrief_company',
      'prepbrief_job_title', 'prepbrief_company_location', 'prepbrief_company_url',
    ].forEach(k => localStorage.removeItem(k))
    setFormKey(n => n + 1)
  }

  function saveApplication(currentMode, formData, result) {
    const jdText = (formData.jobDescription || '').trim()
    const firstLine = jdText.split('\n').map(l => l.trim()).find(Boolean) || ''
    const company = formData.companyName?.trim() || 'Company not given'
    const role = formData.roleTitle?.trim() || firstLine.slice(0, 80) || (formData.companyName?.trim() ? `Role at ${company}` : 'Untitled job')
    // One Tracker row per job post: key on the job text, not on the optional company/title fields
    const jobKey = jdText ? jobKeyOf(jdText) : null

    let resumeName = 'Your resume'
    if (formData.useDemo) {
      resumeName = 'Demo profile (Sarah Tan)'
    } else if (formData.resumeFile) {
      resumeName = 'Uploaded Resume'
    } else if (formData.resumeText?.trim()) {
      const firstLine = formData.resumeText.trim().split('\n').map(l => l.trim()).find(l => l.length > 0)
      if (firstLine) resumeName = firstLine
    }

    const fitScore = result.fit_score ?? null
    let existing = []
    try { existing = JSON.parse(localStorage.getItem('prepbrief_applications') || '[]') } catch { existing = [] }
    const key = (c, r) => `${c.toLowerCase().trim()}::${r.toLowerCase().trim()}`
    const idx = existing.findIndex(e => (jobKey && e.jobKey === jobKey) || (!jobKey && key(e.company, e.role) === key(company, role)))
    // A later run that names the company or title fills it in for earlier runs of the same job
    if (jobKey) {
      existing = existing.map(e => e.jobKey !== jobKey ? e : {
        ...e,
        company: formData.companyName?.trim() ? company : e.company,
        role: formData.roleTitle?.trim() ? role : e.role,
      })
    }
    const prev = idx >= 0 ? existing[idx] : null
    const entry = {
      id: String(Date.now()),
      jobKey,
      company: formData.companyName?.trim() ? company : (prev?.company || company),
      role: formData.roleTitle?.trim() ? role : (prev?.role || role),
      resumeName,
      fitScore,
      previousFitScore: idx >= 0 ? existing[idx].fitScore : null,
      date: new Date().toISOString().split('T')[0],
      mode: currentMode,
      status: idx >= 0 ? existing[idx].status : 'Researching',
      notes: idx >= 0 ? existing[idx].notes : '',
      full_result: result,
    }
    existing.unshift(entry)
    localStorage.setItem('prepbrief_applications', JSON.stringify(existing))
  }

  const handleModeChange = (newMode) => {
    setMode(newMode)
    setError(null)
  }

  const [autoRunMode, setAutoRunMode] = useState(null)   // a "Next:" button asked this mode to run straight away

  const switchModeFromResults = (newMode, { run = false } = {}) => {
    handleModeChange(newMode)
    const hasResult = { fit: fitScoreResult, tailor: tailorResult, brief: briefResult }[newMode]
    if (run && !hasResult) setAutoRunMode(newMode)
    setTimeout(() => modeSelectorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50)
  }

  const startOver = () => {
    clearAllResults()
    if (mode === 'tracker') setMode('fit')
    setTimeout(() => modeSelectorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50)
  }

  const lastSubmitRef = useRef(null)
  const [dataCleared, setDataCleared] = useState(false)

  // Remove everything PrepBrief keeps in this browser and reset the page
  const clearMyData = () => {
    if (!window.confirm('Delete your saved resume text, job details and Tracker from this browser? This cannot be undone.')) return
    try {
      Object.keys(localStorage).filter((k) => k.startsWith('prepbrief_')).forEach((k) => localStorage.removeItem(k))
    } catch { /* storage unavailable: nothing to clear */ }
    setFitScoreResult(null); setTailorResult(null); setBriefResult(null)
    setSharedContext(null); setResumeText(''); setResumeFile(null); setUseDemo(false); setError(null)
    setMode('fit'); setFormKey((n) => n + 1); setDataCleared(true)
    setTimeout(() => setDataCleared(false), 4000)
  }

  const handleSubmit = async (formData) => {
    lastSubmitRef.current = formData
    setLoading(true)
    setError(null)
    setTimeout(() => loadingRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 50)

    if (stageTimerRef.current) {
      clearTimeout(stageTimerRef.current)
    }

    try {
      let response

      const buildForm = (fields) => {
        const fd = new FormData()
        Object.entries(fields).forEach(([k, v]) => { if (v != null) fd.append(k, v) })
        // Exactly one resume source: the demo (explicit opt-in), a file, or pasted text
        if (formData.useDemo) fd.append('use_demo', 'true')
        else if (formData.resumeFile) fd.append('resume_file', formData.resumeFile)
        else fd.append('resume_text', formData.resumeText)
        if (formData.jdImage) fd.append('jd_image', formData.jdImage)
        if (formData.jdFile) fd.append('jd_file', formData.jdFile)
        return fd
      }

      if (mode === 'fit') {
        setLoadingStage('fit')
        response = await axios.post(`${API_BASE}/api/v1/fit-score`, buildForm({
          job_description: formData.jobDescription,
        }))
      } else if (mode === 'tailor') {
        setLoadingStage('tailor')
        response = await axios.post(`${API_BASE}/api/v1/tailor-resume`, buildForm({
          job_description: formData.jobDescription,
          shared_context: sharedContext ? JSON.stringify(sharedContext) : null,
        }))
      } else if (mode === 'brief') {
        setLoadingStage('researching')
        // Research usually takes 20-30s (measured); then the brief is written
        stageTimerRef.current = setTimeout(() => {
          setLoadingStage('generating')
        }, 25000)
        response = await axios.post(`${API_BASE}/api/v1/generate-brief`, buildForm({
          job_description: formData.jobDescription,
          company_name: formData.companyName,
          company_location: formData.companyLocation,
          company_url: formData.companyUrl,
          shared_context: sharedContext ? JSON.stringify(sharedContext) : null,
        }))
        clearTimeout(stageTimerRef.current)
      }

      const timestamp = new Date()
      const isDemo = !!formData.useDemo
      if (mode === 'fit') {
        setFitScoreResult({ data: response.data, timestamp, isDemo })
        setSharedContext({
          key_strengths: response.data.top_reasons || [],
          key_gaps: (response.data.gaps || []).map(g => g.gap),
          years_experience: null,
          seniority_level: response.data.verdict || '',
          industry_background: '',
        })
      } else if (mode === 'tailor') {
        setTailorResult({ data: response.data, timestamp, isDemo })
      } else if (mode === 'brief') {
        const jdLines = (formData.jobDescription || '').split('\n').map(l => l.trim()).filter(Boolean)
        setBriefResult({
          data: response.data,
          timestamp,
          isDemo,
          companyName: formData.companyName || '',
          role: jdLines[0] || '',
        })
      }

      saveApplication(mode, formData, response.data)

      setTimeout(() => {
        resultsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
        // keyboard and screen-reader users land on the new result
        resultsRef.current?.focus({ preventScroll: true })
      }, 100)
    } catch (err) {
      const e = describeError(err)
      if (e.code === 'RESUME_UNREADABLE') {
        // Remove the bad file and put the cursor in the paste box, so the instruction can be followed
        rejectResumeFile(e.message)
      }
      setError(e)
    } finally {
      setLoading(false)
      setLoadingStage('')
      if (stageTimerRef.current) clearTimeout(stageTimerRef.current)
    }
  }

  const showOutput = currentResult && !loading

  // Hero shortcut: fill the sample job + demo resume and take the user straight to the button
  const trySample = () => {
    if (mode === 'tracker' || (currentResult && !loading)) setMode('fit')
    setError(null)
    setSampleRequest((n) => n + 1)
  }

  return (
    <div className="min-h-screen app-bg text-slate-100">
      <div className="noise-overlay" aria-hidden="true" />

      <div className="relative z-10">
        <header className="sticky top-0 z-20 border-b border-slate-800/50 bg-navy-900/80 backdrop-blur-md">
          <div className="w-full px-4 sm:px-8 md:px-16 lg:px-24 py-4 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="w-7 h-7 rounded-lg bg-slate-100 flex items-center justify-center shrink-0">
                <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
                  <path d="M7 1L9 5.5H13.5L9.5 8.5L11 13L7 10L3 13L4.5 8.5L0.5 5.5H5L7 1Z" fill="#080d1a"/>
                </svg>
              </div>
              <span className="font-heading font-bold text-base tracking-tight text-slate-100">
                PrepBrief
              </span>
            </div>
            <p className="text-xs text-slate-600 hidden sm:block text-right leading-snug max-w-xs">
              Your resume and the job post are sent to Anthropic (the company behind the Claude AI) to be analysed, and are never stored on our servers.
            </p>
          </div>
        </header>

        <main className="w-full px-4 sm:px-8 md:px-16 lg:px-24 pt-6 sm:pt-10 pb-20">
          {!showOutput && <div className="mb-6 sm:mb-8 relative">
            <div className="hero-dots absolute inset-0 pointer-events-none" aria-hidden="true" />
            <div
              className="absolute inset-0 pointer-events-none"
              style={{ background: 'radial-gradient(ellipse 70% 70% at 50% 40%, rgba(99,102,241,0.05), transparent)', zIndex: 0 }}
              aria-hidden="true"
            />
            <h1
              className="relative font-heading font-bold text-white leading-tight mb-3"
              style={{ fontSize: 'clamp(2.2rem, 5vw, 3.2rem)', zIndex: 1 }}
            >
              Know before you apply.
            </h1>
            <p className="relative text-slate-300 text-base sm:text-lg max-w-2xl leading-relaxed mb-6" style={{ zIndex: 1 }}>
              Paste a job post and your resume. PrepBrief tells you how well you match,
              how to word your resume for that job, and how to prepare for the interview. Free, no sign-up.
            </p>
            <p className="relative text-sm text-slate-400 max-w-2xl leading-relaxed mb-6 -mt-3" style={{ zIndex: 1 }}>
              Unlike pasting into a chatbot, what it says about your experience is checked against your resume, and
              toned down or removed if it goes further. It isn&apos;t perfect yet:{' '}
              <a href="#accuracy" className="inline-flex items-center min-h-[44px] -my-3 underline underline-offset-2 hover:text-slate-200">how often it slips</a>.
            </p>

            <div className="relative flex flex-col sm:flex-row sm:items-center gap-3 mb-6" style={{ zIndex: 1 }}>
              <button
                type="button"
                onClick={trySample}
                className="min-h-[48px] w-full sm:w-auto px-6 rounded-xl bg-amber-500 hover:bg-amber-400 active:bg-amber-600 text-[#080d1a] font-heading font-semibold text-sm transition-colors shadow-lg shadow-amber-500/15 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-300"
              >
                Try it with a sample job
              </button>
              <p className="text-sm text-slate-400">Uses a made-up job and a demo resume.</p>
            </div>

            <ol className="relative flex flex-col sm:flex-row gap-x-8 gap-y-1.5 max-w-4xl text-sm text-slate-400" style={{ zIndex: 1 }} aria-label="How it works">
              {[
                ['Add the job', 'paste the job post.'],
                ['Add your resume', 'upload, paste, or use the demo.'],
                ['Pick a tool', 'fit score, resume wording or interview prep.'],
              ].map(([title, body], i) => (
                <li key={title} className="flex gap-2 items-baseline">
                  <span className="text-slate-500 font-heading font-semibold tabular-nums" aria-hidden="true">{i + 1}.</span>
                  <span><span className="text-slate-200 font-medium">{title}:</span> {body}</span>
                </li>
              ))}
            </ol>
          </div>}

          <div ref={modeSelectorRef} className="scroll-mt-20">
            <ModeSelector activeMode={mode} onModeChange={handleModeChange} compact={!!showOutput && mode !== 'tracker'} />
          </div>

          {mode === 'tracker' ? (
            <div className="mt-8">
              <Tracker />
            </div>
          ) : showOutput ? (
            <div ref={resultsRef} id="results" tabIndex={-1} aria-label="Your result" className="mt-8 scroll-mt-20 focus:outline-none">
              {/* Output header bar */}
              <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
                <div className="flex items-center gap-2 text-xs text-slate-400">
                  <svg className="w-3.5 h-3.5 text-slate-500 shrink-0" fill="none" viewBox="0 0 14 14">
                    <circle cx="7" cy="7" r="5.5" stroke="currentColor" strokeWidth="1.2"/>
                    <path d="M7 4v3.5l2 1.5" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round"/>
                  </svg>
                  Last analysed: {relativeTime(currentResult.timestamp)}
                </div>
                <button
                  onClick={startOver}
                  title="Clears the job details and every result. Your resume is kept."
                  className="min-h-[44px] flex items-center gap-2 px-4 py-2 rounded-xl bg-slate-800/60 border border-white/10 hover:border-white/20 hover:bg-slate-700/50 text-slate-300 hover:text-white text-xs font-medium transition-colors"
                >
                  <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 14 14">
                    <path d="M7 1v3M7 10v3M1 7h3M10 7h3M3.2 3.2l2.1 2.1M8.7 8.7l2.1 2.1M3.2 10.8l2.1-2.1M8.7 5.3l2.1-2.1" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round"/>
                  </svg>
                  Start over with a new job
                </button>
              </div>

              <ResultNav mode={mode} dataKey={currentResult.timestamp?.getTime?.()} />

              <p className="mb-6 text-sm text-slate-300 flex gap-2 items-start">
                <svg className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" fill="none" viewBox="0 0 16 16" aria-hidden="true">
                  <path d="M8 1.5l6.5 12H1.5L8 1.5zM8 6v3.5M8 11.5v.5" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round"/>
                </svg>
                <span>
                  <span className="font-semibold text-slate-100">Check before you use it:</span> AI can be wrong. Only use what is true for you.
                  {currentResult.isDemo && ' These results are about the demo profile (Sarah Tan), not you.'}
                </span>
              </p>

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

              {currentResult.isDemo && (
                <div className="mt-8">
                  <DemoBanner variant="results" onFile={handleResultsUpload} onPreview={openDemoPreview} />
                </div>
              )}

              <NextSteps mode={mode} data={currentResult.data} onSwitchMode={switchModeFromResults} onStartOver={startOver} />
            </div>
          ) : (
            <>
              <div className="mt-8">
                <InputForm
                  key={formKey}
                  mode={mode}
                  onSubmit={handleSubmit}
                  loading={loading}
                  resumeText={resumeText}
                  setResumeText={setResumeText}
                  resumeFile={resumeFile}
                  onResumeFile={handleResumeFile}
                  onClearResumeFile={handleClearResumeFile}
                  useDemo={useDemo}
                  setUseDemo={setUseDemo}
                  onPreviewDemo={openDemoPreview}
                  sampleRequest={sampleRequest}
                  onSampleHandled={() => setSampleRequest(0)}
                  resumeFileError={resumeFileError}
                  resumeFocusRequest={resumeFocusRequest}
                  autoRun={autoRunMode === mode}
                  onAutoRunHandled={() => setAutoRunMode(null)}
                />
              </div>

              {loading && (
                <div ref={loadingRef} className="mt-8">
                  <LoadingState mode={mode} stage={loadingStage} />
                </div>
              )}

              {error && !loading && (
                <div ref={errorRef} role="alert" className="mt-8 p-4 rounded-xl border border-red-500/25 bg-red-500/8 flex gap-3 animate-fade-in">
                  <svg className="w-4 h-4 text-red-400 shrink-0 mt-0.5" fill="none" viewBox="0 0 16 16">
                    <path d="M8 1.5a6.5 6.5 0 100 13 6.5 6.5 0 000-13zM8 5v3.5M8 10.5v.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/>
                  </svg>
                  <div className="flex-1 min-w-0">
                    <p className="text-red-400 text-sm leading-relaxed">{error.message}</p>
                    {error.retry && lastSubmitRef.current && (
                      <button
                        type="button"
                        onClick={() => handleSubmit(lastSubmitRef.current)}
                        className="mt-3 min-h-[44px] px-4 rounded-lg border border-red-400/40 hover:border-red-300 text-red-200 hover:text-white text-sm font-medium transition-colors"
                      >
                        Try again
                      </button>
                    )}
                  </div>
                </div>
              )}

            </>
          )}

          {/* ── Why existing tools fall short ── */}
          <div className="mt-8">
            <div className="section-divider" />
          </div>
          <div
            className="-mx-4 sm:-mx-8 md:-mx-16 lg:-mx-24 px-4 sm:px-8 md:px-16 lg:px-24 py-8 scroll-mt-0"
            style={{ background: 'rgba(255,255,255,0.02)' }}
          >
            <h2 className="m-0">
            <button
              onClick={() => setWhyToolsOpen(v => !v)}
              aria-expanded={whyToolsOpen}
              className="flex items-center gap-3 w-full min-h-[44px] text-left group"
            >
              <span className="font-heading font-semibold text-white text-base flex-1">How is this different from asking ChatGPT?</span>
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
            </h2>
            {whyToolsOpen && (
              <div className="mt-6 animate-fade-in">
                <p className="text-slate-400 text-sm mb-6 max-w-3xl">Good question. A well-written prompt in a general AI chat can get you a long way. Here is what PrepBrief adds.</p>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {[
                    ['It checks itself against your resume',
                      'AI tools tend to "improve" your experience: mentoring becomes managing, an internal meeting becomes a client meeting. Here every Tailor suggestion and every talking point in the brief must quote the line of your resume it comes from, and the server checks that line exists. A second AI check then compares what you are shown (including the reasons and tips in your Fit score) with your resume: anything that goes further is toned down to what your resume supports, or removed. You see how many were changed, and we publish how often something still slips through (see How we check accuracy).'],
                    ['A score you can compare',
                      'Fit Score follows fixed scoring rules. We test that re-running the same resume and job post gives the same score, and that a well-matched job scores clearly above a poor one.'],
                    ['One flow instead of three prompts',
                      'Fit, wording and interview prep share the same job and resume, the gaps found by Fit carry into the next steps, and every run is saved in your Tracker on this device.'],
                  ].map(([title, body]) => (
                    <div key={title} className="p-6 rounded-2xl bg-slate-900/50 border border-white/8">
                      <h3 className="font-heading font-semibold text-white text-sm mb-2">{title}</h3>
                      <p className="text-slate-400 text-sm leading-relaxed">{body}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="mt-10">
            <AccuracySection />
          </div>

          <section aria-labelledby="privacy-title" className="mt-14 max-w-3xl text-sm text-slate-400 leading-relaxed">
            <h2 id="privacy-title" className="font-heading font-semibold text-slate-200 text-sm mb-1.5">Your data</h2>
            <p>
              Your resume and the job post are sent to Anthropic (the company behind the Claude AI) to be analysed, and are
              never stored on our servers. This browser keeps your pasted resume, the last job you entered and your results
              (the Tracker) so you can come back to them. Nothing is shared with other devices.
            </p>
            <div className="mt-3 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={clearMyData}
                className="min-h-[44px] px-4 rounded-lg border border-white/15 hover:border-white/30 text-slate-200 text-sm font-medium transition-colors"
              >
                Clear my data from this browser
              </button>
              {dataCleared && <span role="status" className="text-sm text-emerald-300">Cleared.</span>}
            </div>
          </section>
        </main>

        <DemoResumeModal
          open={demoModalOpen}
          onClose={() => setDemoModalOpen(false)}
          demo={demoResume}
          error={demoError}
          onRetry={loadDemoResume}
          isActive={useDemo}
          onUse={() => { setUseDemo(true); setDemoModalOpen(false) }}
        />

        <footer className="border-t border-slate-800/50">
          <div className="w-full px-4 sm:px-8 md:px-16 lg:px-24 py-6 text-sm text-slate-400 text-center sm:text-left leading-relaxed">
            <p>
              Built by{' '}
              <a
                href="https://linkedin.com/in/siddarth-ramesh"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center min-h-[44px] text-slate-200 hover:text-white underline underline-offset-4 decoration-slate-600 transition-colors"
              >
                Siddarth Ramesh
              </a>
              {' '}to explore job-search AI that stays honest about your experience.
            </p>
            <p className="flex flex-wrap justify-center sm:justify-start gap-x-5">
              <a
                href="#accuracy"
                className="inline-flex items-center min-h-[44px] text-slate-300 hover:text-white underline underline-offset-4 decoration-slate-600 transition-colors"
              >
                How we check accuracy
              </a>
              <a
                href="https://github.com/sidd2395/prepbrief"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center min-h-[44px] text-slate-300 hover:text-white underline underline-offset-4 decoration-slate-600 transition-colors"
              >
                Read the product decisions on GitHub
              </a>
            </p>
          </div>
        </footer>
      </div>
    </div>
  )
}
