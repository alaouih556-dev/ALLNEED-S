import { useState } from 'react'
import { Link } from '@tanstack/react-router'
import { ArrowRight, CheckCircle2, Loader2, Pencil, Send } from 'lucide-react'
import { Alert, Badge, Button, Card, Progress } from '@/components/ui'
import { PACKS, type SectorKey } from '@/features/health360/packs'
import { errorText } from '@/features/journey/core'
import type { DiagnosticAnswers } from '@/features/journey/useJourney'
import { longDate } from '@/lib/format'

/** Fin du questionnaire : le client relit ses réponses, puis les envoie. L'envoi reste fermé tant qu'une question manque. */
export function DiagnosticSubmit({ sector, companyName, answers, submittedAt, reportOpen, onEdit, onSubmit }: {
  sector: SectorKey; companyName: string; answers: DiagnosticAnswers; submittedAt: string | null; reportOpen: boolean; onEdit: () => void; onSubmit: () => Promise<void>
}) {
  const [busy, setBusy] = useState(false), [error, setError] = useState('')
  const pack = PACKS[sector]

  if (submittedAt) {
    return (
      <Card className="border-emerald-200 p-5 sm:p-7">
        <p className="flex items-center gap-2 font-display text-xl font-bold text-emerald-900"><CheckCircle2 className="h-5 w-5 text-emerald-600" />Votre diagnostic est terminé</p>
        <p className="mt-2 max-w-2xl text-sm leading-relaxed text-ink-600">{`Vos réponses pour ${companyName || 'votre établissement'} ont été envoyées le ${longDate(submittedAt)}.`}</p>
        <p className="mt-2 max-w-2xl text-sm leading-relaxed text-ink-600">{reportOpen ? 'Votre rapport est disponible.' : 'Votre commercial les approfondit avec vous pendant le rendez-vous, puis valide votre rapport.'}</p>
        <div className="mt-5"><Link to={reportOpen ? '/app/diagnostics' : '/app'}><Button>{reportOpen ? 'Lire mon rapport' : 'Aller à mon espace'}<ArrowRight className="h-4 w-4" /></Button></Link></div>
      </Card>
    )
  }

  const questions = pack.questions.filter((q) => !q.pending)
  const done = questions.filter((q) => answers[q.id]?.completed).length, complete = done === questions.length
  async function submit() {
    setBusy(true); setError('')
    try { await onSubmit() } catch (cause) { setError(errorText(cause)) } finally { setBusy(false) }
  }
  return (
    <Card className="p-5 sm:p-7">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-bold text-ink-950">Relisez vos réponses, puis envoyez-les</h2>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-ink-600">Après l’envoi, vos réponses ne se modifient plus ici. Votre commercial les reprend avec vous pour préparer votre rapport.</p>
        </div>
        <Badge tone={complete ? 'success' : 'warning'}>{`${done} / ${questions.length} répondues`}</Badge>
      </div>
      <Progress className="mt-5" value={done} max={questions.length} label="Questionnaire" tone={complete ? 'emerald' : 'brand'} />
      {error ? <Alert tone="danger" className="mt-4" title="Envoi impossible">{error}</Alert> : null}
      <div className="mt-6 space-y-5">
        {pack.volets.map((volet) => ({ volet, rows: questions.filter((q) => Number(q.id[0]) === volet.id) })).filter((g) => g.rows.length).map(({ volet, rows }) => (
          <section key={volet.id} className="rounded-2xl border border-ink-100 p-5">
            <h3 className="text-sm font-bold text-brand-700">{volet.title}</h3>
            <ul className="mt-3 divide-y divide-ink-100">
              {rows.map((q) => {
                const a = answers[q.id]
                return (
                  <li key={q.id} className="py-3 first:pt-0 last:pb-0">
                    <div className="flex flex-wrap items-start justify-between gap-2"><p className="text-sm font-semibold text-ink-900">{q.title}</p>{a?.score ? <span className="text-xs tabular-nums text-ink-500">{`${a.score}/5`}</span> : null}</div>
                    <p className="mt-1 text-sm leading-relaxed text-ink-700">{!a?.completed ? 'Pas encore de réponse' : a.score ? q.levels[a.score - 1] : 'Je ne sais pas encore'}</p>
                    {a?.comment ? <p className="mt-1 text-xs text-ink-500">{`« ${a.comment} »`}</p> : null}
                  </li>
                )
              })}
            </ul>
          </section>
        ))}
      </div>
      <div className="mt-6 flex flex-wrap items-center justify-end gap-3 border-t border-ink-100 pt-5">
        <Button variant="outline" onClick={onEdit} disabled={busy}><Pencil className="h-4 w-4" />Modifier mes réponses</Button>
        <Button size="lg" onClick={() => void submit()} disabled={busy || !complete}>{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}{busy ? 'Envoi…' : 'Envoyer mon diagnostic'}</Button>
      </div>
    </Card>
  )
}
