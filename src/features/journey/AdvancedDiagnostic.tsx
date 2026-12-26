import { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowLeft, ArrowRight, CheckCircle2, Save } from 'lucide-react'
import { Alert, Button, Card, Field, Progress, Textarea } from '@/components/ui'
import { Panel } from '@/components/admin-kit'
import { useFileAction, useUnsavedWarning, type FileProps } from './ClientFile'
import { dateTime, type Question } from './core'

type Draft = Record<string, { answer: string; observation: string }>
const SUMMARY = [['problems', 'Problèmes identifiés'], ['objectives', 'Objectifs et besoins du client'], ['observations', 'Observations générales']] as const

/** Repère d'entretien : le niveau suivant de la grille, selon la réponse donnée par le client. */
function hint(q: Question) {
  if (q.followUp.kind === 'unknown') return 'Le client ne savait pas répondre : établissez d’abord la situation réelle avec lui.'
  if (q.followUp.kind === 'keep') return 'Point déjà solide : demandez ce qui le fait fonctionner et ce qui pourrait le fragiliser.'
  return q.followUp.target ? `Ce qui manque pour atteindre le niveau suivant : « ${q.followUp.target} »` : ''
}

/** Diagnostic approfondi mené par le commercial : question d'origine, réponse du client, question de suivi, réponse et observations. */
export function AdvancedDiagnostic({ file, onChange, onDone }: FileProps & { onDone: () => void }) {
  const action = useFileAction({ file, onChange })
  const saved = file.advanced
  const [answers, setAnswers] = useState<Draft>(() => structuredClone(saved?.answers ?? {}))
  const [summary, setSummary] = useState({ problems: saved?.problems ?? '', objectives: saved?.objectives ?? '', observations: saved?.observations ?? '' })
  const [dirty, setDirty] = useState(false)
  const volets = useMemo(() => [...new Map(file.questions.map((q) => [q.volet, q.voletTitle])).entries()], [file.questions])
  const done = (q: Question) => Boolean(answers[q.id]?.answer.trim())
  const [volet, setVolet] = useState(() => file.questions.find((q) => !saved?.answers[q.id]?.answer)?.volet ?? (saved?.status === 'validated' ? volets[0] : volets.at(-1))?.[0])
  const step = volets.findIndex(([id]) => id === volet), isLast = step === volets.length - 1
  const top = useRef<HTMLDivElement>(null)
  const go = (n: number) => { setVolet(volets[step + n][0]); top.current?.scrollIntoView({ block: 'start' }) }
  const [showMissing, setShowMissing] = useState(false)
  const count = file.questions.filter(done).length, total = file.questions.length
  const locked = !file.can.advanced || saved?.status === 'validated'
  useUnsavedWarning(dirty)

  // Le brouillon part tout seul après une pause dans la saisie.
  const revision = useRef(0)
  const save = async () => {
    const at = revision.current
    const ok = await action.run('save', 'advanced', 'PUT', { answers, ...summary })
    if (ok && revision.current === at) setDirty(false)
    return ok
  }
  const latest = useRef(save); latest.current = save
  useEffect(() => {
    if (!dirty || locked) return
    const timer = window.setTimeout(() => void latest.current(), 2500)
    return () => window.clearTimeout(timer)
  }, [answers, summary, dirty, locked])

  if (!total) return <Alert tone="info">{file.statuses.questionnaireAvailable ? 'Le diagnostic approfondi commence quand le client a terminé son diagnostic 360°.' : 'Le questionnaire de ce secteur est en préparation.'}</Alert>

  const set = (id: string, key: 'answer' | 'observation', value: string) => { revision.current++; setAnswers((c) => ({ ...c, [id]: { ...(c[id] ?? { answer: '', observation: '' }), [key]: value } })); setDirty(true) }
  const validate = async () => {
    const missing = file.questions.find((q) => !done(q))
    if (missing) { setShowMissing(true); setVolet(missing.volet); action.setError(`Il reste ${total - count} question(s) approfondie(s) sans réponse.`); return }
    if (await action.run('validate', 'advanced/validate', 'POST', { answers, ...summary })) { setDirty(false); onDone() }
  }
  return (
    <div className="space-y-5">
      <Card className="p-5">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <p className="font-semibold text-ink-950">{`${count} questions traitées sur ${total}`}</p>
          <span className="text-sm text-ink-500" role="status">{locked ? (saved?.validatedAt ? `Validé le ${dateTime(saved.validatedAt)}` : '') : action.busy === 'save' ? 'Enregistrement…' : dirty ? 'Modifications non enregistrées' : saved?.savedAt ? `Brouillon enregistré le ${dateTime(saved.savedAt)}` : ''}</span>
          {!locked ? <Button className="ml-auto" size="sm" variant="outline" disabled={!dirty || Boolean(action.busy)} onClick={() => void save()}><Save size={14} />Enregistrer le brouillon</Button> : null}
          {locked && file.can.report ? <Button className="ml-auto" size="sm" variant="outline" disabled={Boolean(action.busy)} onClick={() => { if (window.confirm('Rouvrir le diagnostic approfondi ? Le rapport en cours sera généré à nouveau, vos corrections du rapport seront perdues.')) void action.run('reopen', 'advanced/reopen', 'POST') }}>Rouvrir pour corriger</Button> : null}
        </div>
        <Progress className="mt-3" value={count} max={total} tone={count === total ? 'emerald' : 'brand'} />
      </Card>
      {action.error ? <Alert tone="danger">{action.error}</Alert> : null}

      <div ref={top} className="an-seg max-w-full scroll-mt-24 overflow-x-auto" role="tablist" aria-label="Axes">
        {volets.map(([id, title]) => {
          const rows = file.questions.filter((q) => q.volet === id)
          return <button key={id} type="button" role="tab" aria-selected={volet === id} className={`flex shrink-0 items-center gap-1.5 ${volet === id ? 'is-on' : ''}`} onClick={() => setVolet(id)}>{title}<span className="an-seg-count">{`${rows.filter(done).length}/${rows.length}`}</span></button>
        })}
      </div>

      <ul className="space-y-4">
        {file.questions.filter((q) => q.volet === volet).map((q) => (
          <li key={q.id}>
            <Card className={`p-5 ${showMissing && !done(q) ? 'border-red-300' : ''}`}>
              <div className="flex items-start gap-3">
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-semibold text-ink-500">Question du diagnostic 360°</p>
                  <h3 className="mt-1 font-semibold text-ink-950">{q.question}</h3>
                </div>
                {done(q) ? <CheckCircle2 size={18} className="shrink-0 text-emerald-600" aria-label="Traitée" /> : null}
              </div>
              <div className="mt-3 rounded-xl bg-ink-50 p-4 text-sm">
                <p className="text-xs font-semibold text-ink-500">Réponse du client</p>
                <p className="mt-1 leading-relaxed text-ink-900">{q.answer ? <><span>{q.answer}</span>{` (${q.score}/5)`}</> : 'Je ne sais pas encore'}</p>
                {q.comment ? <p className="mt-1 text-ink-600">{`« ${q.comment} »`}</p> : null}
              </div>
              <div className="mt-4">
                <p className="text-xs font-semibold text-brand-700">Question approfondie</p>
                <p className="mt-1 font-semibold text-ink-950">{q.followUp.question}</p>
                <p className="mt-1 text-sm text-ink-600">{hint(q)}</p>
              </div>
              <div className="mt-4 grid gap-4 lg:grid-cols-2">
                <Field label="Réponse du client" required><Textarea rows={3} maxLength={4000} disabled={locked} value={answers[q.id]?.answer ?? ''} onChange={(e) => set(q.id, 'answer', e.target.value)} /></Field>
                <Field label="Vos observations (facultatif)"><Textarea rows={3} maxLength={2000} disabled={locked} value={answers[q.id]?.observation ?? ''} onChange={(e) => set(q.id, 'observation', e.target.value)} /></Field>
              </div>
            </Card>
          </li>
        ))}
      </ul>

      {isLast ? <Panel title="Conclusion de l’entretien" description="Ces textes alimentent la synthèse du rapport.">
        <div className="space-y-4 p-5">
          {SUMMARY.map(([key, label]) => <Field key={key} label={label}><Textarea rows={3} maxLength={4000} disabled={locked} value={summary[key]} onChange={(e) => { revision.current++; setSummary((c) => ({ ...c, [key]: e.target.value })); setDirty(true) }} /></Field>)}
        </div>
      </Panel> : null}
      <div className="flex flex-wrap items-center gap-3">
        {step > 0 ? <Button variant="outline" onClick={() => go(-1)}><ArrowLeft size={16} />Précédent</Button> : null}
        <div className="ml-auto flex flex-wrap items-center justify-end gap-3">
          {!locked ? <p className="text-sm text-ink-600">{count === total ? 'Toutes les questions sont traitées.' : `${total - count} à traiter avant la validation.`}</p> : null}
          {!isLast ? <Button onClick={() => go(1)}>Suivant<ArrowRight size={16} /></Button>
            : !locked ? <Button disabled={Boolean(action.busy)} onClick={() => void validate()}>{action.busy === 'validate' ? 'Génération du rapport…' : 'Valider et générer le rapport'}</Button> : null}
        </div>
      </div>
    </div>
  )
}
