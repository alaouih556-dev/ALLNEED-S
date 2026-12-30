import { useState } from 'react'
import { Plus, X } from 'lucide-react'
import { LoadingRows } from '@/components/admin-kit'
import { Badge, Button, Checkbox, Field, Input, Modal, Select, Textarea } from '@/components/ui'
import { useApiResource } from '@/lib/useApiResource'
import { localDay } from '@/features/journey/core'
import { cn } from '@/lib/utils'
import { Bar, DateField, Problem } from './bits'
import { API, AVAILABILITY, type Act, type Member, type MissionFile, type Pole } from './core'

/** Un seul écran pour commencer une mission : qui, pour quand, et les tâches déjà prêtes. */
export function StartForm({ m, act, busy, error, onClose }: { m: MissionFile; act: Act; busy: boolean; error: string; onClose: () => void }) {
  const manage = m.viewer === 'manager', { data, loading } = useApiResource<{ experts: Member[] }>(`${API}/experts`), poles = useApiResource<{ poles: Pole[] }>(manage ? `${API}/poles` : null)
  const [poleId, setPole] = useState(m.poleId ?? ''), [ids, setIds] = useState(m.experts.map((e) => e.id)), [dueDate, setDue] = useState(m.dueDate && m.dueDate >= localDay() ? m.dueDate : ''), [instructions, setInstructions] = useState(m.instructions)
  const [tasks, setTasks] = useState(m.planned.map((t, i) => ({ key: i, id: t.id, title: t.title, assigneeId: t.assigneeId ?? '' }))), [choice, setChoice] = useState(m.needsChoice ?? false), [finals, setFinals] = useState(m.finalizationRequired), [more, setMore] = useState(false)
  // Les experts déjà choisis dans un autre pôle restent proposés.
  const people = (data?.experts ?? []).filter((u) => u.role === 'expert' && u.active && u.poleId === poleId).sort((a, b) => a.workload.percent - b.workload.percent), others = m.team.filter((u) => !people.some((p) => p.id === u.id))
  const names = new Map([...people, ...others].map((u) => [u.id, u.name])), setTask = (key: number, patch: Partial<(typeof tasks)[number]>) => setTasks((all) => all.map((t) => (t.key === key ? { ...t, ...patch } : t)))
  const toggle = (id: string) => setIds((all) => (all.includes(id) ? all.filter((x) => x !== id) : [...all, id]))
  const pickPole = (id: string) => { setPole(id); setIds([]); setChoice(poles.data?.poles.find((p) => p.id === id)?.creative ?? false) }
  const submit = () => act('start', { ...(manage ? { poleId } : {}), expertIds: ids, dueDate, instructions, needsChoice: choice, finalizationRequired: finals, tasks: tasks.filter((t) => t.title.trim()).map((t) => ({ id: t.id, title: t.title, assigneeId: ids.includes(t.assigneeId) ? t.assigneeId : null })) })
  return (
    <Modal open size="lg" onClose={onClose} title="Démarrer la mission" description={m.title}>
      <form className="space-y-6" onSubmit={async (e) => { e.preventDefault(); if (await submit()) onClose() }}>
        {manage ? <Field label="Pôle responsable" required><Select required value={poleId} onChange={(e) => pickPole(e.target.value)}><option value="">Choisir</option>{(poles.data?.poles ?? []).filter((p) => p.active).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</Select></Field> : null}
        <fieldset><legend className="mb-1.5 text-xs font-semibold text-ink-700">Qui s’en occupe ?</legend>
          {loading && !data ? <LoadingRows count={2} /> : people.length || others.length ? <ul className="max-h-64 divide-y divide-ink-100 overflow-y-auto rounded-xl border border-ink-100">
            {people.map((u) => <li key={u.id} className={cn(ids.includes(u.id) && 'bg-brand-50')}><label className="grid cursor-pointer grid-cols-[auto_minmax(0,1fr)] items-center gap-x-3 gap-y-1 p-3 sm:grid-cols-[auto_minmax(0,1.4fr)_minmax(0,1fr)]"><input type="checkbox" className="h-4 w-4 accent-brand-700" checked={ids.includes(u.id)} onChange={() => toggle(u.id)} /><span className="min-w-0"><b className="text-sm text-ink-950" data-no-translate>{u.name}</b>{u.availability !== 'disponible' ? <> <Badge tone={AVAILABILITY[u.availability].tone}>{AVAILABILITY[u.availability].label}</Badge></> : null}<span className="block truncate text-xs text-ink-600" data-no-translate>{u.jobTitle}</span></span><span className="col-start-2 sm:col-start-auto"><span className="block text-xs text-ink-500">Charge sur 14 jours</span><Bar value={u.workload.percent} /></span></label></li>)}
            {others.map((u) => <li key={u.id} className={cn(ids.includes(u.id) && 'bg-brand-50')}><label className="flex cursor-pointer items-center gap-3 p-3"><input type="checkbox" className="h-4 w-4 accent-brand-700" checked={ids.includes(u.id)} onChange={() => toggle(u.id)} /><span><b className="text-sm text-ink-950" data-no-translate>{u.name}</b><span className="block text-xs text-ink-600">{u.poleName}</span></span></label></li>)}
          </ul> : <p className="rounded-xl border border-ink-100 p-4 text-sm text-ink-600">{poleId ? 'Ce pôle n’a pas encore d’expert. La direction les ajoute dans « Pôles d’expertise ».' : 'Choisissez d’abord un pôle.'}</p>}
        </fieldset>
        <Field label="À terminer pour le" required className="sm:max-w-60"><Input type="date" required min={localDay()} value={dueDate} onChange={(e) => setDue(e.target.value)} /></Field>
        <fieldset className="space-y-2"><legend className="mb-1.5 text-xs font-semibold text-ink-700">Les tâches</legend>
          {tasks.map((t) => <div key={t.key} className="flex flex-wrap items-center gap-2 sm:flex-nowrap"><Input className="min-w-0 flex-1 basis-60" aria-label="Titre de la tâche" value={t.title} onChange={(e) => setTask(t.key, { title: e.target.value })} />{ids.length > 1 ? <Select className="w-44" aria-label="Confier à" value={ids.includes(t.assigneeId) ? t.assigneeId : ids[0]} onChange={(e) => setTask(t.key, { assigneeId: e.target.value })}>{ids.map((id) => <option key={id} value={id}>{names.get(id)}</option>)}</Select> : null}<Button type="button" size="sm" variant="ghost" aria-label="Retirer la tâche" onClick={() => setTasks((all) => all.filter((x) => x.key !== t.key))}><X size={15} /></Button></div>)}
          <Button type="button" size="sm" variant="outline" onClick={() => setTasks((all) => [...all, { key: Math.max(-1, ...all.map((x) => x.key)) + 1, id: null, title: '', assigneeId: '' }])}><Plus size={14} />Ajouter une tâche</Button>
        </fieldset>
        <Checkbox label="Le client choisit d’abord entre deux propositions, A et B" checked={choice} onChange={(e) => setChoice(e.target.checked)} />
        {more ? <div className="space-y-4">{choice ? <Checkbox label="Livrables finaux à produire après le choix du client" checked={finals} onChange={(e) => setFinals(e.target.checked)} /> : null}<Field label="Consignes pour l’expert"><Textarea rows={3} value={instructions} onChange={(e) => setInstructions(e.target.value)} /></Field></div> : <button type="button" className="text-sm font-semibold text-brand-700" aria-expanded={false} onClick={() => setMore(true)}>Plus d’options</button>}
        <Problem text={error} />
        <div className="flex justify-end gap-2"><Button type="button" variant="ghost" onClick={onClose}>Annuler</Button><Button type="submit" disabled={busy || !ids.length || !poleId}>Démarrer la mission</Button></div>
      </form>
    </Modal>
  )
}
