import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { Link } from '@tanstack/react-router'
import { ArrowLeft, CalendarCheck2, Check, Download, Mail, Phone, UsersRound } from 'lucide-react'
import { PageHeader } from '@/components/layouts'
import { Alert, Badge, Button, Field, Input, Modal, Select, Tabs, Textarea } from '@/components/ui'
import { LoadingRows, Panel } from '@/components/admin-kit'
import { GateMessage } from '@/features/auth/WorkspaceGate'
import { useAuth } from '@/features/auth/AuthContext'
import { useApiResource } from '@/lib/useApiResource'
import { AdvancedDiagnostic } from './AdvancedDiagnostic'
import { ReportEditor } from './ReportEditor'
import { ReportView } from './ReportView'
import { Interview } from '@/features/diagnostic/Interview'
import { ReportV2Editor } from '@/features/diagnostic/ReportV2Editor'
import { Results } from '@/features/diagnostic/Results'
import { addPhrases } from '@/i18n'
import { SECTORS_CONFIG } from '@/lib/sectors'
import { OrgMissions } from '@/features/delivery/links'
import {
  EVENT_LABEL, LIFECYCLE, MEETING_FORMAT, MEETING_STATUS, PAYMENT_METHOD, PAYMENT_STATUS, SITUATION, clientFilePath, dateTime, isReportV2, dayLong, dayShort, errorText, localDay, mad, newKey, reached, send,
  type ClientFile as File, type DiagnosticFile, type Lifecycle, type PaymentMethod, type PaymentState, type Person,
} from './core'

type Tab = 'dossier' | 'initial' | 'approfondi' | 'resultats' | 'rapport' | 'offre' | 'abonnement' | 'missions' | 'historique'

/** Dossier client partagé par l'administration, l'Account Manager, le commercial et l'agent CRM affectés. */
export function ClientFile({ id }: { id: string }) {
  const role = useAuth().user?.role
  const { data, loading, error, setData } = useApiResource<File>(`/api/journey/clients/${encodeURIComponent(id)}`)
  const [tab, setTab] = useState<Tab>('dossier')
  const back = clientFilePath(role)
  useEffect(() => { addPhrases(data?.i18n) }, [data?.i18n])
  if (error && !data) return <GateMessage title="Dossier introuvable" detail={error}><Link to={back as never}><Button>Dossiers clients</Button></Link></GateMessage>
  if (loading && !data) return <LoadingRows count={6} />
  if (!data) return null
  const own = data.viewer === 'commercial'
  const tabs: { value: Tab; label: string; show: boolean }[] = [
    { value: 'dossier', label: 'Dossier', show: true },
    { value: 'initial', label: 'Diagnostic 360°', show: true },
    { value: 'approfondi', label: 'Diagnostic approfondi', show: own || Boolean(data.advanced) },
    { value: 'resultats', label: 'Comparaison', show: Boolean(data.results) || data.history.length > 1 },
    { value: 'rapport', label: 'Rapport', show: Boolean(data.report) || data.statuses.report === 'validated' || own },
    { value: 'offre', label: data.viewer === 'crm' ? 'Offre' : 'Offre et paiements', show: Boolean(data.offer) || data.can.offer || Boolean(data.requestedOffer) },
    { value: 'abonnement', label: 'Abonnement', show: Boolean(data.subscription) || Boolean(data.offer) },
    { value: 'missions', label: 'Missions', show: Boolean(data.offer && data.orgId) },
    { value: 'historique', label: 'Historique', show: true },
  ]
  const props = { file: data, onChange: setData }
  return (
    <div className="space-y-5">
      <Link to={back as never} className="inline-flex items-center gap-1.5 text-sm font-semibold text-ink-600 hover:text-ink-900"><ArrowLeft size={15} />Dossiers clients</Link>
      <PageHeader eyebrow="Dossier client" title={data.company} description={[data.contact, data.sector, data.city].filter(Boolean).join(' · ')} />
      <div className="flex flex-wrap items-center gap-2">
        <Badge tone={LIFECYCLE[data.lifecycle].tone}>{LIFECYCLE[data.lifecycle].label}</Badge>
        {!data.active ? <Badge tone="danger">Entreprise désactivée</Badge> : null}
        <span className="ml-auto" />
        {data.phone ? <a href={`tel:${data.phone.replace(/[^+\d]/g, '')}`}><Button size="sm" variant="outline"><Phone size={14} />Appeler</Button></a> : null}
        <a href={`mailto:${data.email}`}><Button size="sm" variant="outline"><Mail size={14} />Écrire</Button></a>
      </div>
      <Tabs value={tab} onChange={(v) => setTab(v as Tab)} tabs={tabs.filter((t) => t.show)} />
      {tab === 'dossier' ? <Overview {...props} go={setTab} /> : null}
      {tab === 'initial' ? <InitialTab file={data} /> : null}
      {tab === 'approfondi' ? <AdvancedTab {...props} onDone={() => { setTab('rapport'); window.scrollTo({ top: 0 }) }} /> : null}
      {tab === 'resultats' ? <Results file={data} /> : null}
      {tab === 'rapport' ? <ReportTab {...props} /> : null}
      {tab === 'offre' ? <OfferTab {...props} /> : null}
      {tab === 'abonnement' ? <SubscriptionTab {...props} /> : null}
      {tab === 'missions' && data.orgId ? <OrgMissions orgId={data.orgId} /> : null}
      {tab === 'historique' ? <History file={data} /> : null}
    </div>
  )
}

export interface FileProps { file: File; onChange: (file: File) => void }

/** Envoi d'une action : le dossier renvoyé par le serveur remplace l'affichage. */
export function useFileAction({ file, onChange }: FileProps) {
  const [busy, setBusy] = useState(''), [error, setError] = useState('')
  const run = async (name: string, path: string, method: 'POST' | 'PUT', body: unknown = {}) => {
    setBusy(name); setError('')
    try { onChange(await send<File>(`/clients/${encodeURIComponent(file.id)}/${path}`, method, body)); return true } catch (cause) { setError(errorText(cause)); return false } finally { setBusy('') }
  }
  return { busy, error, setError, run }
}

/* ---------- Dossier ---------- */
const STEPS: { label: string; at: Lifecycle }[] = [
  { label: 'Compte créé', at: 'ACCOUNT_CREATED' }, { label: 'Diagnostic 360°', at: 'INITIAL_DIAGNOSTIC_COMPLETED' }, { label: 'Équipe affectée', at: 'TEAM_ASSIGNED' }, { label: 'Diagnostic approfondi', at: 'REPORT_PENDING_VALIDATION' },
  { label: 'Rapport validé', at: 'REPORT_VALIDATED' }, { label: 'Offre activée', at: 'OFFER_ACTIVATED' }, { label: 'Abonnement', at: 'SUBSCRIPTION_ACTIVE' }, { label: 'Besoins ouverts', at: 'BESOINS_ACCESS_GRANTED' },
]
function stepDone(file: File, at: Lifecycle) {
  const s = file.statuses
  // Affectation et diagnostic avancent en parallèle : on lit leur état propre.
  if (at === 'ACCOUNT_CREATED') return s.account
  if (at === 'INITIAL_DIAGNOSTIC_COMPLETED') return s.diagnostic === 'completed'
  if (at === 'TEAM_ASSIGNED') return Boolean(file.team.commercial && file.team.crm)
  return reached(file.lifecycle, at)
}

function Overview({ file, onChange, go }: FileProps & { go: (tab: Tab) => void }) {
  const { busy, error, run } = useFileAction({ file, onChange })
  const m = file.meeting
  const next = nextStep(file)
  return (
    <div className="space-y-5">
      {error ? <Alert tone="danger">{error}</Alert> : null}
      <Panel title="Avancement">
        <ol className="grid gap-x-4 gap-y-3 p-5 sm:grid-cols-2 xl:grid-cols-4">
          {STEPS.map((step) => {
            const done = stepDone(file, step.at)
            return <li key={step.at} className="flex items-center gap-2.5 text-sm"><span className={`grid h-6 w-6 shrink-0 place-items-center rounded-full border ${done ? 'border-emerald-500 bg-emerald-500 text-white' : 'border-ink-200 text-ink-400'}`} aria-hidden>{done ? <Check size={14} /> : null}</span><span className={done ? 'font-semibold text-ink-900' : 'text-ink-500'}>{step.label}</span><span className="sr-only">{done ? 'fait' : 'à venir'}</span></li>
          })}
        </ol>
        {next ? <div className="flex flex-wrap items-center gap-3 border-t border-ink-100 px-5 py-4"><p className="min-w-0 flex-1 text-sm text-ink-700">{next.text}</p>{next.tab ? <Button size="sm" onClick={() => go(next.tab!)}>{next.cta}</Button> : null}</div> : null}
      </Panel>
      <div className="grid items-start gap-5 xl:grid-cols-2">
        <Panel title="Rendez-vous" action={m ? <Badge tone={MEETING_STATUS[m.status].tone}>{MEETING_STATUS[m.status].label}</Badge> : null}>
          {m ? (
            <div className="p-5">
              <p className="font-display text-lg font-bold text-ink-950 first-letter:uppercase">{dayLong(m.date)}</p>
              <p className="mt-1 text-sm text-ink-600">{[`${m.start} – ${m.end}`, m.format ? MEETING_FORMAT[m.format] : ''].filter(Boolean).join(' · ')}</p>
              {file.can.confirmMeeting && m.status === 'requested' ? <Button className="mt-4" size="sm" disabled={Boolean(busy)} onClick={() => void run('meeting', 'meeting/confirm', 'POST')}><CalendarCheck2 size={15} />{busy === 'meeting' ? 'Confirmation…' : 'Confirmer le rendez-vous'}</Button> : null}
              {file.viewer === 'commercial' && m.id ? <Link to={`/commercial/rendez-vous/${m.id}` as never} className="mt-4 inline-flex"><Button size="sm" variant="outline">Ouvrir le rendez-vous</Button></Link> : null}
            </div>
          ) : <p className="p-5 text-sm text-ink-500">Aucun rendez-vous demandé.</p>}
        </Panel>
        <Team file={file} busy={busy} run={run} />
        <Panel title="Informations du client" action={file.can.changeSector ? <ChangeSector file={file} onChange={onChange} /> : null}>
          <Facts rows={[['Entreprise', file.company], ['Contact', file.contact], ['Fonction', file.form.contactRole], ['E-mail', file.email], ['Téléphone', file.phone], ['Secteur', file.sector], ['Ville', file.city], ['Demande reçue', dateTime(file.createdAt)]]} />
        </Panel>
        <Panel title="Réponses du formulaire">
          <Facts rows={[['Situation', file.form.situation ? SITUATION[file.form.situation] : ''], ...file.form.assessment.map((a) => [a.question, a.labels.join(', ')] as [string, string])]} empty="Aucune réponse enregistrée." />
        </Panel>
      </div>
    </div>
  )
}

function nextStep(file: File): { text: string; tab?: Tab; cta?: string } | null {
  const s = file.statuses, commercial = file.viewer === 'commercial'
  if (!s.account) return { text: 'Le client doit encore créer son compte.' }
  if (s.diagnostic !== 'completed') return { text: s.questionnaireAvailable ? `Le client répond à son diagnostic : ${s.diagnosticProgress.answered} questions sur ${s.diagnosticProgress.total}.` : 'Le questionnaire de ce secteur est en préparation : le diagnostic ne peut pas encore commencer.' }
  if (file.can.assign && (!file.team.commercial || !file.team.crm)) return { text: 'Affectez un commercial et un agent CRM à ce dossier.' }
  if (s.report !== 'validated') {
    if (s.advanced === 'validated') return { text: 'Le rapport attend la relecture et la validation du commercial.', ...(commercial ? { tab: 'rapport' as const, cta: 'Relire le rapport' } : {}) }
    return { text: s.advanced === 'draft' ? 'Le diagnostic approfondi est en cours.' : 'Le diagnostic approfondi peut commencer.', ...(commercial ? { tab: 'approfondi' as const, cta: s.advanced === 'draft' ? 'Reprendre' : 'Commencer' } : {}) }
  }
  if (s.offer === 'none') return { text: file.requestedOffer ? `Le client a choisi l’offre ${file.requestedOffer.name}. Elle reste à activer.` : 'Le client peut maintenant choisir une offre.', ...(commercial ? { tab: 'offre' as const, cta: 'Activer une offre' } : {}) }
  if (s.subscription === 'none') return { text: 'L’offre est active : les responsables de pôle démarrent les missions. Le client peut maintenant choisir son abonnement.' }
  if (s.subscription !== 'active') return { text: s.subscription === 'pending_payment' ? 'L’abonnement attend le paiement du client.' : 'Le paiement est enregistré : l’abonnement reste à valider.', ...(file.can.subscription ? { tab: 'abonnement' as const, cta: 'Traiter l’abonnement' } : {}) }
  return null
}

function Team({ file, busy, run }: { file: File; busy: string; run: ReturnType<typeof useFileAction>['run'] }) {
  const { data } = useApiResource<{ commercials: (Person & { availability: 'available' | 'busy' | 'no_slot' | null })[]; crm: Person[] }>(file.can.assign ? `/api/journey/clients/${encodeURIComponent(file.id)}/team` : null)
  const [commercialId, setCommercial] = useState(file.team.commercial?.id ?? ''), [crmUserId, setCrm] = useState(file.team.crm?.id ?? '')
  const changed = (commercialId && commercialId !== file.team.commercial?.id) || (crmUserId && crmUserId !== file.team.crm?.id)
  const state = { available: 'disponible', busy: 'déjà pris sur ce créneau', no_slot: 'hors disponibilités déclarées' }
  if (!file.can.assign) return <Panel title="Équipe du dossier" description={file.viewer === 'observer' ? 'Ce client est suivi par un autre Account Manager : vous pouvez consulter son dossier.' : undefined}><Facts rows={[['Account Manager', file.team.manager?.name ?? 'À affecter'], ['Commercial', file.team.commercial?.name ?? 'À affecter'], ['Agent CRM', file.team.crm?.name ?? 'À affecter']]} /></Panel>
  return (
    <Panel title="Équipe du dossier" description={`Account Manager : ${file.team.manager?.name ?? 'le premier qui traite le dossier'}`}>
      <div className="space-y-4 p-5">
        <Field label="Commercial">
          <Select value={commercialId} onChange={(e) => setCommercial(e.target.value)}>
            <option value="" disabled>Choisir un commercial</option>
            {(data?.commercials ?? (file.team.commercial ? [{ ...file.team.commercial, availability: null }] : [])).map((p) => <option key={p.id} value={p.id} disabled={p.availability === 'busy' && p.id !== file.team.commercial?.id}>{p.availability && p.id !== file.team.commercial?.id ? `${p.name} (${state[p.availability]})` : p.name}</option>)}
          </Select>
        </Field>
        <Field label="Agent CRM">
          <Select value={crmUserId} onChange={(e) => setCrm(e.target.value)}>
            <option value="" disabled>Choisir un agent CRM</option>
            {(data?.crm ?? (file.team.crm ? [file.team.crm] : [])).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </Select>
        </Field>
        <Button disabled={!changed || Boolean(busy)} onClick={() => void run('assign', 'assign', 'POST', { commercialId: commercialId || undefined, crmUserId: crmUserId || undefined })}><UsersRound size={15} />{busy === 'assign' ? 'Affectation…' : 'Affecter au dossier'}</Button>
      </div>
    </Panel>
  )
}

function Facts({ rows, empty }: { rows: [string, ReactNode][]; empty?: string }) {
  const shown = rows.filter(([, v]) => v)
  if (!shown.length) return <p className="p-5 text-sm text-ink-500">{empty}</p>
  return <dl className="divide-y divide-ink-100">{shown.map(([k, v]) => <div key={k} className="grid gap-1 px-5 py-3 text-sm sm:grid-cols-[minmax(9rem,2fr)_3fr] sm:gap-4"><dt className="text-ink-500">{k}</dt><dd className="min-w-0 break-words font-medium text-ink-900">{v}</dd></div>)}</dl>
}

/** Le client répond ensuite au questionnaire de son nouveau secteur. Les diagnostics précédents restent consultables. */
function ChangeSector({ file, onChange }: FileProps) {
  const { busy, error, run } = useFileAction({ file, onChange })
  const [open, setOpen] = useState(false), [sector, setSector] = useState(file.sectorKey ?? '')
  return (
    <>
      <Button size="sm" variant="ghost" onClick={() => { setSector(file.sectorKey ?? ''); setOpen(true) }}>Changer le secteur</Button>
      <Modal open={open} onClose={() => setOpen(false)} title="Changer le secteur du client" description="Le client répondra au questionnaire du nouveau secteur. Ses réponses et rapports précédents sont conservés dans l’historique.">
        <div className="space-y-4">
          {error ? <Alert tone="danger">{error}</Alert> : null}
          <Field label="Secteur"><Select value={sector} onChange={(e) => setSector(e.target.value)}>{SECTORS_CONFIG.map((s) => <option key={s.key} value={s.key}>{s.label.fr}</option>)}</Select></Field>
          <div className="flex justify-end gap-2"><Button variant="ghost" onClick={() => setOpen(false)}>Annuler</Button><Button disabled={!sector || sector === file.sectorKey || Boolean(busy)} onClick={() => void run('sector', 'sector', 'POST', { sector }).then((ok) => ok && setOpen(false))}>{busy ? 'Enregistrement…' : 'Changer le secteur'}</Button></div>
        </div>
      </Modal>
    </>
  )
}

/* ---------- Diagnostic initial ---------- */
function InitialTab({ file }: { file: File }) {
  if (file.statuses.diagnostic !== 'completed') return <Alert tone="info" title="Diagnostic non terminé">{nextStep(file)?.text}</Alert>
  return <InitialAnswers file={file} />
}
/** Une évaluation commencée avec l'ancien questionnaire se termine avec lui. */
function AdvancedTab(props: FileProps & { onDone: () => void }) {
  const { file } = props
  if (!file.questions.length || file.questionnaire?.legacy) return <AdvancedDiagnostic {...props} />
  if (file.viewer === 'crm' && file.advanced?.status !== 'validated') return <Alert tone="info">Le diagnostic approfondi est en cours : vous le lirez dès que le commercial l’aura validé.</Alert>
  return <Interview {...props} />
}
export function InitialAnswers({ file }: { file: DiagnosticFile }) {
  const groups = useMemo(() => [...new Set(file.questions.map((q) => q.voletTitle))].map((title) => ({ title, rows: file.questions.filter((q) => q.voletTitle === title) })), [file.questions])
  return (
    <div className="space-y-5">
      {file.diagnosticSubmittedAt ? <p className="text-sm text-ink-600">{`Envoyé le ${dateTime(file.diagnosticSubmittedAt)}`}{file.questionnaire ? <span>{', '}<span>{`Version ${file.questionnaire.version}`}</span></span> : null}</p> : null}
      {groups.map((g) => (
        <Panel key={g.title} title={g.title}>
          <ul className="divide-y divide-ink-100">
            {g.rows.map((q) => (
              <li key={q.id} className="px-5 py-4 text-sm">
                <div className="flex items-start justify-between gap-3"><p className="font-semibold text-ink-950">{q.question}</p><span className="shrink-0 tabular-nums text-ink-500">{q.score ? `${q.score}/5` : 'Sans note'}</span></div>
                <p className="mt-1.5 leading-relaxed text-ink-700">{q.answer ?? 'Je ne sais pas encore'}</p>
                {q.level && q.score ? <p className="mt-0.5 text-xs text-ink-500">{q.level}</p> : null}
                {q.comment ? <p className="mt-1 text-ink-500" data-no-translate>{`« ${q.comment} »`}</p> : null}
              </li>
            ))}
          </ul>
        </Panel>
      ))}
    </div>
  )
}

/* ---------- Rapport ---------- */
function ReportTab(props: FileProps) {
  const { file } = props
  if (file.can.report && file.report) return isReportV2(file.report) ? <ReportV2Editor {...props} /> : <ReportEditor {...props} />
  if (file.report) return (
    <div className="space-y-4">
      {file.reportValidatedAt ? <Alert tone="success">{`Rapport validé le ${dateTime(file.reportValidatedAt)}${file.report.validatedByName ? ` par ${file.report.validatedByName}` : ''}. Le client voit exactement ce contenu.`}</Alert> : <Alert tone="warning">Rapport en cours de relecture par le commercial. Le client ne le voit pas encore.</Alert>}
      {file.reportValidatedAt && isReportV2(file.report) ? <a className="inline-flex" href={`/api/journey/clients/${encodeURIComponent(file.id)}/report/pdf`} download><Button size="sm" variant="outline"><Download size={14} />Télécharger le PDF</Button></a> : null}
      <ReportView report={file.report} />
    </div>
  )
  return <Alert tone="info">{file.legacyDiagnosticId ? 'Ce rapport a été publié avant le nouveau parcours : il se lit dans la page Diagnostics.' : 'Le rapport sera généré à la validation du diagnostic approfondi.'}</Alert>
}

/* ---------- Offre et abonnement ---------- */
function PaymentSummary({ payment }: { payment: PaymentState }) {
  return (
    <>
      <dl className="grid grid-cols-2 gap-4 p-5 sm:grid-cols-4">
        {([['Total', mad(payment.total)], ['Reçu', mad(payment.paid)], ['Reste à payer', mad(payment.remaining)]] as const).map(([k, v]) => <div key={k}><dt className="text-xs text-ink-500">{k}</dt><dd className="mt-1 font-display text-lg font-bold tabular-nums text-ink-950">{v}</dd></div>)}
        <div><dt className="text-xs text-ink-500">Statut</dt><dd className="mt-1.5"><Badge tone={PAYMENT_STATUS[payment.status].tone}>{PAYMENT_STATUS[payment.status].label}</Badge></dd></div>
      </dl>
      {payment.payments.length ? (
        <ul className="divide-y divide-ink-100 border-t border-ink-100">
          {payment.payments.map((p) => <li key={p.id} className="flex flex-wrap items-baseline gap-x-4 gap-y-1 px-5 py-3 text-sm"><strong className="tabular-nums text-ink-950">{mad(p.amount)}</strong><span className="text-ink-600">{`${PAYMENT_METHOD[p.method]}, le ${dayShort(p.paidAt)}`}</span>{p.recordedByName ? <span className="text-ink-500">{`Enregistré par ${p.recordedByName}`}</span> : null}{p.note ? <span className="w-full text-ink-500">{p.note}</span> : null}</li>)}
        </ul>
      ) : <p className="border-t border-ink-100 px-5 py-4 text-sm text-ink-500">Aucun paiement enregistré.</p>}
    </>
  )
}

interface PaymentDraft { amount: string; method: PaymentMethod | ''; paidAt: string; note: string }
const emptyPayment = (): PaymentDraft => ({ amount: '', method: '', paidAt: localDay(), note: '' })
function PaymentFields({ value, onChange, max, optional }: { value: PaymentDraft; onChange: (v: PaymentDraft) => void; max: number; optional?: boolean }) {
  const amount = Number(value.amount.replace(',', '.')) || 0
  return (
    <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label="Montant reçu" hint={optional ? 'Laissez vide si rien n’est encore payé.' : undefined}><Input inputMode="decimal" value={value.amount} onChange={(e) => onChange({ ...value, amount: e.target.value })} placeholder={String(max)} /></Field>
        <Field label="Mode de paiement"><Select value={value.method} onChange={(e) => onChange({ ...value, method: e.target.value as PaymentMethod })}><option value="" disabled>Choisir</option>{Object.entries(PAYMENT_METHOD).map(([k, label]) => <option key={k} value={k}>{label}</option>)}</Select></Field>
        <Field label="Date du paiement"><Input type="date" max={localDay()} value={value.paidAt} onChange={(e) => onChange({ ...value, paidAt: e.target.value })} /></Field>
      </div>
      {value.amount && !value.method ? <p className="text-sm text-amber-800">Choisissez le mode de paiement.</p> : null}
      <Field label="Note (facultatif)"><Input value={value.note} onChange={(e) => onChange({ ...value, note: e.target.value })} placeholder="Référence, reçu…" /></Field>
      {amount > max ? <p className="text-sm font-semibold text-red-700">{`Le montant dépasse le reste à payer (${mad(max)}).`}</p> : <p className="text-sm text-ink-600">{`Reste à payer après ce paiement : ${mad(Math.round((max - amount) * 100) / 100)}`}</p>}
    </div>
  )
}

function PaymentForm({ max, busy, submit }: { max: number; busy: boolean; submit: (body: PaymentDraft & { key: string }) => Promise<boolean> }) {
  const [draft, setDraft] = useState(emptyPayment), [key, setKey] = useState(newKey)
  // La même clé est renvoyée en cas de nouvel essai : le serveur n'enregistre jamais deux fois le même paiement.
  const save = async () => { if (await submit({ ...draft, key })) { setDraft(emptyPayment()); setKey(newKey()) } }
  return <div className="space-y-4 p-5"><PaymentFields value={draft} onChange={setDraft} max={max} /><Button disabled={busy || !draft.amount || !draft.method} onClick={() => void save()}>{busy ? 'Enregistrement…' : 'Enregistrer le paiement'}</Button></div>
}

function OfferTab({ file, onChange }: FileProps) {
  const { busy, error, run } = useFileAction({ file, onChange })
  const [code, setCode] = useState(file.requestedOffer?.code ?? ''), [note, setNote] = useState('')
  const [draft, setDraft] = useState(emptyPayment), [key] = useState(newKey)
  const chosen = file.catalog.offers.find((o) => o.code === code)
  const covers = (offer: string) => (file.report && isReportV2(file.report) ? file.report.offers.find((o) => o.code === offer) : undefined)
  if (file.offer) return (
    <div className="space-y-5">
      {error ? <Alert tone="danger">{error}</Alert> : null}
      <Panel title={`Offre ${file.offer.name}`} description={file.offer.activatedAt ? `Activée le ${dayShort(file.offer.activatedAt)}` : undefined} action={<Badge tone="success">Active</Badge>}>
        {file.offer.payment ? <PaymentSummary payment={file.offer.payment} /> : null}
        {file.offer.note ? <p className="border-t border-ink-100 px-5 py-4 text-sm text-ink-700">{file.offer.note}</p> : null}
      </Panel>
      {file.can.offerPayment && file.offer.payment && file.offer.payment.remaining > 0 ? <Panel title="Enregistrer un paiement" description="Chaque paiement s’ajoute à l’historique."><PaymentForm max={file.offer.payment.remaining} busy={busy === 'pay'} submit={(body) => run('pay', 'offer/payments', 'POST', body)} /></Panel> : null}
    </div>
  )
  if (!file.can.offer) return <Alert tone="info">{nextStep(file)?.text}</Alert>
  return (
    <Panel title="Activer une offre" description={file.requestedOffer ? `Le client a choisi l’offre ${file.requestedOffer.name}.` : 'L’activation ouvre les missions et le choix de l’abonnement au client.'}>
      <div className="space-y-5 p-5">
        {error ? <Alert tone="danger">{error}</Alert> : null}
        <div className="grid gap-3 md:grid-cols-3" role="radiogroup" aria-label="Offre">
          {file.catalog.offers.map((o) => (
            <button key={o.code} type="button" role="radio" aria-checked={code === o.code} onClick={() => setCode(o.code)} className={`rounded-xl border p-4 text-left transition ${code === o.code ? 'border-brand-600 bg-brand-50/60 ring-1 ring-brand-600' : 'border-ink-200 hover:border-ink-300'}`}>
              <span className="block font-semibold text-ink-950">{o.name}</span>
              <span className="mt-1 block font-display text-xl font-bold tabular-nums text-ink-950">{mad(o.price)}</span>
              {o.summary ? <span className="mt-2 block text-xs leading-relaxed text-ink-600">{o.summary}</span> : null}
              {covers(o.code) ? <span className="mt-2 block text-xs font-semibold text-brand-800">{`${covers(o.code)!.covers} des ${covers(o.code)!.needed} pôles recommandés`}</span> : null}
            </button>
          ))}
        </div>
        {chosen ? <>
          <PaymentFields value={draft} onChange={setDraft} max={chosen.price} optional />
          <Field label="Notes d’activation (facultatif)"><Textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} /></Field>
        </> : null}
        <Button disabled={!chosen || Boolean(busy) || Boolean(draft.amount && !draft.method)} onClick={() => void run('activate', 'offer', 'POST', { ...draft, offerCode: code, activationNote: note, key })}>{busy ? 'Activation…' : chosen ? `Activer l’offre ${chosen.name}` : 'Choisissez une offre'}</Button>
      </div>
    </Panel>
  )
}

function SubscriptionTab({ file, onChange }: FileProps) {
  const { busy, error, run } = useFileAction({ file, onChange })
  const s = file.subscription
  if (!s) return <Alert tone="info">Le client n’a pas encore choisi d’abonnement. Vous serez prévenu dès qu’il le fait.</Alert>
  const paid = s.pending?.payment
  return (
    <div className="space-y-5">
      {error ? <Alert tone="danger">{error}</Alert> : null}
      {s.pending ? (
        <Panel title={`${s.pending.requestType === 'change' ? 'Changement vers' : 'Abonnement'} ${s.pending.planName}`} description={`Choisi le ${dayShort(s.pending.requestedAt)}`} action={<Badge tone="warning">{paid && paid.remaining > 0 ? 'En attente de paiement' : 'En attente de validation'}</Badge>}>
          {paid ? <PaymentSummary payment={paid} /> : null}
          {file.can.subscription && paid && paid.remaining > 0 ? <div className="border-t border-ink-100"><PaymentForm max={paid.remaining} busy={busy === 'pay'} submit={(body) => run('pay', 'subscription/payments', 'POST', body)} /></div> : null}
          {file.can.subscription && paid && paid.remaining === 0 ? (
            <div className="flex flex-wrap items-center gap-3 border-t border-ink-100 p-5">
              <p className="min-w-0 flex-1 text-sm text-ink-700">Le montant est reçu en totalité. La validation active l’abonnement et ouvre l’espace Besoins au client.</p>
              <Button disabled={Boolean(busy)} onClick={() => void run('activate', 'subscription/activate', 'POST')}>{busy === 'activate' ? 'Activation…' : 'Valider et ouvrir Besoins'}</Button>
            </div>
          ) : null}
        </Panel>
      ) : null}
      {s.active ? <Panel title={`Abonnement ${s.active.planName}`} description={`Du ${dayShort(s.active.startDate)} au ${dayShort(s.active.periodEnd)}`} action={<Badge tone="success">Actif</Badge>}>{s.active.payment ? <PaymentSummary payment={s.active.payment} /> : null}</Panel> : null}
    </div>
  )
}

function History({ file }: { file: File }) {
  return <Panel title="Historique"><ul className="divide-y divide-ink-100">{file.events.map((e) => <li key={e.id} className="flex flex-wrap items-baseline gap-x-4 gap-y-1 px-5 py-3 text-sm"><time className="w-44 shrink-0 text-ink-500" dateTime={e.at}>{dateTime(e.at)}</time><span className="font-semibold text-ink-950">{EVENT_LABEL[e.type] ?? e.type}</span>{e.note ? <span className="text-ink-600">{e.note}</span> : null}{e.by ? <span className="text-ink-500">{'par'} <span>{e.by}</span></span> : null}</li>)}</ul></Panel>
}

/** Avertit avant de quitter la page avec des modifications non enregistrées. */
export function useUnsavedWarning(dirty: boolean) {
  useEffect(() => {
    if (!dirty) return
    const warn = (e: BeforeUnloadEvent) => { e.preventDefault() }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty])
}
