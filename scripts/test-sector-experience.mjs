// Expérience par secteur côté API : l'inscription conserve le secteur et les réponses aux questions du secteur,
// le secteur choisi sur le site est mémorisé sur le compte connecté. Base temporaire, aucun service externe.
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { randomBytes, scryptSync } from 'node:crypto'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { assessmentFor } from '../src/sectors/index.ts'

const API = 9081, origin = 'http://127.0.0.1:9083', base = `http://127.0.0.1:${API}`
const password = randomBytes(18).toString('base64url')
const salt = randomBytes(8).toString('hex')
const passwordHash = `scrypt$${salt}$${scryptSync(password, salt, 64).toString('hex')}`
const dir = mkdtempSync(join(tmpdir(), 'allneeds-sector-exp-'))
writeFileSync(join(dir, 'db.json'), JSON.stringify({
  orgs: [{ id: 'a', name: 'Org A', slug: 'a', sector: 'btp-immobilier', active: true, modules: {} }],
  users: [
    { id: 'admin', email: 'admin@x.test', name: 'Admin', role: 'admin', orgIds: ['*'], sectors: [], active: true, passwordHash, passwordConfigured: true, permissions: [] },
    { id: 'owner', email: 'owner@x.test', name: 'Owner', role: 'dirigeant', orgIds: ['a'], sectors: [], active: true, passwordHash, passwordConfigured: true, permissions: [] },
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
  for (let i = 0; i < 100; i++) { try { if ((await fetch(`${base}/api/health`)).ok) break } catch {} await new Promise((done) => setTimeout(done, 100)) }
  for (const id of ['admin', 'owner']) {
    const response = await fetch(`${base}/api/auth/login`, { method: 'POST', headers: { origin, 'content-type': 'application/json' }, body: JSON.stringify({ email: `${id}@x.test`, password }) })
    cookies[id] = (response.headers.get('set-cookie') || '').split(';')[0]
  }

  /* Inscription avec les questions du secteur choisi (ici : enseignement privé) */
  const questions = assessmentFor('enseignement-prive')
  const assessment = questions.filter((q) => q.required).map((q) => {
    const values = q.kind === 'multi' ? q.options.slice(0, 2).map((o) => o.value) : [q.options[0].value]
    return { id: q.id, question: q.label.fr, kind: q.kind, values, labels: values.map((v) => q.options.find((o) => o.value === v).label.fr) }
  })
  const registration = { orgName: 'École Test', name: 'Directrice', email: 'ecole@x.test', phone: '', sector: 'enseignement-prive', city: 'Rabat', workspaceProfile: 'ecole', appointmentDate: new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10), appointmentSlot: '09:00 – 10:30', assessment }
  const created = await call(null, 'POST', '/api/registrations', registration)
  check('inscription acceptée avec réponses', created.status === 201)
  const stored = (await call('admin', 'GET', '/api/admin/registrations')).data.find((row) => row.id === created.data.id)
  check('secteur enregistré (clé en base)', stored.sector === 'enseignement' && stored.sectorSlug === 'enseignement-prive')
  check('réponses enregistrées avec la question et les libellés', stored.assessment.length === assessment.length && stored.assessment.every((item, i) => item.id === assessment[i].id && item.question === assessment[i].question && item.labels.join() === assessment[i].labels.join()))
  check('questions propres au secteur', stored.assessment.some((item) => /élèves|établissement/i.test(item.question)))

  const bad = [
    [{ id: 'x', question: 'Q', kind: 'single', values: ['a', 'b'], labels: ['A', 'B'] }],
    [{ id: 'Bad Id', question: 'Q', kind: 'single', values: ['a'], labels: ['A'] }],
    [{ id: 'x', question: 'Q', kind: 'single', values: ['a'], labels: [] }],
    [{ id: 'x', question: '', kind: 'multi', values: ['a'], labels: ['A'] }],
    [{ id: 'x', question: 'Q', kind: 'single', values: ['a'], labels: ['A'] }, { id: 'x', question: 'Q', kind: 'single', values: ['a'], labels: ['A'] }],
    'pas un tableau',
  ]
  for (const [index, payload] of bad.entries()) {
    const refused = await call(null, 'POST', '/api/registrations', { ...registration, email: `bad${index}@x.test`, assessment: payload })
    check(`réponses invalides refusées (${index})`, refused.status === 400)
  }
  check('inscription sans réponses toujours acceptée (anciens liens)', (await call(null, 'POST', '/api/registrations', { ...registration, email: 'sans@x.test', appointmentSlot: '14:00 – 15:30', assessment: undefined })).status === 201)

  /* Secteur mémorisé sur le compte */
  check('non connecté : refusé', (await call(null, 'POST', '/api/me/public-sector', { sector: 'sante' })).status === 401)
  check('secteur inconnu refusé', (await call('owner', 'POST', '/api/me/public-sector', { sector: 'astronautique' })).status === 400)
  check('secteur enregistré sur le compte', (await call('owner', 'POST', '/api/me/public-sector', { sector: 'tourisme' })).data.publicSector === 'tourisme-hotellerie-restauration')
  check('secteur renvoyé par /api/me', (await call('owner', 'GET', '/api/me')).data.publicSector === 'tourisme-hotellerie-restauration')
  check('« Tous les secteurs » enregistré', (await call('owner', 'POST', '/api/me/public-sector', { sector: null })).data.publicSector === null)
  console.log(`OK expérience secteur (API) : ${checks} vérifications.`)
} finally {
  backend.kill()
  rmSync(dir, { recursive: true, force: true })
}
