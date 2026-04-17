import { useState, useEffect } from 'react'

const MESSAGES = {
  fit: [
    'Comparing your background against the role...',
    'Weighing skills, experience, and domain match...',
    'Calculating your fit score...',
  ],
  tailor: [
    'Scanning the job description for key terms...',
    'Identifying language gaps in your resume...',
    'Matching phrases to your existing experience...',
  ],
  researching: [
    'Researching the company...',
    'Scanning news, funding records, and culture signals...',
    'Building a company profile...',
  ],
  generating: [
    'Generating your brief...',
    'Crafting interview questions from the JD...',
    'Preparing talking points from your resume...',
  ],
}

export default function LoadingState({ mode, stage }) {
  const [msgIndex, setMsgIndex] = useState(0)

  const key = mode === 'brief' ? (stage === 'generating' ? 'generating' : 'researching') : mode
  const msgs = MESSAGES[key] || MESSAGES.fit

  useEffect(() => {
    setMsgIndex(0)
    const timer = setInterval(() => {
      setMsgIndex((i) => (i + 1) % msgs.length)
    }, 2400)
    return () => clearInterval(timer)
  }, [key, msgs.length])

  return (
    <div className="flex flex-col items-center gap-8 py-14 animate-fade-in">
      <div className="relative w-14 h-14 flex items-center justify-center">
        <span className="absolute inset-0 rounded-full border border-amber-500/20 animate-ping" style={{ animationDuration: '2s' }} />
        <span className="absolute inset-1.5 rounded-full border border-amber-500/30 animate-pulse" style={{ animationDuration: '2.5s' }} />
        <span className="w-3 h-3 rounded-full bg-amber-500/80" />
      </div>

      {mode === 'brief' && (
        <div className="flex items-center gap-2">
          <div className={`flex items-center gap-2 text-xs transition-colors ${
            stage === 'researching' || stage === 'generating' ? 'text-amber-400' : 'text-slate-700'
          }`}>
            <span className={`w-1.5 h-1.5 rounded-full transition-colors ${
              stage === 'researching' || stage === 'generating' ? 'bg-amber-500' : 'bg-slate-700'
            }`} />
            Researching
          </div>
          <div className={`flex items-center gap-1 transition-colors ${
            stage === 'generating' ? 'text-slate-500' : 'text-slate-700'
          }`}>
            <span className="w-4 h-px bg-current" />
            <span className="w-4 h-px bg-current" />
          </div>
          <div className={`flex items-center gap-2 text-xs transition-colors ${
            stage === 'generating' ? 'text-amber-400' : 'text-slate-700'
          }`}>
            <span className={`w-1.5 h-1.5 rounded-full transition-colors ${
              stage === 'generating' ? 'bg-amber-500' : 'bg-slate-700'
            }`} />
            Generating
          </div>
        </div>
      )}

      <p key={msgIndex} className="text-slate-400 text-sm text-center animate-fade-in">
        {msgs[msgIndex]}
      </p>
    </div>
  )
}
