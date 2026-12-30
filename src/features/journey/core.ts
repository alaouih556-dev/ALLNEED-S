import { apiRequest } from '@/lib/accompagnement'
import type { AssessedAnswer, Evidence, Kind, ReportV2, Results, ScoreChange } from '@/features/diagnostic/types'

/* Parcours client : mêmes noms que backend/client-journey.mjs. Le serveur calcule l'étape et les droits. */
export interface Person { id: string; name: string; email: string }
export type Lifecycle =
  | 'NEW_LEAD' | 'ACCOUNT_CREATED' | 'INITIAL_DIAGNOSTIC_PENDING' | 'INITIAL_DIAGNOSTIC_COMPLETED' | 'TEAM_ASSIGNED' | 'MEETING_SCHEDULED'
  | 'ADVANCED_DIAGNOSTIC_IN_PROGRESS' | 'REPORT_PENDING_VALIDATION' | 'REPORT_VALIDATED' | 'OFFER_ACTIVATED' | 'SUBSCRIPTION_PENDING_PAYMENT'
  | 'SUBSCRIPTION_PENDING_VALIDATION' | 'SUBSCRIPTION_ACTIVE' | 'BESOINS_ACCESS_GRANTED'
type Tone = 'neutral' | 'brand' | 'success' | 'warning' | 'danger' | 'info'

export const LIFECYCLE: Record<Lifecycle, { label: string; tone: Tone }> = {
  NEW_LEAD: { label: 'Nouvelle demande', tone: 'info' },
  ACCOUNT_CREATED: { label: 'Compte créé', tone: 'info' },
  INITIAL_DIAGNOSTIC_PENDING: { label: 'Diagnostic en cours', tone: 'warning' },
  INITIAL_DIAGNOSTIC_COMPLETED: { label: 'Diagnostic terminé', tone: 'success' },
  TEAM_ASSIGNED: { label: 'Équipe affectée', tone: 'brand' },
  MEETING_SCHEDULED: { label: 'Rendez-vous confirmé', tone: 'brand' },
  ADVANCED_DIAGNOSTIC_IN_PROGRESS: { label: 'Diagnostic approfondi en cours', tone: 'warning' },
  REPORT_PENDING_VALIDATION: { label: 'Rapport à valider', tone: 'warning' },
  REPORT_VALIDATED: { label: 'Rapport validé', tone: 'success' },
  OFFER_ACTIVATED: { label: 'Offre activée', tone: 'success' },
  SUBSCRIPTION_PENDING_PAYMENT: { label: 'Abonnement en attente de paiement', tone: 'warning' },
  SUBSCRIPTION_PENDING_VALIDATION: { label: 'Abonnement en attente de validation', tone: 'warning' },
  SUBSCRIPTION_ACTIVE: { label: 'Abonnement actif', tone: 'success' },
  BESOINS_ACCESS_GRANTED: { label: 'Besoins ouverts', tone: 'success' },
}
export const LIFECYCLE_ORDER = Object.keys(LIFECYCLE) as Lifecycle[]
export const reached = (now: Lifecycle, step: Lifecycle) => LIFECYCLE_ORDER.indexOf(now) >= LIFECYCLE_ORDER.indexOf(step)

export interface Meeting { id: string | null; date: string; start: string; end: string; format: string | null; status: 'requested' | 'confirmed' | 'completed' | 'cancelled' }
export const MEETING_STATUS: Record<Meeting['status'], { label: string; tone: Tone }> = {
  requested: { label: 'À confirmer', tone: 'warning' }, confirmed: { label: 'Confirmé', tone: 'success' }, completed: { label: 'Terminé', tone: 'neutral' }, cancelled: { label: 'Annulé', tone: 'danger' },
}
export const MEETING_FORMAT: Record<string, string> = { visio: 'Visio', sur_site: 'Sur site', telephone: 'Téléphone' }

export type PaymentMethod = 'especes' | 'virement' | 'cheque' | 'carte' | 'autre'
export const PAYMENT_METHOD: Record<PaymentMethod, string> = { especes: 'Espèces', virement: 'Virement', cheque: 'Chèque', carte: 'Carte bancaire', autre: 'Autre' }
export interface Payment { id: string; amount: number; method: PaymentMethod; paidAt: string; note?: string; recordedByName?: string; recordedAt?: string }
export interface PaymentState { total: number; paid: number; remaining: number; status: 'unpaid' | 'partially_paid' | 'fully_paid'; payments: Payment[] }
export const PAYMENT_STATUS: Record<PaymentState['status'], { label: string; tone: Tone }> = {
  unpaid: { label: 'Non payé', tone: 'danger' }, partially_paid: { label: 'Payé en partie', tone: 'warning' }, fully_paid: { label: 'Payé', tone: 'success' },
}

export interface ReportItem { title: string; text: string }
export interface ReportPriority { title: string; description: string; importance: 'haute' | 'moyenne' | 'faible'; impact: string; action: string }
export interface Report {
  status: 'draft' | 'validated'
  overall: { index: number | null; level: string; summary: string; answered: number; total: number }
  categories: { id: number; title: string; index: number | null; level: string; answered: number; total: number }[]
  strengths: ReportItem[]; weaknesses: ReportItem[]; improvements: ReportItem[]; risks: ReportItem[]; opportunities: ReportItem[]
  priorities: ReportPriority[]; recommendations: ReportItem[]
  validatedAt?: string; validatedByName?: string
}

/** Les rapports validés avant la nouvelle version gardent leur forme d'origine. */
export type AnyReport = Report | ReportV2
export const isReportV2 = (report: AnyReport): report is ReportV2 => 'version' in report && report.version === 2

export interface ClientRow {
  id: string; orgId: string | null; company: string; contact: string; email: string; phone: string; sector: string; city: string; createdAt: string
  meeting: Meeting | null; lifecycle: Lifecycle
  team: { manager: Person | null; commercial: Person | null; crm: Person | null }
  statuses: {
    account: boolean; questionnaireAvailable: boolean; diagnostic: 'pending' | 'in_progress' | 'completed'; diagnosticProgress: { answered: number; total: number }
    advanced: 'none' | 'draft' | 'validated'; report: 'none' | 'draft' | 'validated'; offer: 'none' | 'active'; offerPayment: PaymentState['status'] | null
    subscription: 'none' | 'pending_payment' | 'pending_validation' | 'active'; needs: boolean
  }
}
export interface Question {
  id: string; volet: number; voletTitle: string; title: string; question: string; score: number; answer: string | null; comment: string
  kind?: Kind; options?: string[]; level?: string
  followUp: { question: string; kind: 'unknown' | 'keep' | 'gap'; target: string | null }
}
export interface Advanced { status: 'draft' | 'validated'; answers: Record<string, { answer: string; observation: string } & Partial<AssessedAnswer>>; changes?: ScoreChange[]; files?: Evidence[]; problems: string; objectives: string; observations: string; savedAt?: string; validatedAt?: string }
/** Un diagnostic tel que l'équipe le lit, en cours ou ancien. */
export interface DiagnosticFile {
  questions: Question[]; diagnosticSubmittedAt: string | null; questionnaire: { version: number; legacy: boolean } | null; advanced: Advanced | null; results: Results | null
  report: AnyReport | null; reportValidatedAt: string | null; legacyDiagnosticId: string | null; reportHistory?: { generatedAt?: string; archivedAt: string }[]
  clarifications?: { id: string; question: string | null; message: string; byName: string; at: string }[]; i18n?: Record<string, string>
}
export interface DiagnosticSession { id: string; current: boolean; sector: string; version: number; submittedAt: string | null; validatedAt: string | null }
export interface ClientFile extends ClientRow, DiagnosticFile {
  viewer: 'admin' | 'am' | 'observer' | 'commercial' | 'crm'
  can: { assign: boolean; changeSector: boolean; clarify: boolean; confirmMeeting: boolean; advanced: boolean; report: boolean; offer: boolean; offerPayment: boolean; subscription: boolean }
  form: { situation: string | null; contactRole: string; assessment: { id: string; question: string; labels: string[] }[] }
  history: DiagnosticSession[]; sectorKey: string | null
  catalog: { offers: { code: string; name: string; price: number; summary?: string }[]; methods: PaymentMethod[] }
  requestedOffer: { code: string; name: string } | null
  offer: { id: string; code: string; name: string; activatedAt: string | null; note: string; payment: PaymentState | null } | null
  subscription: {
    active: { planCode: string; planName: string; startDate: string; periodEnd: string; payment: PaymentState | null } | null
    pending: { id: string; planCode: string; planName: string; requestType: string; requestedAt: string; payment: PaymentState | null } | null
  } | null
  events: { id: string; type: string; at: string; note: string; by: string }[]
  active: boolean
}

export const SITUATION: Record<string, string> = { entreprise_existante: 'Entreprise existante', creation: 'Entreprise en création', investisseur: 'Investisseur' }
export const EVENT_LABEL: Record<string, string> = {
  inscription_recue: 'Demande reçue', concierge_affecte: 'Account Manager affecté', activation_demandee: 'Lien de création envoyé', compte_active: 'Compte créé', creneau_valide: 'Rendez-vous confirmé',
  appel_effectue: 'Appel effectué', diagnostic_termine: 'Diagnostic 360° terminé', commercial_affecte: 'Commercial affecté', crm_affecte: 'Agent CRM affecté',
  diagnostic_approfondi_commence: 'Diagnostic approfondi commencé', diagnostic_approfondi_termine: 'Diagnostic approfondi terminé', diagnostic_approfondi_rouvert: 'Diagnostic approfondi rouvert',
  precision_demandee: 'Précision demandée au client', secteur_modifie: 'Secteur modifié', rapport_genere: 'Rapport généré', rapport_valide: 'Rapport validé', offre_activee: 'Offre activée', paiement_offre: 'Paiement de l’offre', abonnement_choisi: 'Abonnement choisi',
  paiement_abonnement: 'Paiement de l’abonnement', abonnement_active: 'Abonnement activé', besoins_ouvert: 'Accès Besoins ouvert',
}

/** Montants : 0 s'affiche « 0 », jamais « 0 MAD ». */
export const mad = (n: number) => (n === 0 ? '0' : `${new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 2 }).format(n)} MAD`)
const parse = (day: string) => new Date(`${day.slice(0, 10)}T12:00:00`)
export const dayLong = (day: string) => parse(day).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
export const dayShort = (day: string) => parse(day).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric' })
export const dateTime = (iso: string) => new Date(iso).toLocaleString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })
export const localDay = () => new Date().toLocaleDateString('sv-SE')
export const errorText = (cause: unknown) => (cause instanceof Error ? cause.message : 'Une erreur est survenue.')
export const newKey = () => crypto.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`

export function send<T>(path: string, method: 'POST' | 'PUT', body: unknown = {}) {
  return apiRequest<T>(`/api/journey${path}`, { method, headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })
}
/** Fiche client dans l'espace de chaque rôle. */
export function clientFilePath(role?: string | null, id = '') {
  const base = role === 'admin' ? '/admin/dossiers' : role === 'concierge' ? '/account-manager/dossiers' : role === 'sales' ? '/commercial/dossiers' : role === 'crm' ? '/crm/dossiers' : null
  return base ? (id ? `${base}/${id}` : base) : null
}
