import { ClipboardList, FileSearch, Handshake, Send } from 'lucide-react'

/**
 * Parcours d'une entreprise côté Account Manager : 4 étapes, et pour chacune qui doit agir.
 * Partagé par l'accueil et la fiche entreprise pour qu'ils disent toujours la même chose.
 */
export type StepNumber = 1 | 2 | 3 | 4
export type JourneyInput = { diagnosticStatus?: string | null; restitutionPublished?: boolean; offerStatus?: string | null; missionsCount?: number; appointmentPending?: boolean; /** Dossier du parcours client : rapport et offre sont alors validés par le commercial. */ fileId?: string | null }
export type Progress = { step: StepNumber; yourTurn: boolean; status: string; next: 'confirm' | 'remind' | 'read' | 'propose' | 'approve' | null }

export const DIAG_TO_ANALYSE = new Set(['soumis', 'en_analyse', 'pret_a_valider'])

export const STEPS: Array<{ n: StepNumber; icon: React.ReactNode; title: string; text: string }> = [
  { n: 1, icon: <ClipboardList size={18} />, title: 'Diagnostic', text: 'Le client répond aux questions.' },
  { n: 2, icon: <FileSearch size={18} />, title: 'Restitution', text: 'Vous lisez ses réponses et publiez le bilan.' },
  { n: 3, icon: <Send size={18} />, title: 'Proposition', text: 'Vous proposez la suite.' },
  { n: 4, icon: <Handshake size={18} />, title: 'Accompagnement', text: 'Le travail avec le client a commencé.' },
]

/** Restitution visible par le client : même règle que le serveur. */
export function isRestitutionPublished(diagnostic?: { status?: string; publishedAt?: string | null; restitutionVisible?: boolean } | null) {
  return Boolean(diagnostic && diagnostic.status === 'restitue' && diagnostic.restitutionVisible !== false && diagnostic.publishedAt)
}

/** Rendez-vous demandé par le client et pas encore confirmé. */
export function isAppointmentPending(r?: { appointmentStatus?: string; status?: string } | null) {
  return Boolean(r && r.appointmentStatus !== 'valide' && r.status !== 'refusee')
}

/** Où en est l'entreprise, et qui doit agir : vous, ou le client. Anciens statuts d'offre acceptés. */
export function progressOf(org: JourneyInput): Progress {
  const p = stepOf(org)
  if (!org.fileId || !p.next || !(p.next in BY_COMMERCIAL)) return p
  return { ...p, yourTurn: false, status: BY_COMMERCIAL[p.next as keyof typeof BY_COMMERCIAL], next: null }
}

const BY_COMMERCIAL = { read: 'Le commercial approfondit le diagnostic', propose: 'Le client choisit son offre', approve: 'Le commercial active l’offre choisie' }

function stepOf(org: JourneyInput): Progress {
  const offer = org.offerStatus === 'acceptee' ? 'actif' : org.offerStatus === 'selectionnee' ? 'en_attente_validation' : org.offerStatus === 'disponible' ? 'draft' : org.offerStatus
  if (offer === 'suspendu') return { step: 4, yourTurn: false, status: 'Accompagnement en pause', next: null }
  if (offer === 'actif' || (org.missionsCount ?? 0) > 0) return { step: 4, yourTurn: false, status: 'Accompagnement en cours', next: null }
  if (offer === 'en_attente_validation') return { step: 3, yourTurn: true, status: 'À vous : le client a choisi une offre, validez-la', next: 'approve' }
  if (offer === 'refuse' || offer === 'expire') return { step: 3, yourTurn: true, status: 'À vous : proposer autre chose', next: 'propose' }
  if (offer) return { step: 3, yourTurn: false, status: 'Proposition envoyée : le client réfléchit', next: null }
  if (org.restitutionPublished) return { step: 3, yourTurn: true, status: 'À vous : proposer la suite', next: 'propose' }
  if (org.diagnosticStatus && DIAG_TO_ANALYSE.has(org.diagnosticStatus)) return { step: 2, yourTurn: true, status: 'À vous : lire le diagnostic', next: 'read' }
  if (org.diagnosticStatus) return { step: 1, yourTurn: false, status: 'Le client remplit son diagnostic', next: null }
  if (org.appointmentPending) return { step: 1, yourTurn: true, status: 'À vous : confirmer le rendez-vous', next: 'confirm' }
  return { step: 1, yourTurn: true, status: 'À vous : rappeler au client de commencer', next: 'remind' }
}

/** Piste de 4 segments : faits, en cours, à venir. */
export function JourneyTrack({ step, large = false }: { step: StepNumber; large?: boolean }) {
  return (
    <span className={`am-track${large ? ' is-large' : ''}`} aria-label={`Étape ${step} sur 4`}>
      {STEPS.map((s) => <i key={s.n} className={s.n < step ? 'is-done' : s.n === step ? 'is-now' : undefined} />)}
    </span>
  )
}
