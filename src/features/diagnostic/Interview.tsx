import { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowLeft, ArrowRight, Check, CircleHelp, FileText, MessageCircleQuestion, Paperclip, Save, Trash2 } from 'lucide-react'
import { Alert, Badge, Button, Card, Checkbox, Field, Input, Modal, Progress, Select, Textarea } from '@/components/ui'
import { useFileAction, useUnsavedWarning, type FileProps } from '@/features/journey/ClientFile'
import { dateTime, errorText, type ClientFile, type Question } from '@/features/journey/core'
import { fileSize } from '@/features/delivery/core'
import { cn } from '@/lib/utils'
import { DONT_KNOW, KIND_LABEL, type AssessedAnswer } from './types'

const EMPTY: AssessedAnswer = { answer: '', metrics: '', observation: '', focus: false, score: null, justification: '' }
const SUMMARY = [['problems', 'Problèmes identifiés'], ['objectives', 'Objectifs et besoins du client'], ['observations', 'Observations générales']] as const
const ACCEPT = '.pdf,.png,.jpg,.jpeg,.webp,.doc,.docx,.xls,.xlsx,.csv,.ppt,.pptx,.txt'

/** Entretien du commercial : pour chaque réponse du client, une question précise, des preuves et une note confirmée ou corrigée. */
export function Interview({ file, onChange, onDone }: FileProps & { onDone: () => void }) {
  const action = useFileAction({ file, onChange }), saved = file.advanced, questions = file.questions
  const [answers, setAnswers] = useState<Record<string, AssessedAnswer>>(() => Object.fromEntries(Object.entries(saved?.answers ?? {}).map(([k, v]) => [k, { ...EMPTY, ...v }])))
  const [summary, setSummary] = useState({ problems: saved?.problems ?? '', objectives: saved?.objectives ?? '', observations: saved?.observations ?? '' })
  const [dirty, setDirty] = useState(false), [showMissing, setShowMissing] = useState(false)
  const locked = !file.can.advanced || saved?.status === 'validated'
  const given = (q: Question) => answers[q.id] ?? EMPTY
  const answered = (q: Question) => Boolean(given(q).answer.trim())
  const unjustified = (q: Question) => given(q).score !== null && given(q).score !== q.score && !given(q).justification.trim()
  const done = (q: Question) => answered(q) && !unjustified(q)
  // Le dernier écran, après les 20 questions, est la conclusion de l'entretien.
  const [index, setIndex] = useState(() => { const i = questions.findIndex((q) => !saved?.answers[q.id]?.answer); return i < 0 ? (locked ? 0 : questions.length) : i })
  const top = useRef<HTMLDivElement>(null)
  const go = (i: number) => { setIndex(i); top.current?.scrollIntoView({ block: 'start', behavior: 'smooth' }) }
  const count = questions.filter(done).length, total = questions.length
  const domains = useMemo(() => [...new Map(questions.map((q) => [q.volet, q.voletTitle])).entries()], [questions])
  useUnsavedWarning(dirty)

  // Le brouillon part tout seul après une pause dans la saisie.
  const revision = useRef(0)
  const touch = () => { revision.current++; setDirty(true) }
  const body = () => ({ answers: Object.fromEntries(Object.entries(answers).map(([k, { answer, metrics, observation, focus, score, justification }]) => [k, { answer, metrics, observation, focus, score, justification }])), ...summary })
  const save = async () => {
    const at = revision.current, ok = await action.run('save', 'advanced', 'PUT', body())
    if (ok && revision.current === at) setDirty(false)
    return ok
  }
  const latest = useRef(save); latest.current = save
  useEffect(() => {
    if (!dirty || locked) return
    const timer = window.setTimeout(() => void latest.current(), 2500)
    return () => window.clearTimeout(timer)
  }, [answers, summary, dirty, locked])
  const set = (id: string, value: Partial<AssessedAnswer>) => { setAnswers((c) => ({ ...c, [id]: { ...(c[id] ?? EMPTY), ...value } })); touch() }
  const validate = async () => {
    const missing = questions.find((q) => !done(q))
    if (missing) { setShowMissing(true); go(questions.indexOf(missing)); action.setError(unjustified(missing) ? 'Justifiez la note modifiée avant de valider.' : `Il reste ${total - count} question(s) approfondie(s) sans réponse.`); return }
    if (await action.run('validate', 'advanced/validate', 'POST', body())) { setDirty(false); onDone() }
  }

  const q = questions[index]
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

      <div ref={top} className="grid scroll-mt-24 items-start gap-5 lg:grid-cols-[15rem_1fr]">
        <Field className="lg:hidden" label="Aller à la question"><Select value={index} onChange={(e) => go(Number(e.target.value))}>{questions.map((x, i) => <option key={x.id} value={i}>{`${i + 1}. ${x.title}${done(x) ? ' ✓' : ''}`}</option>)}<option value={total}>Conclusion de l’entretien</option></Select></Field>
        <nav aria-label="Questions de l’entretien" className="sticky top-24 hidden max-h-[calc(100vh-8rem)] overflow-y-auto pr-1 lg:block">
          {domains.map(([id, title]) => (
            <div key={id} className="mb-4"><p className="px-2.5 pb-1 text-xs font-bold leading-snug text-ink-900">{title}</p>
              <ul>{questions.map((x, i) => x.volet === id ? <li key={x.id}><NavRow label={x.title} on={i === index} done={done(x)} alert={showMissing && !done(x)} onClick={() => go(i)} /></li> : null)}</ul>
            </div>
          ))}
          <NavRow label="Conclusion de l’entretien" on={index === total} done={Boolean(summary.problems || summary.objectives || summary.observations)} onClick={() => go(total)} />
        </nav>

        <div className="min-w-0 space-y-4">
          {q ? <QuestionCard key={q.id} q={q} number={index + 1} total={total} value={given(q)} locked={locked} warn={showMissing} file={file} onChange={onChange} set={(v) => set(q.id, v)} beforeUpload={save} /> : (
            <Card className="space-y-4 p-5 sm:p-6">
              <div><h3 className="font-display text-lg font-bold text-ink-950">Conclusion de l’entretien</h3><p className="mt-1 text-sm text-ink-600">Ces textes alimentent la synthèse du rapport.</p></div>
              {SUMMARY.map(([key, label]) => <Field key={key} label={label}><Textarea rows={3} maxLength={4000} disabled={locked} value={summary[key]} onChange={(e) => { const v = e.target.value; setSummary((c) => ({ ...c, [key]: v })); touch() }} /></Field>)}
            </Card>
          )}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Button variant="outline" disabled={index === 0} onClick={() => go(index - 1)}><ArrowLeft size={16} />Précédent</Button>
            {index < total ? <Button onClick={() => go(index + 1)}>Suivant<ArrowRight size={16} /></Button>
              : !locked ? <div className="flex flex-wrap items-center gap-3"><p className="text-sm text-ink-600">{count === total ? 'Toutes les questions sont traitées.' : `${total - count} à traiter avant la validation.`}</p><Button disabled={Boolean(action.busy)} onClick={() => void validate()}>{action.busy === 'validate' ? 'Génération du rapport…' : 'Valider et générer le rapport'}</Button></div> : null}
          </div>
        </div>
      </div>
    </div>
  )
}

function NavRow({ label, on, done, alert, onClick }: { label: string; on: boolean; done: boolean; alert?: boolean; onClick: () => void }) {
  return <button type="button" aria-current={on || undefined} onClick={onClick} className={cn('flex w-full items-start gap-2 rounded-lg px-2.5 py-1.5 text-left text-sm leading-snug', on ? 'bg-brand-50 font-semibold text-brand-900' : 'text-ink-700 hover:bg-ink-50')}><span aria-hidden className={cn('mt-0.5 grid h-4 w-4 shrink-0 place-items-center rounded-full border', done ? 'border-emerald-500 bg-emerald-500 text-white' : alert ? 'border-red-500' : 'border-ink-300')}>{done ? <Check size={11} strokeWidth={3.5} /> : null}</span><span>{label}</span>{done ? <span className="sr-only">traitée</span> : null}</button>
}

function QuestionCard({ q, number, total, value, locked, warn, file, onChange, set, beforeUpload }: FileProps & { q: Question; number: number; total: number; value: AssessedAnswer; locked: boolean; warn: boolean; set: (v: Partial<AssessedAnswer>) => void; beforeUpload: () => Promise<boolean> }) {
  const kept = value.score ?? q.score, changed = value.score !== null && value.score !== q.score
  const by = file.advanced?.answers[q.id]
  const [asking, setAsking] = useState(false)
  const asked = (file.clarifications ?? []).filter((c) => c.question === q.id)
  return (
    <Card className="p-5 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-ink-500"><p className="tabular-nums">{`Question ${number} sur ${total}`}</p><Badge tone="neutral">{KIND_LABEL[q.kind!]}</Badge></div>
      <div className="mt-3 rounded-xl bg-ink-50 p-4 text-sm">
        <p className="text-ink-600">{q.question}</p>
        <p className="mt-2 text-xs font-semibold text-ink-500">Réponse du client</p>
        <p className="mt-0.5 font-semibold leading-relaxed text-ink-950">{q.answer ?? DONT_KNOW}</p>
        {q.score ? <p className="mt-0.5 text-ink-600"><span className="tabular-nums">{`${q.score}/5`}</span>{' '}<span>{q.level}</span></p> : <p className="mt-0.5 text-ink-600">Le client ne savait pas répondre : établissez d’abord la situation réelle avec lui.</p>}
        {q.comment ? <p className="mt-1.5 text-ink-600" data-no-translate>{`« ${q.comment} »`}</p> : null}
      </div>

      <div className="mt-5 border-l-[3px] border-[var(--an-accent,#075fd5)] pl-4">
        <p className="text-sm font-semibold text-brand-700">À demander au client</p>
        <h3 className="mt-1 text-lg font-semibold leading-snug text-ink-950">{q.followUp.question}</h3>
      </div>
      <div className="mt-5 space-y-4">
        <Field label="Réponse détaillée" required error={warn && !value.answer.trim() ? 'Notez la réponse du client.' : undefined}><Textarea rows={4} maxLength={4000} disabled={locked} value={value.answer} onChange={(e) => set({ answer: e.target.value })} /></Field>
        <div className="grid gap-4 xl:grid-cols-2">
          <Field label="Chiffres relevés" hint="Ils apparaissent dans la recommandation du rapport."><Input maxLength={1000} disabled={locked} placeholder="Volumes, montants, délais, pourcentages" value={value.metrics} onChange={(e) => set({ metrics: e.target.value })} /></Field>
          <Field label="Votre constat" hint="Il remplace la réponse détaillée dans le rapport."><Textarea rows={2} maxLength={2000} disabled={locked} value={value.observation} onChange={(e) => set({ observation: e.target.value })} /></Field>
        </div>
      </div>

      <fieldset className="mt-6 border-t border-ink-100 pt-5" disabled={locked}>
        <legend className="float-left mb-1 w-full font-semibold text-ink-950">Votre évaluation</legend>
        <p className="clear-both text-sm text-ink-600">Gardez la réponse du client ou choisissez celle qui correspond à ce que vous avez constaté.</p>
        <div className="mt-3 space-y-1.5">
          {q.options!.map((option, i) => {
            const n = i + 1, on = kept === n
            return (
              <label key={n} className={cn('flex items-start gap-3 rounded-lg border px-3 py-2 text-sm transition focus-within:ring-2 focus-within:ring-brand-500', on ? 'border-[var(--an-accent,#075fd5)] bg-brand-50' : 'border-transparent', locked ? '' : 'cursor-pointer hover:bg-ink-50')}>
                <input type="radio" name={`score-${q.id}`} className="mt-1 h-3.5 w-3.5 accent-[var(--an-accent,#075fd5)]" checked={on} onChange={() => set(n === q.score ? { score: null, justification: '' } : { score: n })} />
                <span className={cn('min-w-0 flex-1 leading-relaxed', on ? 'font-semibold text-ink-950' : 'text-ink-700')}>{option}</span>
                {q.score === n ? <span className="shrink-0 text-xs leading-6 text-ink-500">Client</span> : null}
                <span className="shrink-0 text-xs tabular-nums leading-6 text-ink-500">{`${n}/5`}</span>
              </label>
            )
          })}
        </div>
        {changed ? <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50/60 p-4"><Field label="Pourquoi cette note change" required error={warn && !value.justification.trim() ? 'La justification est obligatoire.' : undefined}><Textarea rows={2} maxLength={2000} disabled={locked} value={value.justification} onChange={(e) => set({ justification: e.target.value })} /></Field>
          {by?.scoredAt ? <p className="mt-2 text-xs text-ink-600"><span>Modifiée par</span>{' '}<span data-no-translate>{by.scoredByName}</span>{', '}<span>{dateTime(by.scoredAt)}</span></p> : null}</div> : null}
        <div className="mt-4"><Checkbox label="Le client en fait une priorité" description="La recommandation remonte dans le rapport." checked={value.focus} onChange={(e) => set({ focus: e.target.checked })} /></div>
      </fieldset>

      {file.viewer !== 'crm' ? <Proofs q={q} file={file} onChange={onChange} locked={locked} beforeUpload={beforeUpload} /> : null}
      {asked.length ? <ul className="mt-5 space-y-2 border-t border-ink-100 pt-4 text-sm">{asked.map((c) => <li key={c.id} className="text-ink-700"><span className="font-semibold text-ink-900">Précision demandée au client</span>{' '}<span className="text-ink-500">{dateTime(c.at)}</span><span className="mt-0.5 block" data-no-translate>{c.message}</span></li>)}</ul> : null}
      {file.can.clarify && !locked ? <Button className="mt-4" size="sm" variant="ghost" onClick={() => setAsking(true)}><MessageCircleQuestion size={15} />Demander une précision au client</Button> : null}
      {asking ? <Clarify q={q} file={file} onChange={onChange} onClose={() => setAsking(false)} /> : null}
    </Card>
  )
}

function Clarify({ q, file, onChange, onClose }: FileProps & { q: Question; onClose: () => void }) {
  const { busy, error, run } = useFileAction({ file, onChange }), [message, setMessage] = useState('')
  return (
    <Modal open onClose={onClose} title="Demander une précision au client" description={q.title}>
      <div className="space-y-4">
        {error ? <Alert tone="danger">{error}</Alert> : null}
        <Field label="Votre question" hint="Le client reçoit une notification et répond depuis ses messages."><Textarea rows={4} maxLength={1500} value={message} onChange={(e) => setMessage(e.target.value)} /></Field>
        <div className="flex justify-end gap-2"><Button variant="ghost" onClick={onClose}>Annuler</Button><Button disabled={!message.trim() || Boolean(busy)} onClick={() => void run('ask', 'clarification', 'POST', { question: q.id, message }).then((ok) => ok && onClose())}>{busy ? 'Envoi…' : 'Envoyer la demande'}</Button></div>
      </div>
    </Modal>
  )
}

function Proofs({ q, file, onChange, locked, beforeUpload }: FileProps & { q: Question; locked: boolean; beforeUpload: () => Promise<boolean> }) {
  const action = useFileAction({ file, onChange }), input = useRef<HTMLInputElement>(null), [sending, setSending] = useState('')
  const files = (file.advanced?.files ?? []).filter((f) => f.question === q.id), base = `/api/journey/clients/${encodeURIComponent(file.id)}/evidence`
  if (locked && !files.length) return null
  const upload = async (list: File[]) => {
    action.setError('')
    // Le dossier renvoyé après l'envoi ne doit pas précéder la saisie en cours : on enregistre d'abord.
    if (!(await beforeUpload())) return
    for (const f of list) {
      setSending(f.name)
      try {
        const r = await fetch(`${base}?question=${q.id}&name=${encodeURIComponent(f.name)}`, { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/octet-stream' }, body: f })
        const data = await r.json().catch(() => null) as (ClientFile & { error?: string }) | null
        if (!r.ok || !data) throw new Error(data?.error || 'Le document n’a pas pu être envoyé.')
        onChange(data)
      } catch (cause) { action.setError(errorText(cause)); break }
    }
    setSending('')
  }
  return (
    <div className="mt-6 border-t border-ink-100 pt-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="font-semibold text-ink-950">Justificatifs</h4>
        {!locked ? <><input ref={input} type="file" multiple hidden accept={ACCEPT} onChange={(e) => { const list = [...(e.target.files ?? [])]; e.target.value = ''; if (list.length) void upload(list) }} /><Button size="sm" variant="outline" disabled={Boolean(sending)} onClick={() => input.current?.click()}><Paperclip size={14} />{sending ? 'Envoi…' : 'Ajouter un document'}</Button></> : null}
      </div>
      {action.error ? <Alert tone="danger" className="mt-3">{action.error}</Alert> : null}
      {files.length ? (
        <ul className="mt-3 divide-y divide-ink-100">{files.map((f) => (
          <li key={f.id} className="flex items-center gap-3 py-2 text-sm"><FileText size={16} className="shrink-0 text-ink-500" /><a className="min-w-0 flex-1 truncate font-semibold text-brand-800 hover:underline" href={`${base}/${f.id}`} target="_blank" rel="noreferrer" data-no-translate>{f.name}</a><span className="shrink-0 text-xs text-ink-500">{fileSize(f.size)}</span>
            {!locked ? <Button size="sm" variant="ghost" title="Retirer" aria-label={`Retirer ${f.name}`} disabled={Boolean(action.busy)} onClick={() => { if (window.confirm(`Retirer « ${f.name} » du diagnostic ?`)) void action.run('remove', `evidence/${f.id}/remove`, 'POST') }}><Trash2 size={14} /></Button> : null}</li>
        ))}</ul>
      ) : <p className="mt-2 flex items-start gap-1.5 text-sm text-ink-600"><CircleHelp size={15} className="mt-0.5 shrink-0" /><span>Ajoutez un relevé, un tableau ou une photo si cela appuie votre note. Aucun document médical ou personnel.</span></p>}
    </div>
  )
}
