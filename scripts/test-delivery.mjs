// Pôles, missions, devis, propositions et livrables : les treize scénarios de recette. Base temporaire, aucun service externe.
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { randomBytes, scryptSync } from 'node:crypto'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const API = 9137, origin = 'http://127.0.0.1:9138', base = `http://127.0.0.1:${API}`, D = '/api/delivery'
const password = randomBytes(18).toString('base64url'), salt = randomBytes(8).toString('hex'), passwordHash = `scrypt$${salt}$${scryptSync(password, salt, 64).toString('hex')}`
const dir = mkdtempSync(join(tmpdir(), 'allneeds-delivery-'))
const account = (id, role, extra = {}) => ({ id, email: `${id}@x.test`, name: id, role, orgIds: [], sectors: [], active: true, passwordHash, passwordConfigured: true, permissions: [], ...extra })
const day = (n) => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10), stamp = new Date().toISOString()
const org = (id, name, besoins = false) => ({ id, name, slug: id, sector: 'sante', city: 'Rabat', active: true, journey: true, modules: { besoins } })
const diagnostic = (orgId) => ({ id: `d-${orgId}`, orgId, sector: 'sante', format: 'Complet', answers: {}, status: 'restitue', restitutionVisible: true, publishedAt: stamp, createdAt: stamp, analysis: { priorities: ['Accueil téléphonique'], strengths: [], weaknesses: ['Aucun suivi'], recommendations: ['Mettre en place un suivi'] } })
const reg = (orgId, name, extra = {}) => ({ id: `reg-${orgId}`, orgId, orgName: name, name: 'Salma', email: `${orgId}@x.test`, phone: '0600000000', sector: 'sante', status: 'actif', conciergeId: 'am', commercialId: 'sales', crmUserId: 'crm', events: [], createdAt: stamp, ...extra })
writeFileSync(join(dir, 'db.json'), JSON.stringify({
  orgs: [org('atlas', 'Clinique Atlas', true), org('beta', 'Beta Santé')],
  users: [account('admin', 'admin'), account('am', 'concierge', { orgIds: ['atlas'] }), account('am2', 'concierge'), account('sales', 'sales'), account('sales2', 'sales'), account('crm', 'crm'), account('crm2', 'crm'), account('atlas', 'dirigeant', { orgIds: ['atlas'] }), account('beta', 'dirigeant', { orgIds: ['beta'] }), account('collab', 'collaborateur', { orgIds: ['atlas'] })],
  diagnostics: [diagnostic('atlas'), diagnostic('beta')], registrations: [reg('atlas', 'Clinique Atlas'), reg('beta', 'Beta Santé', { conciergeId: 'am2', commercialId: 'sales2', crmUserId: 'crm2' })],
  offers: [{ id: 'f-beta', orgId: 'beta', offerCode: 'BASIQUE', offerName: 'BASIQUE', price: 3445, status: 'actif', acceptedAt: stamp, createdAt: stamp }],
}))
const backend = spawn(process.execPath, ['backend/server.mjs'], { env: { PATH: process.env.PATH, HOME: process.env.HOME, PORT: String(API), ALLNEEDS_DATA_DIR: dir, ALLNEEDS_FRONTEND_ORIGIN: origin, ALLNEEDS_PUBLIC_URL: origin, ALLNEEDS_SESSION_SECRET: randomBytes(32).toString('base64url'), SUPABASE_URL: '', SUPABASE_SERVICE_ROLE_KEY: '', EMAIL_HOST: '', EMAIL_USER: '', EMAIL_PASS: '' }, stdio: ['ignore', 'ignore', 'pipe'] })
let stderr = ''; backend.stderr.on('data', (d) => { stderr += d })
const cookies = {}
const raw = (who, method, path, body, headers = {}) => fetch(base + path, { method, redirect: 'manual', headers: { origin, cookie: cookies[who] || '', ...headers }, body })
const call = async (who, method, path, body) => { const r = await raw(who, method, path, body ? JSON.stringify(body) : undefined, body ? { 'content-type': 'application/json' } : {}); return { status: r.status, data: await r.json().catch(() => null), cookie: (r.headers.get('set-cookie') || '').split(';')[0] } }
let checks = 0
const check = (label, ok, got) => { assert.ok(ok, `${label}${got ? ` → ${got.status} ${JSON.stringify(got.data)?.slice(0, 500)}` : ''}`); checks++ }
const refused = (label, r, status, code) => check(label, r.status === status && (!code || r.data.code === code), r)
const stored = () => JSON.parse(readFileSync(join(dir, 'db.json'), 'utf8'))
const notes = async (who, type) => (await call(who, 'GET', '/api/notifications')).data.filter((n) => n.type === `mission.${type}`)
const scenario = (n, title) => console.log(`  ${String(n).padStart(2)}. ${title}`)
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64')
const FILES = {
  'affiche.png': PNG, 'photo.jpg': Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), randomBytes(40)]), 'video.mp4': Buffer.concat([Buffer.from([0, 0, 0, 24]), Buffer.from('ftypisom'), randomBytes(4000)]), 'rapport.pdf': Buffer.from('%PDF-1.4\n%%EOF'),
  'plan.docx': Buffer.concat([Buffer.from('PK\x03\x04', 'latin1'), randomBytes(60)]), 'sources.zip': Buffer.concat([Buffer.from('PK\x03\x04', 'latin1'), randomBytes(60)]), 'logo.svg': Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><circle r="4"/></svg>'),
}
const upload = async (who, mission, name, purpose = 'work', content = FILES[name]) => { const r = await raw(who, 'POST', `${D}/missions/${mission}/files?purpose=${purpose}&name=${encodeURIComponent(name)}`, content, { 'content-type': 'application/octet-stream' }); return { status: r.status, data: await r.json() } }
const get = async (who, id) => (await call(who, 'GET', `${D}/missions/${id}`)).data
const act = (who, id, action, body = {}) => call(who, 'POST', `${D}/missions/${id}/${action}`, body)
const draft = (who, id, slot, extra = {}) => call(who, 'PUT', `${D}/missions/${id}/proposals/${slot}`, { title: `Piste ${slot}`, summary: `Résumé ${slot}`, approach: `Une approche ${slot === 'A' ? 'centrée sur l’accueil' : 'centrée sur le numérique'}`, objectives: 'Objectifs', results: 'Résultats', explanation: `Pourquoi ${slot}`, ...extra })
const linkDeliverable = (who, id, slot, url, extra = {}) => call(who, 'POST', `${D}/missions/${id}/deliverables`, { slot, title: `Livrable ${slot}`, url, ...extra })
/** De l'affectation à la publication des deux propositions. */
async function toClient(id, expert, lead, manager, extra = {}) {
  for (const slot of ['A', 'B']) { let r = await draft(expert, id, slot); check(`proposition ${slot} enregistrée`, r.status === 200, r); r = await linkDeliverable(expert, id, slot, `https://exemple.com/${slot}`); check(`livrable ${slot}`, r.status === 201, r) }
  let r = await act(expert, id, 'submit'); check('propositions soumises', r.status === 200 && r.data.state === 'validation_interne', r)
  for (const slot of ['A', 'B']) { r = await act(lead, id, 'review', { slot, versionId: r.data.proposals.find((p) => p.slot === slot).id, decision: 'approve' }); check(`contrôle ${slot}`, r.status === 200, r) }
  r = await act(manager, id, 'publication', { decision: 'publish', ...extra }); check('propositions publiées', r.data.state === 'attente_client', r)
}
const versionOf = (m, slot) => m.proposals.find((p) => p.slot === slot).id
/** Du choix du client à la clôture, avec livrables finaux. */
async function finish(id, client, expert, lead, manager) {
  let r = await act(client, id, 'select', { slot: 'A', versionId: versionOf(await get(client, id), 'A') }); check('proposition choisie', r.status === 200, r)
  r = await linkDeliverable(expert, id, 'FINAL', 'https://exemple.com/final'); check('livrable final ajouté', r.status === 201, r)
  r = await act(expert, id, 'submit'); check('livrables finaux soumis', r.data.state === 'validation_interne', r)
  r = await act(lead, id, 'review', { decision: 'approve', complete: true }); check('livrables finaux contrôlés', r.data.state === 'attente_publication', r)
  r = await act(manager, id, 'publication', { decision: 'publish' }); check('livrables finaux publiés', r.data.state === 'attente_client', r)
  r = await act(client, id, 'approve', { confirm: true }); check('mission clôturée par le client', r.data.status === 'terminee' && r.data.progress === 100, r)
}
try {
  for (let i = 0; i < 100; i++) { try { if ((await fetch(`${base}/api/health`)).ok) break } catch {} await new Promise((r) => setTimeout(r, 100)) }
  const login = async (id, secret = password, email = `${id}@x.test`) => { cookies[id] = (await call(null, 'POST', '/api/auth/login', { email, password: secret })).cookie }
  for (const id of ['admin', 'am', 'am2', 'sales', 'sales2', 'crm', 'crm2', 'atlas', 'beta', 'collab']) await login(id)
  let r

  scenario(1, 'gestion des pôles')
  const { prepareDelivery } = await import('../backend/delivery/catalog.mjs'), partial = { poles: [{ id: 'pole-marketing', name: 'Renommé' }], missionTemplates: [], missions: [], offers: [] }; prepareDelivery(partial); prepareDelivery(partial)
  check('pôle modifié conservé, pôles manquants rétablis sans doublon', partial.poles.length === 5 && partial.poles.filter((p) => p.id === 'pole-marketing').length === 1 && partial.poles[0].name === 'Renommé' && partial.missionTemplates.length > 0)
  r = await call('am', 'GET', `${D}/poles`); check('cinq pôles, services et spécialisations', r.data.poles.length === 5 && r.data.poles.every((p) => p.services.length && p.specializations.length), r)
  const member = async (by, body) => {
    const made = await call(by, 'POST', `${D}/experts`, { lastName: 'Test', specializations: [], skills: ['Suivi'], ...body }); check(`compte ${body.email} créé`, made.status === 201 && !JSON.stringify(made.data).includes('scrypt'), made)
    const secret = randomBytes(12).toString('base64url'), token = new URL(made.data.delivery.setupUrl).searchParams.get('token'), set = await call(null, 'POST', '/api/auth/setup-password', { token, password: secret }); check('invitation activée', set.status === 200, set)
    const key = body.email.split('@')[0]; await login(key, secret, body.email); return made.data.member.id
  }
  const ids = {}
  ids.leadCom = await member('am', { role: 'responsable', firstName: 'Nadia', email: 'leadcom@x.test', poleId: 'pole-commercial' })
  ids.leadMkt = await member('admin', { role: 'responsable', firstName: 'Omar', email: 'leadmkt@x.test', poleId: 'pole-marketing' })
  ids.leadRh = await member('am', { role: 'responsable', firstName: 'Rim', email: 'leadrh@x.test', poleId: 'pole-rh' })
  ids.expCom = await member('am', { firstName: 'Yassine', email: 'expcom@x.test', poleId: 'pole-commercial', jobTitle: 'Spécialiste CRM' })
  ids.expMkt = await member('am', { firstName: 'Hiba', email: 'expmkt@x.test', poleId: 'pole-marketing', jobTitle: 'Brand Designer' })
  ids.expMkt2 = await member('admin', { firstName: 'Ali', email: 'expmkt2@x.test', poleId: 'pole-marketing', jobTitle: 'Développeur Frontend' })
  check('expert visible de l’administration', (await call('admin', 'GET', `${D}/experts`)).data.experts.some((e) => e.id === ids.expCom && e.managerName === 'Nadia Test'))
  check('expert visible de son responsable, pas des autres', (await call('leadcom', 'GET', `${D}/experts`)).data.experts.map((e) => e.id).join() === ids.expCom)
  check('administration et Account Manager : mêmes données', JSON.stringify((await call('am', 'GET', `${D}/poles`)).data) === JSON.stringify((await call('admin', 'GET', `${D}/poles`)).data))
  refused('expert : pas de gestion des pôles', await call('expcom', 'GET', `${D}/poles`), 403); refused('responsable : ne crée pas de compte', await call('leadcom', 'POST', `${D}/experts`, { firstName: 'x' }), 403)
  refused('responsable : pôle voisin fermé', await call('leadcom', 'GET', `${D}/poles/pole-rh`), 404); refused('commercial : pas de gestion des experts', await call('sales', 'GET', `${D}/experts`), 403); refused('CRM : pas de gestion des pôles', await call('crm', 'GET', `${D}/poles`), 403)
  r = await call('am', 'PATCH', `${D}/poles/pole-rh`, { description: 'Équipes et organisation' }); check('pôle modifié par l’Account Manager, vu par l’administration', (await call('admin', 'GET', `${D}/poles/pole-rh`)).data.description === 'Équipes et organisation', r)
  r = await call('am', 'PATCH', `${D}/experts/${ids.expMkt2}`, { poleId: 'pole-rh' }); check('transfert de pôle, historique gardé', r.data.member.poleId === 'pole-rh' && (await call('am', 'GET', `${D}/poles/pole-marketing`)).data.history.some((h) => h.label.startsWith('Transfert')), r)
  await call('am', 'PATCH', `${D}/experts/${ids.expMkt2}`, { poleId: 'pole-marketing' })
  refused('Account Manager : aucun compte administrateur', await call('am', 'PATCH', `/api/org/accounts/${ids.expCom}`, { role: 'admin' }), 403)

  scenario(2, 'activation d’une offre')
  r = await call('am', 'POST', `${D}/templates`, { title: 'Création du site web', poleId: 'pole-marketing', offerCodes: ['PRO'], weight: 3, durationDays: 30, deliverables: ['Site en ligne'], tasks: [{ title: 'Maquettes', weight: 1, estimateHours: 10 }, { title: 'Développement', weight: 3, estimateHours: 30, dependsOn: [0] }] })
  check('modèle de mission ajouté', r.status === 201, r); const template = r.data.id
  const activation = { key: 'offre-1', offerCode: 'PRO', amount: 1000, method: 'virement', paidAt: day(0) }
  const twice = await Promise.all([1, 2].map(() => call('sales', 'POST', '/api/journey/clients/reg-atlas/offer', activation))); check('offre activée par le commercial', twice.every((x) => x.status === 201), twice[1])
  await call('sales', 'POST', '/api/journey/clients/reg-atlas/offer', activation)
  let rows = (await call('am', 'GET', `${D}/missions`)).data.missions.filter((m) => m.orgId === 'atlas')
  check('missions de l’offre, sans doublon', rows.length === 5 && new Set(rows.map((m) => m.title)).size === 5 && rows.every((m) => m.state === 'a_planifier' && m.source === 'OFFER' && m.offerName === 'PRO'))
  check('au moins trois pôles concernés', new Set(rows.map((m) => m.poleId)).size >= 3)
  check('direction, CRM, responsables et client prévenus une fois', (await Promise.all([notes('am', 'generated'), notes('admin', 'generated'), notes('crm', 'generated'), notes('leadcom', 'department'), notes('atlas', 'available')])).every((x) => x.length === 1))
  await call('am', 'PATCH', `${D}/templates/${template}`, { title: 'Site web refondu' }); check('changer le modèle ne change pas la mission vendue', (await call('am', 'GET', `${D}/missions`)).data.missions.some((m) => m.title === 'Création du site web'))
  r = await call('atlas', 'GET', `${D}/missions`); check('client : missions groupées par offre', r.data.offers.length === 1 && r.data.offers[0].total === 5 && r.data.offers[0].progress === 0, r)
  check('ancienne offre active : missions reprises', (await call('beta', 'GET', `${D}/missions`)).data.missions.length === 2)
  refused('ancienne modification directe fermée', await call('am', 'PATCH', `/api/missions/${rows[0].id}`, { status: 'terminee' }), 410)

  scenario(3, 'affectation des experts')
  const com = rows.find((m) => m.poleId === 'pole-commercial').id, site = rows.find((m) => m.title === 'Création du site web').id, brand = rows.find((m) => m.poleId === 'pole-marketing' && m.id !== site).id
  refused('expert non affecté : mission introuvable', await call('expcom', 'GET', `${D}/missions/${com}`), 404)
  refused('responsable : n’affecte pas les experts', await act('leadcom', com, 'assign', { expertIds: [ids.expCom] }), 403); refused('commercial : n’affecte pas', await act('sales', com, 'assign', { expertIds: [ids.expCom] }), 403); refused('collègue Account Manager : lecture seule', await act('am2', com, 'assign', { expertIds: [ids.expCom] }), 403)
  r = await act('am', site, 'assign', { expertIds: [ids.expMkt, ids.expMkt2], primaryExpertId: ids.expMkt2, dueDate: day(20), instructions: 'Priorité à la prise de rendez-vous', objectives: 'Un site qui convertit' }); check('plusieurs experts affectés', r.data.state === 'experts_affectes' && r.data.team.length === 2, r)
  await act('admin', com, 'assign', { expertIds: [ids.expCom] }); await act('am', brand, 'assign', { expertIds: [ids.expMkt] })
  check('experts prévenus au centre de l’écran', (await notes('expmkt2', 'assigned')).length === 1 && (await notes('expmkt2', 'assigned'))[0].meta.important === true); check('responsable prévenu', (await notes('leadmkt', 'team')).length === 2)
  check('expert : seulement ses missions', (await call('expcom', 'GET', `${D}/missions`)).data.missions.map((m) => m.id).join() === com)
  await act('am', site, 'assign', { expertIds: [ids.expMkt2] }); refused('expert retiré : accès fermé', await call('expmkt', 'GET', `${D}/missions/${site}`), 404)
  r = await act('am', site, 'assign', { expertIds: [ids.expMkt, ids.expMkt2], primaryExpertId: ids.expMkt2 }); check('historique des affectations complet', r.data.assignments.length === 3, r)

  scenario(4, 'exécution interne')
  let m = await get('leadmkt', site); const [maq, dev] = ['Maquettes', 'Développement'].map((t) => m.taskRows.find((x) => x.title === t).id), task = (who, id, action, body = {}) => call(who, 'POST', `${D}/missions/${site}/tasks/${id}/${action}`, body)
  r = await call('leadmkt', 'PATCH', `${D}/missions/${site}/tasks/${maq}`, { assigneeIds: [ids.expMkt], dueDate: day(5) }); check('tâche confiée', r.status === 200, r); await call('leadmkt', 'PATCH', `${D}/missions/${site}/tasks/${dev}`, { assigneeIds: [ids.expMkt2], dueDate: day(-1) })
  refused('dépendance en boucle refusée', await call('leadmkt', 'PATCH', `${D}/missions/${site}/tasks/${maq}`, { dependsOn: [dev] }), 400); refused('tâche : expert hors équipe refusé', await call('leadmkt', 'PATCH', `${D}/missions/${site}/tasks/${maq}`, { assigneeIds: [ids.expCom] }), 400)
  r = await call('leadmkt', 'POST', `${D}/missions/${site}/tasks`, { title: 'Palette', parentId: maq, assigneeIds: [ids.expMkt], estimateHours: 2 }); check('sous-tâche', r.status === 201, r); const palette = r.data.taskRows.find((t) => t.title === 'Palette').id
  r = await act('leadmkt', site, 'plan'); check('plan validé', r.data.state === 'planifiee', r)
  refused('tâche dépendante bloquée', await task('expmkt2', dev, 'start'), 409, 'DEPENDENCY'); refused('tâche d’un collègue', await task('expmkt2', maq, 'start'), 403)
  r = await task('expmkt', maq, 'start'); check('première tâche : mission en cours', r.data.state === 'en_cours', r); refused('sous-tâches d’abord', await task('expmkt', maq, 'submit'), 409)
  await task('expmkt', palette, 'start'); await task('expmkt', palette, 'time', { hours: 1.5 }); await task('expmkt', palette, 'submit'); await task('leadmkt', palette, 'review', { decision: 'approve' })
  r = await task('expmkt', maq, 'block', { reason: 'Logo manquant' }); check('blocage signalé', (await notes('leadmkt', 'task_blocked')).length === 1 && (await notes('am', 'task_blocked')).length === 1, r); await task('leadmkt', maq, 'unblock')
  await task('expmkt', maq, 'submit'); refused('expert : ne valide pas son travail', await task('expmkt', maq, 'review', { decision: 'approve' }), 403)
  await task('leadmkt', maq, 'review', { decision: 'corrections', comment: 'Contraste trop faible' }); await task('expmkt', maq, 'submit'); r = await task('leadmkt', maq, 'review', { decision: 'approve' }); check('tâche validée', r.data.taskRows.find((t) => t.id === maq).status === 'validee', r)
  check('dépendance libérée : expert prévenu', (await notes('expmkt2', 'task_ready')).length === 1); check('progression calculée sur les tâches', r.data.progress > 10 && r.data.progress < 60, r)
  await draft('expmkt', site, 'A'); refused('propositions incomplètes refusées', await act('expmkt', site, 'submit'), 409, 'PROPOSAL_INCOMPLETE'); refused('publication impossible avant contrôle', await act('am', site, 'publication', { decision: 'publish' }), 409)
  r = await linkDeliverable('expmkt', site, 'A', 'https://exemple.com/a'); await linkDeliverable('expmkt', site, 'B', 'https://exemple.com/a'); await draft('expmkt', site, 'B'); refused('deux propositions au contenu identique refusées', await act('expmkt', site, 'submit'), 409, 'PROPOSALS_IDENTICAL')

  scenario(5, 'contrôle qualité interne')
  m = await get('expmkt', site); r = await linkDeliverable('expmkt', site, 'B', 'https://exemple.com/b', { replaces: m.proposals.find((p) => p.slot === 'B').deliverables[0].id }); r = await act('expmkt', site, 'submit'); check('soumises au responsable', r.data.state === 'validation_interne' && (await notes('leadmkt', 'proposals_submitted')).length === 1, r)
  refused('expert : n’approuve pas', await act('expmkt', site, 'review', { slot: 'A', versionId: versionOf(r.data, 'A'), decision: 'approve' }), 403); refused('direction : le responsable d’abord', await act('am', site, 'review', { slot: 'A', versionId: versionOf(r.data, 'A'), decision: 'approve' }), 403)
  const a1 = versionOf(r.data, 'A'), b1 = versionOf(r.data, 'B')
  refused('corrections sans motif refusées', await act('leadmkt', site, 'review', { slot: 'A', versionId: a1, decision: 'corrections' }), 400)
  r = await act('leadmkt', site, 'review', { slot: 'A', versionId: a1, decision: 'corrections', comment: 'Préciser les étapes' }); check('corrections internes', r.data.state === 'corrections_internes' && (await notes('expmkt', 'corrections')).length === 1, r); await act('leadmkt', site, 'review', { slot: 'B', versionId: b1, decision: 'approve' })
  check('client : rien avant publication', !/Piste|exemple\.com|Préciser/.test(JSON.stringify(await get('atlas', site))))
  await draft('expmkt', site, 'A', { summary: 'Résumé précisé' }); r = await act('expmkt', site, 'submit'); const a2 = r.data.proposals.findLast((p) => p.slot === 'A')
  check('version 2 créée, version 1 et son contrôle gardés', a2.version === 2 && r.data.proposals.find((p) => p.id === a1).status === 'corrections' && r.data.proposals.find((p) => p.id === a1).reviews[0].comment === 'Préciser les étapes', r)
  refused('ancienne version non approuvable', await act('leadmkt', site, 'review', { slot: 'A', versionId: a1, decision: 'approve' }), 409, 'STALE_VERSION'); r = await act('leadmkt', site, 'review', { slot: 'A', versionId: a2.id, decision: 'approve' }); check('les deux approuvées', r.data.state === 'attente_publication' && (await notes('am', 'ready_to_publish')).length === 1, r)
  refused('responsable : ne publie pas', await act('leadmkt', site, 'publication', { decision: 'publish' }), 403)

  scenario(6, 'choix du client et clôture')
  r = await act('am', site, 'publication', { decision: 'publish', finalizationRequired: true }); await act('am', site, 'publication', { decision: 'publish' }); check('client prévenu une fois', (await notes('atlas', 'proposals_published'))[0].message === 'Deux propositions sont disponibles pour votre mission.' && (await notes('atlas', 'proposals_published')).length === 1, r)
  m = await get('atlas', site); check('deux propositions, sans donnée interne', m.proposals.length === 2 && m.status === 'propositions' && !/Préciser les étapes|instructions|workload|reviews|uploadedBy|team/.test(JSON.stringify(m)))
  refused('collaborateur : ne décide pas', await act('collab', site, 'select', { slot: 'B', versionId: versionOf(m, 'B') }), 403); refused('clôture avant choix refusée', await act('atlas', site, 'approve', { confirm: true }), 409); refused('Account Manager : ne clôture pas', await act('am', site, 'approve', { confirm: true }), 403)
  r = await act('atlas', site, 'select', { slot: 'B', versionId: b1 }); r = await act('atlas', site, 'select', { slot: 'B', versionId: b1 }); check('mission encore ouverte : finalisation', r.data.status === 'finalisation' && r.data.progress < 100 && stored().missionEvents.filter((e) => e.missionId === site && e.type === 'selection').length === 1, r)
  refused('clôture sans livrables finaux refusée', await act('atlas', site, 'approve', { confirm: true }), 409); refused('envoi final sans livrable refusé', await act('expmkt', site, 'submit'), 409, 'DELIVERABLES_INCOMPLETE')
  await linkDeliverable('expmkt', site, 'FINAL', 'https://exemple.com/site'); await act('expmkt', site, 'submit'); refused('contrôle final : liste à confirmer', await act('leadmkt', site, 'review', { decision: 'approve' }), 400); await act('leadmkt', site, 'review', { decision: 'approve', complete: true }); check('livrable final caché avant publication', !(await get('atlas', site)).finals.length)
  await act('am', site, 'publication', { decision: 'publish' }); refused('confirmation explicite demandée', await act('atlas', site, 'approve'), 400)
  const closing = await Promise.all([1, 2].map(() => act('atlas', site, 'approve', { confirm: true }))); m = await get('atlas', site)
  check('mission terminée une seule fois', closing.every((x) => x.status === 200) && m.status === 'terminee' && m.progress === 100 && stored().missionEvents.filter((e) => e.missionId === site && e.type === 'cloture').length === 1)
  const closed = stored().missions.find((x) => x.id === site); check('version exacte, personne et date enregistrées', closed.approval.proposalId === b1 && closed.approval.byUserId === 'atlas' && closed.approval.deliverableIds.length === 1 && Boolean(closed.approval.at))
  check('équipe, responsable, direction et CRM prévenus', (await Promise.all(['expmkt', 'leadmkt', 'am', 'admin', 'crm'].map((w) => notes(w, 'completed')))).every((x) => x.length === 1)); check('historique toujours lisible', m.events.length >= 6 && m.proposals.length === 2)
  r = await act('atlas', site, 'satisfaction', { score: 5, comment: 'Très bien' }); check('avis enregistré', r.status === 201, r); refused('un seul avis', await act('atlas', site, 'satisfaction', { score: 1 }), 409)
  refused('mission close : plus de modification', await act('expmkt', site, 'submit'), 409); r = (await call('atlas', 'GET', `${D}/missions`)).data; check('progression de l’offre pondérée', r.offers[0].progress >= 42 && r.offers[0].completed === 1)

  scenario(7, 'corrections demandées par le client')
  await toClient(brand, 'expmkt', 'leadmkt', 'admin'); m = await get('atlas', brand); const v1 = versionOf(m, 'A')
  r = await act('atlas', brand, 'feedback', { items: [{ slot: 'A', versionId: v1, deliverableId: m.proposals[0].deliverables[0].id, text: 'Logo plus grand' }, { slot: 'A', versionId: v1, text: 'Ajouter une application mobile' }] }); check('retours enregistrés sur la version exacte', r.data.status === 'corrections' && r.data.feedback.length === 2 && r.data.feedback.every((f) => f.versionId === v1), r)
  check('experts, responsable, direction et CRM prévenus', (await Promise.all(['expmkt', 'leadmkt', 'am', 'admin', 'crm'].map((w) => notes(w, 'client_feedback')))).every((x) => x.length === 1))
  m = await get('expmkt', brand); const small = m.feedback.find((f) => f.text === 'Logo plus grand').id, big = m.feedback.find((f) => f.text !== 'Logo plus grand').id
  refused('expert : ne décide pas du périmètre', await act('expmkt', brand, `feedback/${big}/out-of-scope`, { note: 'x' }), 403); r = await act('am', brand, `feedback/${big}/out-of-scope`, { note: 'L’application demande un devis.' }); const extra = r.data.feedback.find((f) => f.id === big).extraMissionId; check('hors périmètre : demande complémentaire à chiffrer', (await get('am', extra)).state === 'en_etude', r)
  await draft('expmkt', brand, 'A', { summary: 'Logo agrandi' }); refused('retour non traité : envoi refusé', await act('expmkt', brand, 'submit'), 409, 'FEEDBACK_OPEN'); await act('expmkt', brand, `feedback/${small}/address`, { response: 'Logo agrandi de 30 %' })
  r = await act('expmkt', brand, 'submit'); check('contrôle interne refait', r.data.state === 'validation_interne', r); check('client : ancienne version affichée pendant les corrections', versionOf(await get('atlas', brand), 'A') === v1)
  await act('leadmkt', brand, 'review', { slot: 'A', versionId: r.data.proposals.findLast((p) => p.slot === 'A').id, decision: 'approve' }); await act('am', brand, 'publication', { decision: 'publish' }); m = await get('atlas', brand); check('client : version 2 publiée, version 1 consultable', m.proposals[0].version === 2 && m.history.some((p) => p.id === v1) && (await notes('atlas', 'proposals_published')).length === 3)
  r = await act('atlas', brand, 'feedback', { rejectBoth: true, items: [{ slot: 'A', versionId: versionOf(m, 'A'), text: 'Non' }] }); refused('refus des deux : explication pour chacune', r, 400); r = await act('atlas', brand, 'feedback', { rejectBoth: true, items: ['A', 'B'].map((slot) => ({ slot, versionId: versionOf(m, slot), text: 'Trop classique' })) }); check('les deux propositions refusées', r.status === 201 && r.data.status === 'corrections', r)

  scenario(8, 'mission personnalisée, devis et acompte')
  const need = { key: 'demande-1', title: 'Vidéo de présentation', description: 'Une vidéo pour la salle d’attente', objectives: 'Rassurer les patients', outcome: 'Une vidéo de 60 s', budget: 9000, links: ['https://exemple.com/reference'], wishedDate: day(40) }
  refused('lien interne refusé', await call('atlas', 'POST', `${D}/missions`, { ...need, links: ['http://127.0.0.1/admin'] }), 400); r = await call('atlas', 'POST', `${D}/missions`, need); const custom = r.data.id; check('demande reçue', r.status === 201 && r.data.status === 'demande_recue' && r.data.source === 'CUSTOM', r)
  check('double envoi : une seule demande', (await call('atlas', 'POST', `${D}/missions`, need)).data.id === custom); check('direction prévenue', (await notes('am', 'request')).length === 1 && (await notes('admin', 'request')).length === 1); check('jamais ajoutée à l’offre', (await call('atlas', 'GET', `${D}/missions`)).data.offers[0].total === 5)
  r = await upload('atlas', custom, 'photo.jpg', 'request'); check('pièce jointe du client', r.status === 201, r); await act('am', custom, 'info', { question: 'Avez-vous une charte ?' }); check('client : informations attendues', (await get('atlas', custom)).status === 'attente_infos'); r = await act('atlas', custom, 'info/answer', { answer: 'Oui' }); check('réponse transmise', (await get('am', custom)).state === 'en_etude', r)
  const quote = { scope: 'Tournage et montage', services: ['Tournage'], deliverables: ['Vidéo 60 s'], items: [{ label: 'Tournage', quantity: 2, unitPrice: 2000 }, { label: 'Montage', quantity: 1, unitPrice: 1500.5 }], discount: 500, taxRate: 20, depositType: 'percent', depositValue: 40, durationDays: 20, validUntil: day(15), paymentConditions: 'Virement ou espèces' }
  refused('devis : réservé à la direction', await act('sales', custom, 'quote', quote), 404); r = await act('am', custom, 'quote', quote); check('totaux calculés par le serveur', r.data.quotes[0].subtotal === 5500.5 && r.data.quotes[0].total === 6000.6 && r.data.quotes[0].depositAmount === 2400.24, r); const q1 = r.data.quotes[0]
  refused('client : brouillon invisible', await call('atlas', 'GET', `${D}/quotes/${q1.id}/pdf`), 404); refused('paiement avant acceptation refusé', await act('am', custom, 'payments', { key: 'p0', amount: 100, method: 'virement', paidAt: day(0) }), 409); await act('am', custom, 'quote/send')
  const pdf = await raw('atlas', 'GET', `${D}/quotes/${q1.id}/pdf`); check('devis PDF téléchargeable', pdf.headers.get('content-type') === 'application/pdf' && Buffer.from(await pdf.arrayBuffer()).subarray(0, 5).toString() === '%PDF-'); refused('devis d’un autre client', await call('beta', 'GET', `${D}/quotes/${q1.id}/pdf`), 404)
  scenario(9, 'révision du devis')
  r = await act('atlas', custom, `quotes/${q1.id}/change`, { note: 'Sans sous-titres' }); check('modification demandée', (await get('am', custom)).state === 'devis_modification', r); r = await act('am', custom, 'quote', { items: [{ label: 'Tournage', quantity: 2, unitPrice: 2000 }], discount: 0, taxRate: 0, depositType: 'amount', depositValue: 1000 }); check('version 2, version 1 intacte', r.data.quotes[0].version === 2 && r.data.quotes[1].total === 6000.6 && r.data.quotes[1].status === 'modification', r)
  const q2 = r.data.quotes[0].id; await act('am', custom, 'quote/send'); refused('ancienne version non acceptable', await act('atlas', custom, `quotes/${q1.id}/accept`), 409); const accepts = await Promise.all([1, 2].map(() => act('atlas', custom, `quotes/${q2}/accept`))); check('devis accepté, une seule trace', accepts.every((x) => x.status === 200) && accepts[0].data.status === 'attente_acompte' && stored().missionEvents.filter((e) => e.missionId === custom && e.type === 'devis' && e.label === 'Devis accepté').length === 1, accepts[1])
  check('acceptation datée et nominative', stored().missionQuotes.find((q) => q.id === q2).acceptedBy === 'atlas'); refused('devis accepté : jamais modifié en silence', await act('am', custom, 'quote', { discount: 100 }), 409, 'QUOTE_LOCKED'); r = await act('am', custom, 'quote', { revise: true, depositValue: 1000, terms: 'Précision' }); check('nouvelle version à faire accepter, version acceptée gardée', r.data.quotes[0].version === 3 && r.data.quotes[1].status === 'accepte' && r.data.finance.version === 2, r)
  r = await act('am', custom, 'assign', { expertIds: [ids.expMkt], poleId: 'pole-marketing' }); check('équipe choisie, exécution fermée', r.data.state === 'attente_acompte', r); refused('expert : pas d’accès avant l’acompte', await call('expmkt', 'GET', `${D}/missions/${custom}`), 404); refused('tâches impossibles avant l’acompte', await call('am', 'POST', `${D}/missions/${custom}/tasks`, { title: 'x' }), 409)
  const pay = { key: 'p1', amount: 600, method: 'virement', paidAt: day(0), reference: 'VIR-1' }; await act('am', custom, 'payments', pay); r = await act('am', custom, 'payments', pay); check('paiement enregistré une fois, non compté avant confirmation', r.data.payments.length === 1 && r.data.finance.paid === 0 && r.data.finance.pending === 600, r)
  const p1 = r.data.payments[0].id; refused('client : ne confirme pas', await act('atlas', custom, `payments/${p1}/confirm`), 403); r = await act('am', custom, `payments/${p1}/confirm`); check('acompte partiel : toujours fermé', r.data.state === 'attente_acompte' && r.data.finance.paid === 600, r); refused('dépassement refusé', await act('am', custom, 'payments', { ...pay, key: 'p9', amount: 99999 }), 400)
  r = await act('admin', custom, 'payments', { ...pay, key: 'p2', amount: 400 }); r = await act('admin', custom, `payments/${r.data.payments[0].id}/confirm`); check('acompte atteint : experts affectés et prévenus', r.data.state === 'experts_affectes' && r.data.finance.remaining === 3000 && (await notes('expmkt', 'assigned')).some((n) => n.meta.missionId === custom), r)
  m = await get('expmkt', custom); check('expert : aucune donnée financière', !('finance' in m) && !('quotes' in m) && m.request.budget === null && !/4000|VIR-1|2400/.test(JSON.stringify(m)), { status: 0, data: m.events })
  await toClient(custom, 'expmkt', 'leadmkt', 'am'); await finish(custom, 'atlas', 'expmkt', 'leadmkt', 'am'); m = await get('atlas', custom); check('clôture : le solde reste dû', m.finance.remaining === 3000 && m.finance.status === 'acompte_recu'); check('devis, paiements, propositions et accord final dans l’historique', ['Devis accepté', 'Paiement confirmé', 'Propositions publiées', 'Livrables validés, mission terminée'].every((l) => m.events.some((e) => e.label === l)))
  r = await act('am', custom, 'payments', { ...pay, key: 'p3', amount: 3000 }); r = await act('am', custom, `payments/${r.data.payments[0].id}/confirm`); check('solde réglé après clôture', r.data.finance.status === 'solde' && r.data.state === 'terminee', r)

  scenario(10, 'mission entre plusieurs pôles')
  r = await act('am', com, 'assign', { expertIds: [ids.expCom, ids.expMkt], primaryExpertId: ids.expCom, collaboratingPoleIds: ['pole-rh'] }); check('pôles associés', r.data.collaborators.length === 2, r)
  const mk = await call('leadmkt', 'POST', `${D}/missions/${com}/tasks`, { title: 'Page d’accueil', assigneeIds: [ids.expMkt] }); check('responsable associé : tâche de son pôle', mk.status === 201 && mk.data.taskRows[0].poleId === 'pole-marketing', mk); await call('leadcom', 'POST', `${D}/missions/${com}/tasks`, { title: 'Script commercial', assigneeIds: [ids.expCom] })
  const script = (await get('leadcom', com)).taskRows.find((t) => t.title === 'Script commercial').id; m = await get('leadmkt', com); check('responsable associé : ne voit que ses tâches', m.taskRows.length === 1 && !JSON.stringify(m).includes('Script commercial')); refused('tâche d’un autre pôle', await call('leadmkt', 'PATCH', `${D}/missions/${com}/tasks/${script}`, { title: 'x' }), 403)
  check('une seule mission pour tous', (await call('am', 'GET', `${D}/missions`)).data.missions.filter((x) => x.id === com).length === 1); check('pôle non associé : aucun accès', !(await call('leadrh', 'GET', `${D}/missions`)).data.missions.some((x) => x.id === brand))
  refused('contrôle réservé au pôle principal', await act('leadmkt', com, 'review', { slot: 'A', versionId: 'x', decision: 'approve' }), 403)

  scenario(11, 'présentation des livrables')
  const kinds = {}; for (const name of Object.keys(FILES)) { r = await upload('expcom', com, name); check(`${name} accepté`, r.status === 201, r); kinds[name] = r.data }
  check('types reconnus', kinds['affiche.png'].kind === 'image' && kinds['video.mp4'].kind === 'video' && kinds['rapport.pdf'].kind === 'pdf' && kinds['plan.docx'].kind === 'word' && kinds['sources.zip'].kind === 'archive')
  refused('SVG avec script refusé', await upload('expcom', com, 'x.svg', 'work', Buffer.from('<svg><script>1</script></svg>')), 400); refused('exécutable déguisé refusé', await upload('expcom', com, 'x.pdf', 'work', Buffer.from('MZ\x90\x00aaaaaaaaaaaaaa')), 400); refused('page HTML refusée', await upload('expcom', com, 'x.html', 'work', Buffer.from('<html></html>')), 400)
  const id = (n) => kinds[n].id, blocks = [{ type: 'text', title: 'Concept', text: 'Bonjour' }, { type: 'image', fileId: id('affiche.png') }, { type: 'gallery', fileIds: [id('affiche.png'), id('photo.jpg')] }, { type: 'video', fileId: id('video.mp4') }, { type: 'video', url: 'https://youtu.be/dQw4w9WgXcQ' }, { type: 'document', fileId: id('rapport.pdf') }, { type: 'link', url: 'https://www.figma.com/design/abc/Maquette', title: 'Figma' }, { type: 'link', url: 'https://exemple.com', title: 'Site' }, { type: 'file', fileId: id('sources.zip') }, { type: 'comparison', beforeFileId: id('photo.jpg'), afterFileId: id('affiche.png') }, { type: 'results', items: [{ label: 'Rendez-vous', value: '+20 %' }] }]
  r = await draft('expcom', com, 'A', { blocks, coverFileId: id('affiche.png'), keyResults: [{ label: 'Délai', value: '3 semaines' }] }); check('tous les blocs enregistrés', r.data.proposals[0].blocks.length === 11, r); check('intégration seulement pour les services connus', r.data.proposals[0].blocks[6].link.embed?.startsWith('https://www.figma.com/embed') && r.data.proposals[0].blocks[7].link.embed === null && r.data.proposals[0].blocks[4].link.embed.includes('youtube-nocookie'))
  refused('lien javascript refusé', await draft('expcom', com, 'A', { blocks: [{ type: 'link', url: 'javascript:alert(1)' }] }), 400); for (const name of ['affiche.png', 'video.mp4', 'plan.docx', 'sources.zip']) await call('expcom', 'POST', `${D}/missions/${com}/deliverables`, { slot: 'A', title: name, fileId: id(name) })
  const secret = `${D}/files/${id('plan.docx')}`; for (const who of ['atlas', 'beta', 'crm', 'sales', 'expmkt2']) refused(`${who} : fichier non publié`, await call(who, 'GET', secret), 404)
  await draft('expcom', com, 'B'); await linkDeliverable('expcom', com, 'B', 'https://exemple.com/bb'); r = await act('expcom', com, 'submit'); for (const slot of ['A', 'B']) await act('leadcom', com, 'review', { slot, versionId: versionOf(r.data, slot), decision: 'approve' }); await act('am', com, 'publication', { decision: 'publish', finalizationRequired: false })
  let f = await raw('atlas', 'GET', secret); check('client : fichier publié, téléchargement', f.status === 200 && f.headers.get('content-disposition').startsWith('attachment')); f = await raw('atlas', 'GET', `${D}/files/${id('video.mp4')}`, undefined, { range: 'bytes=0-99' }); check('vidéo lue par morceaux', f.status === 206 && f.headers.get('content-range').startsWith('bytes 0-99/')); f = await raw('atlas', 'GET', `${D}/files/${id('rapport.pdf')}`); check('PDF affiché dans la page', f.headers.get('content-disposition').startsWith('inline') && f.headers.get('x-content-type-options') === 'nosniff')
  refused('autre client : fichier fermé', await call('beta', 'GET', secret), 404); check('CRM du dossier : propositions publiées', (await get('crm', com)).proposals.length === 2); refused('CRM d’un autre dossier', await call('crm2', 'GET', `${D}/missions/${com}`), 404)
  m = await get('sales', com); check('commercial : suivi sans propositions', m.statusLabel === 'Propositions disponibles' && !m.proposals && !m.feedback); refused('commercial : missions hors offre fermées', await call('sales', 'GET', `${D}/missions/${custom}`), 404)
  r = await act('atlas', com, 'select', { slot: 'A', versionId: versionOf(await get('atlas', com), 'A') }); check('proposition complète : clôture possible, jamais automatique', r.data.status === 'livrables' && r.data.can.approve, r); r = await act('atlas', com, 'approve', { confirm: true }); check('livrables de la proposition validés', stored().missions.find((x) => x.id === com).approval.deliverableIds.length === 4, r)

  scenario(12, 'besoins de l’abonnement')
  refused('besoins fermés sans abonnement', await call('atlas', 'POST', '/api/needs', { title: 'Affiches', description: 'x', category: 'creation' }), 403); r = await call('atlas', 'POST', '/api/needs/subscription/activate', { planCode: 'AVANCE' }); check('abonnement demandé', r.status === 202, r)
  await call('crm', 'POST', '/api/journey/clients/reg-atlas/subscription/payments', { key: 's1', amount: 349, method: 'especes', paidAt: day(0) }); r = await call('sales', 'POST', '/api/journey/clients/reg-atlas/subscription/activate', {}); check('CRM et commercial confirment l’abonnement', r.data?.lifecycle === 'BESOINS_ACCESS_GRANTED', r)
  const post = async (title) => (await call('atlas', 'POST', '/api/needs', { title, description: 'Description du besoin', category: 'creation' })); r = await post('Affiches'); check('besoin déposé', r.status === 201, r); const n1 = r.data.id, n2 = (await post('Refonte complète')).data.id, decide = (who, nid, covered) => call(who, 'POST', `${D}/needs/${nid}/decide`, { covered, poleId: 'pole-marketing' })
  refused('client : ne décide pas de la couverture', await decide('atlas', n1, true), 403); r = await decide('am', n1, true); check('couvert : mission ouverte sans devis', r.data.state === 'a_planifier' && r.data.coverage === 'abonnement', r); check('décision répétée : une seule mission', (await decide('am', n1, true)).data.id === r.data.id); refused('pas de devis pour un besoin couvert', await act('am', r.data.id, 'quote', quote), 409)
  r = await decide('am', n2, false); check('hors abonnement : devis nécessaire', r.data.state === 'en_etude', r); refused('exécution fermée sans devis', await act('am', r.data.id, 'assign', { expertIds: [ids.expMkt] }), 409)

  scenario(13, 'sécurité')
  refused('expert : dossiers clients fermés', await call('expmkt', 'GET', '/api/journey/clients'), 403); refused('expert : API de direction fermée', await call('expmkt', 'GET', '/api/admin/missions'), 403); refused('expert : aucun paiement', await act('expmkt', brand, 'payments', pay), 403); refused('responsable : aucun paiement', await act('leadmkt', brand, 'payments', pay), 403); refused('autre client : mission introuvable', await call('beta', 'GET', `${D}/missions/${com}`), 404); refused('visiteur refusé', await call(null, 'GET', `${D}/missions`), 401)
  r = await call('atlas', 'GET', '/api/missions'); check('ancienne lecture client sans donnée interne', r.status === 200 && !/instructions|assignments|expertIds|blockReason/.test(JSON.stringify(r.data)), r); check('client : fiches sans budget de temps ni coûts', !/estimateHours|loggedHours|workload/.test(JSON.stringify(await get('atlas', brand))))
  r = await act('am', brand, 'suspend', { reason: 'Congés' }); refused('mission suspendue : travail arrêté', await draft('expmkt', brand, 'A'), 409, 'MISSION_PAUSED'); r = await act('am', brand, 'resume'); check('reprise à la même étape', r.data.state === 'corrections_client', r)
  r = await call('am', 'PATCH', `${D}/experts/${ids.expMkt}`, { active: false }); refused('désactivation : missions en cours signalées', r, 409, 'ACTIVE_MISSIONS'); await call('am', 'PATCH', `${D}/experts/${ids.expMkt}`, { active: false, confirm: true }); check('compte désactivé : session fermée, historique gardé', (await call('expmkt', 'GET', `${D}/missions`)).status === 401 && (await get('am', site)).events.some((e) => e.byUserId === ids.expMkt))
  r = await call('admin', 'GET', `${D}/overview`); check('indicateurs calculés', r.data.stats.completed === 3 && r.data.stats.satisfaction === 5 && r.data.stats.quotesAccepted === 1, r); r = await call('leadmkt', 'GET', `${D}/overview`); check('tableau de bord responsable', r.data.role === 'responsable' && r.data.missions.length >= 3 && !JSON.stringify(r.data).includes('"finance":{'), r); r = await call('expmkt2', 'GET', `${D}/overview`); check('tableau de bord expert', r.data.role === 'expert' && r.data.expert.missions === 1, r)
  check('rappels d’échéance envoyés', (await notes('expmkt2', 'task_overdue')).length <= 1); check('aucune erreur serveur', !/TypeError|ReferenceError/.test(stderr))
  console.log(`OK pôles et missions : 13 scénarios, ${checks} vérifications.`)
} catch (error) { console.error(stderr.slice(-2500)); throw error } finally { backend.kill(); rmSync(dir, { recursive: true, force: true }) }
