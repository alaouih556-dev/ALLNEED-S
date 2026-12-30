import { useState } from 'react'
import { ListTodo, Plus } from 'lucide-react'
import { useAuth } from '@/features/auth/AuthContext'
import { EmptyBox, Panel } from '@/components/admin-kit'
import { Badge, Button, Checkbox, Field, Input, Modal, Select, Textarea } from '@/components/ui'
import { dayShort, localDay } from '@/features/journey/core'
import { Bar, DateField, Picks, Problem, Prose, ReasonModal } from './bits'
import { PRIORITY, TASK_TONE, hours, type Act, type MissionFile, type Priority, type Task } from './core'

/** Tâches d'une mission. Le responsable organise, l'expert avance, chaque bouton correspond à une transition permise par le serveur. */
export function Tasks({ m, act, busy, error }: { m: MissionFile; act: Act; busy: boolean; error: string }) {
  const [edit, setEdit] = useState<{ task?: Task; parentId?: string } | null>(null), live = m.taskRows.filter((t) => t.status !== 'annulee'), roots = live.filter((t) => !live.some((p) => p.id === t.parentId))
  return (
    <Panel title="Tâches" description={live.length ? `${live.filter((t) => t.status === 'validee').length} terminées sur ${live.length}` : undefined} action={<span className="flex flex-wrap gap-2">{m.can.tasks ? <Button size="sm" onClick={() => setEdit({})}><Plus size={14} />Ajouter une tâche</Button> : null}</span>}>
      {live.length ? <ul className="divide-y divide-ink-100">{roots.map((t) => <li key={t.id}><TaskLine t={t} m={m} act={act} busy={busy} onEdit={() => setEdit({ task: t })} onChild={() => setEdit({ parentId: t.id })} />{live.filter((c) => c.parentId === t.id).map((c) => <div key={c.id} className="border-t border-ink-100 pl-6"><TaskLine t={c} m={m} act={act} busy={busy} onEdit={() => setEdit({ task: c })} /></div>)}</li>)}</ul>
        : <EmptyBox icon={<ListTodo size={20} />} title="Aucune tâche" text={m.can.tasks ? 'Découpez la mission en tâches, puis confiez-les aux experts de l’équipe.' : 'Les tâches arrivent quand la mission démarre.'} />}
      {edit ? <TaskForm m={m} task={edit.task} parentId={edit.parentId} act={act} busy={busy} error={error} onClose={() => setEdit(null)} /> : null}
    </Panel>
  )
}
function TaskLine({ t, m, act, busy, onEdit, onChild }: { t: Task; m: MissionFile; act: Act; busy: boolean; onEdit: () => void; onChild?: () => void }) {
  const me = useAuth().user?.id, mine = Boolean(me && t.assigneeIds.includes(me)) && m.viewer === 'expert', lead = m.can.tasks
  const [open, setOpen] = useState(false), [ask, setAsk] = useState<'block' | 'corrections' | 'submit' | null>(null), [time, setTime] = useState(''), [progress, setProgress] = useState(String(t.progress))
  const go = (action: string, body = {}) => act(`tasks/${t.id}/${action}`, body)
  return (
    <div className="px-5 py-4">
      <div className="grid gap-x-5 gap-y-2 lg:grid-cols-[minmax(0,2fr)_minmax(0,1.2fr)_minmax(0,1fr)_auto] lg:items-center">
        <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="min-w-0 text-left"><span className="block font-semibold text-ink-950">{t.title}</span><span className="text-xs text-ink-500" data-no-translate>{[t.assignees.map((a) => a.name).join(', ') || 'À confier', t.poleName].join(' · ')}</span></button>
        <span className="flex flex-wrap items-center gap-1.5"><Badge tone={TASK_TONE[t.status]}>{t.statusLabel}</Badge>{t.late ? <Badge tone="danger">En retard</Badge> : null}{t.waitingFor.length && t.status === 'a_faire' ? <span className="text-xs text-ink-500">{`Attend : ${t.waitingFor.join(', ')}`}</span> : null}{t.blocker ? <span className="text-xs text-red-700" data-no-translate>{t.blocker.reason}</span> : null}</span>
        <span><Bar value={t.progress} /><span className="text-xs text-ink-500">{[t.dueDate ? dayShort(t.dueDate) : 'Sans échéance', t.estimateHours ? `${hours(t.loggedHours)} sur ${hours(t.estimateHours)}` : t.loggedHours ? hours(t.loggedHours) : ''].filter(Boolean).join(' · ')}</span></span>
        <span className="flex flex-wrap gap-1.5 lg:justify-end">
          {mine && ['a_faire', 'corrections'].includes(t.status) ? <Button size="sm" disabled={busy || t.waitingFor.length > 0} onClick={() => void go('start')}>{t.status === 'corrections' ? 'Reprendre' : 'Démarrer'}</Button> : null}
          {mine && t.status === 'en_cours' ? <Button size="sm" disabled={busy} onClick={() => (t.needsReview ? setAsk('submit') : void go('submit'))}>{t.needsReview ? 'Soumettre' : 'Terminer'}</Button> : null}
          {lead && t.status === 'a_valider' ? <><Button size="sm" variant="outline" disabled={busy} onClick={() => setAsk('corrections')}>Corrections</Button><Button size="sm" disabled={busy} onClick={() => void go('review', { decision: 'approve' })}>Valider</Button></> : null}
          {(mine || lead) && t.status === 'bloquee' ? <Button size="sm" disabled={busy} onClick={() => void go('unblock')}>Débloquer</Button> : null}
          {(mine || lead) && ['a_faire', 'en_cours', 'corrections'].includes(t.status) ? <Button size="sm" variant="ghost" disabled={busy} onClick={() => setAsk('block')}>Bloquer</Button> : null}
          {lead && t.status !== 'validee' ? <Button size="sm" variant="ghost" onClick={onEdit}>Modifier</Button> : null}
        </span>
      </div>
      {open ? <div className="mt-4 space-y-4 rounded-xl bg-ink-50 p-4">
        <Prose title="Description" children={t.description} /><Prose title="Consignes" children={t.instructions} /><Prose title="Critères d’acceptation" children={t.criteria} /><Prose title="Note de l’expert" children={t.submitNote} />
        {t.reviews?.length ? <div><h3 className="text-xs font-semibold text-ink-500">Contrôles</h3><ul className="mt-1 space-y-1 text-sm">{t.reviews.map((r, i) => <li key={i} data-no-translate>{`${dayShort(r.at)} · ${r.byName} : ${r.comment || (r.decision === 'approve' ? 'OK' : '')}`}</li>)}</ul></div> : null}
        {t.time.length ? <div><h3 className="text-xs font-semibold text-ink-500">Temps passé</h3><ul className="mt-1 space-y-1 text-sm">{t.time.map((x) => <li key={x.id} data-no-translate>{`${dayShort(x.date)} · ${x.name} · ${hours(x.hours)}${x.note ? ` · ${x.note}` : ''}`}</li>)}</ul></div> : null}
        {mine && !['validee', 'annulee'].includes(t.status) ? <div className="flex flex-wrap items-end gap-4">
          <form className="flex items-end gap-2" onSubmit={async (e) => { e.preventDefault(); if (await go('time', { hours: Number(time) })) setTime('') }}><Field label="Heures passées"><Input className="w-28" type="number" required min={0.25} max={24} step={0.25} value={time} onChange={(e) => setTime(e.target.value)} /></Field><Button type="submit" variant="outline" disabled={busy}>Ajouter</Button></form>
          {t.status === 'en_cours' ? <form className="flex items-end gap-2" onSubmit={(e) => { e.preventDefault(); void go('progress', { progress: Number(progress) }) }}><Field label="Avancement en %"><Input className="w-28" type="number" required min={0} max={95} step={5} value={progress} onChange={(e) => setProgress(e.target.value)} /></Field><Button type="submit" variant="outline" disabled={busy}>Mettre à jour</Button></form> : null}
        </div> : null}
        {lead ? <span className="flex gap-2">{onChild && !t.parentId ? <Button size="sm" variant="outline" onClick={onChild}><Plus size={13} />Sous-tâche</Button> : null}{!['validee', 'annulee'].includes(t.status) ? <Button size="sm" variant="ghost" disabled={busy} onClick={() => { if (window.confirm(`Annuler la tâche « ${t.title} » ?`)) void go('cancel') }}>Annuler la tâche</Button> : null}</span> : null}
      </div> : null}
      {ask === 'block' ? <ReasonModal title="Signaler un blocage" label="Qu’est-ce qui bloque ?" submit="Signaler" onClose={() => setAsk(null)} onSubmit={(reason) => go('block', { reason })} /> : null}
      {ask === 'corrections' ? <ReasonModal title="Demander des corrections" label="Que faut-il corriger ?" submit="Demander" onClose={() => setAsk(null)} onSubmit={(comment) => go('review', { decision: 'corrections', comment })} /> : null}
      {ask === 'submit' ? <ReasonModal optional title="Soumettre la tâche" label="Note pour le responsable" submit="Soumettre" onClose={() => setAsk(null)} onSubmit={(note) => go('submit', { note })} /> : null}
    </div>
  )
}
function TaskForm({ m, task: t, parentId, act, busy, error, onClose }: { m: MissionFile; task?: Task; parentId?: string; act: Act; busy: boolean; error: string; onClose: () => void }) {
  const own = m.viewer === 'partner' ? m.poles.filter((p) => m.ownPoleIds.includes(p.id)) : m.poles
  const [f, setF] = useState({ title: t?.title ?? '', description: t?.description ?? '', instructions: t?.instructions ?? '', criteria: t?.criteria ?? '', poleId: t?.poleId ?? own[0]?.id ?? m.poleId ?? '', assigneeIds: t?.assigneeIds ?? (m.team.length === 1 ? [m.team[0].id] : []), startDate: t?.startDate ?? '', dueDate: t ? t.dueDate ?? '' : m.dueDate && m.dueDate >= localDay() ? m.dueDate : '', estimateHours: t?.estimateHours ? String(t.estimateHours) : '', weight: String(t?.weight ?? 1), priority: t?.priority ?? 'normale' as Priority, dependsOn: t?.dependsOn ?? [], needsReview: t?.needsReview ?? false })
  const [failed, setFailed] = useState(false), [more, setMore] = useState(false), set = (patch: Partial<typeof f>) => setF((v) => ({ ...v, ...patch })), others = m.taskRows.filter((x) => x.id !== t?.id && x.status !== 'annulee')
  return (
    <Modal open size="lg" onClose={onClose} title={t ? 'Modifier la tâche' : parentId ? 'Nouvelle sous-tâche' : 'Nouvelle tâche'}>
      <form className="space-y-4" onSubmit={async (e) => { e.preventDefault(); const body = { ...f, startDate: f.startDate || null, dueDate: f.dueDate || null, estimateHours: f.estimateHours ? Number(f.estimateHours) : null, weight: Number(f.weight) || 1, ...(parentId ? { parentId } : {}) }; const ok = await act(t ? `tasks/${t.id}` : 'tasks', body, t ? 'PATCH' : 'POST'); setFailed(!ok); if (ok) onClose() }}>
        <Field label="Titre" required><Input required value={f.title} onChange={(e) => set({ title: e.target.value })} /></Field>
        <Picks label="Confier à" options={m.team.map((u) => ({ value: u.id, label: u.name }))} value={f.assigneeIds} onChange={(assigneeIds) => set({ assigneeIds })} />
        <DateField label="Échéance" value={f.dueDate} min={t ? undefined : localDay()} onChange={(dueDate) => set({ dueDate })} />
        {more ? <>
          <div className="grid gap-4 sm:grid-cols-3">{own.length > 1 ? <Field label="Pôle"><Select value={f.poleId} onChange={(e) => set({ poleId: e.target.value })}>{own.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</Select></Field> : null}<DateField label="Début" value={f.startDate} onChange={(startDate) => set({ startDate })} /><Field label="Heures estimées"><Input type="number" min={0} step={0.5} value={f.estimateHours} onChange={(e) => set({ estimateHours: e.target.value })} /></Field><Field label="Poids"><Input type="number" min={0.1} step={0.1} value={f.weight} onChange={(e) => set({ weight: e.target.value })} /></Field><Field label="Priorité"><Select value={f.priority} onChange={(e) => set({ priority: e.target.value as Priority })}>{Object.entries(PRIORITY).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}</Select></Field></div>
          {others.length ? <Picks label="Attend la fin de" options={others.map((x) => ({ value: x.id, label: x.title }))} value={f.dependsOn} onChange={(dependsOn) => set({ dependsOn })} /> : null}
          <Field label="Consignes"><Textarea rows={3} value={f.instructions} onChange={(e) => set({ instructions: e.target.value })} /></Field><Field label="Critères d’acceptation"><Textarea rows={2} value={f.criteria} onChange={(e) => set({ criteria: e.target.value })} /></Field><Field label="Description"><Textarea rows={2} value={f.description} onChange={(e) => set({ description: e.target.value })} /></Field>
          <Checkbox label="Le responsable valide cette tâche" checked={f.needsReview} onChange={(e) => set({ needsReview: e.target.checked })} />
        </> : <button type="button" className="text-sm font-semibold text-brand-700" aria-expanded={false} onClick={() => setMore(true)}>Plus d’options</button>}
        {failed ? <Problem text={error} /> : null}
        <div className="flex justify-end gap-2"><Button type="button" variant="ghost" onClick={onClose}>Annuler</Button><Button type="submit" disabled={busy}>Enregistrer</Button></div>
      </form>
    </Modal>
  )
}
