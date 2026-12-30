/* Machine à états centrale des missions et des tâches. Aucun statut ne change ailleurs. */

export const STATES = {
  demande_recue: 'Demande reçue', en_etude: 'En cours d’étude', infos_demandees: 'Informations complémentaires demandées', devis_preparation: 'Devis en préparation', devis_envoye: 'Devis envoyé',
  devis_modification: 'Modification du devis demandée', devis_accepte: 'Devis accepté', devis_refuse: 'Devis refusé', attente_acompte: 'En attente d’acompte', acompte_confirme: 'Acompte confirmé',
  a_planifier: 'À démarrer', experts_affectes: 'Experts affectés', planifiee: 'Planifiée', en_cours: 'En cours d’exécution', propositions: 'Propositions en préparation', validation_interne: 'En validation interne',
  corrections_internes: 'Corrections internes demandées', attente_publication: 'En attente de publication', attente_client: 'En attente de validation client', corrections_client: 'Corrections client demandées',
  proposition_selectionnee: 'Proposition sélectionnée', finalisation: 'Finalisation des livrables', terminee: 'Terminée',
  bloquee: 'Bloquée', suspendue: 'Suspendue', annulee: 'Annulée',
}
export const PREPARATION = new Set(['demande_recue', 'en_etude', 'infos_demandees', 'devis_preparation', 'devis_envoye', 'devis_modification', 'devis_accepte', 'devis_refuse', 'attente_acompte', 'acompte_confirme'])
export const CLOSED = new Set(['terminee', 'annulee'])
/** Équipe à choisir ou déjà choisie, travail pas encore commencé. */
export const READY = new Set(['a_planifier', 'experts_affectes', 'planifiee'])
const EXCEPTIONAL = ['bloquee', 'suspendue']

const NEXT = {
  demande_recue: ['en_etude', 'infos_demandees', 'devis_preparation', 'a_planifier'],
  en_etude: ['infos_demandees', 'devis_preparation', 'a_planifier'],
  infos_demandees: ['en_etude', 'devis_preparation'],
  devis_preparation: ['infos_demandees', 'devis_envoye'],
  devis_envoye: ['devis_accepte', 'devis_refuse', 'devis_modification', 'devis_preparation'],
  devis_modification: ['devis_preparation', 'devis_envoye'],
  devis_refuse: ['devis_preparation', 'devis_envoye'],
  devis_accepte: ['attente_acompte', 'a_planifier'],
  attente_acompte: ['acompte_confirme', 'devis_preparation', 'devis_envoye'],
  acompte_confirme: ['a_planifier'],
  a_planifier: ['experts_affectes'],
  experts_affectes: ['planifiee', 'en_cours'],
  planifiee: ['en_cours'],
  en_cours: ['propositions', 'validation_interne'], // sans choix A/B, les livrables partent directement au contrôle
  propositions: ['validation_interne'],
  validation_interne: ['corrections_internes', 'attente_client', 'attente_publication'],
  corrections_internes: ['validation_interne', 'attente_client', 'attente_publication'],
  attente_publication: ['attente_client', 'corrections_internes'],
  attente_client: ['proposition_selectionnee', 'finalisation', 'corrections_client', 'terminee'],
  corrections_client: ['validation_interne', 'attente_client'],
  proposition_selectionnee: ['finalisation', 'corrections_client', 'terminee'],
  finalisation: ['validation_interne'],
  terminee: [], annulee: [],
}
export function canMove(from, to, resume) {
  if (CLOSED.has(from)) return false
  if (to === 'annulee') return true
  if (EXCEPTIONAL.includes(from)) return to === resume || EXCEPTIONAL.includes(to)
  if (EXCEPTIONAL.includes(to)) return !PREPARATION.has(from)
  return NEXT[from]?.includes(to) || false
}

/** Ancien statut simplifié, encore lu par les écrans et rapports existants. */
export const legacyStatus = (m) => m.state === 'terminee' ? 'terminee' : m.state === 'attente_client' || m.state === 'proposition_selectionnee' ? 'a_valider_client' : PREPARATION.has(m.state) || ['a_planifier', 'experts_affectes', 'planifiee'].includes(m.state) ? 'a_faire' : 'en_cours'

/** Statut montré au client. */
export function clientStatus(m) {
  const s = EXCEPTIONAL.includes(m.state) ? m.resumeState || 'en_cours' : m.state
  if (m.state === 'annulee') return ['annulee', 'Annulée']
  if (m.infoRequest?.open) return ['attente_infos', 'En attente d’informations']
  if (['demande_recue', 'en_etude', 'infos_demandees', 'devis_preparation', 'devis_modification', 'devis_refuse'].includes(s)) return ['demande_recue', 'Demande reçue']
  if (s === 'devis_envoye') return ['devis_disponible', 'Devis disponible']
  if (['devis_accepte', 'attente_acompte'].includes(s)) return ['attente_acompte', 'En attente d’acompte']
  if (['acompte_confirme', 'a_planifier', 'experts_affectes', 'planifiee'].includes(s)) return ['preparation', 'En cours de préparation']
  if (s === 'attente_client') return m.phase === 'final' ? ['livrables', 'Livrables à valider'] : ['propositions', 'Propositions disponibles']
  if (s === 'proposition_selectionnee') return ['livrables', 'Livrables à valider']
  if (s === 'terminee') return ['terminee', 'Terminée']
  if (s === 'corrections_client' || (m.correctionRound && !m.selectedSlot)) return ['corrections', 'Corrections en cours']
  if (m.selectedSlot) return ['finalisation', 'En cours de finalisation']
  return ['en_cours', 'En cours']
}

/** Prochaine action et rôle qui doit la faire : on sait toujours où une mission attend. */
export function nextStep(m) {
  const final = m.phase === 'final'
  const table = {
    demande_recue: ['management', 'Étudier la demande'], en_etude: ['management', 'Préparer le devis'], infos_demandees: ['client', 'Répondre à la demande d’informations'], devis_preparation: ['management', 'Terminer et envoyer le devis'],
    devis_envoye: ['client', 'Répondre au devis'], devis_modification: ['management', 'Réviser le devis'], devis_accepte: ['management', 'Suivre l’acompte'], devis_refuse: ['management', 'Proposer un nouveau devis ou annuler'],
    attente_acompte: ['management', 'Enregistrer et confirmer l’acompte'], acompte_confirme: ['lead', 'Démarrer la mission'], a_planifier: ['lead', 'Démarrer la mission'], experts_affectes: ['lead', 'Démarrer la mission'], planifiee: ['lead', 'Démarrer la mission'],
    en_cours: ['experts', final ? 'Faire le travail et déposer les livrables' : 'Préparer les propositions A et B'], propositions: ['experts', 'Terminer et soumettre les deux propositions'], validation_interne: ['lead', `${m.secondCheck ? 'Contrôler' : 'Contrôler et publier'} ${final ? 'les livrables' : 'les propositions'}`],
    corrections_internes: ['experts', 'Corriger puis soumettre à nouveau'], attente_publication: ['management', final ? 'Publier les livrables' : 'Publier les propositions'],
    attente_client: ['client', final ? 'Valider les livrables' : 'Choisir une proposition'], corrections_client: ['experts', 'Traiter les retours du client'], proposition_selectionnee: ['client', 'Confirmer la clôture'],
    finalisation: ['experts', 'Déposer les livrables finaux'], bloquee: ['management', 'Lever le blocage'], suspendue: ['management', 'Reprendre la mission'], terminee: [null, ''], annulee: [null, ''],
  }
  const [who, action] = table[m.state] || [null, '']
  return { who, action }
}

/** Les quatre étapes montrées à tout le monde : 1 préparer, 2 travailler, 3 client, 4 terminé. 0 : mission annulée. */
export function missionStep(m) {
  if (m.state === 'annulee') return 0
  const s = EXCEPTIONAL.includes(m.state) ? m.resumeState || 'en_cours' : m.state
  return s === 'terminee' ? 4 : PREPARATION.has(s) || READY.has(s) ? 1 : ['attente_client', 'proposition_selectionnee'].includes(s) ? 3 : 2
}

/** Part du cycle déjà parcourue, hors tâches. */
const STAGE = { a_planifier: 0, experts_affectes: .05, planifiee: .1, en_cours: .2, propositions: .3, validation_interne: .45, corrections_internes: .45, attente_publication: .55, attente_client: .6, corrections_client: .6, proposition_selectionnee: .9, finalisation: .7 }

/**
 * Avancement d'une mission : 60 % viennent des tâches (pondérées), 40 % des étapes de validation.
 * Sans tâche, seules les étapes comptent. Jamais 100 % avant l'approbation finale du client.
 */
export function missionProgress(m, tasks) {
  if (m.state === 'terminee') return 100
  const state = EXCEPTIONAL.includes(m.state) || m.state === 'annulee' ? m.resumeState : m.state
  if (!state || PREPARATION.has(state)) return 0
  let stage = STAGE[state] ?? 0
  if (m.phase === 'final' && ['validation_interne', 'corrections_internes', 'corrections_client'].includes(state)) stage = .8
  if (m.phase === 'final' && state === 'attente_publication') stage = .85
  if (m.phase === 'final' && state === 'attente_client') stage = .95
  const live = tasks.filter((t) => t.status !== 'annulee')
  const leaves = live.filter((t) => !live.some((c) => c.parentId === t.id))
  const weight = leaves.reduce((n, t) => n + t.weight, 0)
  const done = weight ? leaves.reduce((n, t) => n + t.weight * taskProgress(t), 0) / weight / 100 : stage
  return Math.min(95, Math.round((done * .6 + stage * .4) * 100))
}
export const taskProgress = (t) => (t.status === 'validee' ? 100 : Math.min(95, t.progress || 0))

export const TASK_STATES = { a_faire: 'À faire', en_cours: 'En cours', bloquee: 'Bloquée', a_valider: 'En attente de validation', corrections: 'Corrections demandées', validee: 'Terminée', annulee: 'Annulée' }
const TASK_NEXT = { a_faire: ['en_cours', 'bloquee', 'annulee'], en_cours: ['bloquee', 'a_valider', 'validee', 'annulee'], bloquee: ['a_faire', 'en_cours', 'annulee'], a_valider: ['validee', 'corrections', 'annulee'], corrections: ['en_cours', 'a_valider', 'validee', 'bloquee', 'annulee'], validee: [], annulee: [] }
export const canMoveTask = (from, to) => TASK_NEXT[from]?.includes(to) || false
