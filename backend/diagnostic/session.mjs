import { randomBytes } from 'node:crypto'
import { hashOf, identifyFile } from '../delivery/files.mjs'
import { MAX_UPLOAD_BYTES, cleanFileName, newStoragePath, readRawBody } from '../storage.mjs'
import { DOMAINS } from './build.mjs'
import { assess, buildReportV2, classify, conclusionOf, clientScore, finalScore, legacyShape, levelLabel } from './engine.mjs'
import { reportPdf } from './pdf.mjs'
import { allStrings } from './registry.mjs'

/*
 * Un diagnostic à 20 questions, du premier choix du client au rapport.
 * Les réponses du client ne sont jamais réécrites : l'évaluation du commercial vit à part, dans `advanced`.
 */
const httpError = (status, message, code) => Object.assign(new Error(message), { status, publicCode: code })
const nowIso = () => new Date().toISOString()
const PRIORITIES = ['critique', 'haute', 'moyenne', 'faible']
const FILES_PER_QUESTION = 10, FILES_PER_DIAGNOSTIC = 60, LOCAL_EVIDENCE_BYTES = 20 * 1024 * 1024
export const isV2 = (diag) => (diag?.questionnaireVersion || 1) > 1

export function createDiagnosticSession({ db, text, questionnaires, storage, serverless, offers, sectorName }) {
  /* ---------- Client ---------- */
  /** Ce que le client reçoit : ses 20 questions, sans note, ni nature, ni question du commercial. */
  function clientQuestionnaire(questionnaire) {
    if (!questionnaire || questionnaire.legacy) return null
    const steps = DOMAINS.map((d) => ({ id: d.id, title: d.title, questions: questionnaire.questions.filter((q) => q.domain === d.id).map((q) => ({ id: q.key, number: q.order, question: q.question, help: q.help, options: q.options })) }))
    return { steps, total: questionnaire.questions.length }
  }
  const choicesOf = (answers) => Object.fromEntries(Object.entries(answers || {}).map(([id, a]) => [id, { choice: Number(a.score) || 0, comment: a.comment || '', completed: a.completed === true }]))
  function mergeChoices(questionnaire, current, incoming) {
    if (!incoming || typeof incoming !== 'object' || Array.isArray(incoming)) throw httpError(400, 'réponses invalides')
    const known = new Set(questionnaire.questions.map((q) => q.key)), out = { ...current }
    for (const [id, a] of Object.entries(incoming)) {
      if (!known.has(id)) throw httpError(400, 'question inconnue')
      const choice = Number(a?.choice ?? a?.score ?? NaN)
      if (!Number.isInteger(choice) || choice < 0 || choice > 5) throw httpError(400, 'réponse invalide')
      out[id] = { score: choice, comment: text(a.comment, 2000, 'commentaire'), completed: a.completed === true }
    }
    return out
  }

  /* ---------- Évaluation du commercial ---------- */
  function saveAssessment(user, diag, questionnaire, body) {
    const known = new Map(questionnaire.questions.map((q) => [q.key, q])), answers = { ...(diag.advanced?.answers || {}) }, changes = [...(diag.advanced?.changes || [])], now = nowIso()
    if (body.answers !== undefined) {
      if (!body.answers || typeof body.answers !== 'object' || Array.isArray(body.answers)) throw httpError(400, 'réponses invalides')
      for (const [id, a] of Object.entries(body.answers)) {
        if (!known.has(id)) throw httpError(400, 'question inconnue')
        const before = answers[id] || {}, given = clientScore(diag, id)
        let score = a?.score === undefined ? before.score ?? null : a.score
        if (score !== null && (!Number.isInteger(score) || score < 1 || score > 5)) throw httpError(400, 'note invalide')
        if (score === given) score = null // note du client confirmée
        const next = { ...before, answer: text(a?.answer ?? before.answer, 4000, 'réponse'), metrics: text(a?.metrics ?? before.metrics, 1000, 'chiffres'), observation: text(a?.observation ?? before.observation, 2000, 'observation'), focus: (a?.focus ?? before.focus) === true, score, justification: score === null ? '' : text(a?.justification ?? before.justification, 2000, 'justification') }
        const from = before.score ?? given, to = score ?? given
        if (from !== to) {
          Object.assign(next, { scoredBy: user.id, scoredByName: user.name || user.email, scoredAt: now })
          changes.push({ question: id, client: given, from, to, justification: next.justification, by: user.id, byName: user.name || user.email, at: now })
        } else if (score !== null && next.justification !== (before.justification || '')) {
          const last = changes.findLast((c) => c.question === id)
          if (last) Object.assign(last, { justification: next.justification, justifiedAt: now })
        }
        answers[id] = next
      }
    }
    const clean = {}
    for (const key of ['problems', 'objectives', 'observations']) if (key in body) clean[key] = text(body[key], 4000, 'texte')
    diag.advanced = { problems: '', objectives: '', observations: '', files: [], startedAt: now, by: user.id, ...diag.advanced, ...clean, answers, changes, status: 'draft', savedAt: now }
  }
  /** Ce qui manque avant la validation : une réponse par question, une justification par note modifiée. */
  function missingAssessment(diag, questionnaire) {
    const a = diag.advanced?.answers || {}
    return { answers: questionnaire.questions.filter((q) => !a[q.key]?.answer).map((q) => q.key), justifications: questionnaire.questions.filter((q) => a[q.key]?.score && !a[q.key].justification).map((q) => q.key) }
  }

  /* ---------- Vues de l'équipe ---------- */
  function questionsOut(diag, questionnaire) {
    return questionnaire.questions.map((q) => {
      const score = clientScore(diag, q.key)
      return {
        id: q.key, volet: q.domain, voletTitle: DOMAINS[q.domain - 1].title, title: q.title, question: q.question, kind: q.kind, options: q.options, score, level: levelLabel(q.kind, score), answer: score ? q.options[score - 1] : null, comment: diag.answers?.[q.key]?.comment || '',
        followUp: { question: q.advanced, kind: score === 0 ? 'unknown' : 'gap', target: q.kind === 'internal' && score > 0 && score < 4 ? q.options[score] : null },
      }
    })
  }
  const fileOut = ({ storagePath: _path, hash: _hash, uploadedBy: _by, ...f }) => f
  function assessmentOut(diag, viewer) {
    const a = diag.advanced
    if (!a) return null
    // L'agent CRM suit le client : il lit l'évaluation terminée, sans les justificatifs ni le détail des corrections.
    if (viewer === 'crm') {
      if (a.status !== 'validated') return { status: a.status, answers: {}, problems: '', objectives: '', observations: '', files: [], changes: [] }
      return { ...a, files: [], changes: [], answers: Object.fromEntries(Object.entries(a.answers).map(([k, v]) => [k, { ...v, justification: '' }])) }
    }
    return { ...a, files: (a.files || []).filter((f) => !f.removedAt).map(fileOut), changes: a.changes || [] }
  }
  /** Auto-évaluation du client, évaluation du commercial et note retenue, question par question. */
  function resultsOut(diag, questionnaire, viewer) {
    const self = assess(questionnaire, (key) => clientScore(diag, key)), shown = diag.advanced && (viewer !== 'crm' || diag.advanced.status === 'validated')
    return { self, final: shown ? assess(questionnaire, (key) => finalScore(diag, key)) : null, stage: diag.advanced?.status || 'none' }
  }
  const staffStrings = (questionnaire) => allStrings(questionnaire.questions.map((q) => [q.title, q.question, q.options, q.advanced, q.impact, q.action, q.help]))

  /* ---------- Justificatifs ---------- */
  const maxBytes = serverless ? MAX_UPLOAD_BYTES : LOCAL_EVIDENCE_BYTES
  async function addEvidence(req, url, user, diag, questionnaire) {
    const question = url.searchParams.get('question') || ''
    if (!questionnaire.questions.some((q) => q.key === question)) throw httpError(400, 'question inconnue')
    const live = () => (diag.advanced?.files || []).filter((f) => !f.removedAt)
    if (live().length >= FILES_PER_DIAGNOSTIC || live().filter((f) => f.question === question).length >= FILES_PER_QUESTION) throw httpError(409, 'trop de documents pour ce diagnostic')
    const name = cleanFileName(url.searchParams.get('name')), buffer = await readRawBody(req, maxBytes).catch((e) => { throw httpError(e.status || 400, e.status === 413 ? `fichier trop volumineux (${Math.round(maxBytes / 1048576)} Mo maximum)` : 'envoi interrompu') })
    if (!buffer.length) throw httpError(400, 'fichier vide')
    const type = identifyFile(buffer, name)
    if (type.kind === 'video') throw httpError(400, 'les vidéos ne sont pas acceptées ici')
    const storagePath = newStoragePath(`diagnostics/${diag.id}`, type.ext)
    await storage().put(storagePath, buffer, type.mime)
    // L'évaluation a pu être validée pendant l'envoi.
    if (diag.advanced?.status === 'validated') throw httpError(409, 'le diagnostic approfondi est déjà validé')
    const file = { id: `jus-${randomBytes(12).toString('hex')}`, question, name, kind: type.kind, mime: type.mime, ext: type.ext, size: buffer.length, hash: hashOf(buffer), storagePath, uploadedBy: user.id, uploadedByName: user.name || user.email, createdAt: nowIso() }
    if (!diag.advanced) saveAssessment(user, diag, questionnaire, {})
    diag.advanced.files = [...(diag.advanced.files || []), file]
    return file
  }
  const findEvidence = (diag, id) => { const f = (diag?.advanced?.files || []).find((x) => x.id === id && !x.removedAt); if (!f) throw httpError(404, 'document introuvable'); return f }
  const serveEvidence = (req, res, url, cors, f) => storage().serve(res, { ...cors, ...(f.ext === 'svg' ? { 'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'; sandbox" } : {}) }, f, { download: url.searchParams.get('download') === '1' || !['image', 'pdf'].includes(f.kind), range: req.headers.range })

  /* ---------- Rapport ---------- */
  function buildFor(diag, questionnaire, { company, client, commercial }) {
    return buildReportV2({ questionnaire, diag, poles: db.poles || [], templates: db.missionTemplates || [], offers: offers.catalog(), info: { company, client, sector: sectorName(diag.sector), date: diag.submittedAt || diag.createdAt, assessedAt: diag.advanced.validatedAt || nowIso(), commercial } })
  }
  /** L'ancien brouillon de rapport est gardé : on sait toujours ce qui a été généré avant une correction. */
  function archiveReport(diag) { if (diag.report) diag.reportHistory = [...(diag.reportHistory || []), { ...diag.report, archivedAt: nowIso() }].slice(-20) }
  /** Relecture : les textes se corrigent, les notes et les constats viennent du diagnostic et ne se modifient pas ici. */
  function editReport(diag, body) {
    const report = structuredClone(diag.report)
    if ('summary' in body) report.overall.summary = text(body.summary, 6000, 'synthèse')
    if ('conclusion' in body) report.conclusion = text(body.conclusion, 6000, 'conclusion')
    const rows = (value, field) => { if (!Array.isArray(value) || value.length > 40) throw httpError(400, `${field} : liste invalide`); return value }
    if ('recommendations' in body) {
      const seen = new Set()
      report.recommendations = rows(body.recommendations, 'recommandations').map((r) => {
        const source = diag.report.recommendations.find((x) => x.key === r?.key) || diag.report.removed?.find((x) => x.key === r?.key)
        if (!source || seen.has(source.key)) throw httpError(400, 'chaque recommandation doit venir d’un constat du diagnostic')
        seen.add(source.key)
        if (r.priority !== undefined && !PRIORITIES.includes(r.priority)) throw httpError(400, 'priorité invalide')
        return { ...source, title: text(r.title ?? source.title, 300, 'titre de la recommandation', true), description: text(r.description ?? source.description, 3000, 'description'), benefit: text(r.benefit ?? source.benefit, 600, 'bénéfice'), priority: r.priority ?? source.priority, top: r.top === undefined ? source.top : r.top === true }
      })
      const all = [...diag.report.recommendations, ...(diag.report.removed || [])]
      report.removed = all.filter((x) => !seen.has(x.key))
    }
    // La conclusion proposée suit la relecture tant que le commercial ne l'a pas réécrite.
    if (diag.report.conclusion === conclusionOf(diag.report.recommendations) && (body.conclusion === undefined || report.conclusion === diag.report.conclusion)) report.conclusion = conclusionOf(report.recommendations)
    diag.report = { ...report, updatedAt: nowIso() }
  }
  function reportProblems(diag) {
    const r = diag.report, needed = r.findings.some((f) => classify(f.kind, f.score) !== 'strength' && f.type !== 'watch'), out = []
    if (!r.overall.summary.trim()) out.push('la synthèse')
    if (!r.conclusion.trim()) out.push('la conclusion')
    if (needed && !r.recommendations.length) out.push('au moins une recommandation')
    if (r.recommendations.length && !r.recommendations.some((x) => x.top)) out.push('au moins une priorité')
    return out
  }
  return { clientQuestionnaire, choicesOf, mergeChoices, saveAssessment, missingAssessment, questionsOut, assessmentOut, resultsOut, staffStrings, addEvidence, findEvidence, serveEvidence, buildFor, archiveReport, editReport, reportProblems, legacyShape, pdf: reportPdf }
}
/** Rapport tel que le client le lit : sans identifiants internes, ni recommandations écartées. */
export function publicReport(report) {
  const { generatedBy: _g, generatedAt: _ga, validatedBy: _v, updatedAt: _u, removed: _r, ...shared } = report
  return shared
}
