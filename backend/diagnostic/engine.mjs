import { DOMAINS } from './build.mjs'
import { SERVICES } from './services.mjs'

/*
 * Calculs du Diagnostic 360° à 20 questions. Trois mesures séparées, jamais additionnées :
 * maturité interne, potentiel des opportunités, gravité des menaces.
 * Une réponse « je ne sais pas » vaut 0 : elle ne compte dans aucun calcul et ne crée aucun constat.
 */
export const LEVELS = {
  internal: ['Faiblesse majeure', 'Faiblesse', 'Axe d’amélioration', 'Force', 'Force majeure'],
  opportunity: ['Opportunité très limitée', 'Opportunité faible', 'Opportunité modérée', 'Opportunité importante', 'Opportunité très importante'],
  threat: ['Menace très faible', 'Menace faible', 'Menace modérée', 'Menace importante', 'Menace critique'],
}
const BANDS = {
  internal: ['Très fragile', 'Fragile', 'À renforcer', 'Solide', 'Maîtrisé'],
  opportunity: ['Très limité', 'Faible', 'Modéré', 'Important', 'Très important'],
  threat: ['Très faible', 'Faible', 'Modérée', 'Importante', 'Critique'],
}
export const levelLabel = (kind, score) => (score ? LEVELS[kind][score - 1] : 'Information manquante')
/** ((somme − n) / (4 × n)) × 100 : 0 % quand tout vaut 1, 100 % quand tout vaut 5. */
export const percent = (scores) => (scores.length ? Math.round(((scores.reduce((a, b) => a + b, 0) - scores.length) / (4 * scores.length)) * 100) : null)
/** Chaque niveau est centré sur sa note : 0, 25, 50, 75 et 100 %. */
export const bandOf = (kind, pct) => (pct === null ? 'Non évalué' : BANDS[kind][Math.min(4, Math.floor((pct + 12.5) / 25))])

function measure(rows, kind) {
  const all = rows.filter((r) => r.kind === kind), scores = all.map((r) => r.score).filter((s) => s > 0), pct = percent(scores)
  return { pct, level: bandOf(kind, pct), answered: scores.length, total: all.length }
}
const measures = (rows) => ({ maturity: measure(rows, 'internal'), opportunity: measure(rows, 'opportunity'), threat: measure(rows, 'threat') })
/** Résultats d'une étape (auto-évaluation ou évaluation du commercial), à partir d'une fonction qui donne la note de chaque question. */
export function assess(questionnaire, scoreOf) {
  const rows = questionnaire.questions.map((q) => ({ ...q, score: Number(scoreOf(q.key)) || 0 }))
  const answered = rows.filter((r) => r.score > 0).length
  return { ...measures(rows), domains: DOMAINS.map((d) => ({ id: d.id, title: d.title, ...measures(rows.filter((r) => r.domain === d.id)) })), answered, total: rows.length, complete: answered === rows.length }
}
export const clientScore = (diag, key) => Number(diag.answers?.[key]?.score) || 0
/** Note retenue : celle du commercial s'il l'a changée, sinon celle du client. */
export const finalScore = (diag, key) => { const s = diag.advanced?.answers?.[key]?.score; return s === null || s === undefined ? clientScore(diag, key) : Number(s) || 0 }

const PRIORITIES = ['faible', 'moyenne', 'haute', 'critique']
/** Nature d'un constat selon la question et la note. null : rien à signaler (note externe faible, information manquante). */
export function classify(kind, score) {
  if (!score) return null
  if (kind === 'internal') return score >= 4 ? 'strength' : score <= 2 ? 'weakness' : 'improvement'
  return score >= 4 ? kind : score === 3 ? 'watch' : null
}
/** Rang de priorité ; un point mis en avant par le commercial (objectif du client) monte d'un rang. */
export function priorityOf(kind, score, focus = false) {
  const base = kind === 'internal' ? { 1: 3, 2: 2, 3: 1 }[score] : kind === 'threat' ? { 5: 3, 4: 2 }[score] : { 5: 2, 4: 1 }[score]
  return base === undefined ? null : PRIORITIES[Math.min(3, base + (focus ? 1 : 0))]
}
const trim = (v) => String(v || '').trim()
const sentence = (v) => { const t = trim(v); return !t ? '' : /[.!?…]$/.test(t) ? t : `${t}.` }
const join = (...parts) => parts.filter(Boolean).join(' ')
const TOP = 5

export function buildReportV2({ questionnaire, diag, info, poles, templates, offers }) {
  const poleName = (id) => poles.find((p) => p.id === id)?.name || ''
  const templateOf = (id) => templates.find((t) => t.poleId === id && t.active !== false)
  const rows = questionnaire.questions.map((q) => { const extra = diag.advanced?.answers?.[q.key] || {}; return { ...q, score: finalScore(diag, q.key), extra, type: classify(q.kind, finalScore(diag, q.key)) } })
  const scores = assess(questionnaire, (key) => finalScore(diag, key))
  const findings = rows.filter((r) => r.type).map((r) => ({
    key: r.key, type: r.type, kind: r.kind, domain: r.domain, title: r.title, score: r.score, level: levelLabel(r.kind, r.score), evidence: r.options[r.score - 1],
    impact: r.impact,
    action: r.type === 'strength' ? (r.score === 4 ? r.options[4] : 'Garder cette pratique et vérifier chaque année qu’elle est toujours appliquée') : r.action,
    departments: [...new Set(r.services.map((c) => SERVICES[c]?.poleId).filter(Boolean))].map((id) => ({ id, name: poleName(id) })),
  }))
  const maturity = (domain) => scores.domains.find((d) => d.id === domain).maturity.pct ?? 100
  const recommendations = rows.filter((r) => r.type && r.type !== 'strength' && r.type !== 'watch').map((r) => {
    const services = r.services.map((c) => SERVICES[c]).filter(Boolean), departments = [...new Set(services.map((s) => s.poleId))]
    const missions = departments.map(templateOf).filter(Boolean)
    return {
      key: r.key, title: r.action, type: r.type, domain: r.domain, finding: r.title, problem: r.options[r.score - 1], priority: priorityOf(r.kind, r.score, r.extra.focus === true), focus: r.extra.focus === true, benefit: r.impact,
      description: join(sentence(r.extra.observation || r.extra.answer), r.extra.metrics && `Chiffres relevés : ${sentence(r.extra.metrics)}`),
      departments: departments.map((id) => ({ id, name: poleName(id) })), services: services.map((s) => ({ poleId: s.poleId, name: s.name })),
      missions: missions.map((t) => ({ id: t.id, title: t.title })), durationDays: missions.map((t) => t.durationDays).find((n) => n > 0) || null,
      documented: Boolean(trim(r.extra.metrics)), weight: maturity(r.domain), score: r.score,
    }
    // Priorité, puis domaine le plus fragile, puis constat chiffré.
  }).sort((a, b) => PRIORITIES.indexOf(b.priority) - PRIORITIES.indexOf(a.priority) || a.weight - b.weight || Number(b.documented) - Number(a.documented) || a.key.localeCompare(b.key))
    .map(({ weight, documented, score, ...r }, i) => ({ ...r, top: i < TOP }))

  const wanted = [...new Set(recommendations.flatMap((r) => r.departments.map((d) => d.id)))]
  const suggested = offers.map((o) => ({ code: o.code, name: o.name, summary: o.summary || '', departments: wanted.filter((id) => templates.some((t) => t.poleId === id && t.active !== false && t.offerCodes?.includes(o.code))).map((id) => ({ id, name: poleName(id) })) }))
    .filter((o) => o.departments.length).map((o) => ({ ...o, covers: o.departments.length, needed: wanted.length }))
  const unknown = rows.filter((r) => !r.score).map((r) => ({ key: r.key, domain: r.domain, title: r.title }))
  return {
    version: 2, questionnaireVersion: questionnaire.version, info,
    overall: { ...scores, index: scores.maturity.pct, level: scores.maturity.level, unknown, summary: summaryOf(scores, info.company, diag.advanced, unknown) },
    domains: scores.domains, findings, recommendations, offers: suggested, conclusion: conclusionOf(recommendations),
  }
}
function summaryOf(scores, company, advanced, unknown) {
  const { maturity, opportunity, threat } = scores, ranked = scores.domains.filter((d) => d.maturity.pct !== null).sort((a, b) => b.maturity.pct - a.maturity.pct), first = ranked[0], last = ranked.at(-1)
  return join(
    maturity.pct === null ? `${company} n’a encore aucune question interne notée.` : `${company} obtient une maturité interne de ${maturity.pct} % (${maturity.level.toLowerCase()}), calculée sur ${maturity.answered} questions internes sur ${maturity.total}.`,
    first && last && first.maturity.pct > last.maturity.pct && `Le domaine le plus avancé est « ${first.title} » (${first.maturity.pct} %). Le domaine à renforcer en premier est « ${last.title} » (${last.maturity.pct} %).`,
    opportunity.pct !== null && `Potentiel des opportunités : ${opportunity.pct} % (${opportunity.level.toLowerCase()}).`,
    threat.pct !== null && `Gravité des menaces : ${threat.pct} % (${threat.level.toLowerCase()}).`,
    unknown.length > 0 && `Évaluation incomplète : ${unknown.length} ${unknown.length > 1 ? 'questions' : 'question'} sans information suffisante.`,
    trim(advanced?.problems) && `Problèmes identifiés : ${sentence(advanced.problems)}`,
    trim(advanced?.objectives) && `Objectifs exprimés : ${sentence(advanced.objectives)}`,
    sentence(advanced?.observations),
  )
}
const lower = (s) => s.charAt(0).toLowerCase() + s.slice(1)
export function conclusionOf(recommendations) {
  const first = recommendations.filter((r) => r.top).slice(0, 3)
  return join(
    first.length ? `Les premières actions à engager : ${first.map((r) => lower(r.title)).join(' ; ')}.` : 'Aucune action corrective n’est nécessaire aujourd’hui : l’objectif est de maintenir ce niveau.',
    'Prochaine étape : choisir avec votre commercial l’accompagnement qui répond à ces points. Rien n’est activé sans votre accord.',
  )
}
/** Contenu équivalent pour les écrans d'analyse déjà en place (offres, liste des diagnostics). */
export function legacyShape(report) {
  const line = (f) => `${f.title} : ${f.evidence}`, of = (...types) => report.findings.filter((f) => types.includes(f.type)), top = report.recommendations.filter((r) => r.top)
  return {
    analysis: { strengths: of('strength').map(line), weaknesses: of('weakness', 'improvement').map(line), risks: of('threat').map(line), opportunities: of('opportunity').map(line), priorities: top.map((r) => r.title), recommendations: report.recommendations.map((r) => r.title), actionPlan: top.map((r) => r.title) },
    synthesis: { confirmed: of('strength').map((f) => f.title), priorities: top.map((r) => r.title), watch: [...of('threat'), ...of('watch')].map((f) => f.title), opportunities: of('opportunity').map((f) => f.title), actions: top.map((r) => r.title) },
  }
}
