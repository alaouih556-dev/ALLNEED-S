// Account Managers : tâches données à l'équipe (commerciaux, agents CRM, marketing…) et suivi de la progression.
// Base temporaire, aucun service externe.
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { randomBytes, scryptSync } from 'node:crypto'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const API = 9097, origin = 'http://127.0.0.1:9098', base = `http://127.0.0.1:${API}`
const password = randomBytes(18).toString('base64url')
const salt = randomBytes(8).toString('hex')
const passwordHash = `scrypt$${salt}$${scryptSync(password, salt, 64).toString('hex')}`
const dir = mkdtempSync(join(tmpdir(), 'allneeds-team-tasks-'))
const account = (id, role, extra = {}) => ({ id, email: `${id}@x.test`, name: id.toUpperCase(), role, orgIds: role === 'admin' ? ['*'] : extra.orgIds || [], sectors: [], active: true, passwordHash, passwordConfigured: true, permissions: [], ...extra })
const day = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return d.toLocaleDateString('sv-SE', { timeZone: 'Africa/Casablanca' }) }
const now = new Date().toISOString()
writeFileSync(join(dir, 'db.json'), JSON.stringify({
  orgs: [{ id: 'o1', name: 'Client', slug: 'o1', sector: 'sante', active: true, modules: {} }],
  users: [
    account('admin', 'admin'), account('am', 'concierge'), account('am2', 'concierge'),
    account('agent', 'crm', { crm: { databaseIds: [], campaignIds: [], zoneIds: [] } }), account('sales', 'sales'),
    account('design', 'staff', { orgPosition: { level: 'member', departmentId: 'marketing', teamId: 'design' } }),
    account('off', 'sales', { active: false }), account('client', 'dirigeant', { orgIds: ['o1'] }),
  ],
  crmCalls: [
    { id: 'c1', contactId: 'k1', agentId: 'agent', status: 'answered', at: now },
    { id: 'c2', contactId: 'k2', agentId: 'agent', status: 'no_answer', at: now },
  ],
  crmAppointments: [
    { id: 'a1', contactId: 'k1', createdBy: 'agent', agentId: 'agent', commercialId: 'sales', date: day(-1), start: '10:00', end: '11:00', status: 'completed', salesStage: 'won', createdAt: now },
    { id: 'a2', contactId: 'k2', createdBy: 'agent', agentId: 'agent', commercialId: 'sales', date: day(-1), start: '14:00', end: '15:00', status: 'scheduled', createdAt: now },
    { id: 'a3', contactId: 'k3', createdBy: 'agent', agentId: 'agent', commercialId: 'sales', date: day(3), start: '09:00', end: '10:00', status: 'scheduled', createdAt: now },
  ],
}))
const backend = spawn(process.execPath, ['backend/server.mjs'], { env: { PATH: process.env.PATH, HOME: process.env.HOME, PORT: String(API), ALLNEEDS_DATA_DIR: dir, ALLNEEDS_FRONTEND_ORIGIN: origin, ALLNEEDS_PUBLIC_URL: origin, ALLNEEDS_SESSION_SECRET: randomBytes(32).toString('hex'), SUPABASE_URL: '', SUPABASE_SERVICE_ROLE_KEY: '', SMTP_HOST: '' }, stdio: 'ignore' })
const cookies = {}
async function call(who, method, path, body) {
  const response = await fetch(base + path, { method, headers: { origin, cookie: cookies[who] || '', ...(body !== undefined ? { 'content-type': 'application/json' } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) })
  return { status: response.status, data: await response.json().catch(() => null) }
}
let checks = 0
const check = (label, ok) => { assert.ok(ok, label); checks++ }

try {
  for (let i = 0; i < 100; i++) { try { if ((await fetch(`${base}/api/health`)).ok) break } catch {} await new Promise((r) => setTimeout(r, 100)) }
  for (const id of ['admin', 'am', 'am2', 'agent', 'sales', 'design', 'client']) {
    const response = await fetch(`${base}/api/auth/login`, { method: 'POST', headers: { origin, 'content-type': 'application/json' }, body: JSON.stringify({ email: `${id}@x.test`, password }) })
    cookies[id] = (response.headers.get('set-cookie') || '').split(';')[0]
  }

  /* Accès : réservé aux Account Managers, contrôlé côté serveur */
  for (const who of ['agent', 'sales', 'design', 'client']) {
    check(`${who} : équipe refusée`, (await call(who, 'GET', '/api/account-manager/team')).status === 403)
    check(`${who} : création de tâche refusée`, (await call(who, 'POST', '/api/account-manager/tasks', { title: 'x', assigneeId: 'agent' })).status === 403)
  }
  const team = await call('am', 'GET', '/api/account-manager/team')
  check('Account Manager : équipe visible', team.status === 200)
  const ids = team.data.members.map((m) => m.id)
  check('équipe : commercial, agent CRM, marketing, Account Managers', ['am', 'am2', 'agent', 'sales', 'design'].every((id) => ids.includes(id)))
  check('équipe : ni administrateur, ni client, ni compte désactivé', !ids.includes('admin') && !ids.includes('client') && !ids.includes('off'))
  check('équipe : aucune donnée sensible', !JSON.stringify(team.data).includes('passwordHash') && !JSON.stringify(team.data).includes('scrypt'))

  /* Progression réelle (calculée sur les données du CRM, aucune valeur inventée) */
  const agentRow = team.data.members.find((m) => m.id === 'agent'), salesRow = team.data.members.find((m) => m.id === 'sales'), designRow = team.data.members.find((m) => m.id === 'design')
  check('agent CRM : 2 appels, 1 joint, 3 rendez-vous pris', agentRow.crm.calls === 2 && agentRow.crm.reached === 1 && agentRow.crm.appointmentsBooked === 3 && agentRow.sales === null)
  check('commercial : 1 gagné, 1 compte rendu en attente, 1 à venir', salesRow.sales.won === 1 && salesRow.sales.pendingReports === 1 && salesRow.sales.upcoming === 1 && salesRow.crm === null)
  check('marketing : tâches seulement', designRow.crm === null && designRow.sales === null && designRow.tasks.total === 0 && designRow.tasks.completion === null)

  /* Donner des tâches */
  check('tâche à l’administrateur refusée', (await call('am', 'POST', '/api/account-manager/tasks', { title: 'x', assigneeId: 'admin' })).status === 403)
  check('tâche à un client refusée', (await call('am', 'POST', '/api/account-manager/tasks', { title: 'x', assigneeId: 'client' })).status === 400)
  check('tâche à un compte désactivé refusée', (await call('am', 'POST', '/api/account-manager/tasks', { title: 'x', assigneeId: 'off' })).status === 400)
  check('titre obligatoire', (await call('am', 'POST', '/api/account-manager/tasks', { title: ' ', assigneeId: 'sales' })).status === 400)
  check('échéance invalide refusée', (await call('am', 'POST', '/api/account-manager/tasks', { title: 'x', assigneeId: 'sales', dueDate: '17/12' })).status === 400)
  const t1 = await call('am', 'POST', '/api/account-manager/tasks', { title: 'Relancer les 3 cabinets de Rabat', assigneeId: 'sales', priority: 'high', dueDate: day(2) })
  check('tâche donnée au commercial', t1.status === 201 && t1.data.assigneeName === 'SALES' && t1.data.assigneeRole === 'Commercial terrain' && t1.data.status === 'todo')
  const t2 = await call('am', 'POST', '/api/account-manager/tasks', { title: 'Appeler la base Casablanca', assigneeId: 'agent', dueDate: day(-2) })
  check('tâche donnée à l’agent CRM, en retard', t2.status === 201 && t2.data.overdue === true)
  const t3 = await call('am2', 'POST', '/api/account-manager/tasks', { title: 'Visuels de l’offre', assigneeId: 'design' })
  check('tâche donnée au marketing par un autre Account Manager', t3.status === 201 && t3.data.assigneeRole.includes('Designer'))
  const notif = await call('sales', 'GET', '/api/notifications')
  check('le commercial est prévenu', JSON.stringify(notif.data).includes('Relancer les 3 cabinets'))

  /* Mes tâches : chacun voit et fait avancer les siennes */
  const mine = await call('sales', 'GET', '/api/my-tasks')
  check('commercial : ses tâches', mine.status === 200 && mine.data.tasks.length === 1 && mine.data.tasks[0].id === t1.data.id)
  check('agent CRM : ses tâches', (await call('agent', 'GET', '/api/my-tasks')).data.tasks.map((t) => t.id).join() === t2.data.id)
  check('marketing : ses tâches', (await call('design', 'GET', '/api/my-tasks')).data.tasks.length === 1)
  check('tâche d’un autre : introuvable', (await call('agent', 'PATCH', `/api/my-tasks/${t1.data.id}`, { status: 'done' })).status === 404)
  check('statut inconnu refusé', (await call('sales', 'PATCH', `/api/my-tasks/${t1.data.id}`, { status: 'fini' })).status === 400)
  check('bloquée sans explication refusée', (await call('agent', 'PATCH', `/api/my-tasks/${t2.data.id}`, { status: 'blocked' })).status === 400)
  check('bloquée avec explication', (await call('agent', 'PATCH', `/api/my-tasks/${t2.data.id}`, { status: 'blocked', note: 'Base pas encore importée' })).data.status === 'blocked')
  check('membre : ne peut pas changer le titre', (await call('sales', 'PATCH', `/api/my-tasks/${t1.data.id}`, { title: 'autre' })).data.title === 'Relancer les 3 cabinets de Rabat')
  const done = await call('sales', 'PATCH', `/api/my-tasks/${t1.data.id}`, { status: 'done', note: '2 rendez-vous pris' })
  check('commercial : tâche terminée', done.status === 200 && done.data.status === 'done' && Boolean(done.data.doneAt))
  const amNotifs = JSON.stringify((await call('am', 'GET', '/api/notifications')).data)
  check('l’Account Manager est prévenu (terminée et bloquée)', amNotifs.includes('Tâche terminée') && amNotifs.includes('Tâche bloquée'))

  /* Suivi */
  const after = (await call('am', 'GET', '/api/account-manager/team')).data
  const s2 = after.members.find((m) => m.id === 'sales'), a2 = after.members.find((m) => m.id === 'agent')
  check('progression commercial : 1/1, 100 %', s2.tasks.total === 1 && s2.tasks.done === 1 && s2.tasks.completion === 100 && s2.tasks.doneInPeriod === 1)
  check('progression agent : 1 bloquée, 1 en retard', a2.tasks.blocked === 1 && a2.tasks.overdue === 1 && a2.tasks.completion === 0)
  check('période sans activité : chiffres à zéro', (await call('am', 'GET', `/api/account-manager/team?from=${day(-30)}&to=${day(-20)}`)).data.members.find((m) => m.id === 'agent').crm.calls === 0)
  const all = await call('am', 'GET', '/api/account-manager/tasks')
  check('toutes les tâches de l’équipe, terminée en dernier', all.data.tasks.length === 3 && all.data.tasks.at(-1).status === 'done')
  check('filtre en retard', (await call('am', 'GET', '/api/account-manager/tasks?status=overdue')).data.tasks.length === 1)
  check('filtre par personne', (await call('am', 'GET', '/api/account-manager/tasks?assigneeId=design')).data.tasks.length === 1)
  check('note de la personne visible', all.data.tasks.find((t) => t.id === t2.data.id).assigneeNote === 'Base pas encore importée')

  /* Modifier, réattribuer, supprimer */
  const moved = await call('am', 'PATCH', `/api/account-manager/tasks/${t2.data.id}`, { assigneeId: 'sales', dueDate: day(4), status: 'todo' })
  check('tâche réattribuée', moved.status === 200 && moved.data.assigneeId === 'sales' && moved.data.overdue === false && moved.data.assigneeNote === '')
  check('réattribution à l’administrateur refusée', (await call('am', 'PATCH', `/api/account-manager/tasks/${t2.data.id}`, { assigneeId: 'admin' })).status === 403)
  check('membre : suppression refusée', (await call('sales', 'DELETE', `/api/account-manager/tasks/${t2.data.id}`)).status === 403)
  check('tâche supprimée', (await call('am', 'DELETE', `/api/account-manager/tasks/${t3.data.id}`)).status === 200 && (await call('design', 'GET', '/api/my-tasks')).data.tasks.length === 0)
  check('administrateur : peut suivre l’équipe', (await call('admin', 'GET', '/api/account-manager/team')).status === 200)

  console.log(`OK tâches d’équipe : ${checks} vérifications.`)
} finally {
  backend.kill()
  rmSync(dir, { recursive: true, force: true })
}
