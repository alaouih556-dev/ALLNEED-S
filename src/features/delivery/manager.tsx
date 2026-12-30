import { useState } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { Briefcase, Plus } from 'lucide-react'
import { PageHeader } from '@/components/layouts'
import { EmptyBox, LoadingRows, Panel, SearchBox, matches } from '@/components/admin-kit'
import { Badge, Button, Field, Input, Modal, Select, Tabs, Textarea } from '@/components/ui'
import { useApiResource } from '@/lib/useApiResource'
import { dayShort, errorText, mad, newKey } from '@/features/journey/core'
import { Bar, DateField, MissionItem, Problem, Timeline } from './bits'
import { API, CLOSED, FINANCE_STATUS, QUOTE_STATUS, call, useBase, type EventRow, type GlobalStats, type MissionRow, type Pole, type Task } from './core'
import { Planning } from './planning'
import { GlobalPanel } from './stats'

type Tab = 'toutes' | 'offres' | 'personnalisees' | 'demandes' | 'devis' | 'paiements' | 'affectations' | 'propositions' | 'validations' | 'terminees' | 'planning' | 'historique'
const PICK: Partial<Record<Tab, (m: MissionRow) => boolean>> = {
  toutes: (m) => !CLOSED.has(m.state), offres: (m) => m.source === 'OFFER', personnalisees: (m) => m.source === 'CUSTOM', demandes: (m) => ['demande_recue', 'en_etude', 'infos_demandees'].includes(m.state), devis: (m) => Boolean(m.quote), paiements: (m) => Boolean(m.finance),
  affectations: (m) => ['a_planifier', 'experts_affectes', 'planifiee'].includes(m.state) || Boolean(m.reassignRequest) || (m.state === 'attente_acompte' && !m.experts.length), propositions: (m) => ['validation_interne', 'corrections_internes', 'attente_publication', 'corrections_client'].includes(m.state), validations: (m) => ['attente_client', 'proposition_selectionnee'].includes(m.state), terminees: (m) => CLOSED.has(m.state),
}
const LABEL: Record<Tab, string> = { toutes: 'Toutes les missions', offres: 'Incluses dans les offres', personnalisees: 'Personnalisées', demandes: 'Demandes clients', devis: 'Devis', paiements: 'Paiements et acomptes', affectations: 'À démarrer', propositions: 'Contrôle et corrections', validations: 'Validations clients', terminees: 'Terminées', planning: 'Planning', historique: 'Historique' }

/** Gestion des missions : un seul écran pour l'administration et l'Account Manager. */
export function MissionManager() {
  const { data, loading, error, code } = useApiResource<{ missions: MissionRow[] }>(`${API}/missions`), overview = useApiResource<{ stats: GlobalStats }>(`${API}/overview`), poles = useApiResource<{ poles: Pole[] }>(`${API}/poles`)
  const [tab, setTab] = useState<Tab>('toutes'), [query, setQuery] = useState(''), [pole, setPole] = useState(''), [client, setClient] = useState(''), [create, setCreate] = useState(false), [stats, setStats] = useState(false)
  const missions = data?.missions ?? [], clients = [...new Map(missions.map((m) => [m.orgId, m.clientName])).entries()].sort((a, b) => a[1].localeCompare(b[1]))
  const rows = missions.filter((m) => PICK[tab]?.(m) && (!pole || m.poleId === pole || m.collaborators.some((p) => p.id === pole)) && (!client || m.orgId === client) && matches(query, m.title, m.clientName, m.offerName, m.quote?.reference, m.experts.map((e) => e.name).join(' '))).sort((a, b) => Number(b.overdue) - Number(a.overdue) || b.updatedAt.localeCompare(a.updatedAt))
  return (
    <div className="space-y-5">
      <PageHeader title="Gestion des missions" description="De la demande du client jusqu’à sa validation finale." actions={<><Button variant="outline" aria-pressed={stats} onClick={() => setStats(!stats)}>{stats ? 'Masquer les indicateurs' : 'Voir les indicateurs'}</Button><Button onClick={() => setCreate(true)}><Plus size={15} />Nouvelle mission</Button></>} />
      {stats && overview.data ? <GlobalPanel stats={overview.data.stats} /> : null}
      <Problem text={code === 'MIGRATION_REQUIRED' ? 'La base de données attend la migration « poles-missions ». Exécutez-la dans Supabase pour ouvrir cette page.' : error} />
      <Tabs className="flex-wrap" value={tab} onChange={(v) => setTab(v as Tab)} tabs={(Object.keys(LABEL) as Tab[]).map((value) => ({ value, label: LABEL[value], count: PICK[value] ? missions.filter(PICK[value]!).length : undefined }))} />
      {tab === 'planning' ? <GlobalPlanning /> : tab === 'historique' ? <GlobalHistory /> : (
        <Panel>
          <div className="flex flex-wrap gap-3 border-b border-ink-100 p-4"><SearchBox value={query} onChange={setQuery} placeholder="Mission, client, expert, devis…" /><Select aria-label="Filtrer par pôle" className="w-52" value={pole} onChange={(e) => setPole(e.target.value)}><option value="">Tous les pôles</option>{(poles.data?.poles ?? []).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</Select><Select aria-label="Filtrer par client" className="w-52" value={client} onChange={(e) => setClient(e.target.value)}><option value="">Tous les clients</option>{clients.map(([id, name]) => <option key={id} value={id}>{name}</option>)}</Select></div>
          {loading && !data ? <LoadingRows count={5} /> : rows.length ? <ul className="divide-y divide-ink-100">{rows.map((m) => (tab === 'devis' || tab === 'paiements' ? <MoneyItem key={m.id} m={m} payments={tab === 'paiements'} /> : <MissionItem key={m.id} m={m} />))}</ul> : <EmptyBox icon={<Briefcase size={20} />} title="Rien à afficher ici" text={missions.length ? 'Changez d’onglet ou retirez un filtre.' : 'Les missions apparaissent à l’activation d’une offre ou à la demande d’un client.'} />}
        </Panel>
      )}
      {create ? <CreateMission clients={clients} onClose={() => setCreate(false)} /> : null}
    </div>
  )
}
function MoneyItem({ m, payments }: { m: MissionRow; payments: boolean }) {
  const base = useBase(), nav = useNavigate(), q = m.quote!, f = m.finance, status = payments && f ? FINANCE_STATUS[f.status] : QUOTE_STATUS[q.status]
  return (
    <li className="grid gap-x-5 gap-y-2 px-5 py-4 lg:grid-cols-[minmax(0,1.8fr)_minmax(0,1fr)_minmax(0,1.4fr)_auto] lg:items-center">
      <div className="min-w-0"><p className="font-semibold text-ink-950" data-no-translate>{m.title}</p><p className="text-xs text-ink-500" data-no-translate>{`${m.clientName} · ${q.reference} v${q.version}`}</p></div>
      <span><Badge tone={status?.tone}>{status?.label}</Badge></span>
      {payments && f ? <div><Bar value={f.total ? Math.round((f.paid / f.total) * 100) : 100} /><p className="text-xs text-ink-600">{`${mad(f.paid)} sur ${mad(f.total)}, acompte ${mad(f.deposit)}`}</p></div> : <p className="text-sm"><b className="tabular-nums">{mad(q.total)}</b>{q.validUntil ? <span className="block text-xs text-ink-500">{`Valable jusqu’au ${dayShort(q.validUntil)}`}</span> : null}</p>}
      <Button size="sm" variant="outline" onClick={() => void nav({ to: `${base}/missions/${m.id}` as never })}>Ouvrir</Button>
    </li>
  )
}
function GlobalPlanning() {
  const { data, loading, error } = useApiResource<{ tasks: Task[]; missions: MissionRow[] }>(`${API}/tasks`), experts = useApiResource<{ experts: import('./core').Member[] }>(`${API}/experts`)
  return data ? <Planning tasks={data.tasks} missions={data.missions} team={(experts.data?.experts ?? []).filter((u) => u.role === 'expert' && u.active)} /> : loading ? <LoadingRows /> : <Problem text={error} />
}
function GlobalHistory() {
  const { data, loading, error } = useApiResource<{ events: EventRow[] }>(`${API}/history`)
  return <Panel>{data ? data.events.length ? <Timeline events={data.events} showMission /> : <EmptyBox icon={<Briefcase size={20} />} title="Aucun événement" /> : loading ? <LoadingRows /> : <Problem text={error} />}</Panel>
}
/** Mission personnalisée ouverte par la direction pour un client : elle passe elle aussi par un devis. */
function CreateMission({ clients, onClose }: { clients: [string, string][]; onClose: () => void }) {
  const base = useBase(), nav = useNavigate(), files = useApiResource<{ rows: { orgId: string | null; company: string }[] }>('/api/journey/clients'), [key] = useState(newKey), [f, setF] = useState({ orgId: '', title: '', description: '', objectives: '', wishedDate: '' }), [busy, setBusy] = useState(false), [error, setError] = useState('')
  const options = [...new Map([...clients, ...(files.data?.rows ?? []).filter((c) => c.orgId).map((c) => [c.orgId!, c.company] as [string, string])]).entries()].sort((a, b) => a[1].localeCompare(b[1])), set = (patch: Partial<typeof f>) => setF((v) => ({ ...v, ...patch }))
  async function submit() { setBusy(true); setError(''); try { const m = await call<{ id: string }>('/missions', 'POST', { ...f, wishedDate: f.wishedDate || null, key }); void nav({ to: `${base}/missions/${m.id}` as never }) } catch (cause) { setError(errorText(cause)); setBusy(false) } }
  return (
    <Modal open onClose={onClose} title="Mission personnalisée" description="Elle démarre après l’accord du client sur le devis et la réception de l’acompte.">
      <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); void submit() }}>
        <Field label="Client" required><Select required value={f.orgId} onChange={(e) => set({ orgId: e.target.value })}><option value="">Choisir</option>{options.map(([id, name]) => <option key={id} value={id}>{name}</option>)}</Select></Field>
        <Field label="Titre" required><Input required value={f.title} onChange={(e) => set({ title: e.target.value })} /></Field><Field label="Description" required><Textarea required rows={3} value={f.description} onChange={(e) => set({ description: e.target.value })} /></Field><Field label="Objectifs"><Textarea rows={2} value={f.objectives} onChange={(e) => set({ objectives: e.target.value })} /></Field><DateField label="Date souhaitée" value={f.wishedDate} onChange={(wishedDate) => set({ wishedDate })} />
        <Problem text={error} /><div className="flex justify-end gap-2"><Button type="button" variant="ghost" onClick={onClose}>Annuler</Button><Button type="submit" disabled={busy}>Créer</Button></div>
      </form>
    </Modal>
  )
}
