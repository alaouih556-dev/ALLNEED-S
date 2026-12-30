import { useCallback, useState } from 'react'
import { useAuth } from '@/features/auth/AuthContext'
import { apiRequest } from '@/lib/accompagnement'
import { useApiResource } from '@/lib/useApiResource'
import { errorText } from '@/features/journey/core'
import type { Tone } from '@/components/ui'

/* Pôles, missions, devis et livrables : mêmes noms que backend/delivery. Le serveur calcule les états, les montants et les droits. */
export const API = '/api/delivery'
export const call = <T,>(path: string, method: 'POST' | 'PUT' | 'PATCH' | 'DELETE', body: unknown = {}) =>
  apiRequest<T>(API + path, method === 'DELETE' ? { method } : { method, headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })

export interface Ref { id: string; name: string }
export interface FileRef { id: string; name: string; kind: 'image' | 'video' | 'pdf' | 'word' | 'sheet' | 'slides' | 'archive' | 'design' | 'text'; mime: string; ext: string; size: number; thumb: boolean; duration: number | null; createdAt: string; uploadedByName?: string; purpose?: string }
export interface LinkRef { url: string; domain: string; embed: string | null }
export interface Workload { activeMissions: number; openTasks: number; hours: number; percent: number; deadlines: { label: string; date: string }[] }
export interface Member { id: string; name: string; firstName: string; lastName: string; email: string; role: 'responsable' | 'expert'; poleId: string | null; poleName: string; managerName: string; jobTitle: string; active: boolean; specializations: string[]; skills: string[]; availability: Availability; availabilityNote: string; weeklyHours: number; accountReady: boolean; workload: Workload }
export type Availability = 'disponible' | 'partielle' | 'indisponible'
export const AVAILABILITY: Record<Availability, { label: string; tone: Tone }> = { disponible: { label: 'Disponible', tone: 'success' }, partielle: { label: 'Partiellement disponible', tone: 'warning' }, indisponible: { label: 'Indisponible', tone: 'danger' } }

export interface Stats {
  total: number; active: number; pending: number; completed: number; overdue: number; blocked: number; awaitingClient: number; awaitingReview: number; awaitingPublication: number
  completionRate: number | null; onTimeRate: number | null; averageDays: number | null; internalCorrectionRate: number | null; clientCorrectionRate: number | null; satisfaction: number | null; satisfactionCount: number; tasksToReview: number; tasksOverdue: number
}
export interface GlobalStats extends Stats { included: number; custom: number; requests: number; quotesSent: number; quotesAccepted: number; quotesWaiting: number; depositsWaiting: number; activeCustom: number; activeOffers: number; offerCompletion: number | null; byPole: { id: string; name: string; count: number }[] }
export interface ExpertStats { missions: number; tasks: number; completed: number; onTimeRate: number | null; proposals: number; awaiting: number; corrections: number; estimatedHours: number; actualHours: number; workload: number }
export interface ServiceGroup { name: string; items: string[] }
export interface Pole { id: string; name: string; creative: boolean; description: string; mission: string; managerTitle: string; active: boolean; manager: { id: string; name: string; email: string; active: boolean; accountReady: boolean } | null; experts: number; workload: number | null; stats: Stats; services: ServiceGroup[]; specializations: string[] }
export interface PoleDetail extends Pole { team: Member[]; history: { id?: string; label: string; note?: string; at: string; byName?: string }[]; missions: MissionRow[]; tasks: Task[]; deliverables: (Deliverable & { missionTitle: string })[]; expertStats: (ExpertStats & Ref)[] }
export interface Template { id: string; title: string; description: string; objectives: string; poleId: string; expertise: string[]; deliverables: string[]; durationDays: number | null; priority: Priority; validation: string; tasks: { title: string; description?: string; estimateHours: number | null; weight: number; dependsOn: number[]; poleId?: string }[]; weight: number; needsChoice: boolean; finalizationRequired: boolean; offerCodes: string[]; active: boolean; contentStatus: string }

export type Priority = 'faible' | 'normale' | 'haute'
export const PRIORITY: Record<string, { label: string; tone: Tone }> = { faible: { label: 'Faible', tone: 'neutral' }, normale: { label: 'Normale', tone: 'info' }, haute: { label: 'Haute', tone: 'warning' } }

export interface MissionRow {
  id: string; title: string; source: 'OFFER' | 'CUSTOM'; coverage: string | null; needId: string | null; orgId: string; clientName: string; offerRecordId: string | null; offerName: string | null
  state: string; stateLabel: string; stateSince: string; phase: string; step: number; needsChoice: boolean | null; priority: Priority; dueDate: string | null; overdue: boolean; progress: number; poleId: string | null; poleName: string; collaborators: Ref[]
  experts: (Ref & { primary: boolean })[]; tasks: { total: number; done: number; blocked: number }; next: { who: string | null; action: string; responsible: string }; blockReason: string | null; reassignRequest: { note?: string; byName?: string; at?: string } | null
  openFeedback: number; satisfaction: number | null; createdAt: string; completedAt: string | null; updatedAt: string; quote?: { id: string; reference: string; version: number; status: string; total: number; sentAt: string | null; validUntil: string | null } | null; finance?: Finance | null
}
export interface Task { id: string; missionId: string; missionTitle: string; clientName: string; parentId: string | null; poleId: string; poleName: string; title: string; description: string; instructions: string; criteria: string; assigneeIds: string[]; assignees: Ref[]; status: string; statusLabel: string; progress: number; late: boolean; priority: Priority; startDate: string | null; dueDate: string | null; estimateHours: number | null; loggedHours: number; weight: number; dependsOn: string[]; waitingFor: string[]; blocker?: { reason: string; byName: string } | null; submitNote?: string; needsReview?: boolean; time: { id: string; name: string; hours: number; date: string; note: string }[]; reviews?: Review[] }
export interface Review { decision: 'approve' | 'corrections'; comment: string; at: string; byName: string }
export interface Deliverable { id: string; key: string; version: number; slot: 'A' | 'B' | 'FINAL'; title: string; description: string; file: FileRef | null; link: LinkRef | null; createdAt: string; publishedAt: string | null; approved: boolean; status?: string; visibility?: string; uploadedByName?: string; reviews?: Review[]; missionId?: string }
export type BlockType = 'text' | 'image' | 'gallery' | 'video' | 'document' | 'link' | 'file' | 'comparison' | 'results'
export interface Result { label: string; value: string }
export interface Block { id: string; type: BlockType; title: string; text: string; url?: string; fileId?: string; fileIds?: string[]; beforeFileId?: string; afterFileId?: string; imageFileId?: string | null; items?: Result[]; file?: FileRef | null; files?: FileRef[]; before?: FileRef | null; after?: FileRef | null; image?: FileRef | null; link?: LinkRef | null }
export interface Proposal { id: string; slot: 'A' | 'B'; version: number; title: string; summary: string; approach: string; objectives: string; results: string; explanation: string; difference: string; keyResults: Result[]; cover: FileRef | null; blocks: Block[]; deliverables: Deliverable[]; publishedAt: string | null; selected: boolean; status: string; reviews?: Review[]; submittedAt?: string | null; submittedByName?: string; createdByName?: string; updatedAt?: string; missing?: string[]; missionTitle?: string; clientName?: string; missionId?: string }
export interface Quote { id: string; reference: string; version: number; status: string; title: string; description: string; scope: string; services: string[]; deliverables: string[]; items: { label: string; quantity: number; unitPrice: number }[]; subtotal: number; discount: number; taxRate: number; taxAmount: number; total: number; depositType: 'percent' | 'amount'; depositValue: number | null; depositAmount: number | null; durationDays: number | null; deliveryDate: string | null; validUntil: string | null; paymentConditions: string; terms: string; createdAt: string; sentAt: string | null; acceptedAt?: string; acceptedByName?: string; answer?: string }
export interface Finance { reference: string; version: number; total: number; deposit: number; paid: number; pending: number; remaining: number; depositReached: boolean; status: string; instructions: string }
export interface PaymentRow { id: string; amount: number; method: string; paidAt: string; reference: string; status: 'enregistre' | 'confirme' | 'rejete'; recordedAt: string; confirmedAt: string | null; note?: string; recordedByName?: string; confirmedByName?: string; rejectReason?: string; evidence?: FileRef | null }
export interface Feedback { id: string; slot: string; versionId: string | null; version: number | null; deliverableId: string | null; deliverableTitle: string | null; text: string; rejection: boolean; status: 'ouvert' | 'traite' | 'hors_perimetre'; response: string; at: string; byName: string; addressedByName?: string; extraMissionId: string | null }
export interface EventRow { id: string; type?: string; label: string; note?: string; at: string; byName?: string; before?: string | null; after?: string | null; missionId?: string; missionTitle?: string; clientName?: string }
export interface MissionRequest { domain: string; objectives: string; outcome: string; wishedDate: string | null; budget: number | null; links: LinkRef[]; instructions: string; byName?: string }

export interface MissionFile extends MissionRow {
  viewer: 'manager' | 'observer' | 'lead' | 'partner' | 'expert'; ownPoleIds: string[]; description: string; objectives: string; instructions: string; validation: string; expectedDeliverables: string[]; expertise: string[]; request: MissionRequest | null; infoRequest: { open: boolean; question: string; at: string } | null; infoAnswers: { question: string; answer: string; at: string }[]
  client: { id: string; name: string; sector: string; city: string; contact?: string; email?: string; phone?: string; fileId?: string | null }; diagnostic: { strengths: string[]; weaknesses: string[]; priorities: string[]; recommendations: string[] } | null
  primaryExpertId: string | null; managerName: string; managerTitle: string; poles: (Ref & { managerName: string; specializations: string[] })[]; team: (Ref & { jobTitle: string; poleId: string; poleName: string; specializations: string[]; active: boolean; workload?: Workload })[]; assignments: { at: string; byName: string; experts: string[]; added: string[]; removed: string[] }[]
  taskRows: Task[]; proposals: Proposal[]; finals: Deliverable[]; finalReviews: Review[]; selectedSlot: 'A' | 'B' | null; finalizationRequired: boolean; secondCheck: boolean; planned: { id: string | null; title: string; assigneeId: string | null }[]; approval: { at: string; byName: string } | null; satisfactionDetail: { score: number; comment: string; at: string } | null
  files: FileRef[]; feedback: Feedback[]; comments: { id: string; scope: string; text: string; at: string; byName: string }[]; events: EventRow[]; quotes?: Quote[]; payments?: PaymentRow[]; quoteReference: string | null; startedAt: string | null
  can: Record<'edit' | 'assign' | 'quote' | 'pay' | 'askInfo' | 'block' | 'suspend' | 'cancel' | 'resume' | 'tasks' | 'start' | 'reassign' | 'propose' | 'review' | 'publish' | 'final' | 'finalize' | 'scope' | 'address' | 'comment' | 'upload', boolean>
}
export interface ClientMission {
  id: string; title: string; source: 'OFFER' | 'CUSTOM'; description: string; objectives: string; offerRecordId: string | null; offerName: string | null; poleName: string; poles: string[]; status: string; statusLabel: string; step: number; waiting: 'client' | 'team' | null; progress: number; dueDate: string | null; overdue: boolean; updatedAt: string; createdAt: string; completedAt: string | null; paused: boolean; blocker: string | null; clientName: string; viewer: 'client' | 'crm' | 'commercial'
  satisfaction: { score: number; comment: string; at: string } | null; phase?: string; expectedDeliverables?: string[]; proposals?: Proposal[]; history?: Proposal[]; selectedSlot?: 'A' | 'B' | null; finals?: Deliverable[]; finalizationRequired?: boolean; approval?: { at: string; byName: string; slot: string | null; proposalVersion: number | null } | null; feedback?: Feedback[]; infoRequest?: { question: string; at: string } | null; infoAnswers?: { question: string; answer: string; at: string }[]; events?: EventRow[]
  request?: MissionRequest | null; files?: FileRef[]; quotes?: Quote[]; finance?: Finance | null; payments?: PaymentRow[]; comments?: { id: string; text: string; at: string; mine: boolean; byName: string }[]; can?: Record<'decide' | 'answerQuote' | 'select' | 'feedback' | 'approve' | 'answerInfo' | 'upload' | 'rate' | 'comment', boolean>
  proposalsReady?: number; deliverablesReady?: number; deliverableKinds?: string[]; quote?: { reference: string; total: number; status: string } | null
}
export interface ClientHome { offers: { id: string; name: string; activatedAt: string | null; progress: number; total: number; active: number; completed: number; awaiting: number }[]; missions: ClientMission[]; canRequest: boolean; canDecide: boolean; poles: Ref[] }
export interface Overview { role: 'responsable' | 'expert'; poles: Pole[]; profile: Member; stats: Stats; missions: MissionRow[]; tasks: Task[]; recent: EventRow[]; team: Member[]; expert: ExpertStats | null }

const STATE_TONE: Record<string, Tone> = {
  demande_recue: 'info', infos_demandees: 'warning', devis_envoye: 'info', devis_modification: 'warning', devis_accepte: 'success', devis_refuse: 'danger', attente_acompte: 'warning', acompte_confirme: 'success', a_planifier: 'warning', experts_affectes: 'info', planifiee: 'info', en_cours: 'brand', propositions: 'brand',
  validation_interne: 'violet', corrections_internes: 'warning', attente_publication: 'violet', attente_client: 'warning', corrections_client: 'warning', proposition_selectionnee: 'success', finalisation: 'brand', terminee: 'success', bloquee: 'danger', suspendue: 'neutral', annulee: 'neutral',
  attente_infos: 'warning', devis_disponible: 'warning', preparation: 'info', livrables: 'warning', corrections: 'info',
}
export const stateTone = (state: string): Tone => STATE_TONE[state] ?? 'neutral'
export const clientTone = (status: string): Tone => (status === 'propositions' ? 'warning' : stateTone(status))
export const TASK_TONE: Record<string, Tone> = { a_faire: 'neutral', en_cours: 'brand', bloquee: 'danger', a_valider: 'violet', corrections: 'warning', validee: 'success', annulee: 'neutral' }
export const PREPARATION = new Set(['demande_recue', 'en_etude', 'infos_demandees', 'devis_preparation', 'devis_envoye', 'devis_modification', 'devis_accepte', 'devis_refuse', 'attente_acompte', 'acompte_confirme'])
export const CLOSED = new Set(['terminee', 'annulee'])
export const QUOTE_STATUS: Record<string, { label: string; tone: Tone }> = { brouillon: { label: 'Brouillon', tone: 'neutral' }, envoye: { label: 'Envoyé', tone: 'info' }, modification: { label: 'Modification demandée', tone: 'warning' }, accepte: { label: 'Accepté', tone: 'success' }, refuse: { label: 'Refusé', tone: 'danger' }, remplace: { label: 'Remplacé', tone: 'neutral' } }
export const FINANCE_STATUS: Record<string, { label: string; tone: Tone }> = { attendu: { label: 'Acompte attendu', tone: 'warning' }, a_confirmer: { label: 'Paiement à confirmer', tone: 'warning' }, partiel: { label: 'Payé en partie', tone: 'info' }, acompte_recu: { label: 'Acompte reçu', tone: 'success' }, solde: { label: 'Soldé', tone: 'success' } }
export const PROPOSAL_STATUS: Record<string, { label: string; tone: Tone }> = { brouillon: { label: 'Brouillon', tone: 'neutral' }, soumise: { label: 'En validation interne', tone: 'violet' }, corrections: { label: 'Corrections internes', tone: 'warning' }, approuvee: { label: 'Approuvée, à publier', tone: 'success' }, publiee: { label: 'Publiée', tone: 'info' }, corrections_client: { label: 'Corrections demandées', tone: 'warning' }, selectionnee: { label: 'Choisie par le client', tone: 'success' }, ecartee: { label: 'Non retenue', tone: 'neutral' }, validee: { label: 'Validée', tone: 'success' } }

/** Adresse des missions dans l'espace de la personne connectée. */
export function useBase() {
  const role = useAuth().user?.role
  return role === 'admin' ? '/admin' : role === 'concierge' ? '/account-manager' : role === 'dirigeant' || role === 'manager' || role === 'collaborateur' ? '/app' : '/pole'
}
export const fileUrl = (file: { id: string }, mode?: 'download' | 'thumb') => `${API}/files/${file.id}${mode === 'thumb' ? '/thumb' : mode === 'download' ? '?download=1' : ''}`
export const quotePdfUrl = (id: string, download = false) => `${API}/quotes/${id}/pdf${download ? '?download=1' : ''}`
export const fileSize = (n: number) => (n > 1048576 ? `${(n / 1048576).toLocaleString('fr-FR', { maximumFractionDigits: 1 })} Mo` : `${Math.max(1, Math.round(n / 1024))} Ko`)
export const lines = (text: string) => text.split('\n').map((s) => s.trim()).filter(Boolean)
export const percent = (n: number | null) => (n === null ? '–' : `${n} %`)

/** Une fiche mission : chaque action renvoie la fiche à jour, telle que le serveur la voit. */
export function useMission<T extends { id: string }>(id: string) {
  const resource = useApiResource<T>(`${API}/missions/${encodeURIComponent(id)}`)
  const [busy, setBusy] = useState(false), [error, setError] = useState('')
  const { setData, refresh } = resource
  const act = useCallback(async (path: string, body: unknown = {}, method: 'POST' | 'PUT' | 'PATCH' | 'DELETE' = 'POST') => {
    setBusy(true); setError('')
    try {
      const next = await call<T>(`/missions/${encodeURIComponent(id)}${path ? `/${path}` : ''}`, method, body)
      if (next?.id) setData(next); else await refresh()
      return true
    } catch (cause) { setError(errorText(cause)); return false } finally { setBusy(false) }
  }, [id, setData, refresh])
  return { ...resource, busy, actionError: error, setActionError: setError, act }
}
export type Act = ReturnType<typeof useMission>['act']

/* ---------- Envoi de fichiers ---------- */
/** Aperçu léger fabriqué par le navigateur : le fichier d'origine reste intact. */
async function thumbnail(file: File): Promise<{ blob: Blob; duration?: number } | null> {
  const draw = (source: CanvasImageSource, w: number, h: number) => new Promise<Blob | null>((done) => {
    const scale = Math.min(1, 640 / Math.max(w, h)), canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(w * scale)); canvas.height = Math.max(1, Math.round(h * scale))
    canvas.getContext('2d')?.drawImage(source, 0, 0, canvas.width, canvas.height); canvas.toBlob(done, 'image/webp', .8)
  })
  try {
    if (/^image\/(jpeg|png|webp|gif)$/.test(file.type)) { const bitmap = await createImageBitmap(file); const blob = await draw(bitmap, bitmap.width, bitmap.height); return blob ? { blob } : null }
    if (file.type.startsWith('video/')) {
      const url = URL.createObjectURL(file), video = document.createElement('video')
      try {
        video.muted = true; video.preload = 'auto'; video.src = url
        const wait = (event: string) => new Promise<void>((ok, no) => { const timer = setTimeout(no, 6000); video.addEventListener(event, () => { clearTimeout(timer); ok() }, { once: true }); video.addEventListener('error', () => { clearTimeout(timer); no() }, { once: true }) })
        await wait('loadeddata'); const seeked = wait('seeked'); video.currentTime = Math.min(1, video.duration / 3 || 0); await seeked
        const blob = await draw(video, video.videoWidth, video.videoHeight)
        return blob ? { blob, duration: video.duration } : null
      } finally { URL.revokeObjectURL(url) }
    }
  } catch { /* sans aperçu, une icône s'affiche */ }
  return null
}
export function uploadFile(missionId: string, file: File, purpose: 'request' | 'reference' | 'work' | 'evidence', onProgress?: (ratio: number) => void) {
  return new Promise<FileRef>((resolve, reject) => {
    const xhr = new XMLHttpRequest()
    xhr.open('POST', `${API}/missions/${encodeURIComponent(missionId)}/files?purpose=${purpose}&name=${encodeURIComponent(file.name)}`)
    xhr.setRequestHeader('content-type', 'application/octet-stream')
    xhr.upload.onprogress = (e) => { if (e.lengthComputable) onProgress?.(e.loaded / e.total) }
    xhr.onerror = () => reject(new Error('Envoi interrompu. Vérifiez votre connexion puis réessayez.'))
    xhr.onload = () => {
      let body: (FileRef & { error?: string }) | null = null
      try { body = JSON.parse(xhr.responseText) } catch { /* réponse illisible : message générique */ }
      if (xhr.status !== 201 || !body) return reject(new Error(body?.error || (xhr.status === 413 ? 'Fichier trop volumineux : partagez-le par un lien.' : 'Le fichier n’a pas pu être envoyé.')))
      const saved = body
      void thumbnail(file).then(async (t) => {
        if (!t) return resolve(saved)
        const r = await fetch(`${API}/files/${saved.id}/thumb${t.duration ? `?duration=${t.duration}` : ''}`, { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/octet-stream' }, body: t.blob }).catch(() => null)
        resolve(r?.ok ? await r.json() as FileRef : saved)
      })
    }
    xhr.send(file)
  })
}

/** « 1 mission », « 3 missions » ; tous les mots de la locution s'accordent. */
export const nb = (n: number, words: string) => `${n} ${n > 1 ? words.split(' ').map((w) => `${w}s`).join(' ') : words}`
export const hours = (n: number) => `${n.toLocaleString('fr-FR', { maximumFractionDigits: 2 })} h`
