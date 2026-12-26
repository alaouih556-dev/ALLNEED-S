import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'

/*
 * Espace du commercial terrain (rôle « sales »). Toutes les données viennent de /api/crm/field,
 * qui ne renvoie que les rendez-vous, clients et chiffres du commercial connecté.
 */
export type SlotPlace = { label: string; city: string; lat: number; lng: number; radiusKm: number }
export type Slot = { id?: string; date: string; start: string; end: string; place?: SlotPlace | null }
export type SalesStage = 'scheduled' | 'completed' | 'follow_up' | 'negotiation' | 'won' | 'lost' | 'cancelled'
export type FieldAppointment = {
  id: string; title: string; type: string; meetingMode: 'physical' | 'online'; status: string; salesStage: SalesStage; salesStageLabel: string
  date: string; start: string; end: string; createdAt: string; agentName: string; commercialName: string
  company: string; contactPerson: string; sector: string; contactPhone: string; contactPhone2: string; contactEmail: string
  address: string; city: string; region: string; lat: number | null; lng: number | null
  notes: string; requirements: string; leadOpportunity?: string; meetingSummary: string; discoveredNeeds: string; privateNotes: string
  followUpAt: string | null; lostReason: string; meetingStartedAt: string | null
  rescheduleRequest: { at: string; reason: string; proposedDate: string | null; proposedStart: string | null; status: 'open' | 'handled' } | null
  convertedRegistrationId: string | null
  /** Dossier client lié (demande « Faire le point »). */
  registrationId?: string | null
  actualEnd: string | null; finishedAt: string | null; proposal: Proposal | null; awaitingReport: boolean
  history?: Array<{ at: string; byName: string; action: string }>
  contactHistory?: Array<{ at: string; kind: 'call' | 'appointment'; title: string; detail: string; by: string }>
  contactNotes?: string
}
/** Formule choisie par le client ; prix calculés par la plateforme. */
export type Proposal = { saas: boolean; needsPlan: string | null; needsPlanName: string | null; offerCode: string | null; saasPrice: number; needsPrice: number; offerPrice: number; monthlyTotal: number; currency: string; note: string }
export type FieldMe = { user: { id: string; name: string; email: string }; today: string; slots: Slot[]; appointments: FieldAppointment[]; labels: Record<string, string>; stageLabels: Record<SalesStage, string> }
export type FieldStats = {
  today: string; month: string; todayAppointments: number; upcomingAppointments: number; totalAssigned: number; completedMeetings: number
  pendingFollowUps: number; overdueFollowUps: number; pendingReports: number; negotiation: number; dealsWon: number; dealsLost: number; wonThisMonth: number
  conversionRate: number | null; monthlyRevenue: number; recurringRevenue: number; revenueGenerated: number; currency: string
  target: number | null; targetProgress: number | null
  series: Array<{ month: string; meetings: number; won: number; lost: number; conversionRate: number | null; revenue: number }>
}
export type FieldClient = {
  id: string; company: string; contactPerson: string; email: string; phone: string; sector: string; city: string; status: string
  convertedAt: string; approvedAt: string | null; plan: string | null; subscriptionStatus: string | null; subscriptionStart: string | null; renewalDate: string | null
  paymentStatus: string | null; appointmentId: string | null; proposal: Proposal | null; proposalLabel: string
  subscriptions?: Array<{ kind: 'saas' | 'needs'; id: string; planName: string; price: number; status: string; startDate: string | null; renewalDate: string | null; endDate: string | null }>
}

export async function fieldSend<T>(path: string, method: 'GET' | 'PUT' | 'PATCH' | 'POST' = 'GET', body?: unknown): Promise<T> {
  const response = await fetch(`/api/crm/field${path}`, { method, credentials: 'same-origin', cache: 'no-store', headers: body === undefined ? undefined : { 'content-type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) })
  const data = await response.json().catch(() => ({})) as T & { error?: string }
  if (!response.ok) throw new Error(data.error || 'La demande a échoué. Réessayez.')
  return data
}
export const errorText = (e: unknown) => (e instanceof Error ? e.message : String(e))

/** Chargement simple avec état d'erreur et rechargement. */
export function useFieldQuery<T>(path: string) {
  const [data, setData] = useState<T | null>(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const reload = useCallback(async () => {
    setLoading(true)
    try { setData(await fieldSend<T>(path)); setError('') } catch (e) { setError(errorText(e)) } finally { setLoading(false) }
  }, [path])
  useEffect(() => { void reload() }, [reload])
  return { data, error, loading, reload }
}

type Ctx = { me: FieldMe | null; error: string; loading: boolean; refresh: () => Promise<void>; setMe: (me: FieldMe) => void; upsert: (a: FieldAppointment) => void }
const FieldContext = createContext<Ctx | null>(null)

export function FieldProvider({ children }: { children: ReactNode }) {
  const [me, setMe] = useState<FieldMe | null>(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const refresh = useCallback(async () => {
    setLoading(true)
    try { setMe(await fieldSend<FieldMe>('/me')); setError('') } catch (e) { setError(errorText(e)) } finally { setLoading(false) }
  }, [])
  useEffect(() => { void refresh() }, [refresh])
  const upsert = useCallback((a: FieldAppointment) => setMe((cur) => (cur ? { ...cur, appointments: cur.appointments.map((x) => (x.id === a.id ? { ...x, ...a } : x)) } : cur)), [])
  return <FieldContext.Provider value={{ me, error, loading, refresh, setMe, upsert }}>{children}</FieldContext.Provider>
}

export function useField() {
  const ctx = useContext(FieldContext)
  if (!ctx) throw new Error('useField hors de FieldProvider')
  return ctx
}

/* Libellés et repères visuels */
export const STAGE_ORDER: SalesStage[] = ['scheduled', 'completed', 'follow_up', 'negotiation', 'won', 'lost', 'cancelled']
export const STAGE_LABEL: Record<SalesStage, string> = { scheduled: 'Planifié', completed: 'Réalisé', follow_up: 'Relance à prévoir', negotiation: 'Négociation', won: 'Gagné', lost: 'Perdu', cancelled: 'Annulé' }
export const STAGE_TONE: Record<SalesStage, 'info' | 'violet' | 'warning' | 'brand' | 'success' | 'danger' | 'neutral'> = { scheduled: 'info', completed: 'violet', follow_up: 'warning', negotiation: 'brand', won: 'success', lost: 'danger', cancelled: 'neutral' }
export const STAGE_HEX: Record<SalesStage, string> = { scheduled: '#0ea5e9', completed: '#6366f1', follow_up: '#f59e0b', negotiation: '#7a1f3d', won: '#10b981', lost: '#ef4444', cancelled: '#94a3b8' }
export const MODE_LABEL = { physical: 'Présentiel', online: 'En ligne' } as const
export const proposalText = (p: Proposal | null) => (p ? [p.saas ? 'Espace métier SaaS' : '', p.needsPlan ? `Besoins ${p.needsPlanName || p.needsPlan}` : '', p.offerCode ? `Accompagnement ${p.offerCode}` : ''].filter(Boolean).join(' + ') : '')
export const nowHm = () => new Date().toLocaleTimeString('fr-FR', { timeZone: 'Africa/Casablanca', hour: '2-digit', minute: '2-digit', hour12: false })
/** La rencontre a eu lieu (ou a démarré) : son résultat peut être saisi. */
export const meetingHappened = (a: FieldAppointment, today: string) => Boolean(a.meetingStartedAt) || a.date < today || (a.date === today && a.start <= nowHm())
export const isPlanned = (a: FieldAppointment) => a.salesStage === 'scheduled' && !['cancelled', 'no_show'].includes(a.status)

export function longDate(day: string) {
  const d = new Date(`${day}T12:00:00`)
  return Number.isNaN(d.getTime()) ? day : d.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })
}
export function shortDate(value?: string | null) {
  if (!value) return '—'
  const d = new Date(value.length === 10 ? `${value}T12:00:00` : value)
  return Number.isNaN(d.getTime()) ? '—' : d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' })
}
export function addDaysTo(day: string, n: number) {
  const d = new Date(`${day}T12:00:00`)
  d.setDate(d.getDate() + n)
  return d.toLocaleDateString('sv-SE')
}
export const money = (n: number, currency = 'MAD') => `${new Intl.NumberFormat('fr-FR').format(Math.round(n))} ${currency}`
export const monthLabel = (ym: string) => new Date(`${ym}-15T12:00:00`).toLocaleDateString('fr-FR', { month: 'short', year: '2-digit' })

/* Contact rapide : appel, WhatsApp, itinéraire */
export const telHref = (phone: string) => `tel:${phone.replace(/[^\d+]/g, '')}`
/** Numéro au format international pour WhatsApp (numéros marocains 0X… → 212X…). */
export function whatsappHref(phone: string) {
  let digits = phone.replace(/[^\d+]/g, '')
  if (digits.startsWith('+')) digits = digits.slice(1)
  else if (digits.startsWith('00')) digits = digits.slice(2)
  else if (digits.startsWith('0')) digits = `212${digits.slice(1)}`
  return digits.length >= 9 ? `https://wa.me/${digits}` : null
}
export function mapsHref(a: Pick<FieldAppointment, 'lat' | 'lng' | 'address' | 'city' | 'region'>) {
  if (a.lat !== null && a.lng !== null) return `https://www.google.com/maps/search/?api=1&query=${a.lat},${a.lng}`
  const place = [a.address, a.city, a.region].filter(Boolean).join(', ')
  return place ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(place)}` : null
}

/** Texte « Besoins du prospect » saisi par l'agent, s'il ajoute quelque chose aux besoins du contact (sinon doublon). */
export function extraRequirements(a: { requirements: string; leadOpportunity?: string }) {
  const req = (a.requirements || '').trim()
  if (!req || !a.leadOpportunity) return req
  const joined = a.leadOpportunity.split(/[;\n|]+/).map((x) => x.trim()).filter(Boolean).join(' · ')
  return req === joined ? '' : req
}
