import { useState, useEffect, useRef } from 'react'

const DEMO_COMPANY = {
  companyName: 'PaySprint',
  companyLocation: 'Singapore',
  companyUrl: 'https://paysprint.io',
}

const inputClass =
  'w-full bg-navy-800/60 border rounded-xl px-4 py-3 text-slate-200 placeholder-slate-600 focus:outline-none focus:ring-1 transition-colors text-sm resize-none'
const labelClass = 'block text-xs font-medium text-slate-500 uppercase tracking-wider mb-2'
const errorClass = 'text-xs text-red-400 mt-1.5 flex items-center gap-1'

function fieldBorder(hasError) {
  return hasError
    ? 'border-red-500/60 focus:border-red-500/60 focus:ring-red-500/20'
    : 'border-slate-800/70 focus:border-amber-500/50 focus:ring-amber-500/20'
}

export default function InputForm({ mode, onSubmit, loading, demoJD, resumeText, setResumeText, resumeFile, setResumeFile }) {
  const [form, setForm] = useState({
    jobDescription: demoJD,
    companyName: DEMO_COMPANY.companyName,
    companyLocation: DEMO_COMPANY.companyLocation,
    companyUrl: DEMO_COMPANY.companyUrl,
    roleTitle: '',
  })
  const [errors, setErrors] = useState({})
  const [savedFileName] = useState(() => localStorage.getItem('prepbrief_resume_filename') || null)
  const fileInputRef = useRef(null)

  const fieldRefs = {
    jobDescription:  useRef(null),
    companyName:     useRef(null),
    companyLocation: useRef(null),
    companyUrl:      useRef(null),
  }

  useEffect(() => {
    if (mode === 'brief') {
      setForm((prev) => ({
        ...prev,
        companyName: prev.companyName || DEMO_COMPANY.companyName,
        companyLocation: prev.companyLocation || DEMO_COMPANY.companyLocation,
        companyUrl: prev.companyUrl || DEMO_COMPANY.companyUrl,
      }))
    }
  }, [mode])

  const set = (key) => (e) => {
    const value = e.target.value
    if (key === 'resumeText') {
      localStorage.setItem('prepbrief_resume', value)
      setResumeText(value)
    } else {
      setForm((prev) => ({ ...prev, [key]: value }))
    }
    if (errors[key]) setErrors((prev) => { const next = { ...prev }; delete next[key]; return next })
  }

  const handleFileChange = (e) => {
    const file = e.target.files[0]
    if (!file) return
    setResumeFile(file)
    localStorage.setItem('prepbrief_resume_filename', file.name)
  }

  const handleFileClear = () => {
    setResumeFile(null)
    localStorage.removeItem('prepbrief_resume_filename')
    if (fileInputRef.current) fileInputRef.current.value = ''
  }

  const validate = () => {
    const errs = {}

    if (form.jobDescription.trim().length < 50) {
      errs.jobDescription = 'Please paste a job description (minimum 50 characters)'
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

    setErrors(errs)

    const firstErrorKey = ['jobDescription', 'companyName', 'companyLocation', 'companyUrl']
      .find((k) => errs[k])
    if (firstErrorKey && fieldRefs[firstErrorKey]?.current) {
      fieldRefs[firstErrorKey].current.scrollIntoView({ behavior: 'smooth', block: 'center' })
      fieldRefs[firstErrorKey].current.focus({ preventScroll: true })
    }

    return Object.keys(errs).length === 0
  }

  const handleSubmit = (e) => {
    e.preventDefault()
    if (validate()) onSubmit({ ...form, resumeText, resumeFile })
  }

  const submitLabel =
    mode === 'fit' ? 'Score My Fit' : mode === 'tailor' ? 'Tailor My Resume' : 'Generate Brief'

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      <div>
        <label className={labelClass}>Job Description</label>
        <textarea
          ref={fieldRefs.jobDescription}
          value={form.jobDescription}
          onChange={set('jobDescription')}
          placeholder="Paste the full job description here. Include the role title, responsibilities, requirements, and any other details from the job posting. The more complete, the better."
          rows={9}
          className={`${inputClass} min-h-[180px] ${fieldBorder(!!errors.jobDescription)}`}
        />
        {errors.jobDescription ? (
          <p className={errorClass}><span>&#9888;</span> {errors.jobDescription}</p>
        ) : (
          <p className="text-xs text-slate-600 mt-1.5">Copy the entire job posting from LinkedIn, JobStreet, or the company website and paste it here.</p>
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
              className={`${inputClass} border-slate-800/70 focus:border-amber-500/50 focus:ring-amber-500/20`}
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
              className={`${inputClass} border-slate-800/70 focus:border-amber-500/50 focus:ring-amber-500/20`}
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
            className={`${inputClass} border-slate-800/70 focus:border-amber-500/50 focus:ring-amber-500/20`}
          />
          <p className="text-xs text-slate-600 mt-1.5">Optional but helps us track this application in your Tracker.</p>
        </div>
      )}

      <div>
        <label className={labelClass}>
          Your Resume{' '}
          <span className="text-slate-600 normal-case tracking-normal font-normal">(optional)</span>
        </label>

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
            <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-amber-500/10 border border-amber-500/25 text-amber-300 text-xs">
              <svg className="w-3 h-3 shrink-0" fill="none" viewBox="0 0 12 12">
                <path d="M2 1h5.5L10 3.5V11H2V1z" stroke="currentColor" strokeWidth="1.2" strokeLinejoin="round"/>
              </svg>
              <span className="max-w-[200px] truncate">{resumeFile.name}</span>
              <button
                type="button"
                onClick={handleFileClear}
                className="ml-1 text-amber-400/60 hover:text-amber-300 transition-colors"
                aria-label="Remove file"
              >
                &#x2715;
              </button>
            </div>
          ) : savedFileName ? (
            <span className="text-xs text-slate-600">Last session: {savedFileName} — re-upload to use</span>
          ) : null}
        </div>

        <textarea
          value={resumeFile ? '' : resumeText}
          onChange={resumeFile ? undefined : set('resumeText')}
          readOnly={!!resumeFile}
          placeholder={
            resumeFile
              ? ''
              : 'Paste your resume text here, or upload a PDF or Word file using the button above. Leave blank to use our demo resume (Sarah Tan, Senior UX Designer).'
          }
          rows={6}
          className={`${inputClass} min-h-[120px] border-slate-800/70 focus:border-amber-500/50 focus:ring-amber-500/20 ${resumeFile ? 'opacity-40 cursor-not-allowed select-none' : ''}`}
        />
        {resumeFile ? (
          <p className="text-xs text-slate-500 mt-1.5">Using uploaded file — clear it above to paste text instead</p>
        ) : (
          <p className="text-xs text-slate-600 mt-1.5">Your resume is sent securely to the AI and is never stored by PrepBrief.</p>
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
