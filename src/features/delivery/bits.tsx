import { useRef, useState, type ReactNode } from 'react'
import { Link } from '@tanstack/react-router'
import { Archive, Check, FileImage, FileSpreadsheet, FileText, Film, Link2, Presentation, Shapes, Upload } from 'lucide-react'
import { Alert, Badge, Button, Field, Input, Modal, Progress, Textarea, type Tone } from '@/components/ui'
import { dateTime, dayShort, errorText } from '@/features/journey/core'
import { cn } from '@/lib/utils'
import { fileSize, lines, stateTone, uploadFile, useBase, type EventRow, type FileRef, type MissionRow } from './core'

export const StateBadge = ({ m }: { m: { state: string; stateLabel: string } }) => <Badge tone={stateTone(m.state)}>{m.stateLabel}</Badge>
export const KIND_ICON = { image: FileImage, video: Film, pdf: FileText, word: FileText, sheet: FileSpreadsheet, slides: Presentation, archive: Archive, design: Shapes, text: FileText, link: Link2 }
export const KIND_LABEL: Record<string, string> = { image: 'Image', video: 'Vidéo', pdf: 'PDF', word: 'Document Word', sheet: 'Tableur', slides: 'Présentation', archive: 'Archive', design: 'Fichier de design', text: 'Texte', link: 'Lien' }

/** Barre d'avancement avec sa valeur : jamais la couleur seule. */
export function Bar({ value, className }: { value: number; className?: string }) {
  return <span className={cn('flex items-center gap-2', className)}><Progress value={value} tone={value === 100 ? 'emerald' : 'brand'} className="flex-1" /><b className="w-10 text-right text-xs tabular-nums text-ink-700">{`${value} %`}</b></span>
}
const STEPS = ['Préparer', 'Travailler', 'Client', 'Terminé']
/** Les quatre étapes d'une mission, identiques pour tout le monde. 0 : mission annulée. */
export function Steps({ step, compact, className }: { step: number; compact?: boolean; className?: string }) {
  const tone = (n: number) => (n > step ? 'bg-ink-200' : step === 4 ? 'bg-emerald-600' : 'bg-brand-600')
  if (compact) return <span className={cn('block', className)}><span className="flex gap-1" aria-hidden>{STEPS.map((label, i) => <span key={label} className={cn('h-1.5 flex-1 rounded-full', tone(i + 1))} />)}</span>{step ? <span className="mt-1.5 block text-xs font-semibold text-ink-700">{STEPS[step - 1]}</span> : null}</span>
  return <ol className={cn('grid grid-cols-4 gap-1.5', className)}>{STEPS.map((label, i) => <li key={label} aria-current={i + 1 === step ? 'step' : undefined}><span aria-hidden className={cn('block h-2 rounded-full', tone(i + 1))} /><span className={cn('mt-1.5 flex items-center gap-1 text-xs sm:text-sm', i + 1 === step ? 'font-bold text-ink-950' : i + 1 < step ? 'text-ink-700' : 'text-ink-500')}>{i + 1 < step || step === 4 ? <Check size={13} aria-hidden /> : null}{label}</span></li>)}</ol>
}
export function Facts({ rows, className }: { rows: [string, ReactNode][]; className?: string }) {
  return <dl className={cn('grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2', className)}>{rows.filter(([, v]) => v !== null && v !== undefined && v !== '').map(([k, v]) => <div key={k} className="min-w-0"><dt className="text-xs text-ink-500">{k}</dt><dd className="mt-0.5 break-words font-medium text-ink-900">{v}</dd></div>)}</dl>
}
export function Prose({ title, children }: { title: string; children?: string | null }) {
  return children ? <div><h3 className="text-xs font-semibold text-ink-500">{title}</h3><p className="mt-1 max-w-prose whitespace-pre-line text-sm leading-relaxed text-ink-800" data-no-translate>{children}</p></div> : null
}
export function Bullets({ title, items }: { title: string; items: string[] }) {
  return items.length ? <div><h3 className="text-xs font-semibold text-ink-500">{title}</h3><ul className="mt-1 list-disc space-y-1 pl-5 text-sm text-ink-800">{items.map((x, i) => <li key={i}>{x}</li>)}</ul></div> : null
}
export function Chips({ items, tone = 'neutral' }: { items: string[]; tone?: Tone }) {
  return <span className="flex flex-wrap gap-1.5">{items.map((x) => <Badge key={x} tone={tone}>{x}</Badge>)}</span>
}

/** Une mission dans une liste : client, état, prochaine action et qui doit agir. */
export function MissionItem({ m }: { m: MissionRow }) {
  const base = useBase()
  return (
    <li>
      <Link to={`${base}/missions/${m.id}` as never} className="grid gap-x-5 gap-y-3 px-5 py-4 transition hover:bg-ink-50 lg:grid-cols-[minmax(0,2.2fr)_minmax(0,1.5fr)_minmax(0,1fr)] lg:items-center">
        <div className="min-w-0">
          <p className="text-xs font-semibold text-ink-500" data-no-translate>{[m.clientName, m.offerName].filter(Boolean).join(', ')}</p>
          <p className="mt-0.5 font-semibold text-ink-950">{m.title}</p>
          <p className="mt-1 text-xs text-ink-500">{[m.poleName || 'Pôle à choisir', m.experts.map((e) => e.name).join(', ')].filter(Boolean).join(' · ')}</p>
        </div>
        <div className="min-w-0">
          <span className="flex flex-wrap items-center gap-1.5"><StateBadge m={m} />{m.overdue ? <Badge tone="danger">En retard</Badge> : null}{m.priority === 'haute' ? <Badge tone="warning">Prioritaire</Badge> : null}</span>
          {m.next.action ? <p className="mt-1.5 text-xs text-ink-600"><b className="font-semibold text-ink-800">{m.next.action}</b>{m.next.responsible ? <span className="block" data-no-translate>{m.next.responsible}</span> : null}</p> : null}
          {m.blockReason ? <p className="mt-1 text-xs text-red-700">{m.blockReason}</p> : null}
        </div>
        <div><Steps compact step={m.step} /><p className="mt-1 text-xs text-ink-500">{m.dueDate ? dayShort(m.dueDate) : 'Sans échéance'}</p></div>
      </Link>
    </li>
  )
}
export function Timeline({ events, showMission }: { events: EventRow[]; showMission?: boolean }) {
  const base = useBase()
  return (
    <ol className="divide-y divide-ink-100">
      {events.map((e) => (
        <li key={e.id} className="grid gap-1 px-5 py-3 text-sm sm:grid-cols-[11rem_1fr] sm:gap-4">
          <time className="text-xs text-ink-500" dateTime={e.at}>{dateTime(e.at)}</time>
          <div className="min-w-0">
            <p className="font-medium text-ink-900">{e.label}{e.byName ? <span className="font-normal text-ink-500" data-no-translate>{` · ${e.byName}`}</span> : null}</p>
            {showMission && e.missionId ? <Link to={`${base}/missions/${e.missionId}` as never} className="text-xs font-semibold text-brand-700" data-no-translate>{[e.clientName, e.missionTitle].filter(Boolean).join(' · ')}</Link> : null}
            {e.note ? <p className="mt-0.5 whitespace-pre-line text-xs text-ink-600" data-no-translate>{e.note}</p> : null}
            {e.before || e.after ? <p className="mt-0.5 text-xs text-ink-500">{`${e.before || '–'} → ${e.after || '–'}`}</p> : null}
          </div>
        </li>
      ))}
    </ol>
  )
}

/** Champ « une valeur par ligne ». */
export function LinesField({ label, value, onChange, hint = 'Un élément par ligne.', rows = 3 }: { label: string; value: string[]; onChange: (v: string[]) => void; hint?: string; rows?: number }) {
  const [text, setText] = useState(value.join('\n'))
  return <Field label={label} hint={hint}><Textarea rows={rows} value={text} onChange={(e) => { setText(e.target.value); onChange(lines(e.target.value)) }} /></Field>
}
/** Choix multiple dans une liste courte. */
export function Picks({ label, options, value, onChange }: { label: string; options: { value: string; label: string }[]; value: string[]; onChange: (v: string[]) => void }) {
  return (
    <fieldset><legend className="mb-1.5 text-xs font-semibold text-ink-700">{label}</legend>
      <div className="flex flex-wrap gap-1.5">{options.map((o) => { const on = value.includes(o.value); return <button key={o.value} type="button" aria-pressed={on} onClick={() => onChange(on ? value.filter((v) => v !== o.value) : [...value, o.value])} className={cn('rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition', on ? 'border-brand-600 bg-brand-50 text-brand-800' : 'border-ink-200 bg-white text-ink-700 hover:border-ink-300')}>{o.label}</button> })}</div>
    </fieldset>
  )
}

/** Action qui demande une explication (motif, corrections, refus). */
export function ReasonModal({ title, label, description, submit, danger, optional, onClose, onSubmit, children }: { title: string; label: string; description?: string; submit: string; danger?: boolean; optional?: boolean; onClose: () => void; onSubmit: (text: string) => Promise<boolean>; children?: ReactNode }) {
  const [text, setText] = useState(''), [busy, setBusy] = useState(false)
  return (
    <Modal open onClose={onClose} title={title} description={description}>
      <form className="space-y-4" onSubmit={async (e) => { e.preventDefault(); setBusy(true); const ok = await onSubmit(text.trim()); setBusy(false); if (ok) onClose() }}>
        {children}
        <Field label={label} required={!optional}><Textarea autoFocus rows={4} required={!optional} value={text} onChange={(e) => setText(e.target.value)} /></Field>
        <div className="flex justify-end gap-2"><Button type="button" variant="ghost" onClick={onClose}>Annuler</Button><Button type="submit" variant={danger ? 'danger' : 'primary'} disabled={busy || (!optional && !text.trim())}>{submit}</Button></div>
      </form>
    </Modal>
  )
}

export function UploadButton({ missionId, purpose, onFiles, accept, multiple, label = 'Ajouter un fichier', size = 'sm' }: { missionId: string; purpose: 'request' | 'reference' | 'work' | 'evidence'; onFiles: (files: FileRef[]) => void | Promise<unknown>; accept?: string; multiple?: boolean; label?: string; size?: 'sm' | 'md' }) {
  const input = useRef<HTMLInputElement>(null), [progress, setProgress] = useState<number | null>(null), [error, setError] = useState('')
  async function take(list: FileList | null) {
    if (!list?.length) return
    setError(''); const files = [...list], done: FileRef[] = []
    for (const [i, f] of files.entries()) {
      setProgress(i / files.length)
      try { done.push(await uploadFile(missionId, f, purpose, (r) => setProgress((i + r) / files.length))) } catch (cause) { setError(`${f.name} : ${errorText(cause)}`); break }
    }
    if (done.length) await onFiles(done)
    setProgress(null); if (input.current) input.current.value = ''
  }
  return (
    <span className="inline-flex max-w-full flex-col gap-1">
      <input ref={input} type="file" hidden accept={accept} multiple={multiple} onChange={(e) => void take(e.target.files)} />
      <Button type="button" size={size} variant="outline" disabled={progress !== null} onClick={() => input.current?.click()}><Upload size={14} />{progress !== null ? `Envoi ${Math.round(progress * 100)} %` : label}</Button>
      {error ? <span role="alert" className="text-xs text-red-700">{error}</span> : null}
    </span>
  )
}
export function FileLine({ f, onOpen, action }: { f: FileRef; onOpen?: () => void; action?: ReactNode }) {
  const Icon = KIND_ICON[f.kind]
  return <div className="flex items-center gap-3 rounded-xl border border-ink-100 px-3 py-2.5"><Icon size={18} className="shrink-0 text-ink-500" /><button type="button" disabled={!onOpen} onClick={onOpen} className="min-w-0 flex-1 text-left"><span className="block truncate text-sm font-semibold text-ink-900" data-no-translate>{f.name}</span><span className="text-xs text-ink-500">{[KIND_LABEL[f.kind], fileSize(f.size), f.uploadedByName].filter(Boolean).join(' · ')}</span></button>{action}</div>
}
export function Problem({ text }: { text: string }) { return text ? <Alert tone="danger">{text}</Alert> : null }
export function DateField({ label, value, onChange, min, hint }: { label: string; value: string | null; onChange: (v: string) => void; min?: string; hint?: string }) {
  return <Field label={label} hint={hint}><Input type="date" min={min} value={value ?? ''} onChange={(e) => onChange(e.target.value)} /></Field>
}
