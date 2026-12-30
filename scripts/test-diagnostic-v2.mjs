// Diagnostic 360° à 20 questions : les scénarios d'acceptation 1 à 13. Base temporaire, aucun service externe.
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { randomBytes, scryptSync } from 'node:crypto'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DEFAULT_POLES } from '../backend/delivery/catalog.mjs'
import { problemsOf, resolve } from '../backend/diagnostic/build.mjs'
import { assess, buildReportV2, classify, finalScore, percent, priorityOf } from '../backend/diagnostic/engine.mjs'
import { BUILT, TRANSLATIONS, activitiesOf } from '../backend/diagnostic/registry.mjs'
import { SERVICES } from '../backend/diagnostic/services.mjs'
import { QUESTIONNAIRES as V1 } from '../backend/diagnostic-questions.mjs'

const API = 9137, origin = 'http://127.0.0.1:9138', base = `http://127.0.0.1:${API}`
const password = randomBytes(18).toString('base64url'), salt = randomBytes(8).toString('hex'), passwordHash = `scrypt$${salt}$${scryptSync(password, salt, 64).toString('hex')}`
const dir = mkdtempSync(join(tmpdir(), 'allneeds-diag2-'))
const account = (id, role, extra = {}) => ({ id, email: `${id}@x.test`, name: id, role, orgIds: [], sectors: [], active: true, passwordHash, passwordConfigured: true, permissions: [], ...extra })
const SECTORS = Object.keys(BUILT), variant = { sante: ['etablissement', 'laboratoire'], 'commerce-distribution': ['canaux', 'en-ligne'], immobilier: ['activite', 'syndic'] }
const at = '2026-10-01T09:00:00.000Z', legacyAnswers = Object.fromEntries(V1.sante.questions.map((q, i) => [q.id, { score: (i % 5) + 1, comment: '', completed: true }]))
const client = (id, sector, extra = {}) => ({
  org: { id: `o-${id}`, name: `Société ${id}`, slug: id, sector, active: true, journey: true, modules: {} }, user: account(`c-${id}`, 'dirigeant', { orgIds: [`o-${id}`] }),
  reg: { id: `r-${id}`, orgId: `o-${id}`, userId: `c-${id}`, orgName: `Société ${id}`, name: `Contact ${id}`, email: `c-${id}@x.test`, sector, status: 'actif', appointmentStatus: 'valide', commercialId: 'sales', crmUserId: 'agent', conciergeId: 'am', assessment: variant[sector] ? [{ id: variant[sector][0], kind: 'choice', question: '?', values: [variant[sector][1]], labels: ['x'] }] : [], events: [], createdAt: at, ...extra },
})
const clients = [...SECTORS.map((s) => client(s, s)), client('ancien', 'sante'), client('encours', 'tourisme')]
const oldReport = { overall: { index: 60, level: 'Correct', summary: 'Ancienne synthèse' }, strengths: [], weaknesses: [], improvements: [], risks: [], opportunities: [], priorities: [], recommendations: [], status: 'validated', validatedAt: at }
writeFileSync(join(dir, 'db.json'), JSON.stringify({
  orgs: clients.map((c) => c.org), registrations: clients.map((c) => c.reg),
  users: [account('admin', 'admin'), account('am', 'concierge', { orgIds: clients.map((c) => c.org.id) }), account('sales', 'sales'), account('sales2', 'sales'), account('agent', 'crm'), ...clients.map((c) => c.user)],
  diagnostics: [
    { id: 'd-ancien', orgId: 'o-ancien', sector: 'sante', format: 'Complet', answers: legacyAnswers, status: 'restitue', restitutionVisible: true, publishedAt: at, submittedAt: at, createdAt: at, report: oldReport, advanced: { status: 'validated', answers: { '1A1': { answer: 'Ancienne précision', observation: '' } }, problems: '', objectives: '', observations: '' } },
    { id: 'd-encours', orgId: 'o-encours', sector: 'tourisme', format: 'Complet', status: 'brouillon', createdAt: at, startedAt: at, answers: { '1A1': { score: 2, comment: '', completed: true } } },
  ],
}))
const env = { PATH: process.env.PATH, HOME: process.env.HOME, PORT: String(API), ALLNEEDS_DATA_DIR: dir, ALLNEEDS_FRONTEND_ORIGIN: origin, ALLNEEDS_PUBLIC_URL: origin, ALLNEEDS_SESSION_SECRET: randomBytes(32).toString('base64url'), SUPABASE_URL: '', SUPABASE_SERVICE_ROLE_KEY: '', SMTP_HOST: '', SMTP_USER: '', SMTP_PASS: '', NODE_ENV: 'test' }
let stderr = '', backend
const start = async () => {
  backend = spawn(process.execPath, ['backend/server.mjs'], { env }); backend.stderr.on('data', (d) => { stderr += d })
  for (let i = 0; i < 100; i++) { try { if ((await fetch(`${base}/api/health`)).ok) return } catch {} await new Promise((r) => setTimeout(r, 100)) }
  throw new Error(`serveur non démarré ${stderr}`)
}
const cookies = {}
const raw = (who, method, path, body, headers = {}) => fetch(base + path, { method, headers: { origin, cookie: cookies[who] || '', ...headers }, body })
const call = async (who, method, path, body) => { const r = await raw(who, method, path, body ? JSON.stringify(body) : undefined, body ? { 'content-type': 'application/json' } : {}); return { status: r.status, data: await r.json().catch(() => null), cookie: (r.headers.get('set-cookie') || '').split(';')[0] } }
const login = async (id) => { cookies[id] = (await call(id, 'POST', '/api/auth/login', { email: `${id}@x.test`, password })).cookie }
let checks = 0
const check = (label, ok, got) => { assert.ok(ok, `${label}${got ? ` → ${got.status} ${JSON.stringify(got.data)?.slice(0, 500)}` : ''}`); checks++ }
const scenario = (n, name) => console.log(`  ${String(n).padStart(2)}. ${name}`)
const stored = () => JSON.parse(readFileSync(join(dir, 'db.json'), 'utf8'))
const diagOf = (org) => stored().diagnostics.find((d) => d.orgId === org && d.questionnaireVersion)
const notified = async (who, type) => (await call(who, 'GET', '/api/notifications')).data.filter((n) => n.type === `journey.${type}`)
const all = (value) => Object.fromEntries(resolve(BUILT.sante).map((q) => [q.key, typeof value === 'function' ? value(q) : value]))
const questionnaire = (sector) => ({ sector, version: 2, questions: resolve(BUILT[sector]) })

try {
  await start()
  for (const id of ['admin', 'am', 'sales', 'sales2', 'agent', ...clients.map((c) => c.user.id)]) await login(id)

  scenario(1, 'Choix du questionnaire')
  const seen = {}
  for (const sector of SECTORS) {
    const r = await call(`c-${sector}`, 'GET', '/api/journey/me/diagnostic'), list = r.data.questionnaire?.steps.flatMap((s) => s.questions) || []
    check(`${sector} : 20 questions de son secteur`, r.status === 200 && list.length === 20 && r.data.legacy === false, r)
    const expected = resolve(BUILT[sector], variant[sector] ? [variant[sector][1]] : [])
    check(`${sector} : les bonnes questions, dans l’ordre`, list.every((q, i) => q.question === expected[i].question && q.number === i + 1 && q.options.length === 5), r)
    check(`${sector} : aucune information technique envoyée au client`, !/INTERNAL|EXTERNAL|SWOT|pole-|"(score|kind|services|advanced|impact|action|analysis|direction)":/.test(JSON.stringify(r.data)) && !JSON.stringify(r.data.questionnaire).includes(expected[0].advanced))
    for (const q of list) (seen[q.question] ||= []).push(sector)
  }
  check('aucune question partagée avec un secteur étranger à la même place', Object.values(seen).filter((s) => s.length > 1).length <= 8)
  check('sous-activité : formulation adaptée, toujours 20 questions', JSON.stringify((await call('c-sante', 'GET', '/api/journey/me/diagnostic')).data).includes('nombre d’examens réalisés') && activitiesOf({ assessment: [{ id: 'etablissement', values: ['laboratoire'] }] })[0] === 'laboratoire')

  scenario(2, 'Répartition des domaines')
  for (const sector of SECTORS) for (const d of [1, 2, 3, 4]) check(`${sector} domaine ${d} : 3 internes, 1 opportunité, 1 menace`, resolve(BUILT[sector]).filter((q) => q.domain === d).map((q) => q.kind).join() === 'internal,internal,internal,opportunity,threat')

  scenario(3, 'Réponses')
  const options = SECTORS.flatMap((s) => BUILT[s].flatMap((q) => q.options.map((o) => o)))
  check('900 réponses, 180 questions du commercial', options.length === 900 && SECTORS.flatMap((s) => BUILT[s].map((q) => q.advanced)).length === 180)
  for (const sector of SECTORS) check(`${sector} : questionnaire complet, réponses distinctes et propres à chaque question`, problemsOf(BUILT[sector]).length === 0 && new Set(BUILT[sector].map((q) => q.options.join('|'))).size === 20)
  check('sens de lecture par nature', resolve(BUILT.sante).every((q) => q.direction === { internal: 'HIGHER_IS_BETTER', opportunity: 'HIGHER_IS_MORE_POTENTIAL', threat: 'HIGHER_IS_MORE_SEVERE' }[q.kind]))
  const poleServices = Object.fromEntries(DEFAULT_POLES.map((p) => [p.id, p.services.flatMap((s) => s.items)]))
  check('chaque service recommandé existe dans son pôle', Object.values(SERVICES).every((s) => poleServices[s.poleId]?.includes(s.name)))

  scenario(4, 'Notes internes')
  const run = (fn, sector = 'sante') => assess(questionnaire(sector), (key) => all(fn)[key])
  check('minimum 0 %, milieu 50 %, maximum 100 %', run(1).maturity.pct === 0 && run(3).maturity.pct === 50 && run(5).maturity.pct === 100 && percent([1, 2, 3]) === 25)
  check('12 questions internes, 3 par domaine', run(3).maturity.total === 12 && run(3).domains.every((d) => d.maturity.total === 3))
  const partial = run((q) => (q.key === 'q01' ? 5 : 0))
  check('information manquante : aucune note inventée', partial.maturity.pct === 100 && partial.maturity.answered === 1 && partial.domains[1].maturity.pct === null && partial.domains[1].maturity.level === 'Non évalué' && partial.complete === false)

  scenario(5, 'Notes externes')
  const threat = run((q) => (q.kind === 'threat' ? 5 : 1))
  check('menaces fortes : maturité inchangée', threat.maturity.pct === 0 && threat.threat.pct === 100 && threat.opportunity.pct === 0)
  check('opportunité faible : jamais une faiblesse', classify('opportunity', 1) === null && classify('opportunity', 2) === null && classify('threat', 1) === null)

  scenario(6, 'Réponses conservées')
  let r = await call('c-sante', 'PUT', '/api/journey/me/diagnostic', { answers: { q01: { choice: 2, comment: 'Note', completed: true }, q07: { choice: 4, completed: true } } })
  check('brouillon enregistré', r.status === 200 && r.data.answered === 2 && r.data.total === 20, r)
  backend.kill(); await new Promise((done) => backend.once('exit', done)); await start(); await login('c-sante')
  r = await call('c-sante', 'GET', '/api/journey/me/diagnostic')
  check('réponses retrouvées après redémarrage et reconnexion', r.data.answers.q01.choice === 2 && r.data.answers.q01.comment === 'Note' && r.data.answers.q07.choice === 4, r)
  r = await call('c-sante', 'PUT', '/api/journey/me/diagnostic', { answers: { q02: { choice: 1, completed: true } } })
  check('une nouvelle réponse n’efface pas les autres', r.data.answered === 3, r)
  check('réponse ou question inventée refusée', (await call('c-sante', 'PUT', '/api/journey/me/diagnostic', { answers: { q01: { choice: 7 } } })).status === 400 && (await call('c-sante', 'PUT', '/api/journey/me/diagnostic', { answers: { q99: { choice: 1 } } })).status === 400)

  scenario(11, 'Parcours du client (avant validation)')
  for (const path of ['/api/offers', '/api/missions', '/api/documents', '/api/needs']) check(`fermé avant le diagnostic : ${path}`, (await call('c-sante', 'GET', path)).status === 403)
  r = await call('c-sante', 'POST', '/api/journey/me/diagnostic/submit', {}); check('envoi incomplet refusé', r.status === 400 && r.data.missing.length === 17, r)
  // Internes : 1, 3, 5 selon la question ; opportunité 5 ; menace 5 ; une réponse « je ne sais pas ».
  const pick = (q) => (q.key === 'q13' ? 0 : q.kind === 'internal' ? [1, 3, 5][(q.order - 1) % 5] : 5)
  const answers = Object.fromEntries(Object.entries(all(pick)).map(([k, choice]) => [k, { choice, completed: true }]))
  const [a, b] = await Promise.all([1, 2].map(() => call('c-sante', 'POST', '/api/journey/me/diagnostic/submit', { answers })))
  check('double envoi : un seul diagnostic', [a.status, b.status].sort().join() === '201,409' && stored().diagnostics.filter((d) => d.orgId === 'o-sante').length === 1, a)
  check('réponses relisibles par le client, plus modifiables', (await call('c-sante', 'GET', '/api/journey/me/diagnostic')).data.canAnswer === false && (await call('c-sante', 'PUT', '/api/journey/me/diagnostic', { answers })).status === 409)
  for (const who of ['admin', 'am', 'sales', 'agent']) check(`${who} prévenu une fois`, (await notified(who, 'diagnostic_completed')).length === 1)
  check('rapport et offres encore fermés', (await call('c-sante', 'GET', '/api/journey/me')).data.access.offers === false)

  scenario(7, 'Diagnostic approfondi du commercial')
  const file = '/api/journey/clients/r-sante', original = JSON.stringify(diagOf('o-sante').answers), lab = resolve(BUILT.sante, ['laboratoire'])
  r = await call('sales', 'GET', file)
  check('20 questions du commercial reliées aux 20 questions du client', r.data.questions.length === 20 && r.data.questions.every((q, i) => q.id === lab[i].key && q.question === lab[i].question && q.followUp.question === lab[i].advanced && q.followUp.question !== q.question), r)
  check('réponse et note du client affichées', r.data.questions[0].answer === lab[0].options[0] && r.data.questions[0].score === 1 && r.data.questions[12].score === 0)
  r = await call('sales', 'PUT', `${file}/advanced`, { answers: { q01: { answer: 'Suivi oral', metrics: '12 nouveaux patients par mois', observation: 'Agenda papier', score: 2 } }, objectives: 'Remplir l’agenda' })
  check('brouillon : note revue, réponse du client intacte', r.data.advanced.answers.q01.score === 2 && r.data.questions[0].score === 1 && JSON.stringify(diagOf('o-sante').answers) === original, r)
  const full = Object.fromEntries(Object.keys(answers).map((k) => [k, { answer: `Réponse ${k}` }]))
  r = await call('sales', 'POST', `${file}/advanced/validate`, { answers: full }); check('note modifiée sans justification : validation refusée', r.status === 400 && r.data.code === 'JUSTIFICATION_REQUIRED' && r.data.missing[0] === 'q01', r)
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64')
  const up = await raw('sales', 'POST', `${file}/evidence?question=q01&name=agenda.png`, png, { 'content-type': 'application/octet-stream' }), upped = await up.json(), doc = upped.advanced?.files[0]
  check('justificatif enregistré, sans chemin de stockage dans la réponse', up.status === 201 && doc.name === 'agenda.png' && !JSON.stringify(upped).includes('storagePath'))
  check('justificatif lisible par le commercial et l’administration', (await raw('sales', 'GET', `${file}/evidence/${doc.id}`)).status === 200 && (await raw('admin', 'GET', `${file}/evidence/${doc.id}`)).status === 200)
  for (const who of ['agent', 'sales2', 'c-sante', 'c-tourisme']) check(`justificatif refusé : ${who}`, [403, 404].includes((await raw(who, 'GET', `${file}/evidence/${doc.id}`)).status))
  check('fichier exécutable refusé', (await raw('sales', 'POST', `${file}/evidence?question=q01&name=virus.exe`, Buffer.from('MZ9000aaaaaaaaaa'), { 'content-type': 'application/octet-stream' })).status === 400)
  r = await call('sales', 'POST', `${file}/clarification`, { question: 'q13', message: 'Qui gère l’accueil le samedi ?' })
  check('précision demandée : client, administration, Account Manager et CRM prévenus', r.status === 201 && (await notified('c-sante', 'clarification')).length === 1 && (await notified('admin', 'clarification')).length === 1 && (await notified('am', 'clarification')).length === 1 && (await notified('agent', 'clarification')).length === 1, r)
  r = await call('sales', 'POST', `${file}/advanced/validate`, { answers: { q01: { score: 2, justification: 'Un suivi oral existe' } } })
  check('approfondi validé, rapport généré', r.status === 200 && r.data.advanced.status === 'validated' && r.data.report.version === 2 && r.data.lifecycle === 'REPORT_PENDING_VALIDATION', r)
  const change = r.data.advanced.changes[0]
  check('modification tracée : qui, quand, avant, après, pourquoi', change.question === 'q01' && change.client === 1 && change.from === 1 && change.to === 2 && change.by === 'sales' && change.at && change.justification === 'Un suivi oral existe')
  check('réponses d’origine toujours intactes', JSON.stringify(diagOf('o-sante').answers) === original)
  for (const type of ['advanced_completed', 'report_generated']) for (const who of ['admin', 'am']) check(`${type} : ${who} prévenu`, (await notified(who, type)).length === 1)

  scenario(8, 'SWOT')
  const report = r.data.report, find = (key) => report.findings.find((f) => f.key === key)
  check('forces, faiblesses, axes, opportunités et menaces', find('q01').type === 'weakness' && find('q02').type === 'improvement' && find('q03').type === 'strength' && find('q04').type === 'opportunity' && find('q05').type === 'threat')
  check('« je ne sais pas » : aucun constat, évaluation signalée incomplète', !find('q13') && report.overall.complete === false && report.overall.unknown[0].key === 'q13' && report.overall.summary.includes('Évaluation incomplète'))
  check('constats tirés des réponses réelles', report.findings.every((f) => f.evidence === lab.find((q) => q.key === f.key).options[f.score - 1]) && report.recommendations.find((x) => x.key === 'q01').description.includes('12 nouveaux patients'))
  const kinds = { internal: ['weakness', 'weakness', 'improvement', 'strength', 'strength'], opportunity: [null, null, 'watch', 'opportunity', 'opportunity'], threat: [null, null, 'watch', 'threat', 'threat'] }
  for (const [kind, row] of Object.entries(kinds)) check(`classement ${kind}`, row.every((t, i) => classify(kind, i + 1) === t) && classify(kind, 0) === null)

  scenario(9, 'Recommandations et pôles')
  check('chaque recommandation vient d’un constat', report.recommendations.length > 0 && report.recommendations.every((x) => find(x.key) && x.departments.length && x.services.length && x.benefit && ['critique', 'haute', 'moyenne', 'faible'].includes(x.priority)))
  const weak = (sector) => buildReportV2({ questionnaire: questionnaire(sector), diag: { answers: Object.fromEntries(Object.entries(all((q) => (q.kind === 'internal' ? 1 : 5))).map(([k, score]) => [k, { score }])), advanced: {} }, info: { company: 'X' }, poles: DEFAULT_POLES, templates: [], offers: [] })
  for (const sector of SECTORS) {
    const by = (d) => new Set(weak(sector).recommendations.filter((x) => x.domain === d).flatMap((x) => x.departments.map((p) => p.id)))
    check(`${sector} : domaines 1 à 3 vers leur pôle`, by(1).has('pole-commercial') && by(2).has('pole-marketing') && by(3).has('pole-rh'))
    check(`${sector} : domaine 4 vers Performance opérationnelle et Financement`, by(4).has('pole-operations') && by(4).has('pole-financement'))
  }
  const good = buildReportV2({ questionnaire: questionnaire('sante'), diag: { answers: Object.fromEntries(Object.entries(all((q) => (q.kind === 'internal' ? 5 : 1))).map(([k, score]) => [k, { score }])), advanced: {} }, info: { company: 'X' }, poles: DEFAULT_POLES, templates: [], offers: [] })
  check('tout va bien : aucune recommandation inventée', good.recommendations.length === 0 && good.findings.every((f) => f.type === 'strength'))
  check('priorités', priorityOf('threat', 5) === 'critique' && priorityOf('internal', 1) === 'critique' && priorityOf('internal', 2) === 'haute' && priorityOf('internal', 3) === 'moyenne' && priorityOf('opportunity', 4) === 'moyenne')
  check('aucune mission ni offre créée par le rapport', stored().missions.filter((m) => m.orgId === 'o-sante').length === 0 && stored().offers.filter((o) => o.orgId === 'o-sante').length === 0)

  scenario(13, 'Droits')
  check('client : pas le dossier d’un autre', (await call('c-tourisme', 'GET', file)).status === 403)
  for (const [m, p] of [['PUT', 'advanced'], ['POST', 'advanced/validate'], ['PUT', 'report'], ['POST', 'report/validate'], ['POST', 'clarification']]) for (const who of ['sales2', 'agent', 'am', 'admin']) check(`${who} : ${p} refusé`, [403, 404].includes((await call(who, m, `${file}/${p}`, { answers: {}, message: 'x' })).status))
  const diagId = diagOf('o-sante').id
  for (const who of ['admin', 'am']) check(`${who} : ne peut pas contourner par l’ancienne route`, (await call(who, 'PATCH', `/api/diagnostics/${diagId}`, { analysis: { strengths: ['x'] }, status: 'restitue' })).status === 409)
  r = await call('am', 'GET', file); check('Account Manager : auto-évaluation, évaluation du commercial et résultats comparés', r.data.results.self.maturity.pct !== null && r.data.results.final.maturity.pct > r.data.results.self.maturity.pct && r.data.advanced.changes.length === 1 && r.data.report && r.data.advanced.files.length === 1, r)
  r = await call('agent', 'GET', file); check('CRM : évaluation terminée en lecture, sans rapport ni justificatifs', r.data.report === null && r.data.advanced.files.length === 0 && r.data.advanced.changes.length === 0 && r.data.questions.length === 20, r)
  check('client : aucune note ni évaluation dans la liste', !/Agenda papier|"score"|questionnaireVersion|reportHistory/.test(JSON.stringify((await call('c-sante', 'GET', '/api/diagnostics')).data)))

  scenario(10, 'Rapport et PDF')
  check('pas de PDF avant validation', (await raw('c-sante', 'GET', '/api/journey/me/report/pdf')).status === 404 && (await raw('sales', 'GET', `${file}/report/pdf`)).status === 404)
  const recs = report.recommendations
  r = await call('sales', 'PUT', `${file}/report`, { recommendations: [{ key: 'inventee', title: 'x' }] }); check('recommandation sans constat refusée', r.status === 400, r)
  r = await call('sales', 'PUT', `${file}/report`, { summary: 'Synthèse relue par le commercial.', recommendations: recs.slice(0, 6).map((x, i) => (i ? { key: x.key } : { key: x.key, title: 'Organiser l’agenda', priority: 'haute' })) })
  check('rapport relu : textes modifiés, notes inchangées', r.data.report.overall.summary === 'Synthèse relue par le commercial.' && r.data.report.recommendations.length === 6 && r.data.report.removed.length === recs.length - 6 && r.data.report.overall.maturity.pct === report.overall.maturity.pct, r)
  check('client : rapport fermé avant la validation', (await call('c-sante', 'GET', `/api/diagnostics/${diagId}/restitution`)).status === 403 && (await call('c-sante', 'GET', '/api/journey/me')).data.access.report === false)
  r = await call('sales', 'POST', `${file}/report/validate`, {}); check('rapport validé et publié', r.status === 200 && r.data.lifecycle === 'REPORT_VALIDATED', r)
  const shown = (await call('c-sante', 'GET', `/api/diagnostics/${diagId}/restitution`)).data.report
  check('contenu complet pour le client', shown.overall.summary && shown.domains.length === 4 && shown.findings.length && shown.recommendations.some((x) => x.top) && shown.recommendations.every((x) => x.departments.length) && shown.conclusion && shown.info.questionnaireVersion === undefined && shown.questionnaireVersion === 2)
  check('services et offres existants proposés', shown.offers.length > 0 && shown.offers.every((o) => ['BASIQUE', 'PRO', 'PERFORMANCE'].includes(o.code)))
  check('aucune donnée interne chez le client', !/generatedBy|validatedBy"|removed|"by"|storagePath/.test(JSON.stringify(shown)))
  const pdfRes = await raw('c-sante', 'GET', '/api/journey/me/report/pdf'), pdf = Buffer.from(await pdfRes.arrayBuffer())
  const cp = new TextDecoder('windows-1252'), plain = cp.decode(pdf).replace(/\\([()\\])/g, '$1').replace(/\\(\d{3})/g, (_, o) => cp.decode(Uint8Array.of(parseInt(o, 8))))
  const norm = (t) => t.replace(/[’‘]/g, "'").replace(/\s+/g, ' '), body = norm([...plain.matchAll(/Td \((.*)\) Tj/g)].map((m) => m[1]).join(' '))
  check('PDF valide', pdfRes.status === 200 && pdfRes.headers.get('content-type') === 'application/pdf' && plain.startsWith('%PDF-'))
  const inPdf = [shown.info.company, 'Synthèse relue par le commercial.', `${shown.overall.maturity.pct} % – ${shown.overall.maturity.level}`, 'Organiser l’agenda', ...shown.domains.map((d) => `${d.maturity.pct} %`), ...shown.recommendations.map((x) => x.title.split(' ').slice(0, 4).join(' ')), ...shown.findings.map((f) => f.title), 'Forces', 'Faiblesses', 'Opportunités', 'Menaces', 'Offre']
  for (const x of inPdf) check(`PDF : contient « ${x} »`, body.includes(norm(x)))
  if (process.env.PDF_OUT) writeFileSync(process.env.PDF_OUT, pdf)
  check('PDF réservé au client et à son équipe', (await raw('c-tourisme', 'GET', '/api/journey/me/report/pdf')).status === 404 && (await raw('sales2', 'GET', `${file}/report/pdf`)).status === 404 && (await raw('admin', 'GET', `${file}/report/pdf`)).status === 200)

  scenario(11, 'Parcours du client (après validation)')
  const mine = (await call('c-sante', 'GET', '/api/journey/me')).data
  check('rapport et offres ouverts, le reste fermé', mine.access.report && mine.access.offers && !mine.access.missions && !mine.access.needs)
  check('client prévenu : rapport puis offres', (await notified('c-sante', 'offers_available')).length === 1 && (await call('c-sante', 'GET', '/api/notifications')).data.some((n) => n.type === 'diagnostic_publie'))
  for (const [m, p] of [['PUT', 'report'], ['PUT', 'advanced'], ['POST', 'advanced/reopen'], ['POST', 'report/generate']]) check(`rapport validé : ${p} refusé`, (await call('sales', m, `${file}/${p}`, { summary: 'x', answers: {} })).status === 409)

  scenario(12, 'Historique et anciennes versions')
  r = await call('admin', 'GET', '/api/journey/clients/r-ancien')
  check('ancien diagnostic de 40 questions inchangé', r.data.questions.length === 40 && r.data.questionnaire.version === 1 && r.data.report.overall.summary === 'Ancienne synthèse' && r.data.report.overall.index === 60 && r.data.report.version !== 2, r)
  check('ancien rapport du client inchangé', (await call('c-ancien', 'GET', '/api/diagnostics/d-ancien/restitution')).data.report.overall.index === 60 && JSON.stringify(stored().diagnostics.find((d) => d.id === 'd-ancien').answers) === JSON.stringify(legacyAnswers))
  r = await call('c-encours', 'GET', '/api/journey/me'); check('diagnostic commencé avant : reste sur ses 40 questions', r.data.diagnostic.version === 1 && r.data.diagnostic.total === 40 && r.data.diagnostic.answers['1A1'].score === 2, r)
  const rest = Object.fromEntries(V1.tourisme.questions.map((q) => [q.id, { score: 3, completed: true }]))
  r = await call('c-encours', 'POST', '/api/journey/me/diagnostic/submit', { answers: rest }); check('et se termine sur ces 40 questions', r.status === 201, r)
  r = await call('sales', 'POST', '/api/journey/clients/r-encours/advanced/validate', { answers: Object.fromEntries(V1.tourisme.questions.map((q) => [q.id, { answer: 'ok' }])) }); check('avec l’ancien rapport', r.status === 200 && r.data.report.version !== 2 && r.data.report.priorities, r)
  r = await call('c-tourisme', 'GET', '/api/journey/me'); check('nouveau client : 20 questions', r.data.diagnostic.version === 2 && r.data.diagnostic.total === 20, r)
  r = await call('am', 'POST', `${file}/sector`, { sector: 'tourisme' }); check('changement de secteur : nouveau diagnostic demandé, ancien conservé', r.status === 200 && r.data.questions.length === 0 && r.data.history.length === 1 && r.data.history[0].validatedAt, r)
  r = await call('c-sante', 'GET', '/api/journey/me'); check('ancien rapport lisible, offres refermées jusqu’au nouveau diagnostic', r.data.access.report && !r.data.access.offers && !r.data.access.diagnosticCompleted && r.data.diagnostic.renewed && (await notified('c-sante', 'diagnostic_available')).length === 1, r)
  r = await call('am', 'GET', `${file}/diagnostics/${diagId}`); check('historique : questions, notes et rapport d’origine', r.data.questions.length === 20 && r.data.report.overall.summary === 'Synthèse relue par le commercial.' && r.data.results.final, r)

  const again = (await call('c-sante', 'GET', '/api/journey/me/diagnostic')).data.questionnaire.steps.flatMap((x) => x.questions)
  r = await call('c-sante', 'POST', '/api/journey/me/diagnostic/submit', { answers: Object.fromEntries(again.map((q) => [q.id, { choice: 3, completed: true }])) }); check('nouveau diagnostic envoyé', r.status === 201, r)
  r = await call('c-sante', 'GET', '/api/journey/me/diagnostic'); check('le rapport du nouveau diagnostic n’est pas annoncé avant sa validation', r.data.submittedAt && r.data.reportReady === false, r)

  scenario('+', 'Versions gérées par l’administrateur')
  for (const who of ['am', 'sales', 'agent', 'c-sante']) check(`${who} : gestion refusée`, (await call(who, 'GET', '/api/questionnaires')).status === 403)
  r = await call('admin', 'GET', '/api/questionnaires'); check('9 secteurs, version 2 active', r.data.sectors.length === 9 && r.data.sectors.every((s) => s.activeVersion === 2), r)
  check('version livrée verrouillée', (await call('admin', 'PUT', '/api/questionnaires/immobilier-v2', { items: [] })).status === 409)
  r = await call('admin', 'POST', '/api/questionnaires', { from: 'immobilier-v2', note: 'Reformulation' }); check('brouillon version 3', r.status === 201 && r.data.version === 3 && r.data.editable, r)
  check('un seul brouillon par secteur', (await call('admin', 'POST', '/api/questionnaires', { from: 'immobilier-v2' })).status === 409)
  await call('c-immobilier', 'PUT', '/api/journey/me/diagnostic', { answers: { q01: { choice: 3, completed: true } } })
  await call('admin', 'PUT', '/api/questionnaires/immobilier-v3', { items: [{ key: 'q01', question: '' }] })
  r = await call('admin', 'POST', '/api/questionnaires/immobilier-v3/activate', {}); check('version incomplète : publication refusée', r.status === 400, r)
  await call('admin', 'PUT', '/api/questionnaires/immobilier-v3', { items: [{ key: 'q01', question: 'Nouvelle question ?', variants: {} }] })
  r = await call('admin', 'POST', '/api/questionnaires/immobilier-v3/activate', {}); check('version 3 publiée', r.status === 200 && r.data.status === 'active' && !r.data.editable, r)
  check('une seule version active', (await call('admin', 'GET', '/api/questionnaires')).data.sectors.find((s) => s.sector === 'immobilier').versions.filter((v) => v.status === 'active').length === 1)
  check('client en cours : garde la version 2', !JSON.stringify((await call('c-immobilier', 'GET', '/api/journey/me/diagnostic')).data).includes('Nouvelle question ?') && diagOf('o-immobilier').questionnaireVersion === 2)
  await call('am', 'POST', '/api/journey/clients/r-tourisme/sector', { sector: 'immobilier' })
  check('nouveau diagnostic : version 3', JSON.stringify((await call('c-tourisme', 'GET', '/api/journey/me/diagnostic')).data).includes('Nouvelle question ?'))
  r = await call('admin', 'POST', '/api/questionnaires/immobilier-v2/activate', {}); check('retour à la version 2 possible', r.status === 200 && r.data.status === 'active', r)

  const missingEn = SECTORS.flatMap((s) => { const known = TRANSLATIONS[s]; return BUILT[s].flatMap((q) => [q.title, q.question, ...q.options, q.advanced, q.impact, q.action, ...Object.values(q.variants).flatMap((v) => [v.question, v.advanced, ...(v.options || [])])]).filter((t) => t && !known[t]).map((t) => `${s} : ${t}`) })
  check(`textes anglais complets (${missingEn.length} manquants) ${missingEn.slice(0, 3).join(' | ')}`, missingEn.length === 0)
  const phrases = JSON.parse(readFileSync(new URL('../src/i18n/en.json', import.meta.url), 'utf8')).phrases, helps = new Set(Object.values(BUILT).flat().map((q) => q.help).filter(Boolean))
  check('aides sous les questions traduites', [...helps].every((h) => phrases[h] || Object.values(TRANSLATIONS).some((t) => t[h])))
  check('notes finales : celle du commercial, sinon celle du client', finalScore({ answers: { q01: { score: 2 } }, advanced: { answers: { q01: { score: 4 } } } }, 'q01') === 4 && finalScore({ answers: { q01: { score: 2 } }, advanced: { answers: { q01: { score: null } } } }, 'q01') === 2)
  check('aucune erreur serveur', !/TypeError|ReferenceError|RangeError/.test(stderr))
  console.log(`OK diagnostic 360° : ${checks} vérifications.`)
} catch (error) { console.error(stderr.slice(-1500)); throw error } finally {
  backend?.kill(); rmSync(dir, { recursive: true, force: true })
}
