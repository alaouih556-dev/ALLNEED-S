import { randomBytes } from 'node:crypto'
import { QUESTIONNAIRES as V1 } from '../diagnostic-questions.mjs'
import { SECTOR_CATALOG, sectorLabel } from '../sectors.mjs'
import { DOMAINS, KEYS, compile, pairsOf, placeOf, problemsOf, resolve } from './build.mjs'
import { SERVICES } from './services.mjs'
import sante from './content/sante.mjs'
import commerce from './content/commerce-distribution.mjs'
import enseignement from './content/enseignement.mjs'
import tourisme from './content/tourisme.mjs'
import industrie from './content/industrie-production.mjs'
import btp from './content/btp-immobilier.mjs'
import immobilier from './content/immobilier.mjs'
import artisanat from './content/services-artisanat.mjs'
import animalerie from './content/animalerie-veterinaire.mjs'
import EN from './content/en/index.mjs'

/*
 * Versions des questionnaires.
 *  - version 1 : anciens questionnaires de 40 questions (3 secteurs), conservés pour l'historique ;
 *  - version 2 : 20 questions pour les 9 secteurs, livrée avec le code et jamais modifiée ;
 *  - versions 3 et suivantes : créées par l'administrateur, enregistrées dans `diagnosticQuestionnaires`.
 * Chaque diagnostic garde le numéro de la version à laquelle il répond.
 */
export const QUESTIONNAIRE_TABLES = { diagnosticQuestionnaires: 'v46_diagnostic_questionnaires' }
const LEGACY = 1, BUILT_IN = 2
const CONTENT = { sante, 'commerce-distribution': commerce, enseignement, tourisme, 'industrie-production': industrie, 'btp-immobilier': btp, immobilier, 'services-artisanat': artisanat, 'animalerie-veterinaire': animalerie }
export const BUILT = Object.fromEntries(Object.entries(CONTENT).map(([sector, content]) => [sector, compile(content)]))
export const TRANSLATIONS = Object.fromEntries(Object.entries(CONTENT).map(([sector, content]) => [sector, pairsOf(content, EN[sector])]))
/** Réponses du formulaire public qui décrivent l'activité du client. */
const ACTIVITY_FIELDS = new Set(['etablissement', 'activite', 'canaux'])
export const activitiesOf = (registration) => (registration?.assessment || []).filter((a) => ACTIVITY_FIELDS.has(a.id)).flatMap((a) => a.values || []).slice(0, 6)

const httpError = (status, message, code) => Object.assign(new Error(message), { status, publicCode: code })
const nowIso = () => new Date().toISOString()

export function createQuestionnaires({ db, saveDb, json, readBody, audit, ready = () => true }) {
  const stored = (sector) => (db.diagnosticQuestionnaires || []).filter((q) => q.sector === sector)
  const activeVersion = (sector) => (CONTENT[sector] ? stored(sector).find((q) => q.status === 'active')?.version ?? BUILT_IN : null)
  function get(sector, version, activities = []) {
    if (version === LEGACY) return V1[sector] ? { ...V1[sector], sector, version, legacy: true } : null
    const row = version > BUILT_IN ? stored(sector).find((q) => q.version === version) : null
    const questions = row ? row.questions : version === BUILT_IN ? BUILT[sector] : null
    return questions ? { id: `${sector}-v${version}`, sector, version, legacy: false, domains: DOMAINS, questions: resolve(questions, activities).map((q) => ({ ...q, id: q.key })) } : null
  }
  /** Le questionnaire auquel répond ce diagnostic. Sans numéro : diagnostic d'avant les versions. */
  const forDiagnostic = (d) => (d ? get(d.sector, d.questionnaireVersion || LEGACY, d.activities || []) : null)
  const forNew = (sector, activities) => { const version = activeVersion(sector); return version ? get(sector, version, activities) : null }
  /** Textes anglais des seules chaînes demandées : le navigateur ne reçoit jamais le reste du questionnaire. */
  function translationsFor(sector, version, strings) {
    if (!version || version === LEGACY) return {}
    const row = version > BUILT_IN ? stored(sector).find((q) => q.version === version) : null
    const map = { ...TRANSLATIONS[sector], ...(row?.translations || {}) }
    return Object.fromEntries([...new Set(strings)].filter((s) => s && map[s]).map((s) => [s, map[s]]))
  }

  /* ---------- Gestion par l'administrateur ---------- */
  const sessions = (sector, version) => db.diagnostics.filter((d) => d.sector === sector && (d.questionnaireVersion || LEGACY) === version).length
  function listOut() {
    return SECTOR_CATALOG.map(({ key }) => {
      const current = activeVersion(key), rows = stored(key)
      const line = (version, extra) => ({ id: `${key}-v${version}`, version, status: version === current ? 'active' : 'archived', sessions: sessions(key, version), ...extra })
      return {
        sector: key, label: sectorLabel(key), activeVersion: current,
        versions: [
          ...rows.map((r) => line(r.version, { questions: r.questions.length, createdAt: r.createdAt, createdByName: r.createdByName, activatedAt: r.activatedAt || null, note: r.note || '', ...(r.status === 'draft' ? { status: 'draft' } : {}) })),
          line(BUILT_IN, { questions: KEYS.length, createdAt: null, createdByName: 'ALLNEEDS', note: '' }),
          ...(V1[key] ? [line(LEGACY, { questions: V1[key].questions.length, createdAt: null, createdByName: 'ALLNEEDS', note: '' })] : []),
        ].sort((a, b) => b.version - a.version),
      }
    })
  }
  const parseId = (id) => { const m = /^(.+)-v(\d+)$/.exec(id); if (!m || !CONTENT[m[1]]) throw httpError(404, 'questionnaire introuvable'); return { sector: m[1], version: Number(m[2]) } }
  function fullOut(id) {
    const { sector, version } = parseId(id), summary = listOut().find((s) => s.sector === sector).versions.find((v) => v.version === version)
    if (!summary) throw httpError(404, 'questionnaire introuvable')
    if (version === LEGACY) return { ...summary, sector, label: sectorLabel(sector), legacy: true, editable: false, domains: V1[sector].volets, items: V1[sector].questions.map((q) => ({ key: q.id, domain: q.volet, kind: { Interne: 'internal', Opportunité: 'opportunity', Menace: 'threat' }[q.type], title: q.title, question: q.question, options: q.levels, advanced: q.relance })) }
    const row = stored(sector).find((q) => q.version === version), questions = row?.questions || BUILT[sector]
    return { ...summary, sector, label: sectorLabel(sector), legacy: false, editable: row?.status === 'draft', domains: DOMAINS, services: Object.values(SERVICES), translations: { ...TRANSLATIONS[sector], ...(row?.translations || {}) }, problems: problemsOf(questions), items: questions.map((q, i) => ({ ...q, ...placeOf(i) })) }
  }
  function requireDraft(id) {
    const { sector, version } = parseId(id), row = stored(sector).find((q) => q.version === version)
    if (!row) throw httpError(409, 'cette version est conservée telle quelle : créez une nouvelle version pour la modifier', 'VERSION_LOCKED')
    if (row.status !== 'draft') throw httpError(409, 'cette version a déjà été publiée : créez une nouvelle version pour la modifier', 'VERSION_LOCKED')
    return row
  }
  const str = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '')
  const cleanVariants = (value) => Object.fromEntries(Object.entries(value && typeof value === 'object' && !Array.isArray(value) ? value : {}).filter(([k]) => /^[a-z0-9-]{2,40}$/.test(k)).slice(0, 12).map(([k, v]) => [k, { ...(str(v?.question, 400) ? { question: str(v.question, 400) } : {}), ...(Array.isArray(v?.options) ? { options: v.options.slice(0, 5).map((o) => str(o, 300)) } : {}), ...(str(v?.advanced, 800) ? { advanced: str(v.advanced, 800) } : {}) }]))
  function createDraft(user, from, note) {
    const { sector, version } = parseId(from)
    if (version === LEGACY) throw httpError(400, 'l’ancien questionnaire de 40 questions ne peut pas servir de modèle')
    if (stored(sector).some((q) => q.status === 'draft')) throw httpError(409, 'un brouillon existe déjà pour ce secteur', 'DRAFT_EXISTS')
    const source = stored(sector).find((q) => q.version === version), base = source?.questions || (version === BUILT_IN ? BUILT[sector] : null)
    if (!base) throw httpError(404, 'questionnaire introuvable')
    const next = Math.max(BUILT_IN, ...stored(sector).map((q) => q.version)) + 1
    const row = { id: `${sector}-v${next}`, sector, version: next, status: 'draft', basedOn: version, note: str(note, 400), questions: structuredClone(base), translations: { ...(source?.translations || {}) }, createdAt: nowIso(), createdBy: user.id, createdByName: user.name || user.email, updatedAt: nowIso() }
    db.diagnosticQuestionnaires.push(row)
    saveDb(db); audit('questionnaire.draft', { by: user.id, id: row.id, from })
    return row.id
  }
  function updateDraft(user, id, body) {
    const row = requireDraft(id)
    if ('note' in body) row.note = str(body.note, 400)
    for (const item of Array.isArray(body.items) ? body.items : []) {
      const q = row.questions.find((x) => x.key === item?.key)
      if (!q) throw httpError(400, 'question inconnue')
      for (const [field, max] of [['title', 120], ['question', 400], ['advanced', 800], ['impact', 300], ['action', 300], ['help', 400]]) if (field in item) q[field] = str(item[field], max)
      if ('options' in item) { if (!Array.isArray(item.options) || item.options.length !== 5) throw httpError(400, 'cinq réponses sont nécessaires'); q.options = item.options.map((o) => str(o, 300)) }
      if ('services' in item) { if (!Array.isArray(item.services) || item.services.some((c) => !SERVICES[c])) throw httpError(400, 'service inconnu'); q.services = [...new Set(item.services)].slice(0, 4) }
      if ('variants' in item) q.variants = cleanVariants(item.variants)
    }
    if (body.translations && typeof body.translations === 'object' && !Array.isArray(body.translations)) {
      const known = new Set(allStrings(row.questions))
      row.translations = Object.fromEntries(Object.entries({ ...row.translations, ...body.translations }).filter(([fr, en]) => known.has(fr) && typeof en === 'string' && en.trim()).map(([fr, en]) => [fr, str(en, 800)]))
    }
    row.updatedAt = nowIso(); row.updatedBy = user.id
    saveDb(db); audit('questionnaire.edit', { by: user.id, id: row.id })
  }
  function activate(user, id) {
    const { sector, version } = parseId(id), row = stored(sector).find((q) => q.version === version)
    if (version === LEGACY) throw httpError(400, 'l’ancien questionnaire de 40 questions reste réservé à l’historique')
    if (!row && version !== BUILT_IN) throw httpError(404, 'questionnaire introuvable')
    const problems = problemsOf(row?.questions || BUILT[sector])
    if (problems.length) throw Object.assign(httpError(400, `questionnaire incomplet : ${problems.slice(0, 3).join(' ; ')}`, 'QUESTIONNAIRE_INVALID'), { missing: problems })
    if (activeVersion(sector) === version) return
    // Une seule version active par secteur. Les diagnostics commencés gardent la leur.
    const now = nowIso()
    for (const q of stored(sector)) if (q.status === 'active') Object.assign(q, { status: 'archived', archivedAt: now })
    if (row) Object.assign(row, { status: 'active', activatedAt: now, activatedBy: user.id })
    // Enregistrée après celle qu'elle remplace : la base refuse deux versions actives, même un instant.
    if (row) db.diagnosticQuestionnaires.push(...db.diagnosticQuestionnaires.splice(db.diagnosticQuestionnaires.indexOf(row), 1))
    saveDb(db); audit('questionnaire.activate', { by: user.id, id })
  }
  function discard(user, id) {
    const row = requireDraft(id)
    db.diagnosticQuestionnaires.splice(db.diagnosticQuestionnaires.indexOf(row), 1)
    saveDb(db); audit('questionnaire.discard', { by: user.id, id })
  }
  async function handle(req, res, url, user, cors) {
    if (!/^\/api\/questionnaires(\/|$)/.test(url.pathname)) return false
    const send = (code, body) => { json(res, code, body, cors); return true }
    try {
      if (user.role !== 'admin') throw httpError(403, 'espace réservé à l’administration')
      const [, id, action] = url.pathname.replace('/api/questionnaires', '').split('/').map(decodeURIComponent), M = req.method
      if (M === 'GET') return send(200, id ? fullOut(id) : { sectors: listOut(), editable: ready() })
      if (!ready()) throw httpError(503, 'la modification attend la mise à jour de la base de données (migration « diagnostic-questionnaires »)', 'MIGRATION_REQUIRED')
      const body = await readBody(req)
      if (M === 'POST' && !id) return send(201, fullOut(createDraft(user, String(body.from || ''), body.note)))
      if (M === 'PUT' && id && !action) { updateDraft(user, id, body); return send(200, fullOut(id)) }
      if (M === 'POST' && action === 'activate') { activate(user, id); return send(200, fullOut(id)) }
      if (M === 'POST' && action === 'discard') { discard(user, id); return send(200, { ok: true }) }
      throw httpError(404, 'route inconnue')
    } catch (error) {
      if (!error.status) throw error
      return send(error.status, { error: error.message, ...(error.publicCode ? { code: error.publicCode } : {}), ...(error.missing ? { missing: error.missing } : {}) })
    }
  }
  return { get, forDiagnostic, forNew, activeVersion, translationsFor, handle }
}
/** Toutes les chaînes d'un objet, pour choisir les traductions utiles. */
export function allStrings(value, out = []) {
  if (typeof value === 'string') out.push(value)
  else if (Array.isArray(value)) value.forEach((v) => allStrings(v, out))
  else if (value && typeof value === 'object') Object.values(value).forEach((v) => allStrings(v, out))
  return out
}
