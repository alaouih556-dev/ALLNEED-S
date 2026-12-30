import { SERVICES } from './services.mjs'

/*
 * Structure du Diagnostic 360° à 20 questions : 4 domaines × (3 questions internes, 1 opportunité, 1 menace).
 * La place d'une question fixe son domaine et sa nature ; le contenu vient de content/<secteur>.mjs (français) et content/en/<secteur>.mjs.
 *
 * Une question du contenu : [titre, question, [5 réponses], question du commercial, impact, action, 'codes de services', { activité: { q, c, o } }]
 */
export const DOMAINS = [
  { id: 1, title: 'Commercial & Force de vente', name: 'Développement commercial & Force de vente' },
  { id: 2, title: 'Visibilité, Marketing & Communication', name: 'Visibilité, Marketing & Communication' },
  { id: 3, title: 'Ressources humaines & Organisation', name: 'Ressources humaines & Organisation' },
  { id: 4, title: 'Accompagnement & Financement', name: 'Accompagnement & Financement' },
]
export const PER_DOMAIN = ['internal', 'internal', 'internal', 'opportunity', 'threat']
export const QUESTION_COUNT = DOMAINS.length * PER_DOMAIN.length
export const KEYS = Array.from({ length: QUESTION_COUNT }, (_, i) => `q${String(i + 1).padStart(2, '0')}`)
export const placeOf = (i) => ({ order: i + 1, domain: Math.floor(i / 5) + 1, kind: PER_DOMAIN[i % 5] })
/** Métadonnées d'analyse, déduites de la nature de la question. Une question interne n'est ni force ni faiblesse avant la réponse. */
export const META = {
  internal: { analysis: 'INTERNAL', swot: 'STRENGTH_WEAKNESS', direction: 'HIGHER_IS_BETTER' },
  opportunity: { analysis: 'EXTERNAL', swot: 'OPPORTUNITY', direction: 'HIGHER_IS_MORE_POTENTIAL' },
  threat: { analysis: 'EXTERNAL', swot: 'THREAT', direction: 'HIGHER_IS_MORE_SEVERE' },
}

/** Aide affichée sous la question, seulement quand elle évite une erreur de lecture ou explique un mot technique. */
const TERMS = [
  [/taux de transformation|taux de conversion|pourcentage de vos devis/i, 'Le taux de transformation est la part des demandes qui aboutissent. Exemple : 3 commandes pour 10 demandes, soit 30 %.'],
  [/Google Business Profile/i, 'C’est la fiche gratuite qui affiche votre adresse, vos horaires et vos avis dans Google et Google Maps.'],
  [/coût de revient/i, 'Le coût de revient réunit la matière, le temps de travail, les machines, l’énergie et les frais fixes.'],
  [/coût matière/i, 'Le coût matière est le prix des ingrédients d’un plat, avant le personnel et les frais fixes.'],
  [/\bCRM\b/, 'Un CRM est un outil commun qui garde l’historique de chaque client et prévoit les relances.'],
  [/trésorerie/i, 'La trésorerie est l’argent disponible pour payer vos échéances, semaine après semaine.'],
]
const KIND_HELP = {
  opportunity: 'Pensez à ce qui existe autour de vous, même si vous n’êtes pas encore prêt à en profiter.',
  threat: 'Jugez l’importance du risque lui-même, pas votre façon d’y répondre.',
}
const helpOf = (kind, question) => KIND_HELP[kind] || TERMS.find(([re]) => re.test(question))?.[1] || ''

/** Contenu compact d'un secteur → liste ordonnée de 20 questions. */
export function compile(domains) {
  return domains.flat().map(([title, question, options, advanced, impact, action, codes, variants], i) => ({
    key: KEYS[i], title, question, options, advanced, impact, action, services: codes.split(' '),
    variants: Object.fromEntries(Object.entries(variants || {}).map(([activity, v]) => [activity, { ...(v.q ? { question: v.q } : {}), ...(v.o ? { options: v.o } : {}), ...(v.c ? { advanced: v.c } : {}) }])),
  }))
}
/**
 * Textes français → anglais d'un secteur. Contenu anglais, à la même place que le français et sans les codes de services :
 * [titre, question, [5 réponses], question du commercial, impact, action, { activité: { q, c, o } }]
 */
export function pairsOf(fr, en) {
  const out = {}, add = (a, b) => { if (typeof a === 'string' && typeof b === 'string' && b.trim()) out[a] = b; else if (Array.isArray(a) && Array.isArray(b)) a.forEach((x, i) => add(x, b[i])) }
  fr.flat().forEach((q, i) => {
    const e = en?.[i] || []
    for (const k of [0, 1, 2, 3, 4, 5]) add(q[k], e[k])
    for (const [activity, v] of Object.entries(q[7] || {})) for (const k of ['q', 'o', 'c']) add(v[k], e[6]?.[activity]?.[k])
  })
  return out
}

/** Questions prêtes à l'emploi : place, nature, aide, et formulation adaptée à l'activité connue du client. */
export function resolve(questions, activities = []) {
  return questions.map((q, i) => {
    const place = placeOf(i), variant = activities.map((a) => q.variants?.[a]).find(Boolean) || {}
    const { variants: _variants, ...base } = q, out = { ...base, ...variant, ...place, ...META[place.kind] }
    return { ...out, help: q.help || helpOf(place.kind, out.question) }
  })
}

const LIMITS = { title: 120, question: 400, advanced: 800, impact: 300, action: 300, help: 400 }
/** Contrôle complet d'un questionnaire. Renvoie la liste des problèmes, vide s'il est publiable. */
export function problemsOf(questions) {
  const out = []
  if (!Array.isArray(questions) || questions.length !== QUESTION_COUNT) return [`le questionnaire doit contenir exactement ${QUESTION_COUNT} questions`]
  const seen = new Set()
  questions.forEach((q, i) => {
    const at = `question ${i + 1}`
    if (q.key !== KEYS[i]) out.push(`${at} : identifiant incorrect`)
    for (const field of ['title', 'question', 'advanced', 'impact', 'action']) if (!String(q[field] || '').trim()) out.push(`${at} : ${{ title: 'titre', question: 'question', advanced: 'question du commercial', impact: 'impact', action: 'action recommandée' }[field]} manquant`)
    for (const [field, max] of Object.entries(LIMITS)) if (String(q[field] || '').length > max) out.push(`${at} : texte trop long`)
    for (const [where, options] of [['', q.options], ...Object.entries(q.variants || {}).filter(([, v]) => v.options).map(([k, v]) => [` (${k})`, v.options])]) {
      if (!Array.isArray(options) || options.length !== 5 || options.some((o) => typeof o !== 'string' || !o.trim() || o.length > 300)) out.push(`${at}${where} : cinq réponses rédigées sont nécessaires`)
      else if (new Set(options.map((o) => o.trim().toLowerCase())).size !== 5) out.push(`${at}${where} : deux réponses sont identiques`)
    }
    if (q.question && q.question.trim() === String(q.advanced || '').trim()) out.push(`${at} : la question du commercial répète la question du client`)
    if (!Array.isArray(q.services) || !q.services.length || q.services.some((c) => !SERVICES[c])) out.push(`${at} : choisissez au moins un service existant`)
    const text = String(q.question || '').trim().toLowerCase()
    if (text && seen.has(text)) out.push(`${at} : question en double`)
    seen.add(text)
  })
  return out
}
