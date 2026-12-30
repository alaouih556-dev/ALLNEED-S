import { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from '@tanstack/react-router'
import { ArrowLeft, ArrowRight, Check, CheckCircle2, ListChecks, Loader2, MessageSquarePlus, Pencil, Send } from 'lucide-react'
import { Alert, Button, Card, Field, Modal, Progress, Textarea } from '@/components/ui'
import { errorText, send } from '@/features/journey/core'
import { longDate } from '@/lib/format'
import { cn } from '@/lib/utils'
import { DONT_KNOW, type Choices, type ClientDiagnostic, type ClientQuestion, type ClientStep } from './types'
import { useAutosave } from './useAutosave'

const answered = (answers: Choices, q: ClientQuestion) => Boolean(answers[q.id]?.completed)

/** Diagnostic 360° du client : une question à la fois, quatre étapes, puis relecture et envoi. */
export function Questionnaire({ data, companyName, renewed, onSubmitted }: { data: ClientDiagnostic; companyName: string; renewed: boolean; onSubmitted: () => Promise<void> }) {
  const steps = data.questionnaire!.steps, questions = useMemo(() => steps.flatMap((s) => s.questions), [steps]), total = questions.length
  const { value: answers, latest, change, flush, state, error } = useAutosave<Choices>(data.answers, (v) => v)
  const [index, setIndex] = useState(() => { const i = questions.findIndex((q) => !answered(data.answers, q)); return i < 0 ? 0 : i })
  const [review, setReview] = useState(() => questions.every((q) => answered(data.answers, q)))
  const count = questions.filter((q) => answered(answers, q)).length
  const heading = useRef<HTMLHeadingElement>(null), moved = useRef(false)
  useEffect(() => {
    if (!moved.current) return
    window.scrollTo({ top: 0, behavior: 'smooth' })
    heading.current?.focus({ preventScroll: true })
  }, [index, review])
  const go = (to: number) => { moved.current = true; setReview(false); setIndex(to) }
  const openReview = () => { moved.current = true; setReview(true) }

  const failure = state === 'error' ? <Alert tone="danger" title="Vos dernières réponses ne sont pas enregistrées"><p>{error}</p><Button size="sm" className="mt-3" onClick={() => void flush()}>Réessayer</Button></Alert> : null
  if (review) return (
    <div className="mx-auto max-w-4xl space-y-5">
      {failure}
      <Review steps={steps} answers={answers} count={count} total={total} headingRef={heading} onEdit={(q) => go(questions.indexOf(q))}
        onSubmit={async () => { await flush(); await send('/me/diagnostic/submit', 'POST', { answers: latest.current }); await onSubmitted() }} />
    </div>
  )

  const q = questions[index], step = steps.find((s) => s.questions.includes(q))!, mine = answers[q.id]
  const set = (patch: Partial<Choices[string]>, now = false) => change({ ...latest.current, [q.id]: { ...{ choice: 0, comment: '', completed: false }, ...latest.current[q.id], ...patch } }, now)
  return (
    <div className="mx-auto max-w-4xl space-y-5">
      {renewed ? <Alert tone="info" title="Votre secteur a été mis à jour">Répondez aux questions de votre nouveau secteur. Vos réponses précédentes sont conservées.</Alert> : null}
      {failure}
      <Card className="p-4 sm:p-5">
        <ol className="grid grid-cols-4 gap-2" aria-label="Étapes du diagnostic">
          {steps.map((s) => {
            const done = s.questions.filter((x) => answered(answers, x)).length, full = done === s.questions.length, here = s === step
            return (
              <li key={s.id}>
                <button type="button" aria-current={here ? 'step' : undefined} aria-label={s.title} title={s.title} onClick={() => go(questions.indexOf(s.questions.find((x) => !answered(answers, x)) ?? s.questions[0]))}
                  className="group flex w-full flex-col gap-2 rounded-lg text-left">
                  <span className="flex gap-1" aria-hidden>{s.questions.map((x) => <span key={x.id} className={cn('h-1.5 flex-1 rounded-full transition-colors', x === q ? 'bg-[var(--an-accent,#075fd5)]' : answered(answers, x) ? 'bg-[color-mix(in_srgb,var(--an-accent,#075fd5)_45%,white)]' : 'bg-ink-200')} />)}</span>
                  <span className={cn('hidden items-start gap-1.5 text-xs leading-snug sm:flex', here ? 'font-bold text-ink-950' : 'text-ink-500 group-hover:text-ink-800')}>{full ? <Check size={13} className="mt-0.5 shrink-0 text-emerald-600" /> : null}<span>{s.title}</span></span>
                </button>
              </li>
            )
          })}
        </ol>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-t border-ink-100 pt-3 text-sm text-ink-600">
          <p>{`${count} réponses sur ${total}`}</p>
          <p role="status" className={state === 'error' ? 'font-semibold text-red-700' : ''}>{state === 'saving' ? 'Enregistrement…' : state === 'error' ? 'Non enregistré' : count ? 'Enregistré sur votre compte' : 'Vos réponses s’enregistrent automatiquement'}</p>
        </div>
      </Card>

      <Card className="p-5 sm:p-8">
        <div key={q.id} className="motion-safe:animate-fade-up">
          <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
            <p className="text-sm font-semibold text-brand-700"><span>{`Étape ${steps.indexOf(step) + 1} sur ${steps.length}`}</span><span>{' — '}</span><span>{step.title}</span></p>
            <p className="text-sm tabular-nums text-ink-500">{`Question ${index + 1} sur ${total}`}</p>
          </div>
          <h1 ref={heading} tabIndex={-1} id="question" className="mt-4 max-w-2xl font-display text-xl font-bold leading-snug text-ink-950 !shadow-none !outline-none !ring-0 !ring-offset-0 sm:text-2xl">{q.question}</h1>
          {q.help ? <p className="mt-2 max-w-2xl text-sm leading-relaxed text-ink-600">{q.help}</p> : null}
          <div role="radiogroup" aria-labelledby="question" className="mt-6 space-y-2.5">
            {q.options.map((option, i) => <Choice key={i} name={q.id} label={option} checked={Boolean(mine?.completed) && mine?.choice === i + 1} onChange={() => set({ choice: i + 1, completed: true }, true)} />)}
            <Choice name={q.id} label={DONT_KNOW} quiet checked={Boolean(mine?.completed) && mine?.choice === 0} onChange={() => set({ choice: 0, completed: true }, true)} />
          </div>
          <Comment key={`c-${q.id}`} value={mine?.comment ?? ''} onChange={(comment) => set({ comment })} />
        </div>
        <div className="mt-7 flex items-center justify-between gap-3 border-t border-ink-100 pt-5">
          <Button variant="outline" disabled={index === 0} onClick={() => go(index - 1)}><ArrowLeft className="h-4 w-4" />Précédent</Button>
          <div className="flex items-center gap-2">
            {count === total && index < total - 1 ? <Button variant="ghost" onClick={openReview}><ListChecks className="h-4 w-4" /><span className="hidden sm:inline">Relire mes réponses</span><span className="sm:hidden">Relire</span></Button> : null}
            <Button disabled={!mine?.completed} onClick={() => (index === total - 1 ? openReview() : go(index + 1))}>{index === total - 1 ? 'Relire mes réponses' : 'Suivant'}<ArrowRight className="h-4 w-4" /></Button>
          </div>
        </div>
      </Card>
    </div>
  )
}

function Choice({ name, label, checked, onChange, quiet }: { name: string; label: string; checked: boolean; onChange: () => void; quiet?: boolean }) {
  return (
    <label className={cn('flex cursor-pointer items-center gap-3.5 rounded-xl border px-4 transition focus-within:ring-2 focus-within:ring-brand-500 focus-within:ring-offset-2', quiet ? 'py-2.5' : 'min-h-14 py-3.5',
      checked ? 'border-[var(--an-accent,#075fd5)] bg-brand-50' : quiet ? 'border-dashed border-ink-200 hover:border-ink-300' : 'border-ink-200 bg-white hover:border-brand-300 hover:bg-brand-50/40')}>
      <input type="radio" name={name} className="sr-only" checked={checked} onChange={onChange} />
      <span aria-hidden className={cn('grid h-5 w-5 shrink-0 place-items-center rounded-full border-2 transition', checked ? 'border-[var(--an-accent,#075fd5)] bg-[var(--an-accent,#075fd5)] text-white' : 'border-ink-300')}>{checked ? <Check size={12} strokeWidth={3.5} /> : null}</span>
      <span className={cn('text-sm leading-relaxed', checked ? 'font-semibold text-ink-950' : quiet ? 'text-ink-600' : 'text-ink-800')}>{label}</span>
    </label>
  )
}

function Comment({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const [open, setOpen] = useState(Boolean(value))
  if (!open) return <button type="button" className="mt-4 inline-flex items-center gap-1.5 rounded text-sm font-semibold text-brand-700 hover:text-brand-900" onClick={() => setOpen(true)}><MessageSquarePlus size={15} />Ajouter une précision</button>
  return <Field className="mt-5" label="Votre précision (facultatif)" hint="N’indiquez aucune donnée personnelle ou médicale."><Textarea rows={3} maxLength={2000} value={value} onChange={(e) => onChange(e.target.value)} /></Field>
}

function Review({ steps, answers, count, total, headingRef, onEdit, onSubmit }: { steps: ClientStep[]; answers: Choices; count: number; total: number; headingRef: React.Ref<HTMLHeadingElement>; onEdit: (q: ClientQuestion) => void; onSubmit: () => Promise<void> }) {
  const [confirm, setConfirm] = useState(false), [busy, setBusy] = useState(false), [error, setError] = useState('')
  const complete = count === total, first = steps.flatMap((s) => s.questions).find((q) => !answered(answers, q))
  const submit = async () => { setBusy(true); setError(''); try { await onSubmit() } catch (cause) { setError(errorText(cause)); setConfirm(false) } finally { setBusy(false) } }
  const action = complete ? <Button size="lg" onClick={() => setConfirm(true)}><Send className="h-4 w-4" />Envoyer mon diagnostic</Button> : <Button size="lg" onClick={() => first && onEdit(first)}>Compléter mes réponses<ArrowRight className="h-4 w-4" /></Button>
  return (
    <>
      <Card className="p-5 sm:p-7">
        <h1 ref={headingRef} tabIndex={-1} className="font-display text-xl font-bold text-ink-950 !shadow-none !outline-none !ring-0 !ring-offset-0 sm:text-2xl">Relisez vos réponses, puis envoyez-les</h1>
        <p className="mt-2 max-w-2xl text-sm leading-relaxed text-ink-600">Après l’envoi, vos réponses ne se modifient plus. Votre commercial les approfondit avec vous pendant le rendez-vous, puis valide votre rapport.</p>
        <Progress className="mt-5" value={count} max={total} tone={complete ? 'emerald' : 'brand'} />
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3"><p className="text-sm text-ink-600">{`${count} réponses sur ${total}`}</p>{action}</div>
        {error ? <Alert tone="danger" className="mt-4" title="Envoi impossible">{error}</Alert> : null}
      </Card>
      <AnswerList steps={steps} answers={answers} onEdit={onEdit} />
      <Modal open={confirm} onClose={() => setConfirm(false)} title="Envoyer votre diagnostic ?" description="Vos réponses partent chez votre équipe ALLNEEDS et ne pourront plus être modifiées.">
        <div className="flex flex-wrap justify-end gap-2"><Button variant="ghost" disabled={busy} onClick={() => setConfirm(false)}>Relire encore</Button><Button disabled={busy} onClick={() => void submit()}>{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}{busy ? 'Envoi…' : 'Confirmer l’envoi'}</Button></div>
      </Modal>
    </>
  )
}

function AnswerList({ steps, answers, onEdit }: { steps: ClientStep[]; answers: Choices; onEdit?: (q: ClientQuestion) => void }) {
  return (
    <>{steps.map((s) => (
      <Card key={s.id} className="p-5 sm:p-7">
        <h2 className="font-display text-base font-bold text-ink-950">{s.title}</h2>
        <ul className="mt-3 divide-y divide-ink-100">
          {s.questions.map((q) => {
            const a = answers[q.id]
            return (
              <li key={q.id} className="flex items-start gap-3 py-3.5 last:pb-0">
                <span className="w-6 shrink-0 pt-px text-sm tabular-nums text-ink-400">{q.number}</span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm text-ink-600">{q.question}</p>
                  <p className={cn('mt-1 text-sm font-semibold leading-relaxed', a?.completed ? 'text-ink-950' : 'text-amber-800')}>{!a?.completed ? 'Pas encore de réponse' : a.choice ? q.options[a.choice - 1] : DONT_KNOW}</p>
                  {a?.comment ? <p className="mt-1 text-sm text-ink-600" data-no-translate>{`« ${a.comment} »`}</p> : null}
                </div>
                {onEdit ? <Button size="sm" variant="ghost" aria-label={`Modifier la réponse ${q.number}`} onClick={() => onEdit(q)}><Pencil className="h-4 w-4" /><span className="hidden sm:inline">Modifier</span></Button> : null}
              </li>
            )
          })}
        </ul>
      </Card>
    ))}</>
  )
}

/** Après l'envoi : la suite du parcours et les réponses envoyées, en lecture seule. */
export function SubmittedAnswers({ data, companyName, reportOpen }: { data: ClientDiagnostic; companyName: string; reportOpen: boolean }) {
  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <Card className="p-5 sm:p-7">
        <h1 className="flex items-center gap-2 font-display text-xl font-bold text-ink-950"><CheckCircle2 className="h-5 w-5 text-emerald-600" />Votre diagnostic est terminé</h1>
        <p className="mt-2 max-w-2xl text-sm leading-relaxed text-ink-600">{`Vos réponses pour ${companyName || 'votre établissement'} ont été envoyées le ${longDate(data.submittedAt!)}.`}</p>
        <p className="mt-1 max-w-2xl text-sm leading-relaxed text-ink-600">{reportOpen ? 'Votre rapport est disponible.' : 'Votre commercial les approfondit avec vous pendant le rendez-vous, puis valide votre rapport.'}</p>
        <div className="mt-5"><Link to={reportOpen ? '/app/diagnostics' : '/app'}><Button>{reportOpen ? 'Lire mon rapport' : 'Aller à mon espace'}<ArrowRight className="h-4 w-4" /></Button></Link></div>
      </Card>
      {data.questionnaire ? <AnswerList steps={data.questionnaire.steps} answers={data.answers} /> : null}
    </div>
  )
}
