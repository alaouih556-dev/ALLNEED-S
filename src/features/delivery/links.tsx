import { useState } from 'react'
import { Link } from '@tanstack/react-router'
import { Briefcase } from 'lucide-react'
import { EmptyBox, LoadingRows, Panel } from '@/components/admin-kit'
import { Badge, Button, Field, Modal, Select, Textarea } from '@/components/ui'
import { useApiResource } from '@/lib/useApiResource'
import { dayShort, errorText } from '@/features/journey/core'
import { Bar, MissionItem, Problem, Prose, Steps, Timeline } from './bits'
import { API, call, clientTone, useBase, type ClientMission, type MissionRow, type Pole } from './core'
import { DeliverableGrid, ProposalView } from './media'

type OrgData = { viewer: string; missions: (MissionRow | ClientMission)[]; offers: { id: string; name: string; progress: number }[] }
const isInternal = (m: MissionRow | ClientMission): m is MissionRow => 'state' in m

/** Missions d'un client dans son dossier : suivi complet pour la direction, lecture seule pour le CRM et le commercial. */
export function OrgMissions({ orgId }: { orgId: string }) {
  const { data, loading, error } = useApiResource<OrgData>(`${API}/orgs/${encodeURIComponent(orgId)}`), [open, setOpen] = useState<ClientMission | null>(null)
  if (!data) return loading ? <LoadingRows /> : <Problem text={error} />
  const poles = [...new Set(data.missions.flatMap((m) => (isInternal(m) ? [m.poleName, ...m.collaborators.map((p) => p.name)] : m.poles)).filter(Boolean))]
  return (
    <div className="space-y-5">
      {data.offers.map((o) => <Panel key={o.id} title={`Offre ${o.name}`}><div className="p-5"><Bar value={o.progress} />{poles.length ? <p className="mt-2 text-sm text-ink-600">{`Pôles mobilisés : ${poles.join(', ')}`}</p> : null}</div></Panel>)}
      <Panel title="Missions">{data.missions.length ? <ul className="divide-y divide-ink-100">{data.missions.map((m) => (isInternal(m) ? <MissionItem key={m.id} m={m} /> : (
        <li key={m.id} className="grid gap-x-5 gap-y-2 px-5 py-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,1.2fr)_minmax(0,1fr)_auto] lg:items-center">
          <div className="min-w-0"><p className="font-semibold text-ink-950">{m.title}</p><p className="text-xs text-ink-500">{[m.offerName ? `Offre ${m.offerName}` : 'Mission personnalisée', ...m.poles].join(' · ')}</p>{m.blocker ? <p className="text-xs text-red-700" data-no-translate>{m.blocker}</p> : null}</div>
          <span className="flex flex-wrap gap-1.5"><Badge tone={clientTone(m.status)}>{m.statusLabel}</Badge>{m.overdue ? <Badge tone="danger">En retard</Badge> : null}{m.satisfaction ? <Badge tone="success">{`${m.satisfaction.score} / 5`}</Badge> : null}</span>
          <div><Steps compact step={m.step} /><p className="text-xs text-ink-500">{m.dueDate ? dayShort(m.dueDate) : 'Sans échéance'}</p></div>
          {m.viewer === 'crm' ? <Button size="sm" variant="outline" onClick={() => setOpen(m)}>Consulter</Button> : null}
        </li>)))}</ul> : <EmptyBox icon={<Briefcase size={20} />} title="Aucune mission" text="Les missions s’ouvrent à l’activation de l’offre." />}</Panel>
      {open ? <Modal open size="lg" onClose={() => setOpen(null)} title={open.title}><div className="space-y-8">
        <Prose title="Description" children={open.description} />
        {open.finals?.length ? <section><h3 className="mb-3 font-display text-lg font-bold text-ink-950">Livrables</h3><DeliverableGrid items={open.finals} /></section> : null}
        {open.proposals?.map((p) => <ProposalView key={p.id} p={p} />)}
        {open.feedback?.length ? <section><h3 className="mb-2 font-display text-lg font-bold text-ink-950">Retours du client</h3><ul className="space-y-2 text-sm">{open.feedback.map((f) => <li key={f.id} data-no-translate>{f.text}</li>)}</ul></section> : null}
        {open.satisfaction ? <Prose title={`Avis du client : ${open.satisfaction.score} / 5`} children={open.satisfaction.comment || '–'} /> : null}
        <Timeline events={open.events ?? []} />
      </div></Modal> : null}
    </div>
  )
}

/** Besoin d'un abonné : couvert (mission sans devis) ou hors abonnement (devis). */
export function NeedDecision({ need, onDone }: { need: { id: string; title: string; status: string; missionId?: string | null; decision?: { covered: boolean } | null }; onDone: () => Promise<unknown> | void }) {
  const base = useBase(), [open, setOpen] = useState(false)
  if (need.missionId) return <Link to={`${base}/missions/${need.missionId}` as never} className="text-sm font-semibold text-brand-700">{need.decision?.covered === false ? 'Voir la mission (devis nécessaire)' : 'Voir la mission'}</Link>
  if (['cloture', 'annule'].includes(need.status)) return null
  return <><Button size="sm" onClick={() => setOpen(true)}>Confier à un pôle</Button>{open ? <DecisionForm need={need} onClose={() => setOpen(false)} onDone={onDone} /> : null}</>
}
function DecisionForm({ need, onClose, onDone }: { need: { id: string; title: string }; onClose: () => void; onDone: () => Promise<unknown> | void }) {
  const { data } = useApiResource<{ poles: Pole[] }>(`${API}/poles`), [poleId, setPole] = useState(''), [covered, setCovered] = useState<'' | 'oui' | 'non'>(''), [note, setNote] = useState(''), [busy, setBusy] = useState(false), [error, setError] = useState('')
  async function submit() { setBusy(true); setError(''); try { await call(`/needs/${need.id}/decide`, 'POST', { poleId, covered: covered === 'oui', note }); await onDone(); onClose() } catch (cause) { setError(errorText(cause)); setBusy(false) } }
  return (
    <Modal open onClose={onClose} title="Confier ce besoin à un pôle" description={need.title}>
      <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); void submit() }}>
        <fieldset className="space-y-2"><legend className="mb-1 text-xs font-semibold text-ink-700">L’abonnement couvre-t-il ce besoin ?</legend>{([['oui', 'Oui, la mission s’ouvre sans devis'], ['non', 'Non, un devis est nécessaire']] as const).map(([v, label]) => <label key={v} className="flex items-center gap-2.5 rounded-xl border border-ink-200 px-3 py-2.5 text-sm"><input type="radio" name="covered" required className="accent-brand-700" checked={covered === v} onChange={() => setCovered(v)} />{label}</label>)}</fieldset>
        <Field label="Pôle" required><Select required value={poleId} onChange={(e) => setPole(e.target.value)}><option value="">Choisir</option>{(data?.poles ?? []).filter((p) => p.active).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</Select></Field>
        <Field label="Explication pour le client"><Textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} /></Field>
        <Problem text={error} /><div className="flex justify-end gap-2"><Button type="button" variant="ghost" onClick={onClose}>Annuler</Button><Button type="submit" disabled={busy}>Confirmer</Button></div>
      </form>
    </Modal>
  )
}
