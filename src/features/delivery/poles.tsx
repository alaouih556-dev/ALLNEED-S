import { useState } from 'react'
import { Link } from '@tanstack/react-router'
import { ArrowLeft, Plus, UserPlus, UsersRound, X } from 'lucide-react'
import { PageHeader } from '@/components/layouts'
import { EmptyBox, LoadingRows, Panel, SearchBox, matches } from '@/components/admin-kit'
import { Alert, Avatar, Badge, Button, Checkbox, Field, Input, Modal, Select, Tabs, Textarea } from '@/components/ui'
import { useApiResource } from '@/lib/useApiResource'
import { errorText } from '@/features/journey/core'
import { cn } from '@/lib/utils'
import { Bar, Chips, Facts, LinesField, MissionItem, Picks, Problem, Prose, Timeline } from './bits'
import { API, AVAILABILITY, PRIORITY, call, lines, percent, useBase, type Availability, type Member, type Pole, type PoleDetail, type Priority, type Template, nb } from './core'
import { DeliverableGrid } from './media'
import { LoadView, Planning } from './planning'
import { PerformanceTable, StatsPanel } from './stats'

type PolesData = { poles: Pole[]; managers: Member[] }
type Delivery = { sent: boolean; setupUrl?: string; error?: string }

export function PolesPage() {
  const { data, loading, error, refresh } = useApiResource<PolesData>(`${API}/poles`)
  const [tab, setTab] = useState('poles'), [edit, setEdit] = useState<Pole | 'new' | null>(null), [member, setMember] = useState(false)
  return (
    <div className="space-y-5">
      <PageHeader title="Pôles d’expertise" description="Les équipes internes qui réalisent les missions des clients." actions={<><Button variant="outline" onClick={() => setEdit('new')}><Plus size={15} />Nouveau pôle</Button><Button onClick={() => setMember(true)}><UserPlus size={15} />Ajouter une personne</Button></>} />
      <Tabs value={tab} onChange={setTab} tabs={[{ value: 'poles', label: 'Pôles' }, { value: 'experts', label: 'Responsables et experts' }, { value: 'modeles', label: 'Missions des offres' }]} />
      <Problem text={error} />
      {loading && !data ? <Panel><LoadingRows count={5} /></Panel> : null}
      {data && tab === 'poles' ? <Panel><ul className="divide-y divide-ink-100">{data.poles.map((p) => <PoleRow key={p.id} p={p} />)}</ul></Panel> : null}
      {data && tab === 'experts' ? <Experts poles={data.poles} onChange={refresh} /> : null}
      {tab === 'modeles' ? <Templates /> : null}
      {edit ? <PoleForm pole={edit === 'new' ? null : edit} onClose={() => setEdit(null)} onDone={refresh} /> : null}
      {member && data ? <MemberForm poles={data.poles} onClose={() => setMember(false)} onDone={refresh} /> : null}
    </div>
  )
}
function PoleRow({ p }: { p: Pole }) {
  const base = useBase()
  return (
    <li><Link to={`${base}/poles/${p.id}` as never} className="grid gap-x-6 gap-y-3 px-5 py-5 transition hover:bg-ink-50 lg:grid-cols-[minmax(0,2fr)_minmax(0,1.3fr)_minmax(0,1.4fr)] lg:items-center">
      <div className="min-w-0"><h2 className="font-display text-lg font-bold text-ink-950">{p.name}{!p.active ? <Badge className="ml-2">Désactivé</Badge> : null}</h2><p className="mt-0.5 text-sm text-ink-600">{p.description}</p></div>
      <div className="text-sm">{p.manager ? <><p className="font-semibold text-ink-900" data-no-translate>{p.manager.name}</p><p className="text-xs text-ink-500">{p.managerTitle}</p></> : <Badge tone="warning">Responsable à désigner</Badge>}<p className="mt-1 text-xs text-ink-500">{nb(p.experts, 'expert')}</p></div>
      <div className="text-sm text-ink-700"><p>{`${p.stats.active} en cours, ${p.stats.pending} à lancer`}</p>{p.stats.overdue ? <p className="text-red-700">{`${p.stats.overdue} en retard`}</p> : null}{p.workload !== null ? <Bar value={p.workload} className="mt-1.5" /> : null}</div>
    </Link></li>
  )
}

export function PoleDetailPage({ id }: { id: string }) {
  const base = useBase(), { data, loading, error, refresh, setData } = useApiResource<PoleDetail>(`${API}/poles/${encodeURIComponent(id)}`), all = useApiResource<PolesData>(`${API}/poles`)
  const [tab, setTab] = useState('ensemble'), [edit, setEdit] = useState(false), [member, setMember] = useState<Member | 'expert' | 'responsable' | null>(null), [busy, setBusy] = useState(false), [failure, setFailure] = useState('')
  if (loading && !data) return <LoadingRows count={6} />
  if (!data) return <Alert tone="danger" title="Pôle indisponible">{error}</Alert>
  async function run(work: () => Promise<PoleDetail>) { setBusy(true); setFailure(''); try { setData(await work()); void all.refresh() } catch (cause) { setFailure(errorText(cause)) } finally { setBusy(false) } }
  const reload = async () => { await Promise.all([refresh(), all.refresh()]) }
  return (
    <div className="space-y-5">
      <Link to={`${base}/poles` as never} className="inline-flex items-center gap-1.5 text-sm font-semibold text-ink-600 hover:text-ink-900"><ArrowLeft size={15} />Pôles d’expertise</Link>
      <PageHeader title={data.name} description={data.description} actions={<><Button variant="outline" onClick={() => setEdit(true)}>Modifier le pôle</Button><Button onClick={() => setMember('expert')}><UserPlus size={15} />Ajouter un expert</Button></>} />
      <Tabs value={tab} onChange={setTab} tabs={[['ensemble', 'Vue d’ensemble'], ['responsable', 'Responsable'], ['equipe', 'Équipe'], ['services', 'Services et expertises'], ['missions', 'Missions'], ['planning', 'Planning'], ['livrables', 'Livrables'], ['performance', 'Performance'], ['historique', 'Historique']].map(([value, label]) => ({ value, label }))} />
      <Problem text={failure} />
      {tab === 'ensemble' ? <><StatsPanel stats={data.stats} /><Panel><div className="space-y-4 p-5"><Prose title="Mission principale" children={data.mission} /><Facts rows={[['Responsable', data.manager?.name ?? 'À désigner'], ['Experts', data.experts], ['Charge moyenne', percent(data.workload)], ['État', data.active ? 'Actif' : 'Désactivé']]} /></div></Panel></> : null}
      {tab === 'responsable' ? <Panel title={data.managerTitle || 'Responsable du pôle'}><div className="space-y-4 p-5">
        {data.manager ? <Facts rows={[['Nom', data.manager.name], ['E-mail', data.manager.email], ['Compte', data.manager.accountReady ? 'Activé' : 'Invitation en attente']]} /> : <p className="text-sm text-ink-600">Personne ne dirige ce pôle pour le moment. Le contrôle qualité revient à la direction en attendant.</p>}
        <div className="flex flex-wrap items-end gap-3"><Field label="Désigner un responsable" className="w-72"><Select disabled={busy} value={data.manager?.id ?? ''} onChange={(e) => void run(() => call(`/poles/${data.id}/manager`, 'PUT', { userId: e.target.value || null }))}><option value="">Aucun</option>{(all.data?.managers ?? []).filter((m) => m.active).map((m) => <option key={m.id} value={m.id}>{m.poleId && m.poleId !== data.id ? `${m.name} (${m.poleName})` : m.name}</option>)}</Select></Field><Button variant="outline" onClick={() => setMember('responsable')}><UserPlus size={15} />Créer un compte responsable</Button></div>
      </div></Panel> : null}
      {tab === 'equipe' ? <Panel><MemberList members={data.team} onOpen={setMember} empty="Ajoutez les premiers experts de ce pôle." /></Panel> : null}
      {tab === 'services' ? <Panel title="Services" action={<Button size="sm" variant="outline" onClick={() => setEdit(true)}>Modifier</Button>}><div className="grid gap-6 p-5 md:grid-cols-2 xl:grid-cols-3">{data.services.map((g) => <div key={g.name}><h3 className="font-semibold text-ink-950">{g.name}</h3><ul className="mt-1.5 space-y-1 text-sm text-ink-700">{g.items.map((x) => <li key={x}>{x}</li>)}</ul></div>)}</div><div className="border-t border-ink-100 p-5"><h3 className="mb-2 font-semibold text-ink-950">Spécialisations</h3><Chips items={data.specializations} /></div></Panel> : null}
      {tab === 'missions' ? <Panel>{data.missions.length ? <ul className="divide-y divide-ink-100">{data.missions.map((m) => <MissionItem key={m.id} m={m} />)}</ul> : <EmptyBox icon={<UsersRound size={20} />} title="Aucune mission pour ce pôle" />}</Panel> : null}
      {tab === 'planning' ? <Planning tasks={data.tasks} missions={data.missions} team={data.team.filter((u) => u.active)} /> : null}
      {tab === 'livrables' ? data.deliverables.length ? <DeliverableGrid items={data.deliverables} meta={(d) => <Badge>{d.visibility}</Badge>} /> : <Panel><EmptyBox icon={<UsersRound size={20} />} title="Aucun livrable pour le moment" /></Panel> : null}
      {tab === 'performance' ? <><StatsPanel stats={data.stats} detail /><PerformanceTable rows={data.expertStats} /></> : null}
      {tab === 'historique' ? <Panel>{data.history.length ? <Timeline events={data.history.map((h, i) => ({ ...h, id: h.id ?? String(i) }))} /> : <EmptyBox icon={<UsersRound size={20} />} title="Aucun changement enregistré" />}</Panel> : null}
      {edit ? <PoleForm pole={data} onClose={() => setEdit(false)} onDone={reload} /> : null}
      {member ? <MemberForm poles={all.data?.poles ?? [data]} member={typeof member === 'object' ? member : undefined} poleId={data.id} role={typeof member === 'string' ? member : undefined} onClose={() => setMember(null)} onDone={reload} /> : null}
    </div>
  )
}

export function MemberList({ members, onOpen, empty }: { members: Member[]; onOpen?: (m: Member) => void; empty: string }) {
  if (!members.length) return <EmptyBox icon={<UsersRound size={20} />} title="Personne pour le moment" text={empty} />
  return (
    <ul className="divide-y divide-ink-100">{members.map((u) => (
      <li key={u.id} className={cn('grid gap-3 px-5 py-4 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1.6fr)_minmax(0,1.1fr)_auto] lg:items-center lg:gap-6', !u.active && 'opacity-60')}>
        <div className="flex min-w-0 items-center gap-3"><Avatar name={u.name} /><div className="min-w-0"><p className="truncate font-semibold text-ink-950" data-no-translate>{u.name}</p><p className="truncate text-xs text-ink-600" data-no-translate>{u.jobTitle}</p><p className="truncate text-xs text-ink-500" data-no-translate>{u.email}</p></div></div>
        <div className="min-w-0 text-xs text-ink-600"><p data-no-translate>{u.poleName}</p><p className="mt-1 line-clamp-2" data-no-translate>{[...u.specializations, ...u.skills].join(', ')}</p></div>
        <div><span className="flex flex-wrap gap-1.5">{!u.active ? <Badge>Désactivé</Badge> : <Badge tone={AVAILABILITY[u.availability].tone}>{AVAILABILITY[u.availability].label}</Badge>}{u.active && !u.accountReady ? <Badge tone="warning">Invitation en attente</Badge> : null}</span>{u.role === 'expert' && u.active ? <Bar value={u.workload.percent} className="mt-2" /> : null}</div>
        {onOpen ? <Button size="sm" variant="outline" onClick={() => onOpen(u)}>Modifier</Button> : null}
      </li>
    ))}</ul>
  )
}
function Experts({ poles, onChange }: { poles: Pole[]; onChange: () => Promise<void> }) {
  const { data, loading, error, refresh } = useApiResource<{ experts: Member[] }>(`${API}/experts`), [query, setQuery] = useState(''), [pole, setPole] = useState(''), [open, setOpen] = useState<Member | null>(null), [load, setLoad] = useState(false)
  const rows = (data?.experts ?? []).filter((u) => (!pole || u.poleId === pole) && matches(query, u.name, u.email, u.jobTitle, u.skills.join(' '), u.specializations.join(' ')))
  return (
    <Panel>
      <div className="flex flex-wrap items-center gap-3 border-b border-ink-100 p-4"><SearchBox value={query} onChange={setQuery} placeholder="Nom, compétence, fonction…" /><Select aria-label="Filtrer par pôle" className="w-56" value={pole} onChange={(e) => setPole(e.target.value)}><option value="">Tous les pôles</option>{poles.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</Select><Button className="ml-auto" size="sm" variant="outline" aria-pressed={load} onClick={() => setLoad(!load)}>{load ? 'Voir les profils' : 'Voir la charge'}</Button></div>
      <Problem text={error} />
      {loading && !data ? <LoadingRows /> : load ? <LoadView team={rows.filter((u) => u.role === 'expert' && u.active)} /> : <MemberList members={rows} onOpen={setOpen} empty="Utilisez « Ajouter une personne » pour créer le premier compte." />}
      {open ? <MemberForm poles={poles} member={open} onClose={() => setOpen(null)} onDone={async () => { await Promise.all([refresh(), onChange()]) }} /> : null}
    </Panel>
  )
}

function PoleForm({ pole, onClose, onDone }: { pole: Pole | null; onClose: () => void; onDone: () => Promise<unknown> }) {
  const [f, setF] = useState({ name: pole?.name ?? '', description: pole?.description ?? '', mission: pole?.mission ?? '', managerTitle: pole?.managerTitle ?? '', specializations: pole?.specializations ?? [], active: pole?.active !== false })
  const [services, setServices] = useState((pole?.services ?? []).map((g) => ({ name: g.name, items: g.items.join('\n') }))), [busy, setBusy] = useState(false), [error, setError] = useState('')
  const set = (patch: Partial<typeof f>) => setF((v) => ({ ...v, ...patch }))
  async function submit() {
    setBusy(true); setError('')
    try { await call(pole ? `/poles/${pole.id}` : '/poles', pole ? 'PATCH' : 'POST', { ...f, services: services.filter((g) => g.name.trim()).map((g) => ({ name: g.name, items: lines(g.items) })) }); await onDone(); onClose() } catch (cause) { setError(errorText(cause)) } finally { setBusy(false) }
  }
  return (
    <Modal open size="lg" onClose={onClose} title={pole ? 'Modifier le pôle' : 'Nouveau pôle'}>
      <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); void submit() }}>
        <div className="grid gap-4 sm:grid-cols-2"><Field label="Nom du pôle" required><Input required value={f.name} onChange={(e) => set({ name: e.target.value })} /></Field><Field label="Titre du responsable"><Input value={f.managerTitle} onChange={(e) => set({ managerTitle: e.target.value })} /></Field></div>
        <Field label="Description"><Textarea rows={2} value={f.description} onChange={(e) => set({ description: e.target.value })} /></Field>
        <Field label="Mission principale"><Textarea rows={2} value={f.mission} onChange={(e) => set({ mission: e.target.value })} /></Field>
        <LinesField label="Spécialisations" value={f.specializations} onChange={(specializations) => set({ specializations })} rows={5} />
        <fieldset className="space-y-3"><legend className="text-xs font-semibold text-ink-700">Services, par famille</legend>
          {services.map((g, i) => <div key={i} className="grid gap-2 sm:grid-cols-[14rem_1fr_auto]"><Input aria-label="Nom de la famille" value={g.name} onChange={(e) => setServices((all) => all.map((x, n) => (n === i ? { ...x, name: e.target.value } : x)))} /><Textarea aria-label="Services, un par ligne" rows={3} value={g.items} onChange={(e) => setServices((all) => all.map((x, n) => (n === i ? { ...x, items: e.target.value } : x)))} /><Button type="button" size="sm" variant="ghost" aria-label="Retirer cette famille" onClick={() => setServices((all) => all.filter((_, n) => n !== i))}><X size={15} /></Button></div>)}
          <Button type="button" size="sm" variant="outline" onClick={() => setServices((all) => [...all, { name: '', items: '' }])}><Plus size={14} />Ajouter une famille</Button>
        </fieldset>
        {pole ? <Checkbox label="Pôle actif" description="Un pôle désactivé ne reçoit plus de missions. Son historique reste." checked={f.active} onChange={(e) => set({ active: e.target.checked })} /> : null}
        <Problem text={error} />
        <div className="flex justify-end gap-2"><Button type="button" variant="ghost" onClick={onClose}>Annuler</Button><Button type="submit" disabled={busy}>Enregistrer</Button></div>
      </form>
    </Modal>
  )
}

/** Création et suivi d'un compte responsable ou expert : le même formulaire pour l'administration et l'Account Manager. */
export function MemberForm({ poles, member, poleId, role, onClose, onDone }: { poles: Pole[]; member?: Member; poleId?: string; role?: 'expert' | 'responsable'; onClose: () => void; onDone: () => Promise<unknown> }) {
  const [f, setF] = useState({ role: member?.role ?? role ?? 'expert', firstName: member?.firstName ?? '', lastName: member?.lastName ?? '', email: member?.email ?? '', poleId: member?.poleId ?? poleId ?? '', jobTitle: member?.jobTitle ?? '', specializations: member?.specializations ?? [], skills: member?.skills ?? [], availability: member?.availability ?? 'disponible', availabilityNote: member?.availabilityNote ?? '', weeklyHours: String(member?.weeklyHours ?? 40) })
  const [busy, setBusy] = useState(false), [error, setError] = useState(''), [warn, setWarn] = useState(''), [delivery, setDelivery] = useState<Delivery | null>(null), [sent, setSent] = useState(false)
  const set = (patch: Partial<typeof f>) => setF((v) => ({ ...v, ...patch })), pole = poles.find((p) => p.id === f.poleId)
  const options = [...new Set([...(pole?.specializations ?? []), ...f.specializations])]
  async function run(work: () => Promise<void>) { setBusy(true); setError(''); try { await work() } catch (cause) { const e = cause as { code?: string }; if (e.code === 'ACTIVE_MISSIONS') setWarn(errorText(cause)); else setError(errorText(cause)) } finally { setBusy(false) } }
  const received = (d: Delivery) => { if (d.sent) setSent(true); else setDelivery(d) }
  const submit = () => run(async () => {
    const { role: kind, email, ...rest } = f, body = { ...rest, weeklyHours: Number(f.weeklyHours) }
    if (member) { await call(`/experts/${member.id}`, 'PATCH', body); await onDone(); onClose() } else { const r = await call<{ delivery: Delivery }>('/experts', 'POST', { ...body, role: kind, email }); await onDone(); received(r.delivery) }
  })
  const toggle = (confirm = false) => run(async () => { await call(`/experts/${member!.id}`, 'PATCH', { active: !member!.active, confirm }); await onDone(); onClose() })
  if (delivery || sent) return <InviteResult email={f.email} delivery={delivery} onClose={onClose} />
  return (
    <Modal open size="lg" onClose={onClose} title={member ? member.name : f.role === 'responsable' ? 'Nouveau responsable de pôle' : 'Nouvel expert'} description={member ? undefined : 'La personne reçoit un lien pour créer elle-même son mot de passe.'}>
      <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); void submit() }}>
        <div className="grid gap-4 sm:grid-cols-2">
          {!member ? <Field label="Rôle"><Select value={f.role} onChange={(e) => set({ role: e.target.value as 'expert' | 'responsable' })}><option value="expert">Expert</option><option value="responsable">Responsable de pôle</option></Select></Field> : null}
          <Field label="Pôle" required hint={member && f.poleId !== member.poleId ? 'Le transfert garde tout l’historique.' : undefined}><Select required value={f.poleId} onChange={(e) => set({ poleId: e.target.value })}><option value="">Choisir</option>{poles.filter((p) => p.active || p.id === f.poleId).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</Select></Field>
          <Field label="Prénom" required><Input required value={f.firstName} onChange={(e) => set({ firstName: e.target.value })} /></Field><Field label="Nom" required><Input required value={f.lastName} onChange={(e) => set({ lastName: e.target.value })} /></Field>
          <Field label="E-mail" required><Input type="email" required disabled={Boolean(member)} value={f.email} onChange={(e) => set({ email: e.target.value })} /></Field>
          <Field label="Fonction" required={f.role === 'expert'}><Input required={f.role === 'expert'} list="fonctions" value={f.jobTitle} onChange={(e) => set({ jobTitle: e.target.value })} /><datalist id="fonctions">{(pole?.specializations ?? []).map((s) => <option key={s} value={s} />)}</datalist></Field>
          <Field label="Disponibilité"><Select value={f.availability} onChange={(e) => set({ availability: e.target.value as Availability })}>{Object.entries(AVAILABILITY).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}</Select></Field>
          <Field label="Heures par semaine"><Input type="number" min={1} max={60} value={f.weeklyHours} onChange={(e) => set({ weeklyHours: e.target.value })} /></Field>
        </div>
        <Field label="Précision sur la disponibilité"><Input value={f.availabilityNote} onChange={(e) => set({ availabilityNote: e.target.value })} placeholder="Congés du 3 au 10, mi-temps…" /></Field>
        {options.length ? <Picks label="Spécialisations" options={options.map((s) => ({ value: s, label: s }))} value={f.specializations} onChange={(specializations) => set({ specializations })} /> : null}
        <LinesField label="Compétences" value={f.skills} onChange={(skills) => set({ skills })} hint="Une compétence par ligne." />
        <Problem text={error} />
        {warn ? <Alert tone="warning" title="Missions en cours">{warn}<div className="mt-3"><Button type="button" size="sm" variant="danger" disabled={busy} onClick={() => void toggle(true)}>Désactiver quand même</Button></div></Alert> : null}
        <div className="flex flex-wrap justify-end gap-2">
          {member ? <span className="mr-auto flex flex-wrap gap-2"><Button type="button" variant="ghost" disabled={busy} onClick={() => void toggle()}>{member.active ? 'Désactiver le compte' : 'Réactiver le compte'}</Button>{member.active && !member.accountReady ? <Button type="button" variant="ghost" disabled={busy} onClick={() => void run(async () => received((await call<{ delivery: Delivery }>(`/experts/${member.id}/invite`, 'POST')).delivery))}>Renvoyer l’invitation</Button> : null}</span> : null}
          <Button type="button" variant="outline" onClick={onClose}>Annuler</Button><Button type="submit" disabled={busy}>{member ? 'Enregistrer' : 'Créer et inviter'}</Button>
        </div>
      </form>
    </Modal>
  )
}
function InviteResult({ email, delivery, onClose }: { email: string; delivery: Delivery | null; onClose: () => void }) {
  const [copied, setCopied] = useState(false)
  return (
    <Modal open onClose={onClose} title={delivery ? 'Compte créé, e-mail non envoyé' : 'Invitation envoyée'}>
      <div className="space-y-4 text-sm text-ink-700">
        {delivery?.setupUrl ? <><p>Transmettez ce lien personnel à cette personne seulement, par un canal sûr. Il est valable 48 heures et ne sert qu’une fois.</p><code className="block break-all rounded-xl border border-ink-100 bg-ink-50 p-3 text-xs" data-no-translate>{delivery.setupUrl}</code></> : <p data-no-translate>{email}</p>}
        <div className="flex justify-end gap-2">{delivery?.setupUrl ? <Button variant="outline" onClick={() => void navigator.clipboard?.writeText(delivery.setupUrl!).then(() => setCopied(true))}>{copied ? 'Lien copié' : 'Copier le lien'}</Button> : null}<Button onClick={onClose}>Terminé</Button></div>
      </div>
    </Modal>
  )
}

/* ---------- Modèles de mission reliés aux offres ---------- */
type TemplatesData = { templates: Template[]; poles: { id: string; name: string; specializations: string[] }[] }
function Templates() {
  const { data, loading, error, refresh } = useApiResource<TemplatesData>(`${API}/templates`), [open, setOpen] = useState<Template | 'new' | null>(null)
  return (
    <Panel title="Missions créées à l’activation d’une offre" description="Un changement ici concerne les prochaines activations. Les missions déjà créées ne bougent pas." action={<Button size="sm" onClick={() => setOpen('new')}><Plus size={14} />Ajouter une mission</Button>}>
      <Problem text={error} />
      {loading && !data ? <LoadingRows /> : <ul className="divide-y divide-ink-100">{(data?.templates ?? []).map((t) => (
        <li key={t.id} className={cn('flex flex-wrap items-center gap-x-6 gap-y-2 px-5 py-4', !t.active && 'opacity-60')}>
          <div className="min-w-0 flex-1 basis-72"><p className="font-semibold text-ink-950">{t.title}</p><p className="text-xs text-ink-500">{[data?.poles.find((p) => p.id === t.poleId)?.name, nb(t.tasks.length, 'tâche'), t.durationDays ? `${t.durationDays} jours` : null].filter(Boolean).join(' · ')}</p></div>
          <Chips items={t.offerCodes} tone="brand" />{!t.active ? <Badge>Désactivée</Badge> : null}{t.contentStatus === 'a_valider' ? <Badge tone="warning">Contenu à préciser</Badge> : null}<Button size="sm" variant="outline" onClick={() => setOpen(t)}>Modifier</Button>
        </li>
      ))}</ul>}
      {open && data ? <TemplateForm template={open === 'new' ? null : open} poles={data.poles} onClose={() => setOpen(null)} onDone={refresh} /> : null}
    </Panel>
  )
}
function TemplateForm({ template, poles, onClose, onDone }: { template: Template | null; poles: TemplatesData['poles']; onClose: () => void; onDone: () => Promise<unknown> }) {
  const [f, setF] = useState({ title: template?.title ?? '', description: template?.description ?? '', objectives: template?.objectives ?? '', poleId: template?.poleId ?? '', expertise: template?.expertise ?? [], deliverables: template?.deliverables ?? [], durationDays: template?.durationDays ? String(template.durationDays) : '', priority: template?.priority ?? 'normale' as Priority, validation: template?.validation ?? '', weight: String(template?.weight ?? 1), needsChoice: template?.needsChoice ?? false, finalizationRequired: template?.finalizationRequired !== false, offerCodes: template?.offerCodes ?? [], active: template?.active !== false })
  const [tasks, setTasks] = useState((template?.tasks ?? []).map((t) => ({ title: t.title, hours: t.estimateHours ? String(t.estimateHours) : '', weight: String(t.weight ?? 1), after: t.dependsOn[0] ?? -1, rest: t }))), [busy, setBusy] = useState(false), [error, setError] = useState('')
  const set = (patch: Partial<typeof f>) => setF((v) => ({ ...v, ...patch })), setTask = (i: number, patch: Partial<(typeof tasks)[number]>) => setTasks((all) => all.map((t, n) => (n === i ? { ...t, ...patch } : t)))
  async function submit() {
    setBusy(true); setError('')
    try {
      await call(template ? `/templates/${template.id}` : '/templates', template ? 'PATCH' : 'POST', { ...f, durationDays: f.durationDays ? Number(f.durationDays) : null, weight: Number(f.weight) || 1, tasks: tasks.filter((t) => t.title.trim()).map((t) => ({ ...t.rest, title: t.title, estimateHours: t.hours ? Number(t.hours) : null, weight: Number(t.weight) || 1, dependsOn: t.after >= 0 ? [t.after] : [] })) })
      await onDone(); onClose()
    } catch (cause) { setError(errorText(cause)) } finally { setBusy(false) }
  }
  const remove = (i: number) => setTasks((all) => all.filter((_, n) => n !== i).map((t) => ({ ...t, after: t.after === i ? -1 : t.after > i ? t.after - 1 : t.after })))
  return (
    <Modal open size="lg" onClose={onClose} title={template ? 'Modifier la mission de l’offre' : 'Nouvelle mission d’offre'}>
      <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); void submit() }}>
        <div className="grid gap-4 sm:grid-cols-2"><Field label="Titre" required><Input required value={f.title} onChange={(e) => set({ title: e.target.value })} /></Field><Field label="Pôle responsable" required><Select required value={f.poleId} onChange={(e) => set({ poleId: e.target.value })}><option value="">Choisir</option>{poles.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</Select></Field></div>
        <Picks label="Offres qui contiennent cette mission" options={['BASIQUE', 'PRO', 'PERFORMANCE'].map((c) => ({ value: c, label: c }))} value={f.offerCodes} onChange={(offerCodes) => set({ offerCodes })} />
        <Field label="Description"><Textarea rows={2} value={f.description} onChange={(e) => set({ description: e.target.value })} /></Field><Field label="Objectifs"><Textarea rows={2} value={f.objectives} onChange={(e) => set({ objectives: e.target.value })} /></Field>
        <div className="grid gap-4 sm:grid-cols-3"><Field label="Durée en jours"><Input type="number" min={1} value={f.durationDays} onChange={(e) => set({ durationDays: e.target.value })} /></Field><Field label="Priorité"><Select value={f.priority} onChange={(e) => set({ priority: e.target.value as Priority })}>{Object.entries(PRIORITY).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}</Select></Field><Field label="Poids dans l’offre" hint="Une mission de poids 3 compte trois fois plus."><Input type="number" min={0.1} step={0.1} value={f.weight} onChange={(e) => set({ weight: e.target.value })} /></Field></div>
        <div className="grid gap-4 sm:grid-cols-2"><LinesField label="Livrables attendus" value={f.deliverables} onChange={(deliverables) => set({ deliverables })} /><LinesField label="Expertises nécessaires" value={f.expertise} onChange={(expertise) => set({ expertise })} /></div>
        <Field label="Exigences de validation"><Textarea rows={2} value={f.validation} onChange={(e) => set({ validation: e.target.value })} /></Field>
        <fieldset className="space-y-2"><legend className="mb-1 text-xs font-semibold text-ink-700">Tâches créées avec la mission</legend>
          {tasks.map((t, i) => <div key={i} className="grid grid-cols-2 gap-2 rounded-xl border border-ink-100 p-3 sm:grid-cols-[1fr_6rem_5rem_11rem_auto]"><Input className="col-span-2 sm:col-span-1" aria-label="Titre de la tâche" placeholder="Titre" value={t.title} onChange={(e) => setTask(i, { title: e.target.value })} /><Input aria-label="Heures estimées" placeholder="Heures" type="number" min={0} step={0.5} value={t.hours} onChange={(e) => setTask(i, { hours: e.target.value })} /><Input aria-label="Poids" type="number" min={0.1} step={0.1} value={t.weight} onChange={(e) => setTask(i, { weight: e.target.value })} /><Select aria-label="Commence après" value={t.after} onChange={(e) => setTask(i, { after: Number(e.target.value) })}><option value={-1}>Sans attente</option>{tasks.slice(0, i).map((p, n) => <option key={n} value={n}>{`Après : ${p.title || n + 1}`}</option>)}</Select><Button type="button" size="sm" variant="ghost" aria-label="Retirer la tâche" onClick={() => remove(i)}><X size={15} /></Button></div>)}
          <Button type="button" size="sm" variant="outline" onClick={() => setTasks((all) => [...all, { title: '', hours: '', weight: '1', after: -1, rest: { title: '', estimateHours: null, weight: 1, dependsOn: [] } }])}><Plus size={14} />Ajouter une tâche</Button>
        </fieldset>
        <Checkbox label="Le client choisit d’abord entre deux propositions, A et B" checked={f.needsChoice} onChange={(e) => set({ needsChoice: e.target.checked })} />
        {f.needsChoice ? <Checkbox label="Livrables finaux à produire après le choix du client" checked={f.finalizationRequired} onChange={(e) => set({ finalizationRequired: e.target.checked })} /> : null}
        {template ? <Checkbox label="Mission active" checked={f.active} onChange={(e) => set({ active: e.target.checked })} /> : null}
        <Problem text={error} />
        <div className="flex justify-end gap-2"><Button type="button" variant="ghost" onClick={onClose}>Annuler</Button><Button type="submit" disabled={busy || !f.poleId}>Enregistrer</Button></div>
      </form>
    </Modal>
  )
}
