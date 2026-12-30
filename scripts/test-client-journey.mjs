// Parcours client complet, de la demande publique à l'ouverture de « Besoins ». Base temporaire, aucun service externe.
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { createHmac, randomBytes, scryptSync } from 'node:crypto'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { resolve } from '../backend/diagnostic/build.mjs'
import { BUILT } from '../backend/diagnostic/registry.mjs'

const API = 9127, origin = 'http://127.0.0.1:9128', base = `http://127.0.0.1:${API}`, secret = randomBytes(32).toString('base64url')
const password = randomBytes(18).toString('base64url'), salt = randomBytes(8).toString('hex')
const passwordHash = `scrypt$${salt}$${scryptSync(password, salt, 64).toString('hex')}`
const digest = (kind, value) => createHmac('sha256', secret).update(`onboarding:${kind}:${value}`).digest('hex')
const dir = mkdtempSync(join(tmpdir(), 'allneeds-journey-'))
const account = (id, role, extra = {}) => ({ id, email: `${id}@x.test`, name: id, role, orgIds: [], sectors: [], active: true, passwordHash, passwordConfigured: true, permissions: [], ...extra })
const staff = ['admin', 'am', 'am2', 'sales', 'sales2', 'agent', 'agent2'], link = randomBytes(32).toString('base64url'), inviteToken = randomBytes(32).toString('base64url')
const day = (n) => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10)
writeFileSync(join(dir, 'db.json'), JSON.stringify({
  orgs: [{ id: 'old', name: 'Ancien client', slug: 'old', sector: 'sante', active: true, modules: { besoins: true } }],
  users: [account('admin', 'admin'), account('am', 'concierge'), account('am2', 'concierge'), account('amEdu', 'concierge', { sectors: ['enseignement'] }), account('sales', 'sales'), account('sales2', 'sales'), account('agent', 'crm'), account('agent2', 'crm'), account('old', 'dirigeant', { orgIds: ['old'] })],
  diagnostics: [{ id: 'd-old', orgId: 'old', sector: 'sante', format: 'Complet', answers: {}, status: 'restitue', restitutionVisible: true, publishedAt: '2026-01-02T10:00:00.000Z', createdAt: '2026-01-01T10:00:00.000Z' }],
  offers: [{ id: 'f-old', orgId: 'old', offerCode: 'PRO', offerName: 'PRO', price: 6445, status: 'actif', createdAt: '2026-01-03T10:00:00.000Z' }],
  invitations: [{ id: 'inv-crm', kind: 'crm', role: 'crm', email: 'invite@x.test', orgId: null, expiresAt: new Date(Date.now() + 3600000).toISOString() }],
  registrations: [{ id: 'reg-link', orgName: 'Lien SARL', name: 'Lina', email: 'lina@x.test', sector: 'sante', status: 'demande_recue', appointmentStatus: 'demande', appointmentDate: day(9), appointmentSlot: '09:00 – 10:30', events: [], createdAt: new Date().toISOString(), onboarding: { linkHash: digest('link', link), sends: 1, expiresAt: new Date(Date.now() + 3600000).toISOString() } }, { id: 'reg-invite', orgName: 'Invité SARL', name: 'Invité', email: 'invite@x.test', sector: 'sante', status: 'demande_recue', events: [], createdAt: new Date().toISOString(), onboarding: { tokenHash: digest('token', inviteToken), sends: 1, expiresAt: new Date(Date.now() + 3600000).toISOString() } }],
}))
const backend = spawn(process.execPath, ['backend/server.mjs'], { env: { PATH: process.env.PATH, HOME: process.env.HOME, PORT: String(API), ALLNEEDS_DATA_DIR: dir, ALLNEEDS_FRONTEND_ORIGIN: origin, ALLNEEDS_PUBLIC_URL: origin, ALLNEEDS_SESSION_SECRET: secret, SUPABASE_URL: '', SUPABASE_SERVICE_ROLE_KEY: '', EMAIL_HOST: '', EMAIL_USER: '', EMAIL_PASS: '', SMTP_HOST: '' }, stdio: ['ignore', 'ignore', 'pipe'] })
let stderr = ''
backend.stderr.on('data', (d) => { stderr += d })
const cookies = {}
const call = async (who, method, path, body) => {
  const r = await fetch(base + path, { method, headers: { origin, cookie: cookies[who] || '', ...(body ? { 'content-type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined })
  return { status: r.status, data: await r.json().catch(() => null), cookie: (r.headers.get('set-cookie') || '').split(';')[0] }
}
let checks = 0
const check = (label, ok, got) => { assert.ok(ok, `${label}${got ? ` → ${got.status} ${JSON.stringify(got.data)?.slice(0, 400)}` : ''}`); checks++ }
const stored = () => JSON.parse(readFileSync(join(dir, 'db.json'), 'utf8'))
const notified = async (who, type) => (await call(who, 'GET', '/api/notifications')).data.filter((n) => n.type === `journey.${type}`)
const stage = async (id) => (await call('admin', 'GET', `/api/journey/clients/${id}`)).data.lifecycle
const me = async (who = 'client') => (await call(who, 'GET', '/api/journey/me')).data
try {
  for (let i = 0; i < 100; i++) { try { if ((await fetch(`${base}/api/health`)).ok) break } catch {} await new Promise((r) => setTimeout(r, 100)) }
  for (const id of [...staff, 'amEdu', 'old']) cookies[id] = (await call(id, 'POST', '/api/auth/login', { email: `${id}@x.test`, password })).cookie

  /* 1. Formulaire et créneaux */
  const date = day(5), slot = '10:00 – 11:30'
  let r = await call(null, 'GET', `/api/registrations/slots?date=${date}`)
  check('créneaux libres', r.status === 200 && r.data.slots.length === 4 && r.data.slots.every((s) => s.available), r)
  check('créneaux passés fermés', (await call(null, 'GET', `/api/registrations/slots?date=${day(-2)}`)).data.slots.every((s) => !s.available))
  const form = { orgName: 'Clinique Atlas', name: 'Salma Idrissi', email: 'client@x.test', phone: '0600000000', sector: 'sante', city: 'Rabat', contactRole: 'Directrice', situation: 'entreprise_existante', appointmentFormat: 'sur_site', appointmentDate: date, appointmentSlot: slot }
  r = await call(null, 'POST', '/api/registrations', { ...form, appointmentSlot: '03:00 – 04:00' }); check('créneau inventé refusé', r.status === 400, r)
  r = await call(null, 'POST', '/api/registrations', form)
  check('demande enregistrée', r.status === 201 && r.data.accountToken, r)
  const id = r.data.id, token = r.data.accountToken
  check('créneau pris devenu indisponible', (await call(null, 'GET', `/api/registrations/slots?date=${date}`)).data.slots.find((s) => s.slot === slot).available === false)
  r = await call(null, 'POST', '/api/registrations', { ...form, email: 'autre@x.test' }); check('double réservation refusée', r.status === 409 && r.data.code === 'SLOT_UNAVAILABLE', r)
  r = await call(null, 'POST', '/api/registrations', form); check('demande en double refusée sans jeton', r.status === 409 && !r.data.accountToken && r.data.code === 'REGISTRATION_EXISTS', r)
  check('admin et Account Managers prévenus', (await notified('admin', 'submission')).length === 1 && (await notified('am', 'submission')).length === 1 && (await notified('am2', 'submission')).length === 1)
  check('Account Manager d’un autre secteur : prévenu et voit la demande', (await notified('amEdu', 'submission')).length === 1 && (await call('amEdu', 'GET', '/api/journey/clients')).data.rows.some((x) => x.id === id))
  check('étape NEW_LEAD', await stage(id) === 'NEW_LEAD')
  check('aucun secret de création de compte dans les réponses', !/onboarding|Hash/.test(JSON.stringify((await call('admin', 'GET', '/api/admin/registrations')).data)))

  /* 2. Compte */
  const account1 = { token, password: 'MotDePasse!2026', confirmPassword: 'MotDePasse!2026' }
  r = await call(null, 'GET', `/api/auth/onboarding?token=${token}`); check('e-mail pré-rempli, aucun code demandé', r.data.email === 'client@x.test' && !('codeRequired' in r.data), r)
  check('jeton jamais enregistré en clair', !readFileSync(join(dir, 'db.json'), 'utf8').includes(token))
  check('sans le jeton du formulaire : refusé', (await call(null, 'POST', '/api/auth/onboarding/account', { ...account1, token: 'x'.repeat(43) })).status === 404)
  r = await call(null, 'POST', '/api/auth/onboarding/account', { ...account1, confirmPassword: 'autre' }); check('confirmation différente refusée', r.status === 400, r)
  const both = await Promise.all([1, 2].map(() => call(null, 'POST', '/api/auth/onboarding/account', account1)))
  check('double envoi : un seul compte', both.filter((x) => x.status === 201).length === 1 && stored().users.filter((u) => u.email === 'client@x.test').length === 1, both[1])
  r = both.find((x) => x.status === 201); cookies.client = r.cookie
  check('connexion automatique, rôle dirigeant, mot de passe jamais renvoyé', cookies.client && r.data.user.role === 'dirigeant' && !JSON.stringify(r.data).includes('scrypt'), r)
  check('mot de passe haché', stored().users.find((u) => u.email === 'client@x.test').passwordHash.startsWith('scrypt$'))
  check('jeton inutilisable ensuite', (await call(null, 'POST', '/api/auth/onboarding/account', account1)).status === 404)
  r = await call(null, 'POST', '/api/registrations', { ...form, appointmentDate: day(6) }); check('compte existant : invité à se connecter', r.status === 409 && r.data.code === 'ACCOUNT_EXISTS', r)
  r = await call(null, 'GET', `/api/auth/onboarding?token=${link}`); check('lien personnel reconnu', r.data.email === 'lina@x.test', r)
  r = await call(null, 'POST', '/api/auth/onboarding/account', { ...account1, token: link }); check('compte créé depuis le lien, e-mail prouvé seulement dans ce cas', r.status === 201 && stored().users.find((u) => u.email === 'lina@x.test').emailVerifiedAt && !stored().users.find((u) => u.email === 'client@x.test').emailVerifiedAt, r); cookies.lina = r.cookie

  r = await call(null, 'POST', '/api/auth/onboarding/account', { ...account1, token: inviteToken })
  check('e-mail déjà invité : ni compte ni invitation annulée', r.status === 409 && r.data.code === 'INVITATION_PENDING' && !stored().users.some((u) => u.email === 'invite@x.test') && !stored().invitations.find((i) => i.id === 'inv-crm').revokedAt, r)

  /* 3. Diagnostic obligatoire */
  check('étape ACCOUNT_CREATED', await stage(id) === 'ACCOUNT_CREATED')
  const orgId = stored().registrations.find((x) => x.id === id).orgId
  let mine = await me()
  check('tout est fermé avant le diagnostic', Object.values(mine.access).every((v) => v === false))
  for (const path of ['/api/studio/overview', '/api/websites', '/api/documents', '/api/missions', '/api/offers', '/api/needs']) check(`fermé côté serveur avant le diagnostic : ${path}`, (await call('client', 'GET', path)).status === 403)
  check('compte et notifications restent ouverts', (await call('client', 'GET', '/api/me')).status === 200 && (await call('client', 'GET', '/api/notifications')).status === 200)
  const questions = resolve(BUILT.sante).map((q) => ({ ...q, id: q.key }))
  const answers = Object.fromEntries(questions.map((q, i) => [q.id, { choice: i % 6, comment: i === 0 ? 'Réponse libre' : '', completed: true }]))
  const part = Object.fromEntries(Object.entries(answers).slice(0, 7))
  r = await call('client', 'PUT', '/api/journey/me/diagnostic', { answers: part }); check('brouillon enregistré', r.data.answered === 7 && r.data.total === questions.length, r)
  mine = await me(); check('brouillon retrouvé à la connexion suivante', mine.diagnostic.status === 'in_progress' && Object.keys((await call('client', 'GET', '/api/journey/me/diagnostic')).data.answers).length === 7)
  check('étape INITIAL_DIAGNOSTIC_PENDING', await stage(id) === 'INITIAL_DIAGNOSTIC_PENDING')
  r = await call('client', 'POST', '/api/journey/me/diagnostic/submit', {}); check('envoi incomplet refusé', r.status === 400 && r.data.missing.length === questions.length - 7, r)
  r = await call('client', 'POST', '/api/diagnostics', { orgId, format: 'Complet', sector: 'sante', answers: part }); check('ancienne route : incomplet refusé aussi', r.status === 400, r)
  r = await call('client', 'PUT', '/api/journey/me/diagnostic', { answers: { q01: { choice: 9 } } }); check('note invalide refusée', r.status === 400, r)
  check('brouillon invisible dans la liste des diagnostics', (await call('admin', 'GET', '/api/diagnostics')).data.every((d) => d.status !== 'brouillon'))
  r = await call('client', 'POST', '/api/journey/me/diagnostic/submit', { answers }); check('diagnostic envoyé', r.status === 201 && r.data.access.diagnosticCompleted && !r.data.access.report && !r.data.access.offers, r)
  r = await call('client', 'POST', '/api/journey/me/diagnostic/submit', { answers }); check('second envoi refusé', r.status === 409, r)
  check('Account Manager prévenu', (await notified('am', 'diagnostic_completed')).length === 1)
  check('étape INITIAL_DIAGNOSTIC_COMPLETED', await stage(id) === 'INITIAL_DIAGNOSTIC_COMPLETED')
  r = await call('client', 'GET', '/api/offers'); check('offres fermées par l’API', r.data.locked === true, r)
  r = await call('client', 'POST', '/api/offers/accept', { offerCode: 'PRO' }); check('choix d’offre refusé', r.status >= 400, r)

  /* 4. Affectation */
  const file = `/api/journey/clients/${id}`
  check('commercial et agent non affectés : dossier introuvable', (await call('sales', 'GET', file)).status === 404 && (await call('agent', 'GET', file)).status === 404)
  check('client : aucun accès aux dossiers', (await call('client', 'GET', file)).status === 403 && (await call('client', 'GET', '/api/journey/clients')).status === 403)
  check('un commercial ne peut pas s’affecter', (await call('sales', 'POST', `${file}/assign`, { commercialId: 'sales' })).status === 404)
  r = await call('am', 'POST', `${file}/assign`, { commercialId: 'agent' }); check('mauvais rôle refusé', r.status === 400, r)
  r = await call('am', 'POST', `${file}/assign`, { commercialId: 'sales', crmUserId: 'agent' }); check('équipe affectée', r.status === 200 && r.data.team.commercial.id === 'sales' && r.data.team.crm.id === 'agent' && r.data.team.manager.id === 'am', r)
  r = await call('am2', 'GET', file); check('autre Account Manager : voit le dossier, sans pouvoir agir', r.status === 200 && r.data.viewer === 'observer' && Object.values(r.data.can).every((v) => !v), r)
  for (const [m, p] of [['GET', 'team'], ['POST', 'assign'], ['POST', 'meeting/confirm'], ['PUT', 'advanced'], ['POST', 'offer'], ['POST', 'subscription/payments'], ['POST', 'subscription/activate']]) check(`autre Account Manager : ${p} refusé`, [403, 404].includes((await call('am2', m, `${file}/${p}`, m === 'GET' ? undefined : {})).status))
  check('la lecture ne change pas le responsable', (await call('admin', 'GET', file)).data.team.manager.id === 'am')
  for (const who of ['sales', 'agent']) {
    const [n] = await notified(who, 'assigned')
    check(`${who} : notification importante`, n?.meta.important === true && n.meta.clientName === 'Clinique Atlas' && n.meta.appointmentDate === date && n.meta.appointmentStart === '10:00' && n.meta.registrationId === id && !n.readAt)
    r = await call(who, 'GET', file); check(`${who} : réponses du diagnostic visibles`, r.status === 200 && r.data.questions.length === questions.length && r.data.meeting.date === date && r.data.phone === '0600000000', r)
  }
  await call('am', 'POST', `${file}/assign`, { commercialId: 'sales', crmUserId: 'agent' })
  check('réaffectation identique : pas de doublon', (await notified('sales', 'assigned')).length === 1 && stored().crmAppointments.length === 1)
  r = await call('sales', 'GET', '/api/crm/field/me'); check('rendez-vous dans l’agenda du commercial', r.data.appointments.some((a) => a.registrationId === id && a.company === 'Clinique Atlas' && a.date === date), r)
  r = await call('agent', 'GET', '/api/crm/appointments'); check('rendez-vous dans l’agenda CRM', JSON.stringify(r.data).includes('Clinique Atlas'), r)
  r = await call('agent2', 'GET', '/api/crm/appointments'); check('agent non affecté : rendez-vous invisible', !JSON.stringify(r.data).includes('Clinique Atlas'), r)
  check('étape TEAM_ASSIGNED', await stage(id) === 'TEAM_ASSIGNED')
  r = await call('am', 'POST', `${file}/meeting/confirm`, {}); check('rendez-vous confirmé', r.data.meeting.status === 'confirmed' && r.data.lifecycle === 'MEETING_SCHEDULED', r)

  /* 5. Diagnostic approfondi et rapport */
  r = await call('sales', 'GET', file)
  const q0 = r.data.questions[1]
  check('question, réponse et question de suivi', q0.question && q0.answer === questions[1].options[0] && q0.followUp.question === questions[1].advanced, r)
  const adv = Object.fromEntries(questions.map((q) => [q.id, { answer: `Précision ${q.id}`, observation: q.id === 'q02' ? 'Constat terrain' : '' }]))
  r = await call('sales', 'PUT', `${file}/advanced`, { answers: Object.fromEntries(Object.entries(adv).slice(0, 5)), problems: 'Trop de papier' }); check('brouillon approfondi', r.data.advanced.status === 'draft' && r.data.lifecycle === 'ADVANCED_DIAGNOSTIC_IN_PROGRESS', r)
  r = await call('sales', 'POST', `${file}/advanced/validate`, {}); check('validation incomplète refusée', r.status === 400 && r.data.missing.length === questions.length - 5, r)
  check('agent CRM : lecture seule', (await call('agent', 'PUT', `${file}/advanced`, { answers: {} })).status === 403)
  r = await call('sales', 'POST', `${file}/report/validate`, {}); check('rapport avant l’approfondi refusé', r.status === 409, r)
  r = await call('sales', 'POST', `${file}/advanced/validate`, { answers: adv, objectives: 'Gagner du temps' })
  check('rapport généré', r.status === 200 && r.data.lifecycle === 'REPORT_PENDING_VALIDATION' && r.data.report.recommendations.some((x) => x.top) && r.data.report.recommendations.length > 0, r)
  const report = r.data.report, inner = questions.map((q, i) => (q.kind === 'internal' ? i % 6 : 0)).filter(Boolean)
  const expected = Math.round((inner.reduce((sum, n) => sum + n, 0) - inner.length) / (4 * inner.length) * 100)
  check('indice calculé sur les vraies réponses', report.overall.index === expected && report.overall.summary.includes('Gagner du temps') && report.overall.summary.includes('Trop de papier'))
  check('rapport nourri par les réponses et constats', /Précision q\d\d/.test(JSON.stringify(report)) && JSON.stringify(report).includes('Constat terrain'))
  check('client : rapport en brouillon invisible', !(await me()).access.report && !JSON.stringify((await call('client', 'GET', '/api/diagnostics')).data).includes('Précision'))
  check('agent CRM : brouillon de rapport invisible', (await call('agent', 'GET', file)).data.report === null)
  const diagId = stored().diagnostics.find((d) => d.orgId === orgId).id
  check('restitution refusée avant validation', (await call('client', 'GET', `/api/diagnostics/${diagId}/restitution`)).status >= 400)
  r = await call('am', 'PATCH', `/api/diagnostics/${diagId}`, { publishRestitution: true }); check('publication hors parcours refusée', r.status === 409, r)
  r = await call('sales', 'POST', `${file}/offer`, { key: 'k0', offerCode: 'PRO' }); check('offre avant rapport refusée', r.status === 409, r)
  r = await call('sales', 'PUT', `${file}/report`, { summary: 'Synthèse relue', recommendations: [{ key: report.recommendations[0].key, title: 'Agenda', description: 'Mettre en place un agenda partagé', top: true }] }); check('rapport modifié', r.data.report.overall.summary === 'Synthèse relue', r)
  r = await call('sales', 'POST', `${file}/report/validate`, {}); check('rapport validé', r.status === 200 && r.data.lifecycle === 'REPORT_VALIDATED', r)
  r = await call('client', 'GET', `/api/diagnostics/${diagId}/restitution`); check('client : même rapport', r.status === 200 && r.data.report.overall.summary === 'Synthèse relue' && r.data.report.recommendations[0].title === 'Agenda' && !JSON.stringify(r.data).includes('validatedBy"'), r)
  for (const who of ['am', 'admin', 'agent']) check(`${who} : même rapport`, (await call(who, 'GET', file)).data.report?.overall.summary === 'Synthèse relue')
  r = await call('sales', 'PUT', `${file}/report`, { summary: 'x' }); check('rapport validé verrouillé', r.status === 409, r)
  mine = await me(); check('rapport et offres ouverts, le reste fermé', mine.access.report && mine.access.offers && !mine.access.missions && !mine.access.subscription && !mine.access.needs)
  r = await call('client', 'GET', '/api/missions'); check('missions encore vides ou fermées', r.status >= 400 || r.data.locked || !(r.data.missions || r.data).length, r)
  r = await call('client', 'POST', '/api/needs/subscription/activate', { planCode: 'AVANCE' }); check('abonnement avant offre refusé', r.status >= 400, r)

  /* 6. Offre */
  r = await call('client', 'POST', '/api/offers/accept', { offerCode: 'PRO' }); check('client choisit une offre', r.status === 202, r)
  check('commercial prévenu du choix', (await notified('sales', 'offer_requested')).length === 1)
  r = await call('admin', 'PATCH', `/api/staff/requests/offer/${stored().offers.find((o) => o.orgId === orgId).id}`, { decision: 'approve' }); check('activation hors dossier refusée', r.status === 409, r)
  r = await call('admin', 'PATCH', `/api/admin/offers/${stored().offers.find((o) => o.orgId === orgId).id}`, { status: 'actif' }); check('activation par l’ancienne route admin refusée', r.status === 409, r)
  const pay = { offerCode: 'PRO', amount: 2000, method: 'virement', paidAt: day(-1), note: 'Acompte' }
  check('Account Manager : ne peut pas activer l’offre', (await call('am', 'POST', `${file}/offer`, { key: 'kk', ...pay })).status === 403)
  r = await call('sales', 'POST', `${file}/offer`, { key: 'k1', ...pay, amount: 99999 }); check('montant trop élevé refusé', r.status === 400, r)
  const twice = await Promise.all([1, 2].map(() => call('sales', 'POST', `${file}/offer`, { key: 'k1', ...pay })))
  check('double clic : une seule offre, un seul paiement', twice.every((x) => x.status === 201) && stored().offers.filter((o) => o.orgId === orgId && o.status === 'actif').length === 1 && stored().offers.find((o) => o.activationKey === 'k1').payments.length === 1, twice[1])
  r = twice[0]; check('total, payé, reste', r.data.offer.payment.total === 6445 && r.data.offer.payment.paid === 2000 && r.data.offer.payment.remaining === 4445 && r.data.offer.payment.status === 'partially_paid' && r.data.lifecycle === 'OFFER_ACTIVATED', r)
  r = await call('sales', 'POST', `${file}/offer/payments`, { key: 'k2', amount: 4445, method: 'cheque', paidAt: day(0) }); check('solde : historique conservé', r.data.offer.payment.status === 'fully_paid' && r.data.offer.payment.payments.length === 2 && r.data.offer.payment.payments[0].amount === 2000 && r.data.offer.payment.payments.every((p) => p.recordedByName === 'sales'), r)
  check('Account Manager : paiements visibles et prévenu', (await call('am', 'GET', file)).data.offer.payment.paid === 6445 && (await notified('am', 'offer_activated')).length === 1 && (await notified('am', 'payment_received')).length === 1)
  check('agent CRM : pas de montants', (await call('agent', 'GET', file)).data.offer.payment === null)
  mine = await me(); check('missions et abonnement ouverts, besoins fermés', mine.access.missions && mine.access.subscription && !mine.access.needs)
  r = await call('client', 'GET', '/api/needs'); check('besoins fermés par l’API', r.status === 403 || r.data.locked, r)

  /* 7. Abonnement */
  r = await call('client', 'POST', '/api/needs/subscription/activate', { planCode: 'AVANCE' }); check('formule choisie', r.status < 300, r)
  const subId = stored().needsSubscriptions.find((s) => s.orgId === orgId).id
  check('en attente de paiement', await stage(id) === 'SUBSCRIPTION_PENDING_PAYMENT' && (await me()).subscriptionRequest.status === 'pending_payment')
  r = await call('am', 'POST', `${file}/subscription/activate`, {}); check('activation sans paiement refusée', r.status === 409, r)
  r = await call('admin', 'PATCH', `/api/staff/requests/needs/${subId}`, { decision: 'approve' }); check('ancienne validation sans paiement refusée', r.status === 409 && !(await me()).access.needs, r)
  check('commercial et CRM prévenus du choix', (await notified('sales', 'subscription_requested')).length === 1 && (await notified('agent', 'subscription_requested')).length === 1)
  check('commercial et CRM non affectés : refusés', (await call('sales2', 'POST', `${file}/subscription/payments`, { key: 's0', amount: 349, method: 'especes', paidAt: day(0) })).status === 404)
  r = await call('sales', 'POST', `${file}/subscription/payments`, { key: 's0', amount: 100, method: 'especes', paidAt: day(0) }); check('commercial : enregistre un paiement', r.status === 201 && r.data.subscription.pending.payment.remaining === 249, r)
  r = await call('agent', 'GET', file); check('CRM : voit le paiement de l’abonnement, pas celui de l’offre', r.data.can.subscription && r.data.subscription.pending.payment.paid === 100 && r.data.offer.payment === null, r)
  r = await call('am', 'POST', `${file}/subscription/payments`, { key: 's1', amount: 249, method: 'especes', paidAt: day(0) }); check('paiement enregistré', r.status === 201 && r.data.lifecycle === 'SUBSCRIPTION_PENDING_VALIDATION', r)
  check('besoins encore fermés', !(await me()).access.needs)
  r = await call('agent', 'POST', `${file}/subscription/activate`, {}); check('abonnement activé par le CRM', r.status === 200 && r.data.lifecycle === 'BESOINS_ACCESS_GRANTED', r)
  mine = await me(); check('besoins ouverts', mine.access.needs && (await call('client', 'GET', '/api/needs')).status === 200)
  check('client prévenu', (await notified('client', 'needs_granted')).length === 1)
  r = await call('am', 'POST', `${file}/subscription/activate`, {}); check('seconde activation refusée', r.status === 409, r)

  /* 8. Autour */
  const types = (await call('admin', 'GET', file)).data.events.map((e) => e.type)
  check('historique complet', ['inscription_recue', 'compte_active', 'diagnostic_termine', 'commercial_affecte', 'crm_affecte', 'creneau_valide', 'rapport_valide', 'offre_activee', 'paiement_offre', 'abonnement_choisi', 'paiement_abonnement', 'abonnement_active', 'besoins_ouvert'].every((t) => types.includes(t)), { status: 0, data: types })
  r = await call('am', 'POST', `${file}/assign`, { commercialId: 'sales2' }); check('réaffectation', r.status === 200, r)
  check('ancien commercial : accès retiré partout', (await call('sales', 'GET', file)).status === 404 && !JSON.stringify((await call('sales', 'GET', '/api/crm/field/me')).data).includes('Clinique Atlas'))
  check('ancien client : accès conservés', (await me('old')).access.report && (await me('old')).access.missions)
  check('autre client : rien de ce dossier', !JSON.stringify(await me('lina')).includes('Atlas'))
  check('aucune erreur serveur', !/TypeError|ReferenceError/.test(stderr))
  console.log(`OK parcours client : ${checks} vérifications.`)
} catch (error) { console.error(stderr.slice(-1500)); throw error } finally {
  backend.kill()
  rmSync(dir, { recursive: true, force: true })
}
