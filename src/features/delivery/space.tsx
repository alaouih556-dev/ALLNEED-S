import { useState, type ReactNode } from 'react'
import { Link } from '@tanstack/react-router'
import { BellOff, Briefcase, CheckCircle2, ListTodo } from 'lucide-react'
import { PageHeader } from '@/components/layouts'
import { EmptyBox, LoadingRows, Panel, SearchBox, Segmented, matches } from '@/components/admin-kit'
import { Badge, Button, Field, Input, Modal, Select } from '@/components/ui'
import { useAuth } from '@/features/auth/AuthContext'
import { noticePath, useNotices, type JourneyNotice } from '@/features/journey/JourneyNotices'
import { dateTime, errorText } from '@/features/journey/core'
import { apiRequest } from '@/lib/accompagnement'
import { useApiResource } from '@/lib/useApiResource'
import { cn } from '@/lib/utils'
import { Bar, LinesField, MissionItem, Picks, Problem, Timeline } from './bits'
import { API, AVAILABILITY, CLOSED, PROPOSAL_STATUS, call, percent, type Availability, type Deliverable, type Member, type MissionRow, type Overview, type Proposal, type Task } from './core'
import { DeliverableGrid } from './media'
import { Planning, TaskList } from './planning'
import { MemberList } from './poles'
import { Figures, PerformanceTable, StatsPanel } from './stats'

/* Espace des responsables de pôle et des experts. Tout vient de /api/delivery, limité par le serveur à leurs missions. */
export const isLead = (role?: string | null) => role === 'responsable_pole'
function useOverview() { return useApiResource<Overview>(`${API}/overview`) }
function Page({ title, description, actions, loading, error, children }: { title: string; description?: string; actions?: ReactNode; loading?: boolean; error?: string; children?: ReactNode }) {
  return <div className="space-y-5"><PageHeader title={title} description={description} actions={actions} />{error ? <Problem text={error} /> : loading ? <Panel><LoadingRows count={5} /></Panel> : children}</div>
}
const Missions = ({ rows, empty }: { rows: MissionRow[]; empty: string }) => rows.length ? <ul className="divide-y divide-ink-100">{rows.map((m) => <MissionItem key={m.id} m={m} />)}</ul> : <EmptyBox icon={<Briefcase size={20} />} title={empty} />

export function PoleHome() {
  const { data, loading, error } = useOverview(), user = useAuth().user
  if (!data) return <Page title="Tableau de bord" loading={loading} error={error} />
  const lead = data.role === 'responsable', mine = data.missions.filter((m) => m.next.who === (lead ? 'lead' : 'experts') && !CLOSED.has(m.state)), pole = data.poles[0]
  const review = data.tasks.filter((t) => t.status === 'a_valider'), todo = data.tasks.filter((t) => ['a_faire', 'en_cours', 'corrections', 'bloquee'].includes(t.status)).sort((a, b) => (a.dueDate || '9').localeCompare(b.dueDate || '9')).slice(0, 8)
  return (
    <Page title={`Bonjour ${user?.name.split(' ')[0] ?? ''}`} description={lead ? pole ? pole.name : 'Aucun pôle ne vous est confié pour le moment.' : [data.profile.jobTitle, data.profile.poleName].filter(Boolean).join(' · ')}>
      {lead ? <StatsPanel stats={data.stats} /> : <Figures rows={[['Missions', data.stats.active], ['Tâches ouvertes', data.profile.workload.openTasks], ['En attente de contrôle', data.expert?.awaiting ?? 0], ['Corrections demandées', data.expert?.corrections ?? 0, (data.expert?.corrections ?? 0) > 0], ['Tâches en retard', data.tasks.filter((t) => t.late).length, data.tasks.some((t) => t.late)], ['Charge', percent(data.profile.workload.percent)]]} />}
      <Panel title="À faire maintenant" description={lead ? 'Missions qui attendent une action de votre part.' : 'Missions où l’équipe doit avancer.'}><Missions rows={mine} empty="Rien ne vous attend pour le moment" /></Panel>
      <div className="grid items-start gap-5 xl:grid-cols-2">
        <Panel title={lead ? 'Tâches à valider' : 'Mes prochaines tâches'}>{(lead ? review : todo).length ? <TaskList tasks={lead ? review : todo} /> : <EmptyBox icon={<CheckCircle2 size={20} />} title={lead ? 'Aucune tâche à valider' : 'Aucune tâche en attente'} />}</Panel>
        {lead ? <Panel title="Charge de l’équipe"><ul className="space-y-3 p-5">{data.team.map((u) => <li key={u.id} className="grid grid-cols-2 items-center gap-4 text-sm"><span data-no-translate>{u.name}</span><Bar value={u.workload.percent} /></li>)}{!data.team.length ? <li className="text-sm text-ink-600">Aucun expert dans votre équipe.</li> : null}</ul></Panel> : null}
        <Panel title="Activité récente">{data.recent.length ? <Timeline events={data.recent} showMission /> : <EmptyBox icon={<ListTodo size={20} />} title="Aucune activité" />}</Panel>
      </div>
    </Page>
  )
}
export function PoleMissions() {
  const { data, loading, error } = useOverview(), [view, setView] = useState<'ouvertes' | 'action' | 'terminees'>('ouvertes'), [query, setQuery] = useState(''), lead = data?.role === 'responsable'
  const all = data?.missions ?? [], pick = { ouvertes: (m: MissionRow) => !CLOSED.has(m.state), action: (m: MissionRow) => m.next.who === (lead ? 'lead' : 'experts'), terminees: (m: MissionRow) => CLOSED.has(m.state) }
  return <Page title={isLead(useAuth().user?.role) ? 'Missions' : 'Mes missions'} loading={loading && !data} error={error}><Panel><div className="flex flex-wrap gap-3 border-b border-ink-100 p-4"><Segmented value={view} onChange={setView} options={[{ value: 'ouvertes', label: 'Ouvertes', count: all.filter(pick.ouvertes).length }, { value: 'action', label: 'À faire', count: all.filter(pick.action).length }, { value: 'terminees', label: 'Terminées', count: all.filter(pick.terminees).length }]} /><SearchBox value={query} onChange={setQuery} placeholder="Mission ou client" /></div><Missions rows={all.filter(pick[view]).filter((m) => matches(query, m.title, m.clientName))} empty="Aucune mission ici" /></Panel></Page>
}
export function PoleTeam() {
  const { data, loading, error, refresh } = useOverview(), [open, setOpen] = useState<Member | null>(null)
  return <Page title="Mon équipe" description="Vous tenez à jour les disponibilités et les compétences. Les comptes et les affectations reviennent à la direction." loading={loading && !data} error={error}><Panel><MemberList members={data?.team ?? []} onOpen={setOpen} empty="La direction ajoute les experts à votre pôle." /></Panel>{open ? <ProfileForm member={open} options={data?.poles.find((p) => p.id === open.poleId)?.specializations ?? []} onClose={() => setOpen(null)} onDone={refresh} /> : null}</Page>
}
function ProfileForm({ member: u, options, onClose, onDone }: { member: Member; options: string[]; onClose: () => void; onDone: () => Promise<void> }) {
  const [f, setF] = useState({ availability: u.availability, availabilityNote: u.availabilityNote, weeklyHours: String(u.weeklyHours), skills: u.skills, specializations: u.specializations }), [busy, setBusy] = useState(false), [error, setError] = useState(''), set = (patch: Partial<typeof f>) => setF((v) => ({ ...v, ...patch }))
  async function submit() { setBusy(true); setError(''); try { await call(`/experts/${u.id}`, 'PATCH', { ...f, weeklyHours: Number(f.weeklyHours) }); await onDone(); onClose() } catch (cause) { setError(errorText(cause)); setBusy(false) } }
  return <Modal open onClose={onClose} title={u.name}><form className="space-y-4" onSubmit={(e) => { e.preventDefault(); void submit() }}><div className="grid gap-4 sm:grid-cols-2"><Field label="Disponibilité"><Select value={f.availability} onChange={(e) => set({ availability: e.target.value as Availability })}>{Object.entries(AVAILABILITY).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}</Select></Field><Field label="Heures par semaine"><Input type="number" min={1} max={60} value={f.weeklyHours} onChange={(e) => set({ weeklyHours: e.target.value })} /></Field></div><Field label="Précision sur la disponibilité"><Input value={f.availabilityNote} onChange={(e) => set({ availabilityNote: e.target.value })} /></Field><Picks label="Spécialisations" options={[...new Set([...options, ...f.specializations])].map((s) => ({ value: s, label: s }))} value={f.specializations} onChange={(specializations) => set({ specializations })} /><LinesField label="Compétences" value={f.skills} onChange={(skills) => set({ skills })} /><Problem text={error} /><div className="flex justify-end gap-2"><Button type="button" variant="ghost" onClick={onClose}>Annuler</Button><Button type="submit" disabled={busy}>Enregistrer</Button></div></form></Modal>
}
export function PolePlanning() {
  const { data, loading, error } = useApiResource<{ tasks: Task[]; missions: MissionRow[] }>(`${API}/tasks`), overview = useOverview(), lead = isLead(useAuth().user?.role)
  return <Page title={lead ? 'Planning' : 'Mon planning'} loading={loading && !data} error={error}>{data ? <Planning tasks={data.tasks} missions={data.missions} team={lead ? overview.data?.team ?? [] : undefined} /> : null}</Page>
}
export function PoleTasks() {
  const { data, loading, error } = useApiResource<{ tasks: Task[] }>(`${API}/tasks`), [view, setView] = useState<'ouvertes' | 'retard' | 'validees'>('ouvertes'), all = data?.tasks ?? [], pick = { ouvertes: (t: Task) => t.status !== 'validee', retard: (t: Task) => t.late, validees: (t: Task) => t.status === 'validee' }, rows = all.filter(pick[view])
  return <Page title="Mes tâches" description="Ouvrez une tâche pour la démarrer, noter votre temps ou la soumettre." loading={loading && !data} error={error}><Panel><div className="border-b border-ink-100 p-4"><Segmented value={view} onChange={setView} options={[{ value: 'ouvertes', label: 'Ouvertes', count: all.filter(pick.ouvertes).length }, { value: 'retard', label: 'En retard', count: all.filter(pick.retard).length }, { value: 'validees', label: 'Validées', count: all.filter(pick.validees).length }]} /></div>{rows.length ? <TaskList tasks={rows} /> : <EmptyBox icon={<ListTodo size={20} />} title="Aucune tâche ici" />}</Panel></Page>
}
type Work = { proposals: Proposal[]; deliverables: (Deliverable & { missionTitle: string; clientName: string })[] }
const useWork = () => useApiResource<Work>(`${API}/work`)
export function PoleProposals() {
  const { data, loading, error } = useWork(), rows = data?.proposals ?? []
  return <Page title={isLead(useAuth().user?.role) ? 'Propositions' : 'Mes propositions'} loading={loading && !data} error={error}><Panel>{rows.length ? <ul className="divide-y divide-ink-100">{rows.map((p) => <li key={p.id}><Link to={`/pole/missions/${p.missionId}` as never} className="flex flex-wrap items-center gap-x-5 gap-y-2 px-5 py-4 hover:bg-ink-50"><div className="min-w-0 flex-1 basis-64"><p className="font-semibold text-ink-950" data-no-translate>{p.title || 'Sans titre'}</p><p className="text-xs text-ink-500" data-no-translate>{`${p.clientName} · ${p.missionTitle}`}</p></div><span className="text-sm text-ink-600">{`Proposition ${p.slot}, version ${p.version}`}</span><Badge tone={PROPOSAL_STATUS[p.status]?.tone}>{PROPOSAL_STATUS[p.status]?.label}</Badge></Link></li>)}</ul> : <EmptyBox icon={<Briefcase size={20} />} title="Aucune proposition" text="Les propositions se préparent dans la fiche de chaque mission." />}</Panel></Page>
}
export function PoleDeliverables() {
  const { data, loading, error } = useWork(), [query, setQuery] = useState(''), rows = (data?.deliverables ?? []).filter((d) => matches(query, d.title, d.missionTitle, d.clientName))
  return <Page title={isLead(useAuth().user?.role) ? 'Livrables' : 'Mes livrables'} loading={loading && !data} error={error}><SearchBox value={query} onChange={setQuery} placeholder="Livrable, mission ou client" />{rows.length ? <DeliverableGrid items={rows} meta={(d) => <Badge>{d.visibility}</Badge>} action={(d) => <Link to={`/pole/missions/${d.missionId}` as never}><Button size="sm" variant="ghost">Voir la mission</Button></Link>} /> : <Panel><EmptyBox icon={<Briefcase size={20} />} title="Aucun livrable" /></Panel>}</Page>
}
export function PoleValidations() {
  const { data, loading, error } = useOverview(), missions = (data?.missions ?? []).filter((m) => m.state === 'validation_interne' && data?.poles.some((p) => p.id === m.poleId)), tasks = (data?.tasks ?? []).filter((t) => t.status === 'a_valider')
  return <Page title="Validations" description="Votre contrôle qualité passe avant toute publication au client." loading={loading && !data} error={error}><Panel title="Propositions et livrables à contrôler"><Missions rows={missions} empty="Rien à contrôler" /></Panel><Panel title="Tâches à valider">{tasks.length ? <TaskList tasks={tasks} /> : <EmptyBox icon={<CheckCircle2 size={20} />} title="Aucune tâche à valider" />}</Panel></Page>
}
export function PolePerformance() {
  const { data, loading, error } = useOverview(), id = data?.poles[0]?.id, detail = useApiResource<import('./core').PoleDetail>(id ? `${API}/poles/${id}` : null)
  return <Page title="Performance" description="Calculée sur les missions et les tâches enregistrées." loading={loading && !data} error={error}>{data ? <StatsPanel stats={data.stats} detail /> : null}{detail.data ? <PerformanceTable rows={detail.data.expertStats} /> : null}</Page>
}
export function NoticesPage() {
  const auth = useAuth(), { items, setItems } = useNotices<JourneyNotice>(true, 'page'), rows = items.filter((n) => !n.type.startsWith('crm.')), unread = rows.filter((n) => !n.readAt)
  const read = (list: JourneyNotice[]) => { const ids = new Set(list.map((n) => n.id)), at = new Date().toISOString(); setItems((all) => all.map((n) => (ids.has(n.id) ? { ...n, readAt: at } : n))); for (const n of list) void apiRequest(`/api/notifications/${n.id}/read`, { method: 'POST' }).catch(() => undefined) }
  return <Page title="Notifications" actions={unread.length ? <Button variant="outline" onClick={() => read(unread)}>Tout marquer comme lu</Button> : null}><Panel>{rows.length ? <ul className="divide-y divide-ink-100">{rows.map((n) => { const to = noticePath(n, auth.user?.role), body = <><p className={cn('text-sm text-ink-950', !n.readAt && 'font-bold')}>{n.title}{!n.readAt ? <Badge className="ml-2" tone="brand">Nouveau</Badge> : null}</p><p className="mt-0.5 text-sm text-ink-600">{n.message}</p><time className="text-xs text-ink-500">{dateTime(n.createdAt)}</time></>; return <li key={n.id}>{to ? <Link to={to as never} onClick={() => { if (!n.readAt) read([n]) }} className="block px-5 py-4 hover:bg-ink-50">{body}</Link> : <div className="px-5 py-4">{body}</div>}</li> })}</ul> : <EmptyBox icon={<BellOff size={20} />} title="Aucune notification" />}</Panel></Page>
}
