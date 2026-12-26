import { useCallback, useEffect, useRef, useState } from 'react'
import { Alert, Button } from '@/components/ui'
import { useAuth } from '@/features/auth/AuthContext'
import { Diagnostic360 } from '@/features/health360/Diagnostic360'
import type { SectorKey } from '@/features/health360/packs'
import { errorText, send } from '@/features/journey/core'
import { useJourney, type DiagnosticAnswers } from '@/features/journey/useJourney'
import { DiagnosticPending } from '@/features/parcours/DiagnosticPending'
import { DiagnosticSubmit } from '@/features/parcours/DiagnosticSubmit'
import './workspace.css'

/** Réponses commencées dans ce navigateur avant l'enregistrement sur le compte : reprises une fois, si elles sont bien à cette entreprise. */
function browserDraft(sector: string, orgName: string): DiagnosticAnswers {
  try {
    const saved = JSON.parse(window.localStorage.getItem(`allneeds.diagnostic360.v51.${sector}`) || 'null') as { meta?: { structure?: string }; answers?: DiagnosticAnswers } | null
    if (!saved?.answers || !orgName || saved.meta?.structure !== orgName) return {}
    return Object.fromEntries(Object.entries(saved.answers).filter(([, a]) => a?.completed || a?.score > 0).map(([id, a]) => [id, { score: a.score || 0, comment: a.comment || '', completed: true }]))
  } catch { return {} }
}
const clean = (answers: DiagnosticAnswers): DiagnosticAnswers => Object.fromEntries(Object.entries(answers).filter(([, a]) => a.completed || a.score > 0 || a.comment).map(([id, a]) => [id, { score: a.score, comment: a.comment, completed: a.completed }]))

/** Diagnostic 360° du client : enregistré sur son compte au fil des réponses, envoyé seulement complet. */
export function Diagnostic() {
  const auth = useAuth()
  const { journey, refresh } = useJourney()
  const org = auth.user?.organization
  const sector = org?.sector as SectorKey, orgName = org?.name ?? ''
  const [answers, setAnswers] = useState<DiagnosticAnswers>(() => {
    const server = journey?.diagnostic.answers ?? {}
    return Object.keys(server).length || !sector ? server : browserDraft(sector, orgName)
  })
  const count = Object.values(answers).filter((a) => a.completed).length, total = journey?.diagnostic.total ?? 0
  const [review, setReview] = useState(() => total > 0 && count >= total)
  const [state, setState] = useState<'saved' | 'saving' | 'error'>('saved'), [error, setError] = useState('')
  const latest = useRef(answers), timer = useRef(0), queue = useRef(Promise.resolve()), pending = useRef(false)

  // Les envois se suivent dans l'ordre : une réponse ancienne n'écrase jamais une plus récente.
  const flush = useCallback(() => {
    window.clearTimeout(timer.current)
    if (!pending.current) return queue.current
    pending.current = false
    queue.current = queue.current.then(async () => {
      try { await send('/me/diagnostic', 'PUT', { answers: clean(latest.current) }); if (!pending.current) { setState('saved'); setError('') } } catch (cause) { pending.current = true; setState('error'); setError(errorText(cause)) }
    })
    return queue.current
  }, [])
  const change = (next: DiagnosticAnswers) => {
    const moved = Object.keys(next).some((id) => next[id]?.completed !== answers[id]?.completed)
    latest.current = next; pending.current = true
    setAnswers(next); setState('saving')
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => void flush(), moved ? 0 : 700)
  }
  useEffect(() => {
    const leave = () => { if (document.visibilityState === 'hidden') void flush() }
    document.addEventListener('visibilitychange', leave)
    return () => { document.removeEventListener('visibilitychange', leave); void flush() }
  }, [flush])

  if (!journey?.diagnostic.available) return <DiagnosticPending />
  if (journey.access.diagnosticCompleted || review) {
    return <DiagnosticSubmit sector={sector} companyName={orgName} answers={answers} submittedAt={journey.diagnostic.submittedAt} reportOpen={journey.access.report}
      onEdit={() => setReview(false)}
      onSubmit={async () => { await flush(); await send('/me/diagnostic/submit', 'POST', { answers: clean(latest.current) }); await refresh(); await auth.refresh() }} />
  }
  return (
    <div className="space-y-6">
      {state === 'error' ? <Alert tone="danger" title="Vos dernières réponses ne sont pas enregistrées"><p>{error}</p><Button size="sm" className="mt-3" onClick={() => void flush()}>Réessayer</Button></Alert> : null}
      <Diagnostic360 sector={sector} organizationName={orgName} contactName={[auth.user?.name, auth.user?.jobTitle].filter(Boolean).join(', ')}
        server={{ answers, status: state === 'saving' ? 'Enregistrement…' : state === 'error' ? 'Non enregistré' : 'Enregistré sur votre compte', onChange: (next) => change(next as DiagnosticAnswers) }}
        onCompleted={() => { setReview(true); window.scrollTo({ top: 0, behavior: 'smooth' }) }} />
    </div>
  )
}
