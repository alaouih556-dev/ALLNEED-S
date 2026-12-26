import { useCallback, useEffect, useState } from 'react'
import { Link, createFileRoute } from '@tanstack/react-router'
import { ArrowLeft, BellRing, CalendarCheck, Check, ClipboardCheck, Mail, Phone, PhoneCall, Plus, Target } from 'lucide-react'
import { Alert, Badge, Button, Card, Field, Input, Select, Textarea } from '@/components/ui'
import { ConciergeGuard } from '@/features/account-manager/ScopedSection'
import { PageHeader } from '@/components/layouts'
import { LoadingRows, Panel } from '@/components/admin-kit'
import { STEPS, isAppointmentPending, isRestitutionPublished, progressOf } from '@/features/account-manager/journey'
import { getSectorLabel } from '@/lib/sectors'

const COLLECTION_LABEL: Record<string, string> = { needs: 'Besoins', missions: 'Missions', offers: 'Offres', messages: 'Messages', meetings: 'Rendez-vous', quotes: 'Devis', notifications: 'Notifications', consents: 'Consentements', needsSubscriptions: 'Abonnements Besoins', saasSubscriptions: 'Abonnements SaaS', conversations: 'Conversations', registrations: 'Inscriptions' }
import { DocumentsPanel } from '@/features/documents/DocumentsPanel'
import { createNeedProposal, fetchNeedProposals, patchProposal, transmitProposal, PROPOSAL_STATUS_META, type NeedProposal } from '@/lib/besoins'
import { money } from '@/lib/format'

export const Route = createFileRoute('/account-manager/entreprises/$id')({ component: ConciergeCompanyDetail })

type Item = { id: string; title?: string; name?: string; status?: string; createdAt?: string }
type Registration = {
  id: string
  name: string
  email: string
  phone?: string
  sector: string
  city?: string
  appointmentDate?: string
  appointmentSlot?: string
  appointmentStatus?: string
  status?: string
  callStatus?: string
}
type Payload = {
  org: { id: string; fileId?: string | null; name: string; sector: string; city?: string; contactName?: string; contactRole?: string; contactEmail?: string; contactPhone?: string }
  registration?: Registration | null
  collections: Record<string, Item[]>
}

/** Libellés simples des statuts courants ; sinon le statut tel quel. */
const ITEM_STATUS: Record<string, string> = {
  brouillon: 'Brouillon', draft: 'Brouillon', nouveau: 'Nouveau', ouvert: 'Ouvert', en_cours: 'En cours', valide: 'Validé', termine: 'Terminé', terminee: 'Terminée',
  actif: 'Active', en_attente_validation: 'À valider', refuse: 'Refusée', expire: 'Expirée', suspendu: 'En pause', propose: 'Proposé', confirme: 'Confirmé', realise: 'Réalisé', annule: 'Annulé',
}
const newest = <T extends { createdAt?: string }>(rows: T[] = []) => [...rows].sort((x, y) => (y.createdAt || '').localeCompare(x.createdAt || ''))[0]

function ConciergeCompanyDetail() {
  const { id } = Route.useParams()
  const [data, setData] = useState<Payload | null>(null)
  const [error, setError] = useState('')
  const [info, setInfo] = useState('')
  const [busy, setBusy] = useState('')

  const load = useCallback(async () => {
    try {
      const r = await fetch(`/api/account-manager/orgs/${encodeURIComponent(id)}/data`, { credentials: 'same-origin', cache: 'no-store' })
      const b = await r.json()
      if (!r.ok) throw new Error(b.error || 'Chargement impossible')
      setData(b)
      setError('')
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Chargement impossible')
    }
  }, [id])

  useEffect(() => { void load() }, [load])

  async function act(action: 'call' | 'validate-slot') {
    if (!data?.registration) return
    setBusy(action); setError(''); setInfo('')
    try {
      const r = await fetch(`/api/account-manager/registrations/${encodeURIComponent(data.registration.id)}/${action}`, { method: 'POST', credentials: 'same-origin' })
      const b = await r.json()
      if (!r.ok) throw new Error(b.error || 'Action impossible')
      setInfo(action === 'call' ? 'C’est noté : l’appel est enregistré.' : 'Rendez-vous confirmé. Le client a été prévenu.')
      await load()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Action impossible')
    } finally {
      setBusy('')
    }
  }

  const registration = data?.registration || null
  const diagnostic = newest(data?.collections.diagnostics as Array<Item & { createdAt?: string; publishedAt?: string; restitutionVisible?: boolean }> | undefined)
  const offer = newest(data?.collections.offers as Array<Item & { createdAt?: string }> | undefined)
  const slotPending = isAppointmentPending(registration)
  const progress = progressOf({ fileId: data?.org.fileId, appointmentPending: slotPending, diagnosticStatus: diagnostic?.status ?? null, restitutionPublished: isRestitutionPublished(diagnostic), offerStatus: offer?.status ?? null, missionsCount: data?.collections.missions?.length ?? 0 })
  const contactName = data?.org.contactName || registration?.name || ''
  const phone = data?.org.contactPhone || registration?.phone || ''
  const email = data?.org.contactEmail || registration?.email || ''
  const activity = data ? (Object.entries(data.collections) as Array<[string, Item[]]>).filter(([key, rows]) => !['documents', 'diagnostics', 'notifications'].includes(key) && rows.length) : []

  return (
    <ConciergeGuard>
      <div className="am-home">
        <Link to="/account-manager/entreprises" className="am-back"><ArrowLeft size={15} />Mes entreprises</Link>
        {error ? <Alert tone="danger" className="mb-4">{error}</Alert> : null}
        {info ? <Alert tone="success" className="mb-4">{info}</Alert> : null}
        {!data && !error ? <Panel><LoadingRows /></Panel> : null}

        {data ? (
          <>
            <PageHeader
              title={data.org.name}
              description={[getSectorLabel(data.org.sector) || data.org.sector, data.org.city || 'Ville non renseignée'].join(', ')}
              actions={data.org.fileId ? <Link to={`/account-manager/dossiers/${data.org.fileId}` as never}><Button size="sm">Ouvrir le dossier client</Button></Link> : undefined}
            />

            <section className="am-block" aria-labelledby="am-where">
              <h2 id="am-where" className="am-title">Où en est cette entreprise</h2>
              <div className="am-where">
                <div className="am-where-steps">
                  {STEPS.map((s) => (
                    <span key={s.n} className={`am-where-step${s.n < progress.step ? ' is-done' : s.n === progress.step ? ' is-now' : ''}`}>
                      <span className="am-where-n">{s.n < progress.step ? <Check size={14} /> : s.n}</span>
                      <span className="am-where-label">{s.title}</span>
                    </span>
                  ))}
                </div>
                <p className={`am-where-status${progress.yourTurn ? ' is-you' : ''}`}>Étape {progress.step} sur 4 : {progress.status}</p>
              </div>
            </section>

            <section className="am-block" aria-labelledby="am-next">
              <h2 id="am-next" className="am-title">La prochaine chose à faire</h2>
              <div className="am-next">
                {slotPending && registration ? (
                  <>
                    <span className="am-todo-ic" aria-hidden><CalendarCheck size={20} /></span>
                    <div className="am-next-copy">
                      <p className="am-todo-title">Confirmer le rendez-vous</p>
                      <p className="am-todo-why">Le client a demandé {[registration.appointmentDate, registration.appointmentSlot].filter(Boolean).join(', ') || 'un rendez-vous'}. Appelez-le si besoin, puis confirmez.</p>
                    </div>
                    <div className="am-next-actions">
                      <Button disabled={busy !== ''} onClick={() => void act('validate-slot')}><CalendarCheck size={15} />{busy === 'validate-slot' ? 'Confirmation…' : 'Confirmer le rendez-vous'}</Button>
                      {registration.callStatus !== 'effectue' ? <Button variant="outline" disabled={busy !== ''} onClick={() => void act('call')}><PhoneCall size={15} />J’ai appelé le client</Button> : <span className="am-next-note"><Check size={14} />Appel déjà fait</span>}
                    </div>
                  </>
                ) : progress.next === 'read' && diagnostic ? (
                  <>
                    <span className="am-todo-ic" aria-hidden><ClipboardCheck size={20} /></span>
                    <div className="am-next-copy">
                      <p className="am-todo-title">Lire le diagnostic</p>
                      <p className="am-todo-why">Le client a répondu. Lisez ses réponses, puis publiez le bilan pour qu’il le voie.</p>
                    </div>
                    <div className="am-next-actions"><Link to="/account-manager/diagnostics/$id" params={{ id: diagnostic.id }}><Button><ClipboardCheck size={15} />Lire le diagnostic</Button></Link></div>
                  </>
                ) : progress.next === 'propose' || progress.next === 'approve' ? (
                  <>
                    <span className="am-todo-ic" aria-hidden><Target size={20} /></span>
                    <div className="am-next-copy">
                      <p className="am-todo-title">{progress.next === 'approve' ? 'Valider l’offre choisie par le client' : 'Proposer la suite'}</p>
                      <p className="am-todo-why">{progress.next === 'approve' ? 'Le client a choisi une offre. Validez-la pour lancer l’accompagnement.' : 'Le bilan est publié. Proposez l’offre qui répond à ses priorités.'}</p>
                    </div>
                    <div className="am-next-actions"><Link to="/account-manager/suivi-commercial"><Button><Target size={15} />{progress.next === 'approve' ? 'Valider' : 'Proposer'}</Button></Link></div>
                  </>
                ) : progress.next === 'remind' ? (
                  <>
                    <span className="am-todo-ic" aria-hidden><BellRing size={20} /></span>
                    <div className="am-next-copy">
                      <p className="am-todo-title">Rappeler au client de commencer son diagnostic</p>
                      <p className="am-todo-why">Le client n’a pas encore commencé à répondre. Un appel ou un e-mail suffit.</p>
                    </div>
                    <div className="am-next-actions">
                      {phone ? <a href={`tel:${phone.replace(/\s+/g, '')}`}><Button><Phone size={15} />Appeler</Button></a> : null}
                      {email ? <a href={`mailto:${email}`}><Button variant={phone ? 'outline' : undefined}><Mail size={15} />Écrire un e-mail</Button></a> : null}
                      {!phone && !email ? <span className="am-next-note">Aucun téléphone ni e-mail enregistré.</span> : null}
                    </div>
                  </>
                ) : (
                  <>
                    <span className="am-done-ic" aria-hidden><Check size={20} /></span>
                    <div className="am-next-copy">
                      <p className="am-todo-title">Rien à faire pour le moment</p>
                      <p className="am-todo-why">{progress.status}. Nous vous préviendrons quand ce sera à vous.</p>
                    </div>
                  </>
                )}
              </div>
            </section>

            <section className="am-block" aria-labelledby="am-contact">
              <h2 id="am-contact" className="am-title">Le contact</h2>
              <div className="am-contact">
                <div className="am-contact-who"><span className="am-contact-name">{contactName || 'Contact non renseigné'}</span>{data.org.contactRole ? <span className="am-contact-role">{data.org.contactRole}</span> : null}</div>
                {phone ? <a className="am-contact-link" href={`tel:${phone.replace(/\s+/g, '')}`}><Phone size={15} />{phone}</a> : <span className="am-contact-none"><Phone size={15} />Pas de téléphone</span>}
                {email ? <a className="am-contact-link" href={`mailto:${email}`}><Mail size={15} />{email}</a> : <span className="am-contact-none"><Mail size={15} />Pas d’e-mail</span>}
              </div>
            </section>

            <section className="am-block" aria-labelledby="am-activity">
              <h2 id="am-activity" className="am-title">Ce qu’il y a dans le dossier</h2>
              {!activity.length ? <p className="am-sub">Rien pour l’instant. Les besoins, offres, missions et rendez-vous apparaîtront ici.</p> : null}
              <div className="am-activity">
                {activity.map(([key, rows]) => (
                  <details key={key} id={key} className="am-activity-group">
                    <summary><span>{COLLECTION_LABEL[key] ?? key}</span><span className="am-activity-count">{rows.length}</span></summary>
                    <ul>
                      {rows.map((row) => (
                        <li key={row.id}>
                          <span className="am-activity-title">{row.title || row.name || 'Sans titre'}</span>
                          {row.status ? <Badge tone={['valide', 'actif', 'termine', 'terminee', 'confirme', 'realise'].includes(row.status) ? 'success' : 'neutral'}>{ITEM_STATUS[row.status] ?? row.status}</Badge> : null}
                        </li>
                      ))}
                    </ul>
                  </details>
                ))}
              </div>
            </section>

            {data.collections.needs?.length ? (
              <section className="am-block">
                <ConciergeProposalsPanel needs={data.collections.needs} />
              </section>
            ) : null}

            <div id="documents" className="scroll-mt-6">
              <DocumentsPanel orgId={id} variant="staff" />
            </div>
          </>
        ) : null}
      </div>
    </ConciergeGuard>
  )
}

const EMPTY_PROPOSAL = { providerName: '', title: '', description: '', deliveryDelay: '', amount: '', recommended: false, negotiated: false }

function ConciergeProposalsPanel({ needs }: { needs: Item[] }) {
  const [needId, setNeedId] = useState('')
  const [proposals, setProposals] = useState<NeedProposal[]>([])
  const [form, setForm] = useState(EMPTY_PROPOSAL)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [info, setInfo] = useState('')
  const [formOpen, setFormOpen] = useState(false)

  const loadProposals = useCallback(async (id: string) => {
    if (!id) { setProposals([]); return }
    try {
      const result = await fetchNeedProposals(id)
      setProposals(result.proposals)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Chargement des propositions impossible')
    }
  }, [])

  useEffect(() => { void loadProposals(needId) }, [needId, loadProposals])

  useEffect(() => { if (!needId && needs.length) setNeedId(needs[0].id) }, [needs, needId])

  async function submit() {
    if (!needId || !form.providerName.trim() || !form.title.trim()) return
    setBusy(true); setError(''); setInfo('')
    try {
      await createNeedProposal(needId, {
        providerName: form.providerName.trim(),
        title: form.title.trim(),
        description: form.description.trim(),
        deliveryDelay: form.deliveryDelay.trim() || null,
        amount: form.amount === '' ? null : Number(form.amount),
        recommended: form.recommended,
        negotiated: form.negotiated,
      })
      setForm(EMPTY_PROPOSAL)
      setFormOpen(false)
      setInfo('Brouillon enregistré. Transmettez-le lorsque la proposition est prête.')
      await loadProposals(needId)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Proposition non enregistrée')
    } finally {
      setBusy(false)
    }
  }

  async function updateStatus(id: string, status: NeedProposal['status']) {
    setBusy(true); setError('')
    try {
      await patchProposal(id, { status })
      await loadProposals(needId)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Mise à jour impossible')
    } finally {
      setBusy(false)
    }
  }

  async function transmit(id: string) {
    setBusy(true); setError(''); setInfo('')
    try {
      await transmitProposal(id)
      setInfo('Proposition transmise au client. Le besoin attend maintenant sa décision.')
      await loadProposals(needId)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Transmission impossible')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Card className="p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="font-semibold text-ink-950">Propositions de prestataires</h2>
          <p className="text-sm text-ink-500">Quand le client a un besoin, proposez-lui un prestataire ici.</p>
        </div>
        {needs.length > 0 && !formOpen ? <Button size="sm" onClick={() => setFormOpen(true)}><Plus size={14} />Ajouter une proposition</Button> : null}
      </div>
      {error ? <Alert tone="danger" className="mt-3">{error}</Alert> : null}
      {info ? <Alert tone="success" className="mt-3">{info}</Alert> : null}

      {needs.length === 0 ? (
        <p className="mt-3 text-sm text-ink-500">Aucun besoin pour cette entreprise. Le client doit d’abord déposer un besoin.</p>
      ) : (
        <>
          {formOpen ? <div className="mt-3 space-y-4">
            <Field label="Besoin concerné">
              <Select value={needId} onChange={(e) => setNeedId(e.target.value)}>
                {needs.map((need) => <option key={need.id} value={need.id}>{need.title || 'Sans titre'}</option>)}
              </Select>
            </Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Prestataire" required>
                <Input value={form.providerName} onChange={(e) => setForm((f) => ({ ...f, providerName: e.target.value }))} placeholder="Nom du prestataire" />
              </Field>
              <Field label="Intitulé de la proposition" required>
                <Input value={form.title} onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))} placeholder="Prestation proposée" />
              </Field>
            </div>
            <Field label="Description">
              <Textarea rows={3} value={form.description} onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))} placeholder="Périmètre, délai, points clés…" />
            </Field>
            <div className="grid gap-4 sm:grid-cols-4">
              <Field label="Montant (DH)">
                <Input type="number" value={form.amount} onChange={(e) => setForm((f) => ({ ...f, amount: e.target.value }))} placeholder="Facultatif" />
              </Field>
              <Field label="Délai">
                <Input value={form.deliveryDelay} onChange={(e) => setForm((f) => ({ ...f, deliveryDelay: e.target.value }))} placeholder="Ex. 3 semaines" />
              </Field>
              <label className="flex items-center gap-2 text-sm text-ink-700">
                <input type="checkbox" checked={form.recommended} onChange={(e) => setForm((f) => ({ ...f, recommended: e.target.checked }))} />
                Proposition recommandée
              </label>
              <label className="flex items-center gap-2 text-sm text-ink-700">
                <input type="checkbox" checked={form.negotiated} onChange={(e) => setForm((f) => ({ ...f, negotiated: e.target.checked }))} />
                Proposition négociée
              </label>
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="outline" disabled={busy} onClick={() => { setFormOpen(false); setForm(EMPTY_PROPOSAL) }}>Annuler</Button>
              <Button disabled={busy || !form.providerName.trim() || !form.title.trim()} onClick={() => void submit()}>
                {busy ? 'Enregistrement…' : 'Enregistrer le brouillon'}
              </Button>
            </div>
          </div> : null}

          <div className="mt-5 divide-y divide-ink-50 border-t border-ink-100 pt-2">
            {proposals.length === 0 ? <p className="py-3 text-xs text-ink-500">Aucune proposition pour ce besoin.</p> : null}
            {proposals.map((proposal) => {
              const meta = PROPOSAL_STATUS_META[proposal.status] ?? PROPOSAL_STATUS_META.proposee
              return (
                <div key={proposal.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-ink-900">{proposal.providerName} · {proposal.title}</p>
                    <p className="text-xs text-ink-500">{proposal.amount != null ? money(proposal.amount) : 'montant à préciser'}{proposal.deliveryDelay ? ` · ${proposal.deliveryDelay}` : ''}{proposal.recommended ? ' · recommandée' : ''}{proposal.negotiated ? ' · négociée' : ''}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge tone={meta.tone}>{meta.label}</Badge>
                    {!proposal.sentAt && !['envoyee', 'acceptee', 'refusee'].includes(proposal.status) ? (
                      <>
                      <Select value={proposal.status} onChange={(e) => void updateStatus(proposal.id, e.target.value as NeedProposal['status'])}>
                        <option value="brouillon">Brouillon</option>
                        <option value="proposee">Proposée</option>
                        <option value="en_etude">En étude</option>
                      </Select>
                      <Button size="sm" disabled={busy} onClick={() => void transmit(proposal.id)}>Transmettre au client</Button>
                      </>
                    ) : null}
                  </div>
                </div>
              )
            })}
          </div>
        </>
      )}
    </Card>
  )
}
