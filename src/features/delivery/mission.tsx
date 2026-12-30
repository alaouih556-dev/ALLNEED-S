import { useState } from 'react'
import { Link } from '@tanstack/react-router'
import { ArrowLeft, Check, MessageSquare } from 'lucide-react'
import { PageHeader } from '@/components/layouts'
import { EmptyBox, LoadingRows, Panel, SearchBox, matches } from '@/components/admin-kit'
import { Alert, Badge, Button, Checkbox, Field, Input, Modal, Select, Tabs, Textarea } from '@/components/ui'
import { useApiResource } from '@/lib/useApiResource'
import { dateTime, dayShort, mad } from '@/features/journey/core'
import { SECTOR_LABEL_BY_KEY } from '@/lib/sectors'
import { cn } from '@/lib/utils'
import { Bar, Bullets, DateField, Facts, FileLine, LinesField, Picks, Problem, Prose, ReasonModal, StateBadge, Steps, Timeline, UploadButton } from './bits'
import { API, AVAILABILITY, PRIORITY, PROPOSAL_STATUS, fileUrl, nb, useBase, useMission, type Act, type Deliverable, type Feedback, type FileRef, type Member, type MissionFile, type Pole, type Priority, type Proposal } from './core'
import { DeliverableGrid, Lightbox, ProposalView, canPreview } from './media'
import { DeliverableForm, ProposalEditor } from './proposal-editor'
import { FinancePanel, QuoteEditor, QuoteHistory, QuoteView } from './quotes'
import { StartForm } from './start'
import { Tasks } from './tasks'

type Ask = 'start' | 'block' | 'suspend' | 'cancel' | 'info' | 'reassign' | 'assign' | 'edit' | 'quote' | 'revise' | 'publish-corrections' | null
interface Ctx { m: MissionFile; act: Act; busy: boolean; error: string; ask: (a: Ask) => void; go: (tab: string) => void; refresh: () => Promise<void> }

/** Fiche mission interne : la même pour l'administration, l'Account Manager, les responsables et les experts. Le serveur choisit ce que chacun reçoit. */
export function MissionPage({ id }: { id: string }) {
  const base = useBase(), { data: m, loading, error, act, busy, actionError, setActionError, refresh } = useMission<MissionFile>(id)
  const [tab, setTab] = useState('resume'), [asked, setAsked] = useState<Ask>(null)
  if (loading && !m) return <LoadingRows count={6} />
  const back = <Link to={`${base}/missions` as never} className="inline-flex items-center gap-1.5 text-sm font-semibold text-ink-600 hover:text-ink-900"><ArrowLeft size={15} />Missions</Link>
  if (!m) return <div className="space-y-4">{back}<Alert tone="warning" title="Mission indisponible">{error}</Alert></div>
  const ask = (a: Ask) => { setActionError(''); setAsked(a) }, ctx: Ctx = { m, act, busy, error: actionError, ask, go: setTab, refresh }, money = ['manager', 'observer'].includes(m.viewer), close = () => setAsked(null)
  const open = m.feedback.filter((f) => f.status === 'ouvert').length
  const tabs = [
    { value: 'resume', label: 'Résumé', show: true }, { value: 'devis', label: 'Devis et paiement', show: money && m.source === 'CUSTOM' && !m.coverage }, { value: 'equipe', label: 'Équipe', show: true }, { value: 'taches', label: 'Tâches', show: true, count: m.tasks.total }, { value: 'propositions', label: 'Propositions', show: m.needsChoice !== false || m.proposals.length > 0 },
    { value: 'livrables', label: 'Livrables', show: m.phase === 'final' || m.finals.length > 0 }, { value: 'retours', label: 'Retours client', show: m.feedback.length > 0, count: open || undefined }, { value: 'fichiers', label: 'Fichiers et liens', show: true }, { value: 'echanges', label: 'Échanges', show: true, count: m.comments.length || undefined }, { value: 'historique', label: 'Historique', show: true },
  ]
  return (
    <div className="space-y-5">
      {back}
      <PageHeader title={m.title} description={[m.client.name, SECTOR_LABEL_BY_KEY[m.client.sector] ?? m.client.sector, m.client.city].filter(Boolean).join(' · ')} />
      <NextStep {...ctx} />
      {!asked ? <Problem text={actionError} /> : null}
      <Tabs value={tab} onChange={setTab} tabs={tabs.filter((t) => t.show)} />
      {tab === 'resume' ? <Summary {...ctx} /> : null}
      {tab === 'devis' ? <QuoteTab {...ctx} /> : null}
      {tab === 'equipe' ? <Team {...ctx} /> : null}
      {tab === 'taches' ? <Tasks m={m} act={act} busy={busy} error={actionError} /> : null}
      {tab === 'propositions' ? <Proposals {...ctx} /> : null}
      {tab === 'livrables' ? <Finals {...ctx} /> : null}
      {tab === 'retours' ? <FeedbackTab {...ctx} /> : null}
      {tab === 'fichiers' ? <Files {...ctx} /> : null}
      {tab === 'echanges' ? <Comments {...ctx} /> : null}
      {tab === 'historique' ? <Panel><Timeline events={m.events} /></Panel> : null}
      {asked === 'start' ? <StartForm m={m} act={act} busy={busy} error={actionError} onClose={close} /> : null}
      {asked === 'assign' ? <AssignForm {...ctx} onClose={close} /> : null}
      {asked === 'edit' ? <EditForm {...ctx} onClose={close} /> : null}
      {asked === 'quote' || asked === 'revise' ? <QuoteEditor m={m} act={act} busy={busy} error={actionError} revise={asked === 'revise'} onClose={close} /> : null}
      {asked === 'block' ? <ReasonModal title="Bloquer la mission" label="Qu’est-ce qui bloque ?" submit="Bloquer" onClose={close} onSubmit={(reason) => act('block', { reason })} /> : null}
      {asked === 'suspend' ? <ReasonModal title="Suspendre la mission" description="Le client et l’équipe sont prévenus." label="Motif" submit="Suspendre" onClose={close} onSubmit={(reason) => act('suspend', { reason })} /> : null}
      {asked === 'cancel' ? <ReasonModal title="Annuler la mission" description="Cette décision est définitive. L’historique reste consultable." label="Motif" submit="Annuler la mission" danger onClose={close} onSubmit={(reason) => act('cancel', { reason })} /> : null}
      {asked === 'info' ? <ReasonModal title="Demander des informations au client" label="Votre question" submit="Envoyer" onClose={close} onSubmit={(question) => act('info', { question })} /> : null}
      {asked === 'reassign' ? <ReasonModal title="Demander un changement d’équipe" label="Ce qu’il faut changer, et pourquoi" submit="Envoyer" onClose={close} onSubmit={(note) => act('reassign-request', { note })} /> : null}
      {asked === 'publish-corrections' ? <ReasonModal title="Renvoyer en correction" label="Ce qu’il faut corriger" submit="Renvoyer" onClose={close} onSubmit={(comment) => act('publication', { decision: 'corrections', comment })} /> : null}
    </div>
  )
}

/** Où en est la mission, qui doit agir, et le bouton de la personne connectée. Le reste est rangé derrière « Autres actions ». */
function NextStep({ m, act, busy, ask, go }: Ctx) {
  const [more, setMore] = useState(false), quote = m.quotes?.[0], c = m.can, work = m.phase === 'final' ? 'livrables' : 'propositions'
  const others = [
    c.assign && m.experts.length > 0 && !c.start ? <Button key="equipe" size="sm" variant="outline" onClick={() => ask('assign')}>Changer l’équipe</Button> : null,
    c.edit ? <Button key="modifier" size="sm" variant="outline" onClick={() => ask('edit')}>Modifier</Button> : null,
    c.askInfo ? <Button key="info" size="sm" variant="ghost" onClick={() => ask('info')}>Interroger le client</Button> : null,
    c.finalize ? <Button key="finaliser" size="sm" variant="ghost" disabled={busy} onClick={() => void act('finalization')}>Demander des livrables finaux</Button> : null,
    c.reassign ? <Button key="reaffecter" size="sm" variant="ghost" onClick={() => ask('reassign')}>Demander un expert d’un autre pôle</Button> : null,
    c.block ? <Button key="bloquer" size="sm" variant="ghost" onClick={() => ask('block')}>Bloquer</Button> : null,
    c.suspend ? <Button key="suspendre" size="sm" variant="ghost" onClick={() => ask('suspend')}>Suspendre</Button> : null,
    c.cancel ? <Button key="annuler" size="sm" variant="ghost" className="text-red-700" onClick={() => ask('cancel')}>Annuler</Button> : null,
  ].filter(Boolean)
  return (
    <Panel>
      <div className="space-y-5 p-5">
        <Steps step={m.step} />
        <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
          <div className="min-w-0">
            {m.next.action ? <><p className="font-display text-xl font-bold text-ink-950">{m.next.action}</p><p className="mt-0.5 text-sm text-ink-600"><span>À faire par :</span> <b className="text-ink-900" data-no-translate>{m.next.responsible}</b></p></> : null}
            <span className="mt-3 flex flex-wrap items-center gap-1.5"><StateBadge m={m} />{m.overdue ? <Badge tone="danger">En retard</Badge> : null}{m.coverage ? <Badge tone="success">Couverte par l’abonnement</Badge> : <Badge>{m.source === 'OFFER' ? `Incluse dans ${m.offerName}` : 'Personnalisée'}</Badge>}<span className="text-xs text-ink-600">{m.dueDate ? `Échéance : ${dayShort(m.dueDate)}` : 'Sans échéance'}</span></span>
            {m.blockReason ? <p className="mt-2 text-sm text-red-700" data-no-translate>{m.blockReason}</p> : null}
            {m.infoRequest?.open ? <p className="mt-2 text-sm text-ink-600">Question posée au client : <span data-no-translate>{m.infoRequest.question}</span></p> : null}
            {m.reassignRequest && m.viewer === 'manager' ? <p className="mt-2 text-sm text-amber-800">Changement d’équipe demandé : <span data-no-translate>{m.reassignRequest.note}</span></p> : null}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {c.quote && !quote ? <Button onClick={() => ask('quote')}>Préparer le devis</Button> : null}
            {c.quote && quote?.status === 'brouillon' ? <Button onClick={() => go('devis')}>Relire et envoyer le devis</Button> : null}
            {c.quote && quote && ['modification', 'refuse'].includes(quote.status) ? <Button onClick={() => ask('revise')}>Réviser le devis</Button> : null}
            {c.pay && m.state === 'attente_acompte' ? <Button onClick={() => go('devis')}>Enregistrer l’acompte</Button> : null}
            {c.assign && !m.experts.length && !c.start ? <Button variant="outline" onClick={() => ask('assign')}>Affecter les experts</Button> : null}
            {c.start ? <Button onClick={() => ask('start')}>Démarrer la mission</Button> : null}
            {c.propose ? <Button onClick={() => go('propositions')}>Travailler sur les propositions</Button> : null}
            {c.final ? <Button onClick={() => go('livrables')}>Déposer les livrables</Button> : null}
            {c.review ? <Button onClick={() => go(work)}>{m.secondCheck ? 'Contrôler' : 'Contrôler et publier'}</Button> : null}
            {c.publish ? <><Button variant="outline" onClick={() => go(work)}>Relire</Button><Button variant="outline" onClick={() => ask('publish-corrections')}>Renvoyer en correction</Button><Button disabled={busy} onClick={() => void act('publication', { decision: 'publish' })}>Publier au client</Button></> : null}
            {c.resume ? <Button disabled={busy} onClick={() => void act('resume')}>Reprendre la mission</Button> : null}
            {others.length ? <Button variant="ghost" aria-expanded={more} onClick={() => setMore(!more)}>Autres actions</Button> : null}
          </div>
        </div>
        {more && others.length ? <div className="flex flex-wrap gap-2 border-t border-ink-100 pt-4">{others}</div> : null}
      </div>
    </Panel>
  )
}

function Summary({ m }: Ctx) {
  const role = useBase(), d = m.diagnostic, clientFile = m.client.fileId ? `${role}/dossiers/${m.client.fileId}` : null
  return (
    <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
      <div className="space-y-5">
        <Panel title="La mission"><div className="space-y-5 p-5"><Prose title="Description" children={m.description} /><Prose title="Objectifs" children={m.objectives} /><Prose title="Instructions" children={m.instructions} /><Bullets title="Livrables attendus" items={m.expectedDeliverables} /><Prose title="Exigences de validation" children={m.validation} />{!m.description && !m.objectives && !m.instructions ? <p className="text-sm text-ink-600">Aucune consigne pour le moment.</p> : null}</div></Panel>
        {m.request ? <Panel title="Demande du client"><div className="space-y-5 p-5"><Facts rows={[['Domaine', m.request.domain], ['Date souhaitée', m.request.wishedDate ? dayShort(m.request.wishedDate) : null], ['Budget indiqué', m.request.budget === null ? null : mad(m.request.budget)], ['Demandée par', m.request.byName]]} /><Prose title="Résultat souhaité" children={m.request.outcome} /><Prose title="Instructions du client" children={m.request.instructions} />{m.infoAnswers.map((a, i) => <Prose key={i} title={a.question} children={a.answer} />)}</div></Panel> : null}
        {d ? <Panel title="Extrait du diagnostic" description="Points publiés, utiles pour cette mission."><div className="grid gap-5 p-5 sm:grid-cols-2"><Bullets title="Priorités" items={d.priorities} /><Bullets title="Points à améliorer" items={d.weaknesses} /><Bullets title="Points forts" items={d.strengths} /><Bullets title="Recommandations" items={d.recommendations} /></div></Panel> : null}
      </div>
      <div className="space-y-5">
        <Panel title="Repères"><Facts className="p-5" rows={[['Pôle responsable', m.poleName || 'À choisir'], ['Avancement', `${m.progress} %`], ['Pôles associés', m.collaborators.map((p) => p.name).join(', ')], ['Priorité', PRIORITY[m.priority]?.label], ['Échéance', m.dueDate ? dayShort(m.dueDate) : 'À définir'], ['Créée le', dayShort(m.createdAt)], ['Démarrée le', m.startedAt ? dayShort(m.startedAt) : null], ['Devis', m.quoteReference], ['Terminée le', m.completedAt ? dayShort(m.completedAt) : null], ['Validée par', m.approval?.byName], ['Satisfaction', m.satisfactionDetail ? `${m.satisfactionDetail.score} / 5` : null]]} />{m.satisfactionDetail?.comment ? <div className="border-t border-ink-100 p-5"><Prose title="Avis du client" children={m.satisfactionDetail.comment} /></div> : null}</Panel>
        <Panel title="Client"><Facts className="p-5" rows={[['Entreprise', m.client.name], ['Secteur', SECTOR_LABEL_BY_KEY[m.client.sector] ?? m.client.sector], ['Ville', m.client.city], ['Contact', m.client.contact], ['E-mail', m.client.email], ['Téléphone', m.client.phone]]} />{clientFile ? <div className="border-t border-ink-100 px-5 py-3"><Link to={clientFile as never} className="text-sm font-semibold text-brand-700">Ouvrir le dossier client</Link></div> : null}</Panel>
      </div>
    </div>
  )
}
function QuoteTab({ m, act, busy, ask }: Ctx) {
  const q = m.quotes?.[0]
  if (!q) return <Panel><EmptyBox icon={<Check size={20} />} title="Pas encore de devis" text="Décrivez le périmètre, les lignes et l’acompte, puis envoyez-le au client." action={m.can.quote ? <Button onClick={() => ask('quote')}>Préparer le devis</Button> : null} /></Panel>
  return (
    <div className="space-y-5">
      <Panel><QuoteView q={q} />{m.can.quote ? <div className="flex flex-wrap justify-end gap-2 border-t border-ink-100 p-4">{q.status === 'brouillon' ? <><Button variant="outline" onClick={() => ask('quote')}>Modifier</Button><Button disabled={busy} onClick={() => void act('quote/send')}>Envoyer au client</Button></> : <Button variant="outline" onClick={() => ask('revise')}>Créer une nouvelle version</Button>}</div> : null}</Panel>
      {m.finance ? <FinancePanel finance={m.finance} payments={m.payments ?? []} manage={m.can.pay} act={act} busy={busy} missionId={m.id} /> : null}
      <QuoteHistory quotes={m.quotes!.slice(1)} />
    </div>
  )
}
function Team({ m, ask }: Ctx) {
  return (
    <div className="space-y-5">
      <Panel title="Équipe de la mission" action={m.can.assign ? <Button size="sm" onClick={() => ask('assign')}>{m.team.length ? 'Changer l’équipe' : 'Affecter les experts'}</Button> : null}>
        <ul className="divide-y divide-ink-100">{m.poles.map((p) => <li key={p.id} className="px-5 py-4"><p className="font-semibold text-ink-950">{p.name}</p><p className="text-sm text-ink-600">Responsable : <span data-no-translate>{p.managerName || 'à désigner'}</span></p>
          <ul className="mt-3 grid gap-3 sm:grid-cols-2">{m.team.filter((u) => u.poleId === p.id).map((u) => <li key={u.id} className="rounded-xl border border-ink-100 p-3"><p className="font-semibold text-ink-900" data-no-translate>{u.name}{u.id === m.primaryExpertId ? <Badge className="ml-2" tone="brand">Principal</Badge> : null}{!u.active ? <Badge className="ml-2">Désactivé</Badge> : null}</p><p className="text-xs text-ink-500" data-no-translate>{u.jobTitle}</p>{u.workload ? <Bar className="mt-2" value={u.workload.percent} /> : null}</li>)}</ul></li>)}</ul>
        {!m.team.length ? <EmptyBox icon={<Check size={20} />} title="Aucun expert affecté" /> : null}
      </Panel>
      {m.assignments.length ? <Panel title="Historique des affectations"><ul className="divide-y divide-ink-100">{m.assignments.map((a, i) => <li key={i} className="px-5 py-3 text-sm"><p className="font-medium text-ink-900" data-no-translate>{a.experts.join(', ')}</p><p className="text-xs text-ink-500" data-no-translate>{[dateTime(a.at), a.byName, a.added.length ? `+ ${a.added.join(', ')}` : '', a.removed.length ? `− ${a.removed.join(', ')}` : ''].filter(Boolean).join(' · ')}</p></li>)}</ul></Panel> : null}
    </div>
  )
}

function Proposals(ctx: Ctx) {
  const { m, act, busy, error, refresh, go } = ctx, [slot, setSlot] = useState<'A' | 'B'>('A'), [version, setVersion] = useState<string | null>(null), [corrections, setCorrections] = useState<Proposal | null>(null)
  const versions = m.proposals.filter((p) => p.slot === slot), last = versions.at(-1), shown = versions.find((p) => p.id === version) ?? last, open = m.feedback.filter((f) => f.status === 'ouvert')
  const both = ['A', 'B'].map((s) => m.proposals.filter((p) => p.slot === s).at(-1)), drafts = both.some((p) => p?.status === 'brouillon')
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-2">
        {(['A', 'B'] as const).map((s, i) => { const p = both[i]; return <span key={s} className="mr-3 inline-flex items-center gap-2"><Button size="sm" variant={slot === s ? 'dark' : 'outline'} aria-pressed={slot === s} onClick={() => { setSlot(s); setVersion(null) }}>{`Proposition ${s}`}</Button><Badge tone={p ? PROPOSAL_STATUS[p.status]?.tone : 'neutral'}>{p ? PROPOSAL_STATUS[p.status]?.label : 'À préparer'}</Badge></span> })}
        {versions.length > 1 ? <Select aria-label="Version affichée" className="w-40" value={shown?.id} onChange={(e) => setVersion(e.target.value)}>{[...versions].reverse().map((p) => <option key={p.id} value={p.id}>{`Version ${p.version}`}</option>)}</Select> : null}
        {m.can.propose && drafts ? <Button className="ml-auto" disabled={busy} onClick={() => void act('submit')}>Envoyer au responsable</Button> : null}
      </div>
      {m.can.propose && drafts ? both.some((p) => p?.missing?.length) || !both.every(Boolean) ? <Alert tone="info" title="À compléter avant l’envoi"><ul className="list-disc pl-5">{both.map((p, i) => (!p ? <li key={i}>{`Proposition ${i ? 'B' : 'A'} : à créer`}</li> : p.missing?.length ? <li key={i}>{`Proposition ${p.slot} : ${p.missing.join(', ')}`}</li> : null))}</ul></Alert> : open.length ? <Alert tone="warning">Répondez à chaque retour du client avant l’envoi. <button type="button" className="font-semibold underline" onClick={() => go('retours')}>Voir les retours</button></Alert> : null : null}
      {m.can.propose && (!version || version === last?.id) ? <ProposalEditor key={slot} m={m} slot={slot} act={act} busy={busy} error={error} reload={refresh} /> : shown ? (
        <Panel>
          <div className="p-6"><ProposalView p={shown} /></div>
          {shown.reviews?.length ? <div className="border-t border-ink-100 p-5"><h3 className="font-semibold text-ink-950">Contrôles qualité</h3><ul className="mt-2 space-y-2 text-sm">{shown.reviews.map((r, i) => <li key={i}><Badge tone={r.decision === 'approve' ? 'success' : 'warning'}>{r.decision === 'approve' ? 'Approuvée' : 'Corrections'}</Badge> <span data-no-translate>{`${r.byName}, ${dateTime(r.at)}`}</span>{r.comment ? <p className="mt-1 whitespace-pre-line text-ink-700" data-no-translate>{r.comment}</p> : null}</li>)}</ul></div> : null}
          {m.can.review && shown.status === 'soumise' ? <div className="flex flex-wrap items-center justify-end gap-2 border-t border-ink-100 p-4"><p className="mr-auto max-w-md text-xs text-ink-600">{m.secondCheck ? 'La direction relit avant l’envoi au client.' : 'Le client reçoit A et B dès que les deux sont approuvées.'}</p><Button variant="outline" onClick={() => setCorrections(shown)}>Demander des corrections</Button><Button disabled={busy} onClick={() => void act('review', { slot, versionId: shown.id, decision: 'approve' })}>{`Approuver la proposition ${slot}`}</Button></div> : null}
        </Panel>
      ) : <Panel><EmptyBox icon={<Check size={20} />} title="Pas encore de proposition" text="Les experts préparent deux propositions différentes, A et B." /></Panel>}
      {corrections ? <ReasonModal title={`Corrections, proposition ${slot}`} label="Que faut-il corriger ?" submit="Demander" onClose={() => setCorrections(null)} onSubmit={(comment) => act('review', { slot, versionId: corrections.id, decision: 'corrections', comment })} /> : null}
    </div>
  )
}
function Finals({ m, act, busy, refresh }: Ctx) {
  const [add, setAdd] = useState<{ old?: Deliverable } | null>(null), [complete, setComplete] = useState(false), [corrections, setCorrections] = useState(false), current = m.finals.filter((d) => d.status !== 'remplace'), old = m.finals.filter((d) => d.status === 'remplace')
  return (
    <div className="space-y-5">
      <Panel title="Livrables" description={m.selectedSlot ? `Proposition ${m.selectedSlot} choisie par le client` : undefined} action={m.can.final ? <span className="flex gap-2"><Button size="sm" variant="outline" onClick={() => setAdd({})}>Ajouter un livrable</Button><Button size="sm" disabled={busy || !current.length} onClick={() => void act('submit')}>Envoyer au responsable</Button></span> : null}>
        <div className="space-y-5 p-5"><Bullets title="Attendus" items={m.expectedDeliverables} />{current.length ? <DeliverableGrid items={current} meta={(d) => <Badge>{d.visibility}</Badge>} action={(d) => (m.can.final ? <><Button size="sm" variant="ghost" onClick={() => setAdd({ old: d })}>Remplacer</Button>{d.status === 'brouillon' ? <Button size="sm" variant="ghost" disabled={busy} onClick={() => void act(`deliverables/${d.id}`, {}, 'DELETE')}>Retirer</Button> : null}</> : null)} /> : <p className="text-sm text-ink-600">Aucun livrable pour le moment.</p>}</div>
        {m.finalReviews.length ? <ul className="space-y-1 border-t border-ink-100 p-5 text-sm">{m.finalReviews.map((r, i) => <li key={i} data-no-translate>{`${dateTime(r.at)} · ${r.byName} · ${r.decision === 'approve' ? 'OK' : r.comment}`}</li>)}</ul> : null}
        {m.can.review && m.phase === 'final' && m.state === 'validation_interne' ? <div className="flex flex-wrap items-center gap-3 border-t border-ink-100 p-4"><Checkbox className="mr-auto" label="Tous les livrables attendus sont présents et conformes" checked={complete} onChange={(e) => setComplete(e.target.checked)} /><Button variant="outline" onClick={() => setCorrections(true)}>Demander des corrections</Button><Button disabled={busy || !complete} onClick={() => void act('review', { decision: 'approve', complete })}>{m.secondCheck ? 'Approuver les livrables' : 'Approuver et publier au client'}</Button></div> : null}
      </Panel>
      {old.length ? <Panel title="Versions précédentes"><div className="p-5"><DeliverableGrid items={old} /></div></Panel> : null}
      {add ? <DeliverableForm m={m} slot="FINAL" old={add.old} onClose={() => setAdd(null)} onDone={refresh} /> : null}
      {corrections ? <ReasonModal title="Corrections des livrables" label="Que faut-il corriger ?" submit="Demander" onClose={() => setCorrections(false)} onSubmit={(comment) => act('review', { decision: 'corrections', comment })} /> : null}
    </div>
  )
}
export const FEEDBACK_STATUS: Record<Feedback['status'], { label: string; tone: 'warning' | 'success' | 'info' }> = { ouvert: { label: 'À traiter', tone: 'warning' }, traite: { label: 'Traité', tone: 'success' }, hors_perimetre: { label: 'Hors périmètre, devis séparé', tone: 'info' } }
function FeedbackTab({ m, act }: Ctx) {
  const base = useBase(), [ask, setAsk] = useState<{ f: Feedback; kind: 'address' | 'scope' } | null>(null)
  return (
    <Panel title="Retours du client"><ul className="divide-y divide-ink-100">{m.feedback.map((f) => (
      <li key={f.id} className="space-y-2 px-5 py-4 text-sm">
        <p className="flex flex-wrap items-center gap-2"><Badge tone={FEEDBACK_STATUS[f.status].tone}>{FEEDBACK_STATUS[f.status].label}</Badge>{f.rejection ? <Badge tone="danger">Refus des deux propositions</Badge> : null}<span className="text-xs text-ink-500">{[f.slot === 'FINAL' ? 'Livrables' : `Proposition ${f.slot} v${f.version}`, f.deliverableTitle, f.byName, dateTime(f.at)].filter(Boolean).join(' · ')}</span></p>
        <p className="max-w-prose whitespace-pre-line text-ink-900" data-no-translate>{f.text}</p>{f.response ? <p className="max-w-prose whitespace-pre-line text-ink-600" data-no-translate>{`→ ${f.response}`}</p> : null}
        {f.extraMissionId && m.can.scope ? <Link to={`${base}/missions/${f.extraMissionId}` as never} className="text-xs font-semibold text-brand-700">Voir la demande complémentaire</Link> : null}
        {f.status === 'ouvert' ? <span className="flex gap-2">{m.can.address ? <Button size="sm" onClick={() => setAsk({ f, kind: 'address' })}>Marquer comme traité</Button> : null}{m.can.scope ? <Button size="sm" variant="outline" onClick={() => setAsk({ f, kind: 'scope' })}>Hors périmètre</Button> : null}</span> : null}
      </li>
    ))}</ul>
      {ask ? <ReasonModal title={ask.kind === 'address' ? 'Retour traité' : 'Demande hors périmètre'} description={ask.kind === 'address' ? undefined : 'Une demande complémentaire est créée, avec son propre devis. Le client lit votre explication.'} label={ask.kind === 'address' ? 'Ce qui a été fait' : 'Explication pour le client'} submit="Enregistrer" onClose={() => setAsk(null)} onSubmit={(text) => (ask.kind === 'address' ? act(`feedback/${ask.f.id}/address`, { response: text }) : act(`feedback/${ask.f.id}/out-of-scope`, { note: text }))} /> : null}
    </Panel>
  )
}
export function openFile(f: FileRef, view: (f: FileRef) => void) { if (canPreview(f)) view(f); else window.location.assign(fileUrl(f, 'download')) }
function Files({ m, refresh }: Ctx) {
  const [view, setView] = useState<FileRef | null>(null), groups: [string, string][] = [['request', 'Envoyés par le client'], ['reference', 'Documents de référence']]
  return (
    <div className="grid items-start gap-5 lg:grid-cols-2">
      {groups.map(([purpose, title]) => { const rows = m.files.filter((f) => f.purpose === purpose); return <Panel key={purpose} title={title} action={purpose === 'reference' && m.can.upload ? <UploadButton multiple missionId={m.id} purpose="reference" onFiles={refresh} /> : null}><div className="space-y-2 p-5">{rows.length ? rows.map((f) => <FileLine key={f.id} f={f} onOpen={() => openFile(f, setView)} />) : <p className="text-sm text-ink-600">Aucun fichier.</p>}</div></Panel> })}
      {m.request?.links.length ? <Panel title="Liens de référence"><ul className="space-y-2 p-5 text-sm">{m.request.links.map((l) => <li key={l.url}><a href={l.url} target="_blank" rel="noopener noreferrer" className="break-all font-semibold text-brand-700" data-no-translate>{l.url}</a></li>)}</ul></Panel> : null}
      {view ? <Lightbox items={[view]} index={0} onClose={() => setView(null)} /> : null}
    </div>
  )
}
function Comments({ m, act, busy }: Ctx) {
  const manage = m.viewer === 'manager', [scope, setScope] = useState('interne'), [text, setText] = useState('')
  return (
    <Panel title="Échanges" description={manage ? undefined : 'Visibles par l’équipe de la mission et la direction, jamais par le client.'}>
      <ul className="divide-y divide-ink-100">{m.comments.map((c) => <li key={c.id} className="px-5 py-3 text-sm"><p className="text-xs text-ink-500"><b className="text-ink-800" data-no-translate>{c.byName}</b> <span>{dateTime(c.at)}</span> {c.scope === 'client' ? <Badge tone="info">Avec le client</Badge> : null}</p><p className="mt-1 max-w-prose whitespace-pre-line text-ink-900" data-no-translate>{c.text}</p></li>)}</ul>
      {!m.comments.length ? <EmptyBox icon={<MessageSquare size={20} />} title="Aucun message" /> : null}
      {m.can.comment ? <form className="space-y-3 border-t border-ink-100 p-5" onSubmit={async (e) => { e.preventDefault(); if (await act('comments', { text, scope })) setText('') }}><Textarea aria-label="Votre message" rows={3} required value={text} onChange={(e) => setText(e.target.value)} placeholder="Votre message" /><div className="flex flex-wrap justify-end gap-2">{manage ? <Select aria-label="Destinataires" className="w-56" value={scope} onChange={(e) => setScope(e.target.value)}><option value="interne">Équipe interne</option><option value="client">Client</option></Select> : null}<Button type="submit" disabled={busy || !text.trim()}>Envoyer</Button></div></form> : null}
    </Panel>
  )
}

/** Choix des experts, avec leur charge réelle et leurs prochaines échéances. */
function AssignForm({ m, act, busy, error, onClose }: Ctx & { onClose: () => void }) {
  const manage = m.viewer === 'manager', { data, loading } = useApiResource<{ experts: Member[] }>(`${API}/experts`), poles = useApiResource<{ poles: Pole[] }>(`${API}/poles`)
  const [ids, setIds] = useState(m.experts.map((e) => e.id)), [primary, setPrimary] = useState(m.primaryExpertId ?? ''), [f, setF] = useState({ poleId: m.poleId ?? '', collaboratingPoleIds: m.collaborators.map((p) => p.id), objectives: m.objectives, instructions: m.instructions, deliverables: m.expectedDeliverables, dueDate: m.dueDate ?? '', priority: m.priority })
  const [query, setQuery] = useState(''), [filter, setFilter] = useState(m.poleId ?? ''), [skill, setSkill] = useState(''), set = (patch: Partial<typeof f>) => setF((v) => ({ ...v, ...patch }))
  const experts = (data?.experts ?? []).filter((u) => u.role === 'expert' && u.active), skills = [...new Set(experts.filter((u) => !filter || u.poleId === filter).flatMap((u) => u.specializations))].sort()
  const rows = experts.filter((u) => ids.includes(u.id) || ((!filter || u.poleId === filter) && (!skill || u.specializations.includes(skill)) && matches(query, u.name, u.jobTitle, u.skills.join(' ')))).sort((a, b) => Number(ids.includes(b.id)) - Number(ids.includes(a.id)) || a.workload.percent - b.workload.percent)
  const toggle = (id: string) => { const next = ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]; setIds(next); if (!next.includes(primary)) setPrimary(next[0] ?? '') }
  return (
    <Modal open size="lg" onClose={onClose} title={m.experts.length ? 'Changer l’équipe' : 'Affecter les experts'} description={m.state === 'attente_acompte' ? 'L’équipe est prévenue quand l’acompte est confirmé.' : undefined}>
      <form className="space-y-5" onSubmit={async (e) => { e.preventDefault(); if (await act('assign', { ...f, poleId: f.poleId || undefined, dueDate: f.dueDate || null, expertIds: ids, primaryExpertId: primary })) onClose() }}>
        <div className="grid gap-3 sm:grid-cols-3"><Select aria-label="Pôle" value={filter} onChange={(e) => { setFilter(e.target.value); setSkill('') }}><option value="">Tous les pôles</option>{(poles.data?.poles ?? []).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</Select><Select aria-label="Spécialisation" value={skill} onChange={(e) => setSkill(e.target.value)}><option value="">Toutes les spécialisations</option>{skills.map((s) => <option key={s}>{s}</option>)}</Select><SearchBox value={query} onChange={setQuery} placeholder="Nom ou compétence" /></div>
        {loading ? <LoadingRows /> : <ul className="max-h-80 divide-y divide-ink-100 overflow-y-auto rounded-xl border border-ink-100">{rows.map((u) => { const on = ids.includes(u.id); return (
          <li key={u.id} className={cn('p-3', on && 'bg-brand-50')}><label className="grid cursor-pointer gap-x-4 gap-y-1 sm:grid-cols-[auto_minmax(0,1.3fr)_minmax(0,1.2fr)] sm:items-center"><input type="checkbox" className="h-4 w-4 accent-brand-700" checked={on} onChange={() => toggle(u.id)} /><span className="min-w-0"><b className="text-sm text-ink-950" data-no-translate>{u.name}</b> <Badge tone={AVAILABILITY[u.availability].tone}>{AVAILABILITY[u.availability].label}</Badge><span className="block truncate text-xs text-ink-600" data-no-translate>{[u.jobTitle, u.poleName].join(' · ')}</span><span className="block truncate text-xs text-ink-500" data-no-translate>{[...u.specializations, ...u.skills].join(', ')}</span></span><span><Bar value={u.workload.percent} /><span className="block text-xs text-ink-500">{`${nb(u.workload.activeMissions, 'mission')} · ${nb(u.workload.openTasks, 'tâche')}`}</span>{u.workload.deadlines[0] ? <span className="block truncate text-xs text-ink-500" data-no-translate>{`${dayShort(u.workload.deadlines[0].date)} : ${u.workload.deadlines[0].label}`}</span> : null}</span></label>
            {on && ids.length > 1 ? <label className="mt-2 flex items-center gap-2 pl-8 text-xs font-semibold text-ink-700"><input type="radio" name="primary" className="accent-brand-700" checked={primary === u.id} onChange={() => setPrimary(u.id)} />Expert principal</label> : null}</li>
        ) })}{!rows.length ? <li className="p-6 text-center text-sm text-ink-600">Aucun expert ne correspond. Élargissez les filtres ou créez un compte dans « Pôles d’expertise ».</li> : null}</ul>}
        <div className="grid gap-4 sm:grid-cols-3">{manage ? <Field label="Pôle responsable"><Select value={f.poleId} onChange={(e) => set({ poleId: e.target.value })}><option value="">Pôle du premier expert</option>{(poles.data?.poles ?? []).filter((p) => p.active).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</Select></Field> : null}<DateField label="Échéance" value={f.dueDate} onChange={(dueDate) => set({ dueDate })} /><Field label="Priorité"><Select value={f.priority} onChange={(e) => set({ priority: e.target.value as Priority })}>{Object.entries(PRIORITY).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}</Select></Field></div>
        {manage ? <Picks label="Pôles associés" options={(poles.data?.poles ?? []).filter((p) => p.active && p.id !== f.poleId).map((p) => ({ value: p.id, label: p.name }))} value={f.collaboratingPoleIds} onChange={(collaboratingPoleIds) => set({ collaboratingPoleIds })} /> : null}
        <Field label="Objectifs"><Textarea rows={2} value={f.objectives} onChange={(e) => set({ objectives: e.target.value })} /></Field><Field label="Instructions"><Textarea rows={3} value={f.instructions} onChange={(e) => set({ instructions: e.target.value })} /></Field><LinesField label="Livrables attendus" value={f.deliverables} onChange={(deliverables) => set({ deliverables })} />
        <Problem text={error} />
        <div className="flex justify-end gap-2"><Button type="button" variant="ghost" onClick={onClose}>Annuler</Button><Button type="submit" disabled={busy || !ids.length}>{m.experts.length ? 'Enregistrer l’équipe' : 'Affecter'}</Button></div>
      </form>
    </Modal>
  )
}
function EditForm({ m, act, busy, error, onClose }: Ctx & { onClose: () => void }) {
  const poles = useApiResource<{ poles: Pole[] }>(`${API}/poles`), [f, setF] = useState({ title: m.title, description: m.description, objectives: m.objectives, instructions: m.instructions, validation: m.validation, deliverables: m.expectedDeliverables, dueDate: m.dueDate ?? '', priority: m.priority, poleId: m.poleId ?? '', finalizationRequired: m.finalizationRequired, secondCheck: m.secondCheck }), set = (patch: Partial<typeof f>) => setF((v) => ({ ...v, ...patch }))
  return (
    <Modal open size="lg" onClose={onClose} title="Modifier la mission" description="Chaque changement est noté dans l’historique.">
      <form className="space-y-4" onSubmit={async (e) => { e.preventDefault(); if (await act('', { ...f, poleId: f.poleId || null, dueDate: f.dueDate || null }, 'PATCH')) onClose() }}>
        <Field label="Titre" required><Input required value={f.title} onChange={(e) => set({ title: e.target.value })} /></Field>
        <div className="grid gap-4 sm:grid-cols-3"><Field label="Pôle responsable"><Select value={f.poleId} onChange={(e) => set({ poleId: e.target.value })}><option value="">À choisir</option>{(poles.data?.poles ?? []).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</Select></Field><DateField label="Échéance" value={f.dueDate} onChange={(dueDate) => set({ dueDate })} /><Field label="Priorité"><Select value={f.priority} onChange={(e) => set({ priority: e.target.value as Priority })}>{Object.entries(PRIORITY).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}</Select></Field></div>
        <Field label="Description"><Textarea rows={3} value={f.description} onChange={(e) => set({ description: e.target.value })} /></Field><Field label="Objectifs"><Textarea rows={2} value={f.objectives} onChange={(e) => set({ objectives: e.target.value })} /></Field><Field label="Instructions"><Textarea rows={3} value={f.instructions} onChange={(e) => set({ instructions: e.target.value })} /></Field><LinesField label="Livrables attendus" value={f.deliverables} onChange={(deliverables) => set({ deliverables })} /><Field label="Exigences de validation"><Textarea rows={2} value={f.validation} onChange={(e) => set({ validation: e.target.value })} /></Field>
        {m.needsChoice ? <Checkbox label="Livrables finaux à produire après le choix du client" checked={f.finalizationRequired} onChange={(e) => set({ finalizationRequired: e.target.checked })} /> : null}
        <Checkbox label="La direction relit avant l’envoi au client" checked={f.secondCheck} onChange={(e) => set({ secondCheck: e.target.checked })} />
        <Problem text={error} />
        <div className="flex justify-end gap-2"><Button type="button" variant="ghost" onClick={onClose}>Annuler</Button><Button type="submit" disabled={busy}>Enregistrer</Button></div>
      </form>
    </Modal>
  )
}
