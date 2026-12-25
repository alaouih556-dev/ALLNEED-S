// Rendez-vous demandés à l'inscription : visibles et confirmables par l'Account Manager de l'entreprise, et lui seul.
// Base temporaire, aucun service externe.
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { randomBytes, scryptSync } from 'node:crypto'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const API = 9107, origin = 'http://127.0.0.1:9108', base = `http://127.0.0.1:${API}`
const password = randomBytes(18).toString('base64url'), salt = randomBytes(8).toString('hex')
const passwordHash = `scrypt$${salt}$${scryptSync(password, salt, 64).toString('hex')}`
const dir = mkdtempSync(join(tmpdir(), 'allneeds-am-rdv-'))
const account = (id, role, orgIds) => ({ id, email: `${id}@x.test`, name: id, role, orgIds, sectors: [], active: true, passwordHash, passwordConfigured: true, permissions: [] })
writeFileSync(join(dir, 'db.json'), JSON.stringify({
  orgs: [{ id: 'o1', name: 'Client', slug: 'o1', sector: 'sante', active: true, modules: {} }],
  users: [account('am', 'concierge', ['o1']), account('am2', 'concierge', []), account('client', 'dirigeant', ['o1'])],
  registrations: [{ id: 'reg-1', orgId: 'o1', orgName: 'Client', name: 'client', email: 'client@x.test', sector: 'sante', status: 'actif', appointmentStatus: 'demande', appointmentDate: '2026-11-21', appointmentSlot: '10:00', events: [], createdAt: '2026-11-20T10:00:00.000Z' }],
}))
const backend = spawn(process.execPath, ['backend/server.mjs'], { env: { PATH: process.env.PATH, HOME: process.env.HOME, PORT: String(API), ALLNEEDS_DATA_DIR: dir, ALLNEEDS_FRONTEND_ORIGIN: origin, ALLNEEDS_PUBLIC_URL: origin, ALLNEEDS_SESSION_SECRET: randomBytes(32).toString('hex'), SUPABASE_URL: '', SUPABASE_SERVICE_ROLE_KEY: '', SMTP_HOST: '' }, stdio: 'ignore' })
const cookies = {}
const call = async (who, method, path, body) => {
  const r = await fetch(base + path, { method, headers: { origin, cookie: cookies[who] || '', ...(body ? { 'content-type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined })
  return { status: r.status, data: await r.json().catch(() => null), cookie: (r.headers.get('set-cookie') || '').split(';')[0] }
}
let checks = 0
const check = (label, ok) => { assert.ok(ok, label); checks++ }
try {
  for (let i = 0; i < 100; i++) { try { if ((await fetch(`${base}/api/health`)).ok) break } catch {} await new Promise((r) => setTimeout(r, 100)) }
  for (const id of ['am', 'am2', 'client']) cookies[id] = (await call(id, 'POST', '/api/auth/login', { email: `${id}@x.test`, password })).cookie
  const list = await call('am', 'GET', '/api/account-manager/registrations')
  check('rendez-vous demandé visible', list.status === 200 && list.data.length === 1 && list.data[0].appointmentStatus === 'demande')
  check('autre Account Manager : ne le voit pas', (await call('am2', 'GET', '/api/account-manager/registrations')).data.length === 0)
  check('autre Account Manager : confirmation refusée', (await call('am2', 'POST', '/api/account-manager/registrations/reg-1/validate-slot')).status === 403)
  check('identifiant de l’entreprise refusé', (await call('am', 'POST', '/api/account-manager/registrations/o1/validate-slot')).status === 404)
  check('appel noté', (await call('am', 'POST', '/api/account-manager/registrations/reg-1/call')).data.registration.callStatus === 'effectue')
  check('rendez-vous confirmé', (await call('am', 'POST', '/api/account-manager/registrations/reg-1/validate-slot')).data.registration.appointmentStatus === 'valide')
  check('client prévenu', JSON.stringify((await call('client', 'GET', '/api/notifications')).data).includes('Votre créneau est confirmé'))
  const page = readFileSync('src/routes/account-manager/entreprises/$id.tsx', 'utf8')
  check('fiche entreprise : utilise l’identifiant de la demande', page.includes('encodeURIComponent(data.registration.id)}/${action}'))
  console.log(`OK rendez-vous Account Manager : ${checks} vérifications.`)
} finally {
  backend.kill()
  rmSync(dir, { recursive: true, force: true })
}
