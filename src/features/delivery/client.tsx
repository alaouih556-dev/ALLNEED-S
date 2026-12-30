import { useState, type ReactNode } from 'react'
import { Link, useNavigate } from '@tanstack/react-router'
import { ArrowLeft, Briefcase, Check, Plus, Star } from 'lucide-react'
import { PageHeader } from '@/components/layouts'
import { EmptyBox, LoadingRows, Panel } from '@/components/admin-kit'
import { Alert, Badge, Button, Checkbox, Field, Input, Modal, Select, Tabs, Textarea } from '@/components/ui'
import { useApiResource } from '@/lib/useApiResource'
import { dateTime, dayShort, errorText, localDay, mad, newKey } from '@/features/journey/core'
import { cn } from '@/lib/utils'
import { Bar, Bullets, DateField, Facts, FileLine, KIND_LABEL, Problem, Prose, ReasonModal, Steps, Timeline, UploadButton } from './bits'
import { API, call, clientTone, lines, nb, uploadFile, useMission, type Act, type ClientHome, type ClientMission, type Deliverable, type FileRef, type Proposal } from './core'
import { CompareTable, DeliverableGrid, Lightbox, ProposalView } from './media'
import { FEEDBACK_STATUS, openFile } from './mission'
import { FinancePanel, QuoteHistory, QuoteView } from './quotes'

/** Ce que le client doit faire, en une phrase. */
const TODO: Record<string, string> = { attente_infos: 'Nous avons besoin d’une précision de votre part', devis_disponible: 'Lisez votre devis et répondez', attente_acompte: 'Réglez l’acompte pour lancer la mission', propositions: 'Comparez les deux propositions et choisissez', livrables: 'Vérifiez vos livrables et validez' }
/** Ce que fait l'équipe quand rien n'attend le client. */
const TEAM: Record<number, string> = { 1: 'Votre équipe prépare la mission', 2: 'Votre équipe travaille sur la mission', 4: 'Mission terminée' }
const CLOSED = ['terminee', 'annulee']

export function ClientMissions() {
  const { data, loading, error } = useApiResource<ClientHome>(`${API}/missions`), [tab, setTab] = useState('offres'), [request, setRequest] = useState(false)
  if (!data) return <><PageHeader title="Missions" />{loading ? <Panel><LoadingRows count={5} /></Panel> : <Alert tone="danger" title="Missions indisponibles">{error}</Alert>}</>
  const live = data.missions.filter((m) => !CLOSED.includes(m.status)), custom = live.filter((m) => m.source === 'CUSTOM'), history = data.missions.filter((m) => CLOSED.includes(m.status)), waiting = live.filter((m) => TODO[m.status])
  return (
    <div className="space-y-5">
      <PageHeader title="Missions" description="Le travail de votre équipe ALLNEEDS, de la préparation à votre validation." />
      {waiting.length ? <Panel title="Votre réponse est attendue"><ul className="divide-y divide-ink-100">{waiting.map((m) => <li key={m.id}><Link to={`/app/missions/${m.id}` as never} className="flex flex-wrap items-center gap-3 px-5 py-4 hover:bg-ink-50"><span className="min-w-0 flex-1 basis-60"><b className="block text-ink-950">{TODO[m.status]}</b><span className="text-sm text-ink-600">{m.title}</span></span><Badge tone={clientTone(m.status)}>{m.statusLabel}</Badge></Link></li>)}</ul></Panel> : null}
      <div className="flex justify-end">{data.canRequest ? <Button onClick={() => setRequest(true)}><Plus size={15} />Demander une mission personnalisée</Button> : null}</div>
      <Tabs value={tab} onChange={setTab} tabs={[{ value: 'offres', label: 'Missions incluses dans mes offres', count: live.length - custom.length }, { value: 'perso', label: 'Missions personnalisées', count: custom.length }, { value: 'historique', label: 'Historique', count: history.length }]} />
      {tab === 'offres' ? data.offers.length ? data.offers.map((o) => (
        <Panel key={o.id} title={`Offre ${o.name ?? ''}`} description={o.activatedAt ? `Activée le ${dayShort(o.activatedAt)}` : undefined}>
          <div className="grid gap-4 border-b border-ink-100 p-5 md:grid-cols-[minmax(0,1.4fr)_minmax(0,2fr)] md:items-center"><Bar value={o.progress} /><p className="text-sm text-ink-600">{`${nb(o.total, 'mission')} : ${nb(o.active, 'ouverte')}, ${nb(o.completed, 'terminée')}, ${o.awaiting} à valider`}</p></div>
          <Cards rows={live.filter((m) => m.offerRecordId === o.id)} empty="Toutes les missions de cette offre sont terminées." />
        </Panel>)) : <Panel><EmptyBox icon={<Briefcase size={20} />} title="Vos missions arrivent" text="Elles s’affichent dès que votre offre est activée." /></Panel> : null}
      {tab === 'perso' ? <Panel>{custom.length ? <Cards rows={custom} empty="" /> : <EmptyBox icon={<Briefcase size={20} />} title="Aucune mission personnalisée" text="Un besoin en dehors de votre offre ? Décrivez-le : vous recevez un devis avant tout travail." action={data.canRequest ? <Button onClick={() => setRequest(true)}>Demander une mission personnalisée</Button> : null} />}</Panel> : null}
      {tab === 'historique' ? <Panel>{history.length ? <Cards rows={history} empty="" /> : <EmptyBox icon={<Briefcase size={20} />} title="Aucune mission terminée" text="Vos missions validées restent consultables ici, avec leurs livrables." />}</Panel> : null}
      {request ? <RequestForm poles={data.poles} onClose={() => setRequest(false)} /> : null}
    </div>
  )
}
function Cards({ rows, empty }: { rows: ClientMission[]; empty: string }) {
  if (!rows.length) return <p className="p-5 text-sm text-ink-600">{empty}</p>
  return (
    <ul className="divide-y divide-ink-100">{rows.map((m) => (
      <li key={m.id}><Link to={`/app/missions/${m.id}` as never} className="grid gap-x-6 gap-y-3 px-5 py-5 transition hover:bg-ink-50 lg:grid-cols-[minmax(0,2fr)_minmax(0,1.2fr)_minmax(0,1.2fr)] lg:items-center">
        <div className="min-w-0"><h3 className="font-display text-lg font-bold text-ink-950">{m.title}</h3><p className="mt-0.5 line-clamp-2 text-sm text-ink-600">{m.description}</p>{m.poles.length ? <p className="mt-1 text-xs text-ink-500">{m.poles.join(', ')}</p> : null}</div>
        <div><span className="flex flex-wrap gap-1.5"><Badge tone={clientTone(m.status)}>{m.statusLabel}</Badge>{m.paused ? <Badge>En pause</Badge> : null}{m.quote ? <Badge>{`Devis : ${mad(m.quote.total)}`}</Badge> : null}</span>{m.deliverableKinds?.length ? <p className="mt-2 text-xs text-ink-600">{`Livrables : ${m.deliverableKinds.map((k) => KIND_LABEL[k]).join(', ')}`}</p> : null}</div>
        <div><Steps compact step={m.step} /><p className="mt-1 text-xs text-ink-500">{m.completedAt ? `Terminée le ${dayShort(m.completedAt)}` : m.dueDate ? `Échéance : ${dayShort(m.dueDate)}` : `Mise à jour le ${dayShort(m.updatedAt)}`}</p></div>
      </Link></li>
    ))}</ul>
  )
}
function RequestForm({ poles, onClose }: { poles: { id: string; name: string }[]; onClose: () => void }) {
  const nav = useNavigate(), [key] = useState(newKey), [f, setF] = useState({ title: '', domain: '', description: '', objectives: '', outcome: '', wishedDate: '', budget: '', links: '', instructions: '' }), [files, setFiles] = useState<File[]>([]), [busy, setBusy] = useState(''), [error, setError] = useState(''), set = (patch: Partial<typeof f>) => setF((v) => ({ ...v, ...patch }))
  async function submit() {
    setBusy('Envoi…'); setError('')
    try {
      const m = await call<{ id: string }>('/missions', 'POST', { ...f, key, links: lines(f.links), wishedDate: f.wishedDate || null, budget: f.budget ? Number(f.budget) : null })
      const failed: string[] = []
      for (const [i, file] of files.entries()) { setBusy(`Fichier ${i + 1} sur ${files.length}`); await uploadFile(m.id, file, 'request').catch(() => failed.push(file.name)) }
      if (failed.length) window.alert(`Demande envoyée. Ces fichiers n’ont pas pu être joints : ${failed.join(', ')}. Ajoutez-les depuis la mission ou partagez un lien.`)
      void nav({ to: `/app/missions/${m.id}` as never })
    } catch (cause) { setError(errorText(cause)); setBusy('') }
  }
  return (
    <Modal open size="lg" onClose={onClose} title="Demander une mission personnalisée" description="Nous étudions votre demande et vous envoyons un devis. Rien ne démarre sans votre accord.">
      <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); void submit() }}>
        <div className="grid gap-4 sm:grid-cols-2"><Field label="Titre de la mission" required><Input required maxLength={160} value={f.title} onChange={(e) => set({ title: e.target.value })} /></Field><Field label="Domaine"><Select value={f.domain} onChange={(e) => set({ domain: e.target.value })}><option value="">Je ne sais pas</option>{poles.map((p) => <option key={p.id} value={p.name}>{p.name}</option>)}</Select></Field></div>
        <Field label="Décrivez votre besoin" required><Textarea required rows={4} value={f.description} onChange={(e) => set({ description: e.target.value })} /></Field>
        <div className="grid gap-4 sm:grid-cols-2"><Field label="Vos objectifs"><Textarea rows={3} value={f.objectives} onChange={(e) => set({ objectives: e.target.value })} /></Field><Field label="Le résultat attendu"><Textarea rows={3} value={f.outcome} onChange={(e) => set({ outcome: e.target.value })} /></Field><DateField label="Date souhaitée" min={localDay()} value={f.wishedDate} onChange={(wishedDate) => set({ wishedDate })} /><Field label="Budget en MAD" hint="Facultatif."><Input type="number" min={0} value={f.budget} onChange={(e) => set({ budget: e.target.value })} /></Field></div>
        <Field label="Liens de référence" hint="Un lien par ligne : site, dossier partagé, exemple."><Textarea rows={2} value={f.links} onChange={(e) => set({ links: e.target.value })} placeholder="https://" /></Field><Field label="Instructions particulières"><Textarea rows={2} value={f.instructions} onChange={(e) => set({ instructions: e.target.value })} /></Field>
        <Field label="Fichiers" hint={files.length ? files.map((x) => x.name).join(', ') : 'Images, documents, vidéos.'}><Input type="file" multiple onChange={(e) => setFiles([...(e.target.files ?? [])])} /></Field>
        <Problem text={error} /><div className="flex justify-end gap-2"><Button type="button" variant="ghost" onClick={onClose}>Annuler</Button><Button type="submit" disabled={Boolean(busy)}>{busy || 'Envoyer la demande'}</Button></div>
      </form>
    </Modal>
  )
}

interface P { m: ClientMission; act: Act; busy: boolean; error: string }
export function ClientMissionPage({ id }: { id: string }) {
  const { data: m, loading, error, act, busy, actionError, refresh } = useMission<ClientMission>(id), [tab, setTab] = useState(''), back = <Link to={'/app/missions' as never} className="inline-flex items-center gap-1.5 text-sm font-semibold text-ink-600 hover:text-ink-900"><ArrowLeft size={15} />Mes missions</Link>
  if (loading && !m) return <LoadingRows count={6} />
  if (!m) return <div className="space-y-4">{back}<Alert tone="warning" title="Cette mission n’est pas accessible">{error}</Alert></div>
  const p: P = { m, act, busy, error: actionError }, c = m.can!, proposals = m.proposals ?? [], finals = m.finals ?? [], quotes = m.quotes ?? []
  const tabs = [{ value: 'suivi', label: 'Suivi', show: true }, { value: 'devis', label: 'Devis et paiement', show: quotes.length > 0 }, { value: 'propositions', label: 'Propositions', show: proposals.length > 0 }, { value: 'livrables', label: 'Livrables', show: finals.length > 0 }, { value: 'retours', label: 'Mes retours', show: Boolean(m.feedback?.length) }, { value: 'echanges', label: 'Échanges', show: true }, { value: 'historique', label: 'Historique', show: true }].filter((t) => t.show)
  const auto = ['devis_disponible', 'attente_acompte'].includes(m.status) ? 'devis' : finals.length && m.phase === 'final' ? 'livrables' : proposals.length ? 'propositions' : 'suivi', current = tabs.some((t) => t.value === tab) ? tab : auto
  return (
    <div className="space-y-5">
      {back}
      <PageHeader title={m.title} description={[m.offerName ? `Offre ${m.offerName}` : 'Mission personnalisée', ...m.poles].join(' · ')} />
      <Panel><div className="space-y-5 p-5"><Steps step={m.step} /><div><p className="font-display text-xl font-bold text-ink-950">{TODO[m.status] ?? TEAM[m.step] ?? m.statusLabel}</p>{TODO[m.status] ? <p className="mt-1 text-sm text-ink-600">{c.decide ? 'C’est à vous d’agir.' : 'Les décisions reviennent au dirigeant de l’entreprise. Vous pouvez lire et commenter.'}</p> : m.waiting === 'team' ? <p className="mt-1 text-sm text-ink-600">Rien à faire de votre côté. Vous êtes prévenu dès que c’est prêt.</p> : null}<span className="mt-3 flex flex-wrap items-center gap-1.5"><Badge tone={clientTone(m.status)}>{m.statusLabel}</Badge>{m.paused ? <Badge>En pause</Badge> : null}<span className="text-xs text-ink-600">{m.dueDate ? `Échéance : ${dayShort(m.dueDate)}` : 'Échéance à définir'}</span></span></div></div></Panel>
      <Problem text={actionError} />
      {m.infoRequest ? <InfoAnswer {...p} refresh={refresh} /> : null}
      {m.status === 'terminee' ? <Rating {...p} /> : null}
      <Tabs value={current} onChange={setTab} tabs={tabs} />
      {current === 'suivi' ? <Follow m={m} refresh={refresh} /> : null}
      {current === 'devis' ? <Quote {...p} /> : null}
      {current === 'propositions' ? <Choice {...p} /> : null}
      {current === 'livrables' ? <FinalReview {...p} /> : null}
      {current === 'retours' ? <Panel><ul className="divide-y divide-ink-100">{m.feedback!.map((f) => <li key={f.id} className="space-y-1.5 px-5 py-4 text-sm"><p className="flex flex-wrap items-center gap-2"><Badge tone={FEEDBACK_STATUS[f.status].tone}>{f.status === 'ouvert' ? 'En cours' : FEEDBACK_STATUS[f.status].label}</Badge><span className="text-xs text-ink-500">{[f.slot === 'FINAL' ? 'Livrables' : `Proposition ${f.slot} v${f.version}`, f.deliverableTitle, dateTime(f.at)].filter(Boolean).join(' · ')}</span></p><p className="max-w-prose whitespace-pre-line text-ink-900" data-no-translate>{f.text}</p>{f.response ? <p className="max-w-prose whitespace-pre-line text-ink-600" data-no-translate>{`ALLNEEDS : ${f.response}`}</p> : null}{f.extraMissionId ? <Link to={`/app/missions/${f.extraMissionId}` as never} className="text-xs font-semibold text-brand-700">Voir la demande complémentaire</Link> : null}</li>)}</ul></Panel> : null}
      {current === 'echanges' ? <Messages {...p} /> : null}
      {current === 'historique' ? <Panel><Timeline events={m.events ?? []} /></Panel> : null}
    </div>
  )
}
function Follow({ m, refresh }: { m: ClientMission; refresh: () => Promise<void> }) {
  const [view, setView] = useState<FileRef | null>(null), r = m.request
  return (
    <div className="grid items-start gap-5 xl:grid-cols-2">
      <Panel title="La mission"><div className="space-y-5 p-5"><Prose title="Description" children={m.description} /><Prose title="Objectifs" children={m.objectives} /><Bullets title="Livrables attendus" items={m.expectedDeliverables ?? []} />{r ? <><Prose title="Résultat attendu" children={r.outcome} /><Facts rows={[['Date souhaitée', r.wishedDate ? dayShort(r.wishedDate) : null], ['Budget', r.budget === null ? null : mad(r.budget)]]} /></> : null}{m.infoAnswers?.map((a, i) => <Prose key={i} title={a.question} children={a.answer} />)}</div></Panel>
      {m.source === 'CUSTOM' ? <Panel title="Vos fichiers" action={m.can?.upload ? <UploadButton multiple missionId={m.id} purpose="request" onFiles={refresh} /> : null}><div className="space-y-2 p-5">{m.files?.length ? m.files.map((f) => <FileLine key={f.id} f={f} onOpen={() => openFile(f, setView)} />) : <p className="text-sm text-ink-600">Aucun fichier joint.</p>}{r?.links.map((l) => <a key={l.url} href={l.url} target="_blank" rel="noopener noreferrer" className="block break-all text-sm font-semibold text-brand-700" data-no-translate>{l.url}</a>)}</div></Panel> : null}
      {view ? <Lightbox items={[view]} index={0} onClose={() => setView(null)} /> : null}
    </div>
  )
}
function InfoAnswer({ m, act, busy, refresh }: P & { refresh: () => Promise<void> }) {
  const [answer, setAnswer] = useState('')
  return <Panel title="Question de votre équipe"><form className="space-y-3 p-5" onSubmit={async (e) => { e.preventDefault(); if (await act('info/answer', { answer })) setAnswer('') }}><p className="max-w-prose whitespace-pre-line text-ink-900" data-no-translate>{m.infoRequest!.question}</p><Field label="Votre réponse" required><Textarea required rows={3} value={answer} onChange={(e) => setAnswer(e.target.value)} /></Field><div className="flex flex-wrap items-center justify-end gap-2"><UploadButton multiple size="md" missionId={m.id} purpose="request" label="Joindre un fichier" onFiles={refresh} /><Button type="submit" disabled={busy || !answer.trim()}>Envoyer ma réponse</Button></div></form></Panel>
}
function Quote({ m, act, busy }: P) {
  const [q, ...old] = m.quotes!, [ask, setAsk] = useState<'refuse' | 'change' | 'accept' | null>(null)
  return (
    <div className="space-y-5">
      <Panel><QuoteView q={q} />{m.can!.answerQuote ? <div className="flex flex-wrap justify-end gap-2 border-t border-ink-100 p-4"><Button variant="ghost" onClick={() => setAsk('refuse')}>Refuser</Button><Button variant="outline" onClick={() => setAsk('change')}>Demander une modification</Button><Button onClick={() => setAsk('accept')}>Accepter le devis</Button></div> : null}</Panel>
      {m.finance ? <FinancePanel finance={m.finance} payments={m.payments ?? []} act={act} busy={busy} missionId={m.id} /> : null}
      <QuoteHistory quotes={old} />
      {ask === 'accept' ? <Confirm title="Accepter ce devis ?" submit="Accepter le devis" busy={busy} onClose={() => setAsk(null)} onConfirm={() => act(`quotes/${q.id}/accept`)}><p>{`Total : ${mad(q.total)}.`}{q.depositAmount ? ` ${`Un acompte de ${mad(q.depositAmount)} lance la mission.`}` : ''}</p></Confirm> : null}
      {ask === 'refuse' || ask === 'change' ? <ReasonModal title={ask === 'refuse' ? 'Refuser le devis' : 'Demander une modification'} label={ask === 'refuse' ? 'Pourquoi ?' : 'Que faut-il changer ?'} submit="Envoyer" onClose={() => setAsk(null)} onSubmit={(note) => act(`quotes/${q.id}/${ask}`, { note })} /> : null}
    </div>
  )
}
function Confirm({ title, submit, busy, children, onClose, onConfirm, disabled }: { title: string; submit: string; busy: boolean; children: ReactNode; onClose: () => void; onConfirm: () => Promise<boolean>; disabled?: boolean }) {
  return <Modal open onClose={onClose} title={title}><div className="space-y-5 text-sm text-ink-800">{children}<div className="flex justify-end gap-2"><Button variant="ghost" onClick={onClose}>Annuler</Button><Button disabled={busy || disabled} onClick={async () => { await onConfirm(); onClose() }}>{submit}</Button></div></div></Modal>
}
type Draft = { slot: string; versionId?: string; deliverableId?: string; about: string; text: string }
/** Comparaison des propositions, retours précis et choix. */
function Choice({ m, act, busy }: P) {
  const list = m.proposals!, [view, setView] = useState<string>(m.selectedSlot ?? 'compare'), [ask, setAsk] = useState<Proposal | null>(null), [drafts, setDrafts] = useState<Draft[]>([]), [target, setTarget] = useState<Omit<Draft, 'text'> | null>(null), [reject, setReject] = useState(false), [version, setVersion] = useState<Proposal | null>(null)
  const a = list.find((p) => p.slot === 'A'), b = list.find((p) => p.slot === 'B'), shown = list.find((p) => p.slot === view), can = m.can!, choosing = can.feedback && m.phase === 'propositions' && !m.selectedSlot
  const comment = (p: Proposal, d?: Deliverable) => setTarget({ slot: p.slot, versionId: p.id, deliverableId: d?.id, about: [`Proposition ${p.slot}`, d?.title].filter(Boolean).join(' · ') })
  const send = async () => { if (await act('feedback', { items: drafts })) setDrafts([]) }
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Affichage">{[...(a && b ? [['compare', 'Comparer']] : []), ...list.map((p) => [p.slot, `Proposition ${p.slot}`])].map(([v, label]) => <Button key={v} size="sm" variant={view === v ? 'dark' : 'outline'} aria-pressed={view === v} onClick={() => setView(v)}>{label}</Button>)}
        {m.history?.length ? <Select aria-label="Versions précédentes" className="ml-auto w-56" value="" onChange={(e) => setVersion(m.history!.find((p) => p.id === e.target.value) ?? null)}><option value="">Versions précédentes</option>{m.history.map((p) => <option key={p.id} value={p.id}>{`Proposition ${p.slot}, version ${p.version}`}</option>)}</Select> : null}</div>
      {drafts.length ? <Panel title="Vos modifications à envoyer" action={<Button size="sm" disabled={busy} onClick={() => void send()}>Envoyer mes retours</Button>}><ul className="divide-y divide-ink-100">{drafts.map((d, i) => <li key={i} className="flex items-start gap-3 px-5 py-3 text-sm"><span className="min-w-0 flex-1" data-no-translate><b>{d.about}</b><span className="block whitespace-pre-line text-ink-700">{d.text}</span></span><Button size="sm" variant="ghost" onClick={() => setDrafts((all) => all.filter((_, n) => n !== i))}>Retirer</Button></li>)}</ul></Panel> : null}
      {view === 'compare' && a && b ? <><CompareTable a={a} b={b} /><div className="flex flex-wrap justify-center gap-3">{[a, b].map((p) => <Button key={p.id} variant="outline" onClick={() => setView(p.slot)}>{`Découvrir la proposition ${p.slot}`}</Button>)}</div></> : null}
      {shown ? <Panel><div className="p-5 sm:p-8"><ProposalView p={shown} itemAction={choosing ? (d) => <Button size="sm" variant="ghost" onClick={() => comment(shown, d)}>Commenter</Button> : undefined} /></div>{choosing ? <div className="flex flex-wrap justify-end gap-2 border-t border-ink-100 p-4"><Button variant="outline" onClick={() => comment(shown)}>Demander une modification</Button>{can.select ? <Button onClick={() => setAsk(shown)}><Check size={16} />{`Choisir la proposition ${shown.slot}`}</Button> : null}</div> : null}</Panel> : null}
      {choosing && a && b ? <p className="text-center text-sm"><button type="button" className="font-semibold text-ink-600 underline" onClick={() => setReject(true)}>Aucune des deux ne convient</button></p> : null}
      {m.selectedSlot && can.approve && m.phase !== 'final' ? <Approve m={m} act={act} busy={busy} items={list.find((p) => p.slot === m.selectedSlot)?.deliverables ?? []} /> : null}
      {ask ? <Confirm title={`Choisir la proposition ${ask.slot} ?`} submit="Confirmer mon choix" busy={busy} onClose={() => setAsk(null)} onConfirm={() => act('select', { slot: ask.slot, versionId: ask.id })}><p data-no-translate className="font-semibold">{`${ask.title} · v${ask.version}`}</p><p>{m.finalizationRequired ? 'L’équipe prépare ensuite les livrables finaux. Vous les validerez avant la clôture.' : 'Vous pourrez ensuite valider les livrables et clôturer la mission.'}</p></Confirm> : null}
      {target ? <ReasonModal title={target.about} label="Que faut-il modifier ?" submit="Ajouter à mes retours" onClose={() => setTarget(null)} onSubmit={async (text) => { setDrafts((all) => [...all, { ...target, text }]); return true }} /> : null}
      {reject && a && b ? <RejectBoth a={a} b={b} act={act} busy={busy} onClose={() => setReject(false)} /> : null}
      {version ? <Modal open size="lg" onClose={() => setVersion(null)} title={`Proposition ${version.slot}, version ${version.version}`}><ProposalView p={version} /></Modal> : null}
    </div>
  )
}
function RejectBoth({ a, b, act, busy, onClose }: { a: Proposal; b: Proposal; act: Act; busy: boolean; onClose: () => void }) {
  const [t, setT] = useState({ A: '', B: '' })
  return <Modal open onClose={onClose} title="Aucune des deux ne convient" description="Vos explications guident les prochaines versions."><form className="space-y-4" onSubmit={async (e) => { e.preventDefault(); if (await act('feedback', { rejectBoth: true, items: [a, b].map((p) => ({ slot: p.slot, versionId: p.id, text: t[p.slot] })) })) onClose() }}>{(['A', 'B'] as const).map((s) => <Field key={s} label={`Proposition ${s}`} required><Textarea required rows={3} value={t[s]} onChange={(e) => setT((v) => ({ ...v, [s]: e.target.value }))} /></Field>)}<div className="flex justify-end gap-2"><Button type="button" variant="ghost" onClick={onClose}>Annuler</Button><Button type="submit" disabled={busy}>Envoyer</Button></div></form></Modal>
}
function FinalReview({ m, act, busy }: P) {
  const [target, setTarget] = useState<Deliverable | 'all' | null>(null), can = m.can!
  return (
    <div className="space-y-5">
      <Panel title="Vos livrables" description={m.approval ? `Validés par ${m.approval.byName} · ${dateTime(m.approval.at)}` : undefined}><div className="p-5"><DeliverableGrid items={m.finals!} action={can.feedback && m.phase === 'final' ? (d) => <Button size="sm" variant="ghost" onClick={() => setTarget(d)}>Demander une correction</Button> : undefined} /></div></Panel>
      {can.approve ? <Approve m={m} act={act} busy={busy} items={m.finals!} onCorrections={() => setTarget('all')} /> : null}
      {target ? <ReasonModal title={target === 'all' ? 'Demander des corrections' : target.title} label="Que faut-il corriger ?" submit="Envoyer" onClose={() => setTarget(null)} onSubmit={(text) => act('feedback', { items: [{ slot: 'FINAL', text, ...(target === 'all' ? {} : { deliverableId: target.id }) }] })} /> : null}
    </div>
  )
}
/** Seule action qui termine une mission. Une confirmation explicite est demandée. */
function Approve({ m, act, busy, items, onCorrections }: { m: ClientMission; act: Act; busy: boolean; items: Deliverable[]; onCorrections?: () => void }) {
  const [open, setOpen] = useState(false), [ok, setOk] = useState(false)
  return (
    <Panel><div className="flex flex-wrap items-center gap-3 p-5"><div className="min-w-0 flex-1 basis-72"><h3 className="font-display text-lg font-bold text-ink-950">Tout est conforme ?</h3><p className="text-sm text-ink-600">Votre validation termine la mission. Les livrables restent disponibles.</p></div>{onCorrections ? <Button variant="outline" onClick={onCorrections}>Demander des corrections</Button> : null}<Button onClick={() => setOpen(true)}>Valider les livrables et clôturer la mission</Button></div>
      {open ? <Confirm title="Clôturer la mission ?" submit="Valider et clôturer" busy={busy} disabled={!ok} onClose={() => setOpen(false)} onConfirm={() => act('approve', { confirm: true })}><p className="font-semibold" data-no-translate>{m.title}</p><ul className="list-disc space-y-1 pl-5" data-no-translate>{items.map((d) => <li key={d.id}>{`${d.title} · v${d.version}`}</li>)}</ul><Checkbox label="J’ai vérifié ces livrables et je les valide" checked={ok} onChange={(e) => setOk(e.target.checked)} /></Confirm> : null}
    </Panel>
  )
}
function Rating({ m, act, busy }: P) {
  const [score, setScore] = useState(0), [comment, setComment] = useState('')
  if (m.satisfaction) return <Panel><p className="p-5 text-sm text-ink-700">{`Votre note : ${m.satisfaction.score} / 5. Merci pour votre avis.`}</p></Panel>
  if (!m.can!.rate) return null
  return <Panel title="Êtes-vous satisfait de cette mission ?"><form className="space-y-4 p-5" onSubmit={(e) => { e.preventDefault(); void act('satisfaction', { score, comment }) }}><div role="radiogroup" aria-label="Note sur 5" className="flex gap-1">{[1, 2, 3, 4, 5].map((n) => <button key={n} type="button" role="radio" aria-checked={score === n} aria-label={`${n} sur 5`} onClick={() => setScore(n)} className={cn('p-1', n <= score ? 'text-amber-500' : 'text-ink-300')}><Star size={30} fill={n <= score ? 'currentColor' : 'none'} /></button>)}</div><Field label="Votre commentaire"><Textarea rows={2} value={comment} onChange={(e) => setComment(e.target.value)} /></Field><Button type="submit" disabled={busy || !score}>Envoyer mon avis</Button></form></Panel>
}
function Messages({ m, act, busy }: P) {
  const [text, setText] = useState('')
  return <Panel title="Échanges avec votre équipe"><ul className="space-y-3 p-5">{m.comments!.map((c) => <li key={c.id} className={cn('max-w-xl rounded-xl px-4 py-3 text-sm', c.mine ? 'ml-auto bg-brand-50' : 'bg-ink-50')}><p className="text-xs text-ink-500"><b className="text-ink-800" data-no-translate>{c.byName}</b> <span>{dateTime(c.at)}</span></p><p className="mt-1 whitespace-pre-line text-ink-900" data-no-translate>{c.text}</p></li>)}{!m.comments!.length ? <li className="text-sm text-ink-600">Une question sur cette mission ? Écrivez-la ici.</li> : null}</ul>{m.can!.comment ? <form className="flex flex-wrap gap-2 border-t border-ink-100 p-4" onSubmit={async (e) => { e.preventDefault(); if (await act('comments', { text })) setText('') }}><Textarea aria-label="Votre message" className="min-w-60 flex-1" rows={2} required value={text} onChange={(e) => setText(e.target.value)} placeholder="Votre message" /><Button type="submit" disabled={busy || !text.trim()}>Envoyer</Button></form> : null}</Panel>
}
