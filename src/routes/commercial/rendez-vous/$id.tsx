import { useEffect, useState, type ReactNode } from 'react'
import { Link, createFileRoute } from '@tanstack/react-router'
import { FolderOpen, ArrowLeft, CalendarClock, MapPin, MessageCircle, Phone, PlayCircle, Save } from 'lucide-react'
import { PageHeader } from '@/components/layouts'
import { Alert, Badge, Button, Field, Input, Modal, Select, Textarea } from '@/components/ui'
import { LoadingRows, Panel } from '@/components/admin-kit'
import { GateMessage } from '@/features/auth/WorkspaceGate'
import { SECTORS_CONFIG } from '@/lib/sectors'
import { extraRequirements, MODE_LABEL, STAGE_LABEL, STAGE_ORDER, STAGE_TONE, errorText, fieldSend, longDate, mapsHref, meetingHappened, money, proposalText, shortDate, telHref, useField, whatsappHref, type FieldAppointment, type Proposal, type SalesStage } from '@/features/commercial/core'
import { NeedChips } from '@/features/crm/core'
import { SAAS_MONTHLY_PRICE } from '@/lib/saas-subscription'
import { NEEDS_PLAN_CODES, NEEDS_PLAN_NAMES, NEEDS_PLAN_PRICES } from '@/lib/besoins'
import { OFFER_CODES, OFFER_PRICES } from '@/lib/accompagnement'

export const Route = createFileRoute('/commercial/rendez-vous/$id')({ component: AppointmentDetails })

function AppointmentDetails() {
  const { id } = Route.useParams()
  const { upsert, me } = useField()
  const [a, setA] = useState<FieldAppointment | null>(null)
  const [error, setError] = useState('')
  useEffect(() => {
    let live = true
    fieldSend<FieldAppointment>(`/appointments/${encodeURIComponent(id)}`).then((x) => { if (live) setA(x) }).catch((e) => { if (live) setError(errorText(e)) })
    return () => { live = false }
  }, [id])
  const saved = (x: FieldAppointment) => { setA(x); upsert(x) }

  if (error) return <GateMessage title="Rendez-vous introuvable" detail={error}><Link to={'/commercial/rendez-vous' as never}><Button>Mes rendez-vous</Button></Link></GateMessage>
  if (!a) return <LoadingRows count={6} />
  const wa = a.contactPhone ? whatsappHref(a.contactPhone) : null
  const maps = mapsHref(a)
  const planned = a.salesStage === 'scheduled' && !['cancelled', 'no_show'].includes(a.status)

  return (
    <div className="space-y-5">
      <Link to={'/commercial/rendez-vous' as never} className="inline-flex items-center gap-1.5 text-sm font-semibold text-ink-600 hover:text-ink-900"><ArrowLeft size={15} />Mes rendez-vous</Link>
      <PageHeader eyebrow={`${longDate(a.date)} · ${a.start} – ${a.end}`} title={a.company || 'Prospect'} description={[a.contactPerson, a.sector, a.city].filter(Boolean).join(' · ') || undefined} />

      <div className="flex flex-wrap items-center gap-2">
        <Badge tone={STAGE_TONE[a.salesStage]}>{STAGE_LABEL[a.salesStage]}</Badge>
        <Badge tone="neutral">{MODE_LABEL[a.meetingMode]}</Badge>
        {a.meetingStartedAt ? <Badge tone="info">Démarré à {new Date(a.meetingStartedAt).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}</Badge> : null}
        {a.rescheduleRequest?.status === 'open' ? <Badge tone="warning">Report demandé</Badge> : null}
        <span className="ml-auto" />
        {a.registrationId ? <Link to={`/commercial/dossiers/${a.registrationId}` as never}><Button size="sm"><FolderOpen size={14} />Dossier client</Button></Link> : null}
        {a.contactPhone ? <a href={telHref(a.contactPhone)}><Button size="sm" variant="outline"><Phone size={14} />Appeler</Button></a> : null}
        {wa ? <a href={wa} target="_blank" rel="noreferrer"><Button size="sm" variant="outline"><MessageCircle size={14} />WhatsApp</Button></a> : null}
        {maps ? <a href={maps} target="_blank" rel="noreferrer"><Button size="sm" variant="outline"><MapPin size={14} />Google Maps</Button></a> : null}
        {planned ? <StartButton a={a} today={me!.today} onSaved={saved} /> : null}
        {planned ? <RescheduleButton a={a} onSaved={saved} /> : null}
      </div>
      {a.meetingStartedAt && a.salesStage === 'scheduled' ? <Alert tone="info">Rendez-vous en cours depuis {new Date(a.meetingStartedAt).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}. Pour le terminer, rédigez le compte rendu et indiquez le résultat ci-dessous : vous ne pourrez pas démarrer d’autre rendez-vous avant.</Alert> : a.awaitingReport ? <Alert tone="warning">Ce rendez-vous est passé : rédigez son compte rendu et indiquez ce que vous avez fait avec ce client.</Alert> : null}
      {a.actualEnd ? <Alert tone="success">Rencontre terminée à {a.actualEnd} (prévue jusqu’à {a.end}) : le reste du créneau est de nouveau disponible pour l’équipe CRM.</Alert> : null}
      {a.rescheduleRequest ? <Alert tone={a.rescheduleRequest.status === 'open' ? 'warning' : 'info'}>{a.rescheduleRequest.status === 'open' ? 'Demande de report envoyée à l’équipe CRM' : 'Demande de report traitée par l’équipe CRM'} : {a.rescheduleRequest.reason}{a.rescheduleRequest.proposedDate ? ` (proposé : ${shortDate(a.rescheduleRequest.proposedDate)}${a.rescheduleRequest.proposedStart ? ` à ${a.rescheduleRequest.proposedStart}` : ''})` : ''}</Alert> : null}

      <div className="grid gap-5 xl:grid-cols-2">
        <Panel title="Prospect">
          {a.leadOpportunity ? <div className="px-5 pt-4"><div className="crm-needs-block"><h3>Besoins</h3><NeedChips value={a.leadOpportunity} /></div></div> : null}
          <Facts rows={[['Entreprise', a.company], ['Personne de contact', a.contactPerson], ['Téléphone', a.contactPhone + (a.contactPhone2 ? ` · ${a.contactPhone2}` : '')], ['E-mail', a.contactEmail ? <a className="underline" href={`mailto:${a.contactEmail}`}>{a.contactEmail}</a> : ''], ['Secteur', a.sector], ['Adresse', [a.address, a.city, a.region].filter(Boolean).join(', ')]]} />
        </Panel>
        <Panel title="Rendez-vous">
          <Facts rows={[['Date et heure', `${longDate(a.date)} · ${a.start} – ${a.end}`], ['Type de rencontre', `${MODE_LABEL[a.meetingMode]}${a.type ? ` · ${a.type}` : ''}`], ['Statut', `${STAGE_LABEL[a.salesStage]} · ${me!.labels[a.status] || a.status}`], ['Commercial', a.commercialName]]} />
        </Panel>
        <Panel title="Informations du CRM" className="xl:col-span-2">
          <Facts rows={[['Rendez-vous pris par', a.agentName], ['Créé le', shortDate(a.createdAt)], ['Besoins du prospect', extraRequirements(a)], ['Notes de l’agent', a.notes], ['Notes sur le contact', a.contactNotes || '']]} />
          {a.contactHistory?.length ? (
            <details className="border-t border-ink-100 px-5 py-3">
              <summary className="cursor-pointer text-sm font-semibold text-ink-800">Historique des échanges ({a.contactHistory.length})</summary>
              <ul className="mt-2 space-y-1.5 text-sm text-ink-700">{a.contactHistory.map((h, i) => <li key={i}><b>{h.title}</b> · {shortDate(h.at)}{h.by ? ` · ${h.by}` : ''}{h.detail ? <span className="block text-ink-500">{h.detail}</span> : null}</li>)}</ul>
            </details>
          ) : null}
        </Panel>
      </div>

      <OutcomePanel a={a} onSaved={saved} />
      <NotesPanel a={a} onSaved={saved} />

      {a.history?.length ? (
        <Panel title="Historique du rendez-vous">
          <ul className="space-y-1.5 px-5 py-4 text-sm text-ink-700">{[...a.history].reverse().map((h, i) => <li key={i}><b className="text-ink-900">{h.action}</b> · {new Date(h.at).toLocaleString('fr-FR')} · {h.byName}</li>)}</ul>
        </Panel>
      ) : null}
    </div>
  )
}

function Facts({ rows }: { rows: Array<[string, ReactNode]> }) {
  return (
    <dl className="cm-detail">
      {rows.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v || <span className="text-ink-400">Non renseigné</span>}</dd></div>)}
    </dl>
  )
}

function StartButton({ a, today, onSaved }: { a: FieldAppointment; today: string; onSaved: (a: FieldAppointment) => void }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  if (a.meetingStartedAt) return null
  if (a.date > today) return <span className="text-xs text-ink-500">Démarrage possible le jour du rendez-vous</span>
  return (
    <span className="inline-flex flex-col items-end gap-1">
      <Button size="sm" disabled={busy} onClick={async () => { setBusy(true); setError(''); try { onSaved(await fieldSend<FieldAppointment>(`/appointments/${a.id}/start`, 'POST', {})) } catch (e) { setError(errorText(e)) } finally { setBusy(false) } }}><PlayCircle size={14} />Démarrer le rendez-vous</Button>
      {error ? <span className="max-w-xs text-right text-xs text-red-600">{error}</span> : null}
    </span>
  )
}

function RescheduleButton({ a, onSaved }: { a: FieldAppointment; onSaved: (a: FieldAppointment) => void }) {
  const [open, setOpen] = useState(false)
  const [form, setForm] = useState({ reason: '', proposedDate: '', proposedStart: '' })
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  async function send() {
    if (!form.reason.trim()) { setError('Indiquez le motif du report.'); return }
    setBusy(true); setError('')
    try { onSaved(await fieldSend<FieldAppointment>(`/appointments/${a.id}/reschedule`, 'POST', { reason: form.reason, proposedDate: form.proposedDate || null, proposedStart: form.proposedStart || null })); setOpen(false) } catch (e) { setError(errorText(e)) } finally { setBusy(false) }
  }
  return (
    <>
      <Button size="sm" variant="ghost" disabled={a.rescheduleRequest?.status === 'open'} onClick={() => setOpen(true)}><CalendarClock size={14} />Demander un report</Button>
      <Modal open={open} onClose={() => setOpen(false)} title="Demander un report" description="L’équipe CRM choisit le nouveau créneau avec le prospect. Le rendez-vous actuel reste valable jusqu’à sa décision.">
        <div className="space-y-4">
          {error ? <Alert tone="danger">{error}</Alert> : null}
          <Field label="Motif" required><Textarea rows={3} maxLength={1000} value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })} /></Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Date proposée" hint="Facultatif"><Input type="date" value={form.proposedDate} onChange={(e) => setForm({ ...form, proposedDate: e.target.value })} /></Field>
            <Field label="Heure proposée" hint="Facultatif"><Input type="time" value={form.proposedStart} onChange={(e) => setForm({ ...form, proposedStart: e.target.value })} /></Field>
          </div>
          <div className="flex justify-end gap-2"><Button variant="ghost" onClick={() => setOpen(false)}>Annuler</Button><Button disabled={busy} onClick={() => void send()}>{busy ? 'Envoi…' : 'Envoyer la demande'}</Button></div>
        </div>
      </Modal>
    </>
  )
}

const MET: SalesStage[] = ['completed', 'follow_up', 'negotiation', 'won', 'lost']
const WITH_PROPOSAL: SalesStage[] = ['follow_up', 'negotiation', 'won']
type PlanForm = { saas: boolean; needsPlan: string; offerCode: string; note: string }
const planOf = (p: Proposal | null): PlanForm => ({ saas: Boolean(p?.saas), needsPlan: p?.needsPlan || '', offerCode: p?.offerCode || '', note: p?.note || '' })
const planEmpty = (p: PlanForm) => !p.saas && !p.needsPlan && !p.offerCode
const samePlan = (x: PlanForm, y: PlanForm) => x.saas === y.saas && x.needsPlan === y.needsPlan && x.offerCode === y.offerCode && x.note === y.note

/** Résultat de la rencontre : compte rendu obligatoire, formule choisie, synchronisé avec le CRM. */
function OutcomePanel({ a, onSaved }: { a: FieldAppointment; onSaved: (a: FieldAppointment) => void }) {
  const { me } = useField()
  const [form, setForm] = useState({ stage: a.salesStage, followUpAt: a.followUpAt || '', lostReason: a.lostReason || '', meetingSummary: a.meetingSummary || '', discoveredNeeds: a.discoveredNeeds || '', email: a.contactEmail || '', company: a.company || '', contactPerson: a.contactPerson || '', sector: '' })
  const [plan, setPlan] = useState<PlanForm>(planOf(a.proposal))
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)
  useEffect(() => setForm((f) => ({ ...f, stage: a.salesStage })), [a.salesStage])
  const set = (k: keyof typeof form, v: string) => setForm((f) => ({ ...f, [k]: v }))
  const locked = a.salesStage === 'won'
  const happened = meetingHappened(a, me!.today)
  const stages = happened ? STAGE_ORDER : STAGE_ORDER.filter((x) => !MET.includes(x))
  const showPlan = WITH_PROPOSAL.includes(form.stage)
  const monthly = (plan.saas ? SAAS_MONTHLY_PRICE : 0) + (plan.needsPlan ? NEEDS_PLAN_PRICES[plan.needsPlan as keyof typeof NEEDS_PLAN_PRICES] : 0)

  async function save() {
    setError(''); setNotice('')
    const closing = MET.includes(form.stage) && form.stage !== a.salesStage
    if (closing && form.meetingSummary.trim().length < 10) { setError('Rédigez le compte rendu de la rencontre (au moins 10 caractères) : il est obligatoire pour indiquer le résultat.'); return }
    if (form.stage === 'follow_up' && !form.followUpAt) { setError('Indiquez la date de relance.'); return }
    if (form.stage === 'lost' && !form.lostReason.trim()) { setError('Indiquez le motif de la perte.'); return }
    if (form.stage === 'won' && planEmpty(plan)) { setError('Indiquez l’abonnement choisi par le client.'); return }
    if (form.stage === 'won' && (!form.email || !form.sector || !form.company.trim() || !form.contactPerson.trim())) { setError('Pour un deal gagné, indiquez l’entreprise, le contact, son e-mail et son secteur : ils servent à créer son compte client.'); return }
    setBusy(true)
    const body: Record<string, unknown> = { meetingSummary: form.meetingSummary, discoveredNeeds: form.discoveredNeeds }
    const proposal = { saas: plan.saas, needsPlan: plan.needsPlan || null, offerCode: plan.offerCode || null, note: plan.note }
    if (form.stage !== a.salesStage || form.stage === 'follow_up' || form.stage === 'lost') {
      body.stage = form.stage
      if (form.stage === 'follow_up') body.followUpAt = form.followUpAt
      if (form.stage === 'lost') body.lostReason = form.lostReason
      if (form.stage === 'won') Object.assign(body, { email: form.email, sector: form.sector, company: form.company, contactPerson: form.contactPerson })
      if (showPlan && !planEmpty(plan)) body.proposal = proposal
    } else if (showPlan && !locked && !samePlan(plan, planOf(a.proposal))) body.proposal = proposal
    try {
      onSaved(await fieldSend<FieldAppointment>(`/appointments/${a.id}`, 'PATCH', body))
      setNotice(form.stage === 'won' && a.salesStage !== 'won' ? 'Deal gagné : la demande de compte client a été transmise à l’administration ALLNEEDS pour validation.' : closing ? 'Rendez-vous terminé : compte rendu et résultat transmis à l’équipe CRM.' : 'Enregistré et transmis à l’équipe CRM.')
    } catch (e) { setError(errorText(e)) } finally { setBusy(false) }
  }

  return (
    <Panel title="Compte rendu et résultat" description="Obligatoire pour terminer le rendez-vous. Visible par l’agent CRM et l’administration.">
      <div className="space-y-4 p-5">
        {error ? <Alert tone="danger">{error}</Alert> : null}
        {notice && !locked ? <Alert tone="success">{notice}</Alert> : null}
        {locked ? <Alert tone="success">Deal gagné{a.convertedRegistrationId ? ' : le compte client est en cours de création par l’administration' : ''}. Le résultat ne peut plus être modifié.</Alert> : null}
        {!happened ? <Alert tone="info">Le rendez-vous n’a pas encore eu lieu : démarrez-le (ou attendez son heure) pour indiquer son résultat.</Alert> : null}
        <Field label="Compte rendu de la rencontre" required hint="Ce que vous avez présenté, la réaction du client, la suite convenue."><Textarea rows={4} maxLength={8000} value={form.meetingSummary} disabled={!happened && !a.meetingSummary} onChange={(e) => set('meetingSummary', e.target.value)} /></Field>
        <Field label="Besoins identifiés pendant la rencontre"><Textarea rows={2} maxLength={4000} value={form.discoveredNeeds} onChange={(e) => set('discoveredNeeds', e.target.value)} /></Field>
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Ce que vous avez fait avec ce client" required>
            <Select value={form.stage} disabled={locked} onChange={(e) => set('stage', e.target.value)}>{stages.map((x) => <option key={x} value={x}>{STAGE_LABEL[x as SalesStage]}</option>)}</Select>
          </Field>
          {form.stage === 'follow_up' ? <Field label="Date de relance" required><Input type="date" min={me!.today} value={form.followUpAt} onChange={(e) => set('followUpAt', e.target.value)} /></Field> : null}
          {form.stage === 'lost' ? <Field label="Motif de la perte" required className="sm:col-span-2"><Input value={form.lostReason} maxLength={1000} onChange={(e) => set('lostReason', e.target.value)} placeholder="Prix, timing, concurrent, pas de besoin…" /></Field> : null}
        </div>

        {showPlan ? (
          locked ? (
            <div className="rounded-xl border border-ink-100 p-4 text-sm"><b className="text-ink-900">Abonnement choisi :</b> {proposalText(a.proposal) || '—'}{a.proposal?.monthlyTotal ? ` · ${money(a.proposal.monthlyTotal)} / mois` : ''}{a.proposal?.offerCode ? ` · offre ${money(a.proposal.offerPrice)}` : ''}</div>
          ) : (
            <div className="rounded-xl border border-ink-100 p-4">
              <p className="mb-3 text-sm font-semibold text-ink-900">{form.stage === 'won' ? 'Abonnement choisi par le client' : 'Abonnement envisagé'}{form.stage === 'won' ? <span className="text-red-600"> *</span> : null}</p>
              <div className="grid gap-4 sm:grid-cols-3">
                <label className="flex items-center gap-2 self-end pb-2 text-sm text-ink-800"><input type="checkbox" checked={plan.saas} onChange={(e) => setPlan({ ...plan, saas: e.target.checked })} />Espace métier SaaS · {money(SAAS_MONTHLY_PRICE)} / mois</label>
                <Field label="Abonnement Besoins"><Select value={plan.needsPlan} onChange={(e) => setPlan({ ...plan, needsPlan: e.target.value })}><option value="">Aucun</option>{NEEDS_PLAN_CODES.map((c) => <option key={c} value={c}>{NEEDS_PLAN_NAMES[c]} · {money(NEEDS_PLAN_PRICES[c])} / mois</option>)}</Select></Field>
                <Field label="Offre d’accompagnement"><Select value={plan.offerCode} onChange={(e) => setPlan({ ...plan, offerCode: e.target.value })}><option value="">Aucune</option>{OFFER_CODES.map((c) => <option key={c} value={c}>{c} · {money(OFFER_PRICES[c])}</option>)}</Select></Field>
              </div>
              <Field label="Précision" className="mt-3" hint="Facultatif : date de démarrage souhaitée, conditions évoquées…"><Input value={plan.note} maxLength={1000} onChange={(e) => setPlan({ ...plan, note: e.target.value })} /></Field>
              {!planEmpty(plan) ? <p className="mt-3 text-sm text-ink-700">Total mensuel : <b className="text-ink-950">{money(monthly)}</b>{plan.offerCode ? <> · offre {plan.offerCode} : <b className="text-ink-950">{money(OFFER_PRICES[plan.offerCode as keyof typeof OFFER_PRICES])}</b></> : null}. Prix de la plateforme, activés par l’administration après validation.</p> : null}
            </div>
          )
        ) : null}

        {form.stage === 'won' && !locked ? (
          <div className="rounded-xl border border-ink-100 p-4">
            <p className="mb-3 text-sm text-ink-700">Le client sera créé via le circuit habituel : l’administration valide la demande, puis le client reçoit son accès. Si un compte existe déjà pour cet e-mail, il est rattaché au lieu d’être recréé.</p>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Entreprise" required><Input value={form.company} maxLength={180} onChange={(e) => set('company', e.target.value)} /></Field>
              <Field label="Personne de contact" required><Input value={form.contactPerson} maxLength={160} onChange={(e) => set('contactPerson', e.target.value)} /></Field>
              <Field label="E-mail du client" required><Input type="email" value={form.email} maxLength={200} onChange={(e) => set('email', e.target.value)} /></Field>
              <Field label="Secteur" required><Select value={form.sector} onChange={(e) => set('sector', e.target.value)}><option value="">Choisir…</option>{SECTORS_CONFIG.map((x) => <option key={x.slug} value={x.slug}>{x.label.fr}</option>)}</Select></Field>
            </div>
          </div>
        ) : null}
        <div className="flex justify-end"><Button disabled={busy} onClick={() => void save()}><Save size={15} />{busy ? 'Enregistrement…' : a.salesStage === 'scheduled' && MET.includes(form.stage) ? 'Terminer le rendez-vous' : 'Enregistrer'}</Button></div>
      </div>
    </Panel>
  )
}

function NotesPanel({ a, onSaved }: { a: FieldAppointment; onSaved: (a: FieldAppointment) => void }) {
  const [notes, setNotes] = useState(a.privateNotes || '')
  const [state, setState] = useState<'idle' | 'busy' | 'saved' | string>('idle')
  return (
    <Panel title="Mes notes privées" description="Visibles uniquement par vous : ni l’équipe CRM ni l’administration ne les voient.">
      <div className="space-y-3 p-5">
        <Textarea rows={4} maxLength={8000} value={notes} onChange={(e) => { setNotes(e.target.value); setState('idle') }} />
        <div className="flex items-center justify-end gap-3">
          {state === 'saved' ? <span className="text-sm text-emerald-700">Notes enregistrées.</span> : state !== 'idle' && state !== 'busy' ? <span className="text-sm text-red-600">{state}</span> : null}
          <Button size="sm" variant="outline" disabled={state === 'busy' || notes === (a.privateNotes || '')} onClick={async () => { setState('busy'); try { onSaved(await fieldSend<FieldAppointment>(`/appointments/${a.id}`, 'PATCH', { privateNotes: notes })); setState('saved') } catch (e) { setState(errorText(e)) } }}>Enregistrer mes notes</Button>
        </div>
      </div>
    </Panel>
  )
}
