/*
 * Rapport de diagnostic calculé à partir des réponses réelles du client.
 * Aucun texte type : chaque point reprend la situation choisie par le client, la réponse recueillie
 * par le commercial et les niveaux « solide » (4/5) et « maîtrisé » (5/5) de la grille. Le commercial relit et corrige avant validation.
 */
/** Niveau visé en premier sur chaque sujet prioritaire (les priorités sont notées 3/5 ou moins). */
const SOLID = 4
const pct = (rows) => (rows.length ? Math.round((rows.reduce((sum, r) => sum + r.score, 0) / (5 * rows.length)) * 100) : null)
export const levelOf = (index) => (index === null ? 'Non évalué' : index >= 80 ? 'Maîtrisé' : index >= 60 ? 'Solide' : index >= 40 ? 'À structurer' : 'Fragile')
const sentence = (value) => { const t = String(value || '').trim(); return !t ? '' : /[.!?…]$/.test(t) ? t : `${t}.` }
const quote = (value) => String(value || '').trim().replace(/[.\s]+$/, '')
const join = (...parts) => parts.filter(Boolean).join(' ')

export function buildReport({ questionnaire, answers, advanced, orgName }) {
  const rows = questionnaire.questions.map((q) => {
    const a = answers?.[q.id] || {}, extra = advanced?.answers?.[q.id] || {}
    return { q, score: Number(a.score) || 0, comment: String(a.comment || '').trim(), detail: String(extra.answer || '').trim(), observation: String(extra.observation || '').trim() }
  })
  const noted = rows.filter((r) => r.score > 0)
  const unknown = rows.filter((r) => r.score === 0)
  const now = (r) => r.q.levels[r.score - 1]
  const point = (r) => ({ title: r.q.title, text: join(sentence(now(r)), r.detail && `Précision du client : « ${quote(r.detail)} ».`, r.observation && `Constat : ${sentence(r.observation)}`) })
  const gap = (r) => (5 - r.score) * r.q.weight
  const byGap = (a, b) => gap(b) - gap(a) || a.score - b.score
  const byStrength = (a, b) => b.score - a.score || b.q.weight - a.q.weight
  const inner = noted.filter((r) => r.q.type === 'Interne')

  const categories = questionnaire.volets.map((v) => {
    const all = rows.filter((r) => r.q.volet === v.id), done = all.filter((r) => r.score > 0), index = pct(done)
    return { id: v.id, title: v.title, index, level: levelOf(index), answered: done.length, total: all.length }
  })
  const ranked = categories.filter((c) => c.index !== null).sort((a, b) => b.index - a.index)
  const index = pct(noted)
  const todo = noted.filter((r) => r.score <= 3).sort(byGap)
  const top = todo.slice(0, 5)
  const extra = todo.filter((r) => r.q.type !== 'Interne' && !top.includes(r)).slice(0, 2)
  const axis = (r) => categories.find((c) => c.id === r.q.volet)

  const recommendations = [...top, ...extra].map((r) => ({
    title: r.q.title,
    text: join(
      r.detail ? `Vous nous avez indiqué : « ${quote(r.detail)} ».` : `Votre situation actuelle : ${sentence(now(r))}`,
      `Premier objectif : arriver à « ${quote(r.q.levels[SOLID - 1])} ».`,
      `Objectif suivant : « ${quote(r.q.levels[SOLID])} ».`,
      r.observation && `À prendre en compte : ${sentence(r.observation)}`,
    ),
  }))
  if (unknown.length) recommendations.push({ title: 'Points à vérifier', text: `Ces sujets sont restés sans réponse chiffrée : ${unknown.map((r) => (r.detail ? `${r.q.title} (« ${quote(r.detail)} »)` : r.q.title)).join(', ')}.` })

  return {
    overall: {
      index, level: levelOf(index), answered: noted.length, total: rows.length,
      summary: join(
        index === null ? `${orgName} n’a encore aucune question notée.` : `${orgName} obtient un indice global de ${index} %, calculé sur ${noted.length} questions notées sur ${rows.length}.`,
        ranked.length > 1 && `L’axe le plus avancé est « ${ranked[0].title} » (${ranked[0].index} %).`,
        ranked.length > 1 && `L’axe à traiter en premier est « ${ranked.at(-1).title} » (${ranked.at(-1).index} %).`,
        advanced?.problems && `Problèmes identifiés : ${sentence(advanced.problems)}`,
        advanced?.objectives && `Objectifs exprimés : ${sentence(advanced.objectives)}`,
        advanced?.observations && sentence(advanced.observations),
      ),
    },
    categories,
    strengths: noted.filter((r) => r.score >= 4).sort(byStrength).slice(0, 6).map(point),
    weaknesses: inner.filter((r) => r.score <= 2).sort(byGap).slice(0, 6).map(point),
    improvements: inner.filter((r) => r.score === 3).sort(byGap).slice(0, 6).map(point),
    risks: noted.filter((r) => r.q.type === 'Menace' && r.score <= 3).sort(byGap).slice(0, 6).map(point),
    opportunities: noted.filter((r) => r.q.type === 'Opportunité' && r.score <= 3).sort(byGap).slice(0, 6).map(point),
    priorities: top.map((r) => ({
      title: r.q.title,
      description: `${r.q.question} ${point(r).text}`,
      importance: gap(r) >= 9 ? 'haute' : gap(r) >= 5 ? 'moyenne' : 'faible',
      impact: `Passer de ${r.score}/5 à ${SOLID}/5 sur ce sujet et faire progresser l’axe « ${axis(r).title} », aujourd’hui à ${axis(r).index} %.`,
      action: `Passer de « ${quote(now(r))} » à « ${quote(r.q.levels[SOLID - 1])} ».`,
    })),
    recommendations,
  }
}
