import { useState, useEffect } from 'react'

export default function LoadingState({ mode, stage }) {
  const [seconds, setSeconds] = useState(0)

  useEffect(() => {
    const id = setInterval(() => setSeconds(s => s + 1), 1000)
    return () => clearInterval(id)
  }, [])

  let message
  if (mode === 'fit') {
    message = 'Analysing your fit...'
  } else if (mode === 'tailor') {
    message = 'Scanning for keyword gaps...'
  } else if (seconds >= 90) {
    message = 'Still processing. Thank you for your patience, this will complete shortly.'
  } else if (seconds >= 60) {
    message = 'This is taking longer than usual. We may be experiencing high demand. Please hang tight.'
  } else if (seconds >= 30) {
    message = 'Still working, almost there...'
  } else if (stage === 'generating') {
    message = 'Generating your prep brief...'
  } else {
    message = 'Researching the company...'
  }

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

      <p key={message} className="text-slate-400 text-sm text-center animate-fade-in">
        {message}
      </p>
    </div>
  )
}
