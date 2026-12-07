// Commercial terrain (rôle « sales ») relié au CRM : disponibilités, affectation des rendez-vous par l'Agent CRM,
// espace du commercial, droits côté serveur. Base temporaire, aucun service externe.
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { randomBytes, scryptSync } from 'node:crypto'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const API = 9087, origin = 'http://127.0.0.1:9088', base = `http://127.0.0.1:${API}`
const password = randomBytes(18).toString('base64url')
const salt = randomBytes(8).toString('hex')
const passwordHash = `scrypt$${salt}$${scryptSync(password, salt, 64).toString('hex')}`
const dir = mkdtempSync(join(tmpdir(), 'allneeds-commercial-'))
const account = (id, role, extra = {}) => ({ id, email: `${id}@x.test`, name: id.toUpperCase(), role, orgIds: role === 'admin' ? ['*'] : [], sectors: [], active: true, passwordHash, passwordConfigured: true, permissions: [], ...extra })
const crmScope = { crm: { databaseIds: [], campaignIds: [], zoneIds: [] } }
writeFileSync(join(dir, 'db.json'), JSON.stringify({
  orgs: [{ id: 'o1', name: 'Client', slug: 'o1', sector: 'sante', active: true, modules: {} }],
  users: [account('admin', 'admin'), account('agent', 'crm', crmScope), account('legacy', 'agent', crmScope), account('coma', 'sales'), account('comb', 'sales'), account('comc', 'sales', { name: 'Casa' }), account('comd', 'sales', { name: 'Rabat' }), account('owner', 'dirigeant', { orgIds: ['o1'] })],
}))
const sessionSecret = randomBytes(32).toString('hex')
const startBackend = () => spawn(process.execPath, ['backend/server.mjs'], { env: { PATH: process.env.PATH, HOME: process.env.HOME, PORT: String(API), ALLNEEDS_DATA_DIR: dir, ALLNEEDS_FRONTEND_ORIGIN: origin, ALLNEEDS_PUBLIC_URL: origin, ALLNEEDS_SESSION_SECRET: sessionSecret, SUPABASE_URL: '', SUPABASE_SERVICE_ROLE_KEY: '', SMTP_HOST: '' }, stdio: 'ignore' })
let backend = startBackend()
const waitHealthy = async () => { for (let i = 0; i < 100; i++) { try { if ((await fetch(`${base}/api/health`)).ok) return } catch {} await new Promise((done) => setTimeout(done, 100)) } }
const cookies = {}
async function call(who, method, path, body) {
  const response = await fetch(base + path, { method, headers: { origin, cookie: cookies[who] || '', ...(body !== undefined ? { 'content-type': 'application/json' } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) })
  return { status: response.status, data: await response.json().catch(() => null) }
}
let checks = 0
const check = (label, ok) => { assert.ok(ok, label); checks++ }
const day = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return d.toLocaleDateString('sv-SE', { timeZone: 'Africa/Casablanca' }) }
const D1 = day(2), D2 = day(3)

try {
  await waitHealthy()
  for (const id of ['admin', 'agent', 'legacy', 'coma', 'comb', 'comc', 'comd', 'owner']) {
    const response = await fetch(`${base}/api/auth/login`, { method: 'POST', headers: { origin, 'content-type': 'application/json' }, body: JSON.stringify({ email: `${id}@x.test`, password }) })
    cookies[id] = (response.headers.get('set-cookie') || '').split(';')[0]
  }

  /* Rôle et accès */
  const me = (await call('coma', 'GET', '/api/me')).data
  check('commercial : rôle sales', me.role === 'sales')
  check('ancien agent chargé comme Agent CRM', (await call('legacy', 'GET', '/api/me')).data.role === 'crm')
  check('commercial : espace ouvert', (await call('coma', 'GET', '/api/crm/field/me')).status === 200)
  for (const path of ['/api/crm/contacts', '/api/crm/me', '/api/sales/presentation', '/api/org/accounts', '/api/admin/orgs', '/api/studio/profiles']) check(`commercial : ${path} refusé`, (await call('coma', 'GET', path)).status === 403)
  for (const who of ['agent', 'admin', 'owner']) check(`${who} : espace commercial refusé`, (await call(who, 'GET', '/api/crm/field/me')).status === 403)
  check('commercial : peut modifier son profil', (await call('coma', 'PATCH', '/api/me/profile', { name: 'Commercial A', phone: '+212 600 000 000' })).status === 200)
  check('commercial : ses notifications', (await call('coma', 'GET', '/api/notifications')).status === 200)

  /* Disponibilités */
  check('créneau dans le passé refusé', (await call('coma', 'PUT', '/api/crm/field/availability', { slots: [{ date: day(-1), start: '09:00', end: '12:00' }] })).status === 400)
  check('fin avant début refusée', (await call('coma', 'PUT', '/api/crm/field/availability', { slots: [{ date: D1, start: '12:00', end: '09:00' }] })).status === 400)
  check('chevauchement refusé', (await call('coma', 'PUT', '/api/crm/field/availability', { slots: [{ date: D1, start: '09:00', end: '12:00' }, { date: D1, start: '11:00', end: '13:00' }] })).status === 400)
  const saved = await call('coma', 'PUT', '/api/crm/field/availability', { slots: [{ date: D1, start: '09:00', end: '12:00' }, { date: D2, start: '14:00', end: '18:00' }] })
  check('disponibilités enregistrées', saved.status === 200 && saved.data.slots.length === 2 && saved.data.slots.every((s) => /^slot-/.test(s.id)))
  await call('comb', 'PUT', '/api/crm/field/availability', { slots: [{ date: D2, start: '09:00', end: '10:00' }] })

  /* Contact CRM */
  const database = (await call('admin', 'POST', '/api/crm/databases', { name: 'Base test' })).data
  const contact = (await call('admin', 'POST', '/api/crm/contacts', { databaseId: database.id, fullName: 'Clinique Test', phone: '0522000000', city: 'Rabat', address: '1 rue Test' })).data
  check('contact créé', Boolean(contact?.id))

  /* L'Agent CRM voit qui est disponible */
  const list = (await call('agent', 'GET', `/api/crm/commercials?date=${D1}&start=10:00&end=11:00`)).data.rows
  check('disponibilités : A disponible, B sans créneau', list.find((r) => r.id === 'coma')?.state === 'available' && list.find((r) => r.id === 'comb')?.state === 'no_slot')
  check('disponibilités : réservé aux comptes CRM', (await call('owner', 'GET', `/api/crm/commercials?date=${D1}&start=10:00&end=11:00`)).status === 403)

  /* Affectation */
  const bad = await call('agent', 'POST', '/api/crm/appointments', { contactId: contact.id, date: D1, start: '10:00', end: '11:00', commercialId: 'comb' })
  check('commercial non disponible : refusé', bad.status === 409)
  check('compte non commercial : refusé', (await call('agent', 'POST', '/api/crm/appointments', { contactId: contact.id, date: D1, start: '10:00', end: '11:00', commercialId: 'agent' })).status === 400)
  const created = await call('agent', 'POST', '/api/crm/appointments', { contactId: contact.id, date: D1, start: '10:00', end: '11:00', commercialId: 'coma' })
  check('rendez-vous confié au commercial disponible', created.status === 201 && created.data.commercialId === 'coma' && created.data.commercialName === 'Commercial A')
  const rdv = created.data
  check('créneau occupé : second rendez-vous refusé', (await call('agent', 'POST', '/api/crm/appointments', { contactId: contact.id, date: D1, start: '10:30', end: '11:30', commercialId: 'coma' })).status === 409)
  check('après le rendez-vous : A de nouveau proposé', (await call('agent', 'GET', `/api/crm/commercials?date=${D1}&start=11:00&end=12:00`)).data.rows.find((r) => r.id === 'coma').state === 'available')
  check('pendant le rendez-vous : A occupé', (await call('agent', 'GET', `/api/crm/commercials?date=${D1}&start=10:30&end=11:30`)).data.rows.find((r) => r.id === 'coma').state === 'busy')
  check('filtre par commercial dans le CRM', (await call('agent', 'GET', '/api/crm/appointments?commercialId=coma')).data.rows.some((a) => a.id === rdv.id))

  /* Le commercial reçoit le rendez-vous */
  const field = (await call('coma', 'GET', '/api/crm/field/me')).data
  const mine = field.appointments.find((a) => a.id === rdv.id)
  check('commercial : voit le rendez-vous avec les coordonnées du client', mine && mine.company === 'Clinique Test' && mine.contactPhone && mine.city === 'Rabat' && mine.salesStage === 'scheduled')
  check('commercial : notifié', (await call('coma', 'GET', '/api/notifications')).data.some((n) => n.meta?.appointmentId === rdv.id))
  check('autre commercial : ne voit pas ce rendez-vous', !(await call('comb', 'GET', '/api/crm/field/me')).data.appointments.some((a) => a.id === rdv.id))
  check('créneau réservé : retrait refusé', (await call('coma', 'PUT', '/api/crm/field/availability', { slots: [{ date: D2, start: '14:00', end: '18:00' }] })).status === 409)

  /* Report hors disponibilité refusé, report dans un autre créneau accepté */
  const outside = await call('agent', 'PATCH', `/api/crm/appointments/${rdv.id}`, { date: D1, start: '15:00', end: '16:00' })
  check('report hors disponibilité refusé', outside.status === 409)
  const moved = await call('agent', 'PATCH', `/api/crm/appointments/${rdv.id}`, { date: D2, start: '15:00', end: '16:00' })
  check('report dans un autre créneau accepté', moved.status === 200 && moved.data.commercialId === 'coma' && moved.data.date === D2)
  const reassigned = await call('agent', 'PATCH', `/api/crm/appointments/${rdv.id}`, { date: D2, start: '09:00', end: '10:00', commercialId: 'comb' })
  check('réaffecté à B sur son créneau', reassigned.status === 200 && reassigned.data.commercialId === 'comb')
  check('A notifié du retrait', (await call('coma', 'GET', '/api/notifications')).data.some((n) => n.type === 'crm.appointment.cancelled' && n.meta?.appointmentId === rdv.id))
  check('A ne voit plus le rendez-vous', !(await call('coma', 'GET', '/api/crm/field/me')).data.appointments.some((a) => a.id === rdv.id))

  /* Le commercial travaille son rendez-vous */
  const R = `/api/crm/field/appointments/${rdv.id}`
  check('A ne peut pas modifier le rendez-vous de B', (await call('coma', 'PATCH', R, { status: 'completed' })).status === 404)
  check('A ne peut pas lire le rendez-vous de B', (await call('coma', 'GET', R)).status === 404)
  check('statut non autorisé refusé', (await call('comb', 'PATCH', R, { status: 'cancelled' })).status === 400)
  check('les données CRM d’origine ne sont pas modifiables', (await call('comb', 'PATCH', R, { date: D1, commercialId: 'coma' })).status === 200 && (await call('agent', 'GET', `/api/crm/appointments/${rdv.id}`)).data.commercialId === 'comb')
  const detail = await call('comb', 'GET', R)
  check('détail : historique du contact inclus', detail.status === 200 && Array.isArray(detail.data.contactHistory) && Array.isArray(detail.data.history))
  const resched = await call('comb', 'POST', `${R}/reschedule`, { reason: 'Client indisponible', proposedDate: D2, proposedStart: '16:00' })
  check('demande de report envoyée', resched.status === 200 && resched.data.rescheduleRequest.status === 'open')
  check('report sans motif refusé', (await call('comb', 'POST', `${R}/reschedule`, {})).status === 400)
  const crmSees = (await call('agent', 'GET', `/api/crm/appointments/${rdv.id}`)).data
  check('CRM : voit la demande de report', crmSees.rescheduleRequest?.status === 'open')
  check('CRM : marque le report comme traité', (await call('agent', 'PATCH', `/api/crm/appointments/${rdv.id}`, { rescheduleHandled: true })).data.rescheduleRequest.status === 'handled')
  // Rendez-vous futur : ni démarrage ni résultat.
  const T0 = day(0)
  await call('comb', 'PUT', '/api/crm/field/availability', { slots: [{ date: T0, start: '00:00', end: '23:59' }, { date: D2, start: '09:00', end: '10:00' }] })
  check('rendez-vous futur : démarrage refusé', (await call('comb', 'POST', `${R}/start`, {})).status === 409)
  check('rendez-vous futur : résultat refusé', (await call('comb', 'PATCH', R, { stage: 'completed', meetingSummary: 'Rencontre faite avec le client' })).status === 409)
  check('refus : compte rendu non enregistré', (await call('comb', 'GET', R)).data.meetingSummary === '')
  check('CRM : rendez-vous ramené à aujourd’hui', (await call('agent', 'PATCH', `/api/crm/appointments/${rdv.id}`, { date: T0, start: '00:01', end: '00:31' })).status === 200)
  const started = await call('comb', 'POST', `${R}/start`, {})
  check('rendez-vous démarré', started.status === 200 && Boolean(started.data.meetingStartedAt))
  const other = (await call('agent', 'POST', '/api/crm/appointments', { contactId: contact.id, date: T0, start: '00:35', end: '00:55', commercialId: 'comb' })).data
  const blocked = await call('comb', 'POST', `/api/crm/field/appointments/${other.id}/start`, {})
  check('un seul rendez-vous à la fois : le précédent doit être clôturé', blocked.status === 409 && /terminez d’abord le rendez-vous de 00:01/.test(blocked.data.error))
  check('même créneau : second rendez-vous refusé', (await call('agent', 'POST', '/api/crm/appointments', { contactId: contact.id, date: T0, start: '00:10', end: '00:40', commercialId: 'comb' })).status === 409)
  check('tableau de bord : comptes rendus à rédiger', (await call('comb', 'GET', '/api/crm/field/stats')).data.pendingReports >= 1 && (await call('comb', 'GET', R)).data.awaitingReport === true)
  check('notes privées enregistrées', (await call('comb', 'PATCH', R, { privateNotes: 'Secret commercial' })).data.privateNotes === 'Secret commercial')

  /* Règles de résultat (et rien n'est modifié si une règle refuse) */
  check('résultat sans compte rendu refusé', (await call('comb', 'PATCH', R, { stage: 'completed' })).status === 400)
  check('compte rendu trop court refusé', (await call('comb', 'PATCH', R, { stage: 'completed', meetingSummary: 'ok' })).status === 400)
  check('relance sans date refusée', (await call('comb', 'PATCH', R, { stage: 'follow_up', meetingSummary: 'ne doit pas rester' })).status === 400)
  check('refus : compte rendu non enregistré', (await call('comb', 'GET', R)).data.meetingSummary === '')
  check('relance dans le passé refusée', (await call('comb', 'PATCH', R, { stage: 'follow_up', followUpAt: day(-2) })).status === 400)
  check('perte sans motif refusée', (await call('comb', 'PATCH', R, { stage: 'lost', meetingSummary: 'Rencontre réalisée, client intéressé' })).status === 400)
  check('gagné sans e-mail refusé', (await call('comb', 'PATCH', R, { stage: 'won', sector: 'sante', meetingSummary: 'Rencontre réalisée, client intéressé', proposal: { saas: true } })).status === 400)
  check('gagné sans secteur refusé', (await call('comb', 'PATCH', R, { stage: 'won', email: 'clinique@client.test', meetingSummary: 'Rencontre réalisée, client intéressé', proposal: { saas: true } })).status === 400)
  check('gagné sans formule refusé', (await call('comb', 'PATCH', R, { stage: 'won', email: 'clinique@client.test', sector: 'sante', meetingSummary: 'Rencontre réalisée, client intéressé' })).status === 400)
  check('formule inconnue refusée', (await call('comb', 'PATCH', R, { stage: 'won', email: 'clinique@client.test', sector: 'sante', meetingSummary: 'Rencontre réalisée, client intéressé', proposal: { needsPlan: 'GOLD' } })).status === 400)
  check('gagné avec l’e-mail d’un compte interne refusé', (await call('comb', 'PATCH', R, { stage: 'won', email: 'agent@x.test', sector: 'sante', meetingSummary: 'Rencontre réalisée, client intéressé', proposal: { saas: true } })).status === 409)
  check('refus : toujours planifié', (await call('comb', 'GET', R)).data.salesStage === 'scheduled')
  const fu = await call('comb', 'PATCH', R, { stage: 'follow_up', followUpAt: D2, meetingSummary: 'Intéressé, devis à envoyer.', discoveredNeeds: 'Prise de rendez-vous en ligne' })
  check('relance planifiée', fu.status === 200 && fu.data.salesStage === 'follow_up' && fu.data.followUpAt === D2 && fu.data.status === 'completed')
  check('contact : intéressé', (await call('agent', 'GET', `/api/crm/contacts/${contact.id}`)).data.contact.status === 'interested')
  check('négociation', (await call('comb', 'PATCH', R, { stage: 'negotiation' })).data.salesStage === 'negotiation')
  const discussed = await call('comb', 'PATCH', R, { proposal: { offerCode: 'PRO' } })
  check('formule discutée en négociation (prix du catalogue)', discussed.status === 200 && discussed.data.proposal.offerCode === 'PRO' && discussed.data.proposal.offerPrice === 6445)
  check('CRM : voit la formule discutée', (await call('agent', 'GET', `/api/crm/appointments/${rdv.id}`)).data.proposal?.offerCode === 'PRO')
  const seenByCrm = (await call('agent', 'GET', `/api/crm/appointments/${rdv.id}`)).data
  check('CRM : étape, compte rendu et besoins visibles', seenByCrm.salesStage === 'negotiation' && seenByCrm.meetingSummary === 'Intéressé, devis à envoyer.' && seenByCrm.discoveredNeeds === 'Prise de rendez-vous en ligne')
  check('CRM : notes privées jamais transmises', !('privateNotes' in seenByCrm) && !JSON.stringify(seenByCrm).includes('Secret commercial'))
  check('CRM : agent notifié', (await call('agent', 'GET', '/api/notifications')).data.some((n) => n.meta?.appointmentId === rdv.id && /commercial/.test(n.title)))

  /* Conversion */
  const won = await call('comb', 'PATCH', R, { stage: 'won', email: 'Clinique@Client.test', sector: 'sante', company: 'Clinique Test', contactPerson: 'Dr Test', proposal: { saas: true, needsPlan: 'AVANCE', saasPrice: 1, monthlyTotal: 1 } })
  check('deal gagné : demande de compte créée', won.status === 200 && won.data.salesStage === 'won' && /^reg-/.test(won.data.convertedRegistrationId || ''))
  check('deal gagné : formule et prix calculés par la plateforme', won.data.proposal.saas === true && won.data.proposal.needsPlan === 'AVANCE' && won.data.proposal.monthlyTotal === 445 + 349 && won.data.actualEnd === null)
  check('deal gagné : formule figée', (await call('comb', 'PATCH', R, { proposal: { saas: true } })).status === 409)
  check('deal gagné : irréversible', (await call('comb', 'PATCH', R, { stage: 'lost', lostReason: 'x' })).status === 409)
  check('contact : réalisé', (await call('agent', 'GET', `/api/crm/contacts/${contact.id}`)).data.contact.status === 'completed')
  const regs = (await call('admin', 'GET', '/api/admin/registrations')).data
  const regList = (Array.isArray(regs) ? regs : regs.registrations || regs.rows || []).filter((r) => r.email === 'clinique@client.test')
  check('admin : une seule demande, rattachée au commercial', regList.length === 1 && regList[0].commercialId === 'comb' && regList[0].source === 'commercial')
  check('admin : formule choisie transmise', regList[0].commercialProposal?.monthlyTotal === 794 && regList[0].commercialProposal.needsPlan === 'AVANCE')
  check('admin : notifié du nouveau client', (await call('admin', 'GET', '/api/notifications')).data.some((n) => n.meta?.registrationId === regList[0].id))

  // Second rendez-vous pour le même prospect : pas de doublon.
    const second = (await call('agent', 'POST', '/api/crm/appointments', { contactId: contact.id, date: T0, start: '01:00', end: '01:30', commercialId: 'comb', meetingMode: 'online', requirements: 'Module paiements' })).data
  check('CRM : type de rencontre et besoins transmis', second.meetingMode === 'online' && (await call('comb', 'GET', `/api/crm/field/appointments/${second.id}`)).data.requirements === 'Module paiements')
  const won2 = await call('comb', 'PATCH', `/api/crm/field/appointments/${second.id}`, { stage: 'won', email: 'clinique@client.test', sector: 'sante', meetingSummary: 'Rencontre réalisée, client intéressé', proposal: { saas: true } })
  check('même e-mail : rattaché, aucun doublon', won2.status === 200 && won2.data.convertedRegistrationId === won.data.convertedRegistrationId)
  const regs2 = (await call('admin', 'GET', '/api/admin/registrations')).data
  check('toujours une seule demande', (Array.isArray(regs2) ? regs2 : regs2.registrations || regs2.rows || []).filter((r) => r.email === 'clinique@client.test').length === 1)
  check('autre commercial : conversion du même client refusée', await (async () => {
    await call('coma', 'PUT', '/api/crm/field/availability', { slots: [{ date: T0, start: '00:00', end: '23:59' }] })
    const third = (await call('agent', 'POST', '/api/crm/appointments', { contactId: contact.id, date: T0, start: '01:00', end: '01:30', commercialId: 'coma' })).data
    return (await call('coma', 'PATCH', `/api/crm/field/appointments/${third.id}`, { stage: 'won', email: 'clinique@client.test', sector: 'sante', meetingSummary: 'Rencontre réalisée, client intéressé', proposal: { saas: true } })).status === 409
  })())

  /* Mes clients et performance */
  let clients = (await call('comb', 'GET', '/api/crm/field/clients')).data.rows
  check('mes clients : client en attente de validation', clients.length === 1 && clients[0].status === 'En attente de validation ALLNEEDS' && clients[0].paymentStatus === null)
  check('autre commercial : ne voit pas ce client', (await call('coma', 'GET', '/api/crm/field/clients')).data.rows.length === 0 && (await call('coma', 'GET', `/api/crm/field/clients/${clients[0].id}`)).status === 404)
  const approved = await call('admin', 'POST', `/api/admin/registrations/${regList[0].id}/approve`, {})
  check('admin : demande validée', approved.status === 200 && Boolean(approved.data.organization?.id))
  clients = (await call('comb', 'GET', '/api/crm/field/clients')).data.rows
  check('mes clients : client actif', clients[0].status === 'Client actif' && clients[0].approvedAt)
  check('mes clients : dernière formule signée', clients[0].proposalLabel === 'Espace métier SaaS' && clients[0].proposal.monthlyTotal === 445)
  let stats = (await call('comb', 'GET', '/api/crm/field/stats')).data
  check('stats : 1 gagné (le rendez-vous perdu n’existe pas), conversion 100 %', stats.dealsWon >= 1 && stats.dealsLost === 0 && stats.conversionRate === 100)
  check('stats : pas d’objectif, pas de revenu sans abonnement', stats.target === null && stats.monthlyRevenue === 0 && stats.series.length === 6)

  /* Objectif fixé par l'administration */
  check('objectif : refusé pour un non-commercial', (await call('admin', 'PATCH', '/api/org/accounts/agent', { salesTarget: { monthlyDeals: 5 } })).status === 400)
  check('objectif : valeur invalide refusée', (await call('admin', 'PATCH', '/api/org/accounts/comb', { salesTarget: { monthlyDeals: 0 } })).status === 400)
  check('objectif : fixé par l’admin', (await call('admin', 'PATCH', '/api/org/accounts/comb', { salesTarget: { monthlyDeals: 4 } })).status === 200)
  check('objectif : le commercial ne peut pas le fixer', (await call('comb', 'PATCH', '/api/org/accounts/comb', { salesTarget: { monthlyDeals: 1 } })).status === 403)
  stats = (await call('comb', 'GET', '/api/crm/field/stats')).data
  check('stats : progression de l’objectif', stats.target === 4 && stats.targetProgress === Math.round((stats.wonThisMonth / 4) * 100))

  /* Le commercial ne peut pas s'affecter de rendez-vous ni toucher au CRM */
  check('commercial : liste des commerciaux refusée', (await call('comb', 'GET', `/api/crm/commercials?date=${D1}&start=10:00&end=11:00`)).status === 403)
  check('commercial : création de rendez-vous CRM refusée', (await call('comb', 'POST', '/api/crm/appointments', { contactId: contact.id, date: D2, start: '09:00', end: '10:00', commercialId: 'comb' })).status === 403)
  check('commercial : rendez-vous CRM refusé', (await call('comb', 'GET', `/api/crm/appointments/${rdv.id}`)).status === 403)
  check('commercial : abonnements SaaS refusés', (await call('comb', 'POST', '/api/saas/subscription/request', {})).status === 403)

  /* Zone de déplacement : le CRM confie au commercial le plus proche, capable d'arriver à temps */
  const D8 = day(8)
  const CASA = { label: 'Casablanca – Maârif', city: 'Casablanca', lat: 33.5731, lng: -7.6298, radiusKm: 20 }
  const RABAT = { label: 'Rabat – Agdal', city: 'Rabat', lat: 34.0209, lng: -6.8416, radiusKm: 30 }
  check('lieu : rayon invalide refusé', (await call('comc', 'PUT', '/api/crm/field/availability', { slots: [{ date: D8, start: '08:00', end: '18:00', place: { ...CASA, radiusKm: 0 } }] })).status === 400)
  check('lieu : nom requis', (await call('comc', 'PUT', '/api/crm/field/availability', { slots: [{ date: D8, start: '08:00', end: '18:00', place: { ...CASA, label: '' } }] })).status === 400)
  const casaSlots = await call('comc', 'PUT', '/api/crm/field/availability', { slots: [{ date: D8, start: '08:00', end: '18:00', place: CASA }] })
  check('lieu : enregistré avec le créneau', casaSlots.status === 200 && casaSlots.data.slots[0].place.label === CASA.label && casaSlots.data.slots[0].place.radiusKm === 20)
  await call('comd', 'PUT', '/api/crm/field/availability', { slots: [{ date: D8, start: '08:00', end: '18:00', place: RABAT }] })
  const mkContact = async (name, city, lat, lng) => (await call('admin', 'POST', '/api/crm/contacts', { databaseId: database.id, fullName: name, phone: `06${String(lat).replace('.', '').slice(0, 8)}`, city, lat, lng })).data
  const rabatClient = await mkContact('Cabinet Rabat', 'Rabat', 34.0150, -6.8300)
  const northClient = await mkContact('Clinique Ain Sebaa', 'Casablanca', 33.6050, -7.5300)
  const westClient = await mkContact('Cabinet Dar Bouazza', 'Casablanca', 33.5200, -7.8000)
  const pick = async (contactId, start, end, extra = '') => (await call('agent', 'GET', `/api/crm/commercials?date=${D8}&start=${start}&end=${end}&contactId=${contactId}${extra}`)).data
  let options = await pick(rabatClient.id, '10:00', '11:00')
  const row = (o, id) => o.rows.find((r) => r.id === id)
  check('client à Rabat : le commercial de Rabat est proposé en premier', options.recommendedId === 'comd' && options.rows[0].id === 'comd' && row(options, 'comd').distanceKm < 5)
  check('client à Rabat : le commercial de Casablanca est hors zone', row(options, 'comc').state === 'out_of_zone' && row(options, 'comc').distanceKm > 80)
  check('hors zone : affectation refusée', (await call('agent', 'POST', '/api/crm/appointments', { contactId: rabatClient.id, date: D8, start: '10:00', end: '11:00', commercialId: 'comc' })).status === 409)
  const north = await call('agent', 'POST', '/api/crm/appointments', { contactId: northClient.id, date: D8, start: '10:00', end: '11:00', commercialId: 'comc' })
  check('client au nord de Casablanca : confié au commercial de Casablanca', north.status === 201)
  options = await pick(westClient.id, '11:20', '12:20')
  check('client à l’ouest juste après : trajet impossible (≈ 27 km en 20 min)', row(options, 'comc').state === 'too_far' && row(options, 'comc').after === '11:00' && options.recommendedId === null)
  check('trajet impossible : affectation refusée', (await call('agent', 'POST', '/api/crm/appointments', { contactId: westClient.id, date: D8, start: '11:20', end: '12:20', commercialId: 'comc' })).status === 409)
  check('rendez-vous suivant trop proche : refusé aussi', row(await pick(westClient.id, '08:30', '09:30'), 'comc').state === 'too_far')
  const settingsNow = (await call('admin', 'GET', '/api/crm/settings')).data.settings.appointments
  check('vitesse de trajet : valeur invalide refusée', (await call('admin', 'PATCH', '/api/crm/settings', { section: 'appointments', values: { ...settingsNow, travelSpeedKmh: 500 } })).status === 400)
  check('vitesse de trajet : réglée par l’admin', (await call('admin', 'PATCH', '/api/crm/settings', { section: 'appointments', values: { ...settingsNow, travelSpeedKmh: 120 } })).status === 200)
  check('à 120 km/h le trajet tient en 20 min', row(await pick(westClient.id, '11:20', '12:20'), 'comc').state === 'available')
  await call('admin', 'PATCH', '/api/crm/settings', { section: 'appointments', values: { ...settingsNow, travelSpeedKmh: 40 } })
  options = await pick(westClient.id, '12:00', '13:00')
  check('avec une heure de battement : proposé, distance depuis le rendez-vous précédent', row(options, 'comc').state === 'available' && row(options, 'comc').from === 'previous' && Math.round(row(options, 'comc').distanceKm) === 27 && options.recommendedId === 'comc')
  const west = await call('agent', 'POST', '/api/crm/appointments', { contactId: westClient.id, date: D8, start: '12:00', end: '13:00', commercialId: 'comc' })
  check('enchaînement possible : confié', west.status === 201)
  check('rendez-vous en ligne : la distance ne compte pas', row(await pick(rabatClient.id, '15:00', '16:00', '&mode=online'), 'comc').state === 'available' && (await call('agent', 'POST', '/api/crm/appointments', { contactId: rabatClient.id, date: D8, start: '15:00', end: '16:00', meetingMode: 'online', commercialId: 'comc' })).status === 201)
  check('zone réduite qui exclurait un rendez-vous : refusée', (await call('comc', 'PUT', '/api/crm/field/availability', { slots: [{ date: D8, start: '08:00', end: '18:00', place: { ...CASA, radiusKm: 5 } }] })).status === 409)
  const before = (await call('agent', 'GET', `/api/crm/appointments/${north.data.id}`)).data
  check('CRM : réaffectation hors zone refusée', (await call('agent', 'PATCH', `/api/crm/appointments/${north.data.id}`, { city: 'Ailleurs', start: '10:30', end: '11:30', commercialId: 'comd' })).status === 409)
  const afterRefusal = (await call('agent', 'GET', `/api/crm/appointments/${north.data.id}`)).data
  check('refus : rendez-vous inchangé', afterRefusal.city === before.city && afterRefusal.start === before.start && afterRefusal.commercialId === 'comc')
  check('commercial sans lieu : pas de distance inventée', (await pick(northClient.id, '09:00', '10:00')).rows.filter((r) => r.id === 'coma' || r.id === 'comb').every((r) => r.distanceKm === undefined || r.distanceKm === null))

  /* Fin anticipée : clôturer la rencontre libère le reste du créneau */
  const hm = (d) => d.toLocaleTimeString('fr-FR', { timeZone: 'Africa/Casablanca', hour: '2-digit', minute: '2-digit', hour12: false })
  const nowHm = hm(new Date())
  if (nowHm > '00:20' && nowHm < '22:40') {
    const at = (min) => hm(new Date(Date.now() + min * 60000))
    await call('comc', 'PUT', '/api/crm/field/availability', { slots: [{ date: T0, start: '00:00', end: '23:59', place: CASA }, { date: D8, start: '08:00', end: '18:00', place: CASA }] })
    const live = await call('agent', 'POST', '/api/crm/appointments', { contactId: northClient.id, date: T0, start: at(-10), end: at(50), commercialId: 'comc' })
    check('rendez-vous en cours créé', live.status === 201)
    const later = async () => (await call('agent', 'GET', `/api/crm/commercials?date=${T0}&start=${at(5)}&end=${at(35)}&contactId=${northClient.id}`)).data.rows.find((r) => r.id === 'comc').state
    check('pendant la rencontre : le commercial est occupé', (await later()) === 'busy')
    await call('comc', 'POST', `/api/crm/field/appointments/${live.data.id}/start`, {})
    const closed = await call('comc', 'PATCH', `/api/crm/field/appointments/${live.data.id}`, { stage: 'completed', meetingSummary: 'Présentation faite, devis à préparer.' })
    check('clôture anticipée : heure réelle de fin enregistrée', closed.status === 200 && closed.data.actualEnd && closed.data.actualEnd < closed.data.end && closed.data.finishedAt)
    check('clôture anticipée : le reste du créneau est de nouveau disponible', (await later()) === 'available')
  } else console.log('(fin anticipée non testée à cette heure)')

  /* Persistance, et revenu calculé sur un abonnement réel du client */
  const orgId = approved.data.organization.id
  backend.kill()
  await new Promise((done) => backend.once('exit', done))
  const dbFile = JSON.parse(readFileSync(join(dir, 'db.json'), 'utf8'))
  const startDate = new Date(Date.now() - 40 * 86400000).toISOString()
  dbFile.saasSubscriptions = [...(dbFile.saasSubscriptions || []), { id: 'ssub-test', orgId, organizationId: orgId, planCode: 'SAAS', planName: 'SaaS ALLNEEDS', price: 445, currency: 'MAD', period: 'mois', status: 'active', startDate, approvedAt: startDate, createdAt: startDate, updatedAt: startDate }]
  writeFileSync(join(dir, 'db.json'), JSON.stringify(dbFile))
  backend = startBackend()
  await waitHealthy()
  const after = (await call('comb', 'GET', `/api/crm/field/appointments/${rdv.id}`)).data
  check('persistance : résultat, notes privées et conversion conservés', after.salesStage === 'won' && after.privateNotes === 'Secret commercial' && after.convertedRegistrationId === won.data.convertedRegistrationId)
  stats = (await call('comb', 'GET', '/api/crm/field/stats')).data
  check('revenu : abonnement actif du client', stats.monthlyRevenue === 445 && stats.recurringRevenue === 445 && stats.revenueGenerated >= 445)
  const client = (await call('comb', 'GET', `/api/crm/field/clients/${clients[0].id}`)).data
  check('client : formule, statut et renouvellement', client.plan === 'SaaS ALLNEEDS' && client.subscriptionStatus === 'active' && client.renewalDate > new Date().toISOString() && client.subscriptions.length === 1)
  check('client : coordonnées CRM non modifiables par le commercial', (await call('comb', 'PATCH', `/api/crm/field/clients/${clients[0].id}`, { company: 'x' })).status === 404)
  backend.kill()
  console.log(`OK commercial terrain : ${checks} vérifications.`)
} finally {
  backend.kill()
  rmSync(dir, { recursive: true, force: true })
}
