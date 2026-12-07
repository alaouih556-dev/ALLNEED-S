// « Mon profil » : nom et téléphone, photo, mot de passe. Le serveur ne modifie que le compte connecté,
// vérifie le mot de passe actuel, déconnecte les autres appareils et contrôle le type réel des photos.
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { randomBytes, scryptSync } from 'node:crypto'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const PORT = 9073
const BASE = `http://127.0.0.1:${PORT}`
const dir = mkdtempSync(join(tmpdir(), 'allneeds-profile-'))
const password = randomBytes(18).toString('base64url')
const hash = (pw) => { const salt = randomBytes(8).toString('hex'); return `scrypt$${salt}$${scryptSync(pw, salt, 64).toString('hex')}` }
const user = (id, email, role, orgIds) => ({ id, email, name: id, role, orgIds, sectors: [], active: true, passwordHash: hash(password), passwordConfigured: true, permissions: [] })
writeFileSync(join(dir, 'db.json'), JSON.stringify({
  orgs: [{ id: 'o1', name: 'A', slug: 'a', sector: 'sante', active: true, modules: {} }, { id: 'o2', name: 'B', slug: 'b', sector: 'sante', active: true, modules: {} }],
  users: [user('c1', 'c1@x.test', 'dirigeant', ['o1']), user('c2', 'c2@x.test', 'collaborateur', ['o1']), user('c3', 'c3@x.test', 'dirigeant', ['o2']), user('ad', 'ad@x.test', 'admin', ['*']), user('am', 'am@x.test', 'concierge', ['o1']), user('sl', 'sl@x.test', 'sales', [])],
}))

const child = spawn(process.execPath, ['backend/server.mjs'], { env: { PATH: process.env.PATH, HOME: process.env.HOME, PORT: String(PORT), ALLNEEDS_DATA_DIR: dir, ALLNEEDS_FRONTEND_ORIGIN: BASE, ALLNEEDS_SESSION_SECRET: randomBytes(32).toString('hex'), SUPABASE_URL: '', SUPABASE_SERVICE_ROLE_KEY: '', SMTP_HOST: '' }, stdio: 'ignore' })
let checks = 0
const check = (label, ok) => { assert.ok(ok, label); checks++ }

async function call(path, { method = 'GET', body, cookie } = {}) {
  const res = await fetch(BASE + path, { method, headers: { origin: BASE, ...(body ? { 'content-type': 'application/json' } : {}), ...(cookie ? { cookie } : {}) }, body: body ? JSON.stringify(body) : undefined })
  const setCookie = res.headers.get('set-cookie')
  const type = res.headers.get('content-type') || ''
  const data = type.includes('json') ? await res.json() : Buffer.from(await res.arrayBuffer())
  return { status: res.status, data, type, cookie: setCookie ? setCookie.split(';')[0] : null }
}
async function login(email, pw = password) { const r = await call('/api/auth/login', { method: 'POST', body: { email, password: pw } }); return r.cookie }

// Petites images valides (1×1) et une fausse.
const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=='
const png = `data:image/png;base64,${PNG}`

try {
  for (let i = 0; i < 100; i++) { try { await fetch(BASE + '/api/me'); break } catch { await new Promise((d) => setTimeout(d, 100)) } }
  const c1 = await login('c1@x.test')
  check('connexion client', Boolean(c1))

  /* Nom et téléphone */
  let r = await call('/api/me/profile', { method: 'PATCH', cookie: c1, body: { name: 'Nouveau Nom', phone: '+212 600 000 000' } })
  check('nom et téléphone enregistrés', r.status === 200 && r.data.user.name === 'Nouveau Nom' && r.data.user.phone === '+212 600 000 000')
  check('pas de hash renvoyé', !('passwordHash' in r.data.user))
  r = await call('/api/me/profile', { method: 'PATCH', cookie: c1, body: { phone: '<script>' } })
  check('téléphone invalide refusé', r.status === 400)
  r = await call('/api/me/profile', { method: 'PATCH', body: { name: 'x' } })
  check('profil sans session refusé', r.status === 401)

  /* Photo */
  r = await call('/api/me/avatar', { method: 'PUT', cookie: c1, body: { image: png } })
  check('photo PNG acceptée', r.status === 200 && typeof r.data.user.avatarUrl === 'string' && !('avatar' in r.data.user))
  const avatarUrl = r.data.user.avatarUrl
  r = await call('/api/me/avatar', { method: 'PUT', cookie: c1, body: { image: `data:image/png;base64,${Buffer.from('<svg onload=alert(1)>').toString('base64')}` } })
  check('faux PNG refusé', r.status === 400)
  r = await call('/api/me/avatar', { method: 'PUT', cookie: c1, body: { image: `data:image/svg+xml;base64,${Buffer.from('<svg/>').toString('base64')}` } })
  check('SVG refusé', r.status === 400)
  r = await call('/api/me/avatar', { method: 'PUT', cookie: c1, body: { image: `data:image/jpeg;base64,${Buffer.concat([Buffer.from([0xff, 0xd8, 0xff]), Buffer.alloc(210 * 1024)]).toString('base64')}` } })
  check('photo trop lourde refusée', r.status === 400 || r.status === 413)
  r = await call(avatarUrl, { cookie: c1 })
  check('photo servie à soi-même', r.status === 200 && r.type === 'image/png' && r.data.equals(Buffer.from(PNG, 'base64')))
  r = await call(avatarUrl, { cookie: await login('c2@x.test') })
  check('photo visible par un collègue de la même entreprise', r.status === 200)
  r = await call(avatarUrl, { cookie: await login('ad@x.test') })
  check('photo visible par un administrateur', r.status === 200)
  r = await call(avatarUrl, { cookie: await login('c3@x.test') })
  check('photo cachée à une autre entreprise', r.status === 404)
  r = await call(avatarUrl)
  check('photo cachée sans session', r.status === 401)
  r = await call('/api/me', { cookie: c1 })
  check('/api/me donne le lien, jamais l’image', typeof r.data.avatarUrl === 'string' && !('avatar' in r.data))
  r = await call('/api/me/avatar', { method: 'DELETE', cookie: c1 })
  check('photo retirée', r.status === 200 && r.data.user.avatarUrl === null)

  /* Mot de passe */
  const other = await login('c1@x.test') // un autre appareil
  r = await call('/api/me/password', { method: 'POST', cookie: c1, body: { currentPassword: 'faux-mot-de-passe', newPassword: 'un-nouveau-mot-de-passe' } })
  check('mot de passe actuel faux refusé', r.status === 400 && r.data.code === 'WRONG_PASSWORD')
  r = await call('/api/me/password', { method: 'POST', cookie: c1, body: { currentPassword: password, newPassword: 'court' } })
  check('nouveau mot de passe trop court refusé', r.status === 400)
  r = await call('/api/me/password', { method: 'POST', cookie: c1, body: { currentPassword: password, newPassword: password } })
  check('même mot de passe refusé', r.status === 400)
  await new Promise((d) => setTimeout(d, 5))
  const fresh = 'un-nouveau-mot-de-passe-solide'
  r = await call('/api/me/password', { method: 'POST', cookie: c1, body: { currentPassword: password, newPassword: fresh } })
  check('mot de passe changé', r.status === 200 && Boolean(r.cookie))
  const kept = r.cookie
  check('cet appareil reste connecté', (await call('/api/me', { cookie: kept })).status === 200)
  check('autre appareil déconnecté', (await call('/api/me', { cookie: other })).status === 401)
  check('ancien mot de passe refusé', !(await login('c1@x.test')))
  check('nouveau mot de passe accepté', Boolean(await login('c1@x.test', fresh)))
  const stored = JSON.parse(readFileSync(join(dir, 'db.json'), 'utf8')).users.find((u) => u.id === 'c1')
  check('mot de passe jamais stocké en clair', stored.passwordHash.startsWith('scrypt$') && !JSON.stringify(stored).includes(fresh))

  /* Seul le compte connecté est modifié ; le commercial gère son propre profil */
  const am = await login('am@x.test')
  r = await call('/api/me/profile', { method: 'PATCH', cookie: am, body: { name: 'AM', id: 'c1', role: 'admin' } })
  const after = JSON.parse(readFileSync(join(dir, 'db.json'), 'utf8')).users
  check('champs interdits ignorés', r.status === 200 && after.find((u) => u.id === 'am').role === 'concierge' && after.find((u) => u.id === 'c1').name === 'Nouveau Nom')
  const sl = await login('sl@x.test')
  check('compte commercial : modifie son profil', (await call('/api/me/profile', { method: 'PATCH', cookie: sl, body: { name: 'Commercial X' } })).status === 200)
  check('compte commercial : mauvais mot de passe actuel refusé', (await call('/api/me/password', { method: 'POST', cookie: sl, body: { currentPassword: 'faux-mot-de-passe-123', newPassword: 'un-autre-mot-de-passe' } })).status !== 200)
  check('compte commercial : ajoute sa photo', (await call('/api/me/avatar', { method: 'PUT', cookie: sl, body: { image: png } })).status === 200)

  console.log(`OK mon profil : ${checks} vérifications (nom/téléphone, photo, mot de passe, isolation).`)
} finally {
  child.kill()
  rmSync(dir, { recursive: true, force: true })
}
