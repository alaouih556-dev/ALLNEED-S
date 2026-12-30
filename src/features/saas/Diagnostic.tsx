import { useEffect, useState } from 'react'
import { Alert, Button } from '@/components/ui'
import { LoadingRows } from '@/components/admin-kit'
import { useAuth } from '@/features/auth/AuthContext'
import { Questionnaire, SubmittedAnswers } from '@/features/diagnostic/Questionnaire'
import type { ClientDiagnostic } from '@/features/diagnostic/types'
import { useAutosave } from '@/features/diagnostic/useAutosave'
import { Diagnostic360 } from '@/features/health360/Diagnostic360'
import type { SectorKey } from '@/features/health360/packs'
import { send } from '@/features/journey/core'
import { useJourney, type DiagnosticAnswers } from '@/features/journey/useJourney'
import { DiagnosticPending } from '@/features/parcours/DiagnosticPending'
import { DiagnosticSubmit } from '@/features/parcours/DiagnosticSubmit'
import { addPhrases } from '@/i18n'
import { useApiResource } from '@/lib/useApiResource'
import './workspace.css'

/** Diagnostic 360° du client : le questionnaire de son secteur, repris là où il s'est arrêté. */
export function Diagnostic() {
  const auth = useAuth(), { journey, refresh } = useJourney()
  const { data, error, refresh: reload } = useApiResource<ClientDiagnostic>(journey?.diagnostic.available ? '/api/journey/me/diagnostic' : null)
  useEffect(() => { addPhrases(data?.i18n) }, [data])
  const company = auth.user?.organization?.name ?? ''
  if (!journey?.diagnostic.available) return <DiagnosticPending />
  if (error && !data) return <Alert tone="danger" title="Votre questionnaire n’a pas pu s’ouvrir"><p>{error}</p><Button size="sm" className="mt-3" onClick={() => void reload()}>Réessayer</Button></Alert>
  if (!data) return <LoadingRows count={5} />
  if (data.legacy) return data.submittedAt ? <SubmittedAnswers data={data} companyName={company} reportOpen={journey.access.report && data.reportReady} /> : <EarlierDiagnostic />
  if (data.submittedAt) return <SubmittedAnswers data={data} companyName={company} reportOpen={journey.access.report && data.reportReady} />
  return <Questionnaire data={data} companyName={company} renewed={journey.diagnostic.renewed} onSubmitted={async () => { await refresh(); await auth.refresh(); await reload(); window.scrollTo({ top: 0 }) }} />
}

const clean = (answers: DiagnosticAnswers): DiagnosticAnswers => Object.fromEntries(Object.entries(answers).filter(([, a]) => a.completed || a.score > 0 || a.comment).map(([id, a]) => [id, { score: a.score, comment: a.comment, completed: a.completed }]))

/** Questionnaire de 40 questions déjà commencé avant la nouvelle version : le client le termine tel quel. */
function EarlierDiagnostic() {
  const auth = useAuth(), { journey, refresh } = useJourney()
  const org = auth.user?.organization, sector = org?.sector as SectorKey, total = journey?.diagnostic.total ?? 0
  const { value: answers, latest, change, flush, state, error } = useAutosave<DiagnosticAnswers>(journey?.diagnostic.answers ?? {}, clean)
  const [review, setReview] = useState(() => total > 0 && Object.values(answers).filter((a) => a.completed).length >= total)
  if (review) {
    return <DiagnosticSubmit sector={sector} companyName={org?.name ?? ''} answers={answers} submittedAt={null} reportOpen={false} onEdit={() => setReview(false)}
      onSubmit={async () => { await flush(); await send('/me/diagnostic/submit', 'POST', { answers: clean(latest.current) }); await refresh(); await auth.refresh() }} />
  }
  return (
    <div className="space-y-6">
      {state === 'error' ? <Alert tone="danger" title="Vos dernières réponses ne sont pas enregistrées"><p>{error}</p><Button size="sm" className="mt-3" onClick={() => void flush()}>Réessayer</Button></Alert> : null}
      <Diagnostic360 sector={sector} organizationName={org?.name ?? ''} contactName={[auth.user?.name, auth.user?.jobTitle].filter(Boolean).join(', ')}
        server={{ answers, status: state === 'saving' ? 'Enregistrement…' : state === 'error' ? 'Non enregistré' : 'Enregistré sur votre compte', onChange: (next) => change(next as DiagnosticAnswers, Object.keys(next).some((id) => next[id]?.completed !== answers[id]?.completed)) }}
        onCompleted={() => { setReview(true); window.scrollTo({ top: 0, behavior: 'smooth' }) }} />
    </div>
  )
}
