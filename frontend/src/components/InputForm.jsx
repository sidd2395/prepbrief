import { useState, useRef } from 'react'
import { DEMO_JD, DEMO_COMPANY } from '../demoData'
import DemoBanner from './DemoBanner'

const inputClass =
  'w-full bg-navy-800/60 border rounded-xl px-4 py-3 text-slate-200 placeholder-slate-600 focus:outline-none focus:ring-1 transition-colors text-sm resize-none'
const labelClass = 'block text-xs font-medium text-slate-500 uppercase tracking-wider mb-2'
const errorClass = 'text-xs text-red-400 mt-1.5 flex items-center gap-1'

function fieldBorder(hasError) {
  return hasError
    ? 'border-red-500/60 focus:border-red-500/60 focus:ring-red-500/20'
    : 'border-slate-800/70 focus:border-slate-600/50 focus:ring-white/5'
}

const JD_INPUT_TYPES = [
  { id: 'text',  label: 'Paste Text' },
  { id: 'image', label: 'Upload Image' },
  { id: 'file',  label: 'Upload File' },
]

export default function InputForm({
  mode, onSubmit, loading,
  resumeText, setResumeText, resumeFile, onResumeFile, onClearResumeFile,
  useDemo, setUseDemo, onPreviewDemo,
}) {
  const [jdInputType, setJdInputType] = useState(
    () => localStorage.getItem('prepbrief_jd_input_type') || 'text'
  )
  const [jdImage, setJdImage] = useState(null)
  const [jdFile, setJdFile] = useState(null)
  const jdImageRef = useRef(null)
  const jdFileRef = useRef(null)

  const [form, setForm] = useState({
    jobDescription: localStorage.getItem('prepbrief_jd') || '',
    companyName: localStorage.getItem('prepbrief_company') || '',
    companyLocation: localStorage.getItem('prepbrief_company_location') || '',
    companyUrl: localStorage.getItem('prepbrief_company_url') || '',
    roleTitle: localStorage.getItem('prepbrief_job_title') || '',
  })
  const [errors, setErrors] = useState({})
  const [savedFileName] = useState(() => localStorage.getItem('prepbrief_resume_filename') || null)
  const fileInputRef = useRef(null)

  const fieldRefs = {
    jobDescription:  useRef(null),
    companyName:     useRef(null),
    companyLocation: useRef(null),
    companyUrl:      useRef(null),
    resume:          useRef(null),
  }

  const clearFieldError = (key) =>
    setErrors((prev) => { const next = { ...prev }; delete next[key]; return next })

  const LS_FIELD_KEYS = {
    companyName: 'prepbrief_company',
    companyLocation: 'prepbrief_company_location',
    companyUrl: 'prepbrief_company_url',
    roleTitle: 'prepbrief_job_title',
  }

  const set = (key) => (e) => {
    const value = e.target.value
    if (key === 'resumeText') {
      localStorage.setItem('prepbrief_resume', value)
      setResumeText(value)
    } else if (key === 'jobDescription') {
      localStorage.setItem('prepbrief_jd', value)
      setForm((prev) => ({ ...prev, [key]: value }))
    } else {
      if (LS_FIELD_KEYS[key]) localStorage.setItem(LS_FIELD_KEYS[key], value)
      setForm((prev) => ({ ...prev, [key]: value }))
    }
    if (errors[key]) clearFieldError(key)
  }

  const handleJdInputType = (type) => {
    setJdInputType(type)
    localStorage.setItem('prepbrief_jd_input_type', type)
    setJdImage(null)
    setJdFile(null)
    if (jdImageRef.current) jdImageRef.current.value = ''
    if (jdFileRef.current) jdFileRef.current.value = ''
    clearFieldError('jobDescription')
  }

  const handleJdImageFile = (file) => {
    setJdImage(file)
    clearFieldError('jobDescription')
  }
  const handleJdImageChange = (e) => { const f = e.target.files[0]; if (f) handleJdImageFile(f) }
  const handleJdImageClear = () => {
    setJdImage(null)
    if (jdImageRef.current) jdImageRef.current.value = ''
  }

  const handleJdFileFile = (file) => {
    setJdFile(file)
    clearFieldError('jobDescription')
  }
  const handleJdFileChange = (e) => { const f = e.target.files[0]; if (f) handleJdFileFile(f) }
  const handleJdFileClear = () => {
    setJdFile(null)
    if (jdFileRef.current) jdFileRef.current.value = ''
  }

  const handleFileChange = (e) => {
    const file = e.target.files[0]
    if (!file) return
    onResumeFile(file)
    clearFieldError('resume')
  }

  const handleFileClear = () => {
    onClearResumeFile()
    if (fileInputRef.current) fileInputRef.current.value = ''
  }

  const handleUseDemo = () => {
    setUseDemo(true)
    clearFieldError('resume')
  }

  const useSampleJob = () => {
    handleJdInputType('text')
    const next = { ...form, jobDescription: DEMO_JD, ...DEMO_COMPANY }
    setForm(next)
    localStorage.setItem('prepbrief_jd', DEMO_JD)
    Object.entries(LS_FIELD_KEYS).forEach(([k, lsKey]) => localStorage.setItem(lsKey, next[k]))
    setErrors((prev) => {
      const n = { ...prev }
      ;['jobDescription', 'companyName', 'companyLocation', 'companyUrl'].forEach((k) => delete n[k])
      return n
    })
  }

  const isSampleJob = jdInputType === 'text' && form.jobDescription === DEMO_JD
  const hasResume = useDemo || !!resumeFile || !!resumeText.trim()

  const validate = () => {
    const errs = {}

    if (jdInputType === 'text') {
      if (form.jobDescription.trim().length < 50) {
        errs.jobDescription = 'Please paste a job description (minimum 50 characters)'
      }
    } else if (jdInputType === 'image') {
      if (!jdImage) errs.jobDescription = 'Please upload an image of the job description'
    } else if (jdInputType === 'file') {
      if (!jdFile) errs.jobDescription = 'Please upload a file containing the job description'
    }

    if (mode === 'brief') {
      if (!form.companyName.trim()) {
        errs.companyName = 'Please enter the company name'
      }
      if (!form.companyLocation.trim()) {
        errs.companyLocation = 'Please enter the company location'
      }
      if (!form.companyUrl.trim() || !form.companyUrl.trim().match(/^https?:\/\//)) {
        errs.companyUrl = 'Please enter a valid company URL starting with http:// or https://'
      }
    }

    if (!hasResume) {
      errs.resume = 'Add your resume to continue: upload a PDF or Word file, or paste the text.'
    }

    setErrors(errs)

    const firstErrorKey = ['jobDescription', 'companyName', 'companyLocation', 'companyUrl', 'resume']
      .find((k) => errs[k])
    if (firstErrorKey && fieldRefs[firstErrorKey]?.current) {
      fieldRefs[firstErrorKey].current.scrollIntoView({ behavior: 'smooth', block: 'center' })
      fieldRefs[firstErrorKey].current.focus({ preventScroll: true })
    }

    return Object.keys(errs).length === 0
  }

  const handleSubmit = (e) => {
    e.preventDefault()
    if (validate()) onSubmit({ ...form, resumeText, resumeFile, useDemo, jdImage, jdFile })
  }

  const submitLabel =
    mode === 'fit' ? 'Score My Fit' : mode === 'tailor' ? 'Tailor My Resume' : 'Generate Brief'

  const dropZoneClass = (hasError) =>
    `w-full flex flex-col items-center justify-center gap-3 px-4 py-10 rounded-xl border-2 border-dashed transition-colors cursor-pointer ${
      hasError
        ? 'border-red-500/60 bg-red-500/5'
        : 'border-slate-700/60 hover:border-white/15 hover:bg-slate-800/40'
    }`

  const fileChipClass = 'flex items-center gap-3 px-4 py-3 rounded-xl bg-slate-800/60 border border-white/8'

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      <div>
        <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-1 mb-2">
          <label className={`${labelClass} !mb-0`}>Job Description</label>
          {!isSampleJob && (
            <button
              type="button"
              onClick={useSampleJob}
              className="min-h-[44px] -my-3 text-sm text-slate-300 hover:text-white underline underline-offset-4 decoration-slate-600 hover:decoration-slate-300 transition-colors"
            >
              Use a sample job posting
            </button>
          )}
        </div>
        {isSampleJob && (
          <p className="text-sm text-indigo-200 bg-indigo-500/10 border border-indigo-400/25 rounded-lg px-3 py-2 mb-3">
            Sample job loaded: Senior UX/Product Designer at PaySprint (a made-up company). Replace it with a real posting any time.
          </p>
        )}

        {/* Input type toggle */}
        <div className="flex items-center gap-0.5 p-1 bg-navy-900/80 rounded-xl border border-slate-800/60 w-fit mb-3">
          {JD_INPUT_TYPES.map(({ id, label }) => (
            <button
              key={id}
              type="button"
              onClick={() => handleJdInputType(id)}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-medium transition-all duration-200 ${
                jdInputType === id
                  ? 'bg-slate-700/80 text-slate-200 shadow-sm'
                  : 'text-slate-500 hover:text-slate-300'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {/* Paste Text */}
        {jdInputType === 'text' && (
          <textarea
            ref={fieldRefs.jobDescription}
            value={form.jobDescription}
            onChange={set('jobDescription')}
            placeholder="Paste the full job description here. Include the role title, responsibilities, requirements, and any other details from the job posting. The more complete, the better."
            rows={9}
            className={`${inputClass} min-h-[180px] ${fieldBorder(!!errors.jobDescription)}`}
          />
        )}

        {/* Upload Image */}
        {jdInputType === 'image' && (
          <>
            <input
              ref={jdImageRef}
              type="file"
              accept=".jpg,.jpeg,.png,.webp"
              className="hidden"
              onChange={handleJdImageChange}
            />
            {jdImage ? (
              <div className={fileChipClass}>
                <svg className="w-4 h-4 text-slate-400 shrink-0" fill="none" viewBox="0 0 16 16">
                  <rect x="1.5" y="2.5" width="13" height="11" rx="1" stroke="currentColor" strokeWidth="1.3"/>
                  <path d="M1.5 10l3.5-3.5 3 3 2.5-2.5 4 4" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round"/>
                  <circle cx="5.5" cy="6" r="1" fill="currentColor"/>
                </svg>
                <span className="text-slate-200 text-xs flex-1 truncate">{jdImage.name}</span>
                <button
                  type="button"
                  onClick={handleJdImageClear}
                  className="text-slate-600 hover:text-slate-300 transition-colors"
                  aria-label="Remove image"
                >
                  &#x2715;
                </button>
              </div>
            ) : (
              <button
                ref={fieldRefs.jobDescription}
                type="button"
                onClick={() => jdImageRef.current?.click()}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => { e.preventDefault(); const f = e.dataTransfer.files[0]; if (f) handleJdImageFile(f) }}
                className={dropZoneClass(!!errors.jobDescription)}
              >
                <svg className="w-8 h-8 text-slate-600" fill="none" viewBox="0 0 32 32">
                  <rect x="3" y="5" width="26" height="22" rx="2" stroke="currentColor" strokeWidth="1.5"/>
                  <path d="M3 22l7-7 6 6 5-5 8 8" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
                  <circle cx="11" cy="12" r="2" stroke="currentColor" strokeWidth="1.5"/>
                </svg>
                <div className="text-center">
                  <p className="text-slate-400 text-sm">Upload a screenshot of the job posting</p>
                  <p className="text-slate-600 text-xs mt-1">Drag and drop or click to browse · JPG, PNG, WEBP</p>
                </div>
              </button>
            )}
          </>
        )}

        {/* Upload File */}
        {jdInputType === 'file' && (
          <>
            <input
              ref={jdFileRef}
              type="file"
              accept=".pdf,.docx"
              className="hidden"
              onChange={handleJdFileChange}
            />
            {jdFile ? (
              <div className={fileChipClass}>
                <svg className="w-4 h-4 text-slate-400 shrink-0" fill="none" viewBox="0 0 16 16">
                  <path d="M3 2h7l3 3v9H3V2z" stroke="currentColor" strokeWidth="1.3" strokeLinejoin="round"/>
                  <path d="M10 2v3h3" stroke="currentColor" strokeWidth="1.3" strokeLinejoin="round"/>
                  <path d="M5.5 8h5M5.5 10.5h3" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round"/>
                </svg>
                <span className="text-slate-200 text-xs flex-1 truncate">{jdFile.name}</span>
                <button
                  type="button"
                  onClick={handleJdFileClear}
                  className="text-slate-600 hover:text-slate-300 transition-colors"
                  aria-label="Remove file"
                >
                  &#x2715;
                </button>
              </div>
            ) : (
              <button
                ref={fieldRefs.jobDescription}
                type="button"
                onClick={() => jdFileRef.current?.click()}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => { e.preventDefault(); const f = e.dataTransfer.files[0]; if (f) handleJdFileFile(f) }}
                className={dropZoneClass(!!errors.jobDescription)}
              >
                <svg className="w-8 h-8 text-slate-600" fill="none" viewBox="0 0 32 32">
                  <path d="M6 4h14l6 6v18H6V4z" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round"/>
                  <path d="M20 4v6h6" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round"/>
                  <path d="M11 16h10M11 20.5h7" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/>
                </svg>
                <div className="text-center">
                  <p className="text-slate-400 text-sm">Upload a PDF or Word document of the job posting</p>
                  <p className="text-slate-600 text-xs mt-1">Drag and drop or click to browse · PDF, DOCX</p>
                </div>
              </button>
            )}
          </>
        )}

        {errors.jobDescription ? (
          <p className={errorClass}><span>&#9888;</span> {errors.jobDescription}</p>
        ) : jdInputType === 'text' ? (
          <p className="text-xs text-slate-600 mt-1.5">Copy the entire job posting from LinkedIn, JobStreet, or the company website and paste it here.</p>
        ) : jdInputType === 'image' ? (
          <p className="text-xs text-slate-600 mt-1.5">Works with screenshots from LinkedIn, JobStreet, or any job board</p>
        ) : (
          <p className="text-xs text-slate-600 mt-1.5">Upload a PDF or Word document saved from a job board or company website.</p>
        )}
      </div>

      {mode === 'brief' && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className={labelClass}>Company Name</label>
            <input
              ref={fieldRefs.companyName}
              type="text"
              value={form.companyName}
              onChange={set('companyName')}
              placeholder="e.g. Google, Grab, Shopee"
              className={`${inputClass} ${fieldBorder(!!errors.companyName)}`}
            />
            {errors.companyName ? (
              <p className={errorClass}><span>&#9888;</span> {errors.companyName}</p>
            ) : (
              <p className="text-xs text-slate-600 mt-1.5">Enter the company name exactly as it appears on their website.</p>
            )}
          </div>
          <div>
            <label className={labelClass}>Location</label>
            <input
              ref={fieldRefs.companyLocation}
              type="text"
              value={form.companyLocation}
              onChange={set('companyLocation')}
              placeholder="e.g. Singapore, Remote, London"
              className={`${inputClass} ${fieldBorder(!!errors.companyLocation)}`}
            />
            {errors.companyLocation ? (
              <p className={errorClass}><span>&#9888;</span> {errors.companyLocation}</p>
            ) : (
              <p className="text-xs text-slate-600 mt-1.5">This helps us find the right company if there are multiple offices worldwide.</p>
            )}
          </div>
          <div>
            <label className={labelClass}>Company URL</label>
            <input
              ref={fieldRefs.companyUrl}
              type="text"
              value={form.companyUrl}
              onChange={set('companyUrl')}
              placeholder="e.g. https://www.grab.com"
              className={`${inputClass} ${fieldBorder(!!errors.companyUrl)}`}
            />
            {errors.companyUrl ? (
              <p className={errorClass}><span>&#9888;</span> {errors.companyUrl}</p>
            ) : (
              <p className="text-xs text-slate-600 mt-1.5">Paste the company homepage or careers page URL. This helps us research them accurately.</p>
            )}
          </div>
        </div>
      )}

      {mode !== 'brief' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className={labelClass}>
              Company{' '}
              <span className="text-slate-600 normal-case tracking-normal font-normal">(optional)</span>
            </label>
            <input
              type="text"
              value={form.companyName}
              onChange={set('companyName')}
              placeholder="e.g. Google, Grab, Shopee"
              className={`${inputClass} border-slate-800/70 focus:border-slate-600/50 focus:ring-white/5`}
            />
            <p className="text-xs text-slate-600 mt-1.5">Enter the company name exactly as it appears on their website.</p>
          </div>
          <div>
            <label className={labelClass}>
              Job Title{' '}
              <span className="text-slate-600 normal-case tracking-normal font-normal">(optional)</span>
            </label>
            <input
              type="text"
              value={form.roleTitle}
              onChange={set('roleTitle')}
              placeholder="e.g. Senior Product Manager"
              className={`${inputClass} border-slate-800/70 focus:border-slate-600/50 focus:ring-white/5`}
            />
            <p className="text-xs text-slate-600 mt-1.5">Optional but helps us track this application in your Tracker.</p>
          </div>
        </div>
      )}

      {mode === 'brief' && (
        <div>
          <label className={labelClass}>
            Job Title{' '}
            <span className="text-slate-600 normal-case tracking-normal font-normal">(optional)</span>
          </label>
          <input
            type="text"
            value={form.roleTitle}
            onChange={set('roleTitle')}
            placeholder="e.g. Senior Product Manager"
            className={`${inputClass} border-slate-800/70 focus:border-slate-600/50 focus:ring-white/5`}
          />
          <p className="text-xs text-slate-600 mt-1.5">Optional but helps us track this application in your Tracker.</p>
        </div>
      )}

      <div ref={fieldRefs.resume} tabIndex={-1} className="focus:outline-none">
        <label className={labelClass}>
          Your Resume{' '}
          <span className="text-slate-400 normal-case tracking-normal font-normal">(required)</span>
        </label>

        {useDemo ? (
          <DemoBanner
            variant="form"
            onFile={(f) => { onResumeFile(f); clearFieldError('resume') }}
            onPreview={onPreviewDemo}
            onExit={() => setUseDemo(false)}
          />
        ) : (
          <>
            <input
              ref={fileInputRef}
              type="file"
              accept=".pdf,.docx"
              className="hidden"
              onChange={handleFileChange}
            />

            <div className="mb-2 flex items-center gap-3 flex-wrap">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="flex items-center gap-2 px-3 py-2 rounded-lg bg-navy-800/60 border border-slate-700/60 hover:border-slate-600/60 text-slate-400 hover:text-slate-300 text-xs transition-colors"
              >
                <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 16 16">
                  <path d="M8 1v9M4 6l4-5 4 5M2 12h12v2H2z" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round"/>
                </svg>
                Upload PDF or DOCX
              </button>

              {resumeFile ? (
                <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-slate-800/60 border border-white/8 text-slate-200 text-xs">
                  <svg className="w-3 h-3 shrink-0" fill="none" viewBox="0 0 12 12">
                    <path d="M2 1h5.5L10 3.5V11H2V1z" stroke="currentColor" strokeWidth="1.2" strokeLinejoin="round"/>
                  </svg>
                  <span className="max-w-[200px] truncate">{resumeFile.name}</span>
                  <button
                    type="button"
                    onClick={handleFileClear}
                    className="ml-1 text-slate-600 hover:text-slate-300 transition-colors"
                    aria-label="Remove file"
                  >
                    &#x2715;
                  </button>
                </div>
              ) : savedFileName && !resumeText.trim() ? (
                <span className="text-xs text-slate-400">Last time you used {savedFileName}. Files aren't saved, so please upload it again.</span>
              ) : null}
            </div>

            <textarea
              value={resumeFile ? '' : resumeText}
              onChange={resumeFile ? undefined : (e) => { set('resumeText')(e); clearFieldError('resume') }}
              readOnly={!!resumeFile}
              placeholder={resumeFile ? '' : 'Or paste your resume text here.'}
              rows={6}
              className={`${inputClass} min-h-[120px] ${fieldBorder(!!errors.resume)} ${resumeFile ? 'opacity-40 cursor-not-allowed select-none' : ''}`}
            />
            {errors.resume ? (
              <p className={errorClass}><span>&#9888;</span> {errors.resume}</p>
            ) : resumeFile ? (
              <p className="text-xs text-slate-500 mt-1.5">Using uploaded file. Remove it above to paste text instead.</p>
            ) : (
              <p className="text-xs text-slate-600 mt-1.5">Your resume is sent securely to the AI and is never stored on our servers.</p>
            )}

            {!resumeFile && !resumeText.trim() && (
              <div className="mt-3 flex flex-wrap items-center gap-x-2 text-sm text-slate-400">
                <span className="w-full sm:w-auto">No resume handy? See how it works with a sample profile:</span>
                <button
                  type="button"
                  onClick={handleUseDemo}
                  className="min-h-[44px] px-2 text-slate-100 font-medium underline underline-offset-4 decoration-slate-500 hover:decoration-slate-200 transition-colors"
                >
                  Try with demo resume
                </button>
                <button
                  type="button"
                  onClick={onPreviewDemo}
                  className="min-h-[44px] px-2 text-slate-300 underline underline-offset-4 decoration-slate-600 hover:decoration-slate-300 transition-colors"
                >
                  Preview demo resume
                </button>
              </div>
            )}
          </>
        )}
      </div>

      <div className="flex items-center gap-4">
        <button
          type="submit"
          disabled={loading}
          className="px-7 py-3 bg-amber-500 hover:bg-amber-400 active:bg-amber-600 disabled:bg-amber-500/30 disabled:cursor-not-allowed text-[#080d1a] font-heading font-semibold text-sm rounded-xl transition-all duration-150 shadow-lg shadow-amber-500/15 hover:shadow-amber-500/25 focus:outline-none focus:ring-2 focus:ring-amber-500/50"
        >
          {loading ? 'Working...' : submitLabel}
        </button>
        {mode === 'brief' && !loading && (
          <p className="text-xs text-slate-600 hidden sm:block">
            This makes two AI calls: company research, then brief generation.
          </p>
        )}
      </div>
    </form>
  )
}
