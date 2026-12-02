// Contrôle d'origine : une page servie par le même hôte que l'API (allneeds.ma, devlop.allneeds.ma…) est acceptée
// sans être listée ; une page d'un autre site reste refusée. Mode serveur classique et mode Vercel (x-forwarded-*).
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { request } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { isSameOrigin } from '../backend/origin.mjs'

const dir = mkdtempSync(join(tmpdir(), 'allneeds-origin-'))
const baseEnv = { PATH: process.env.PATH, HOME: process.env.HOME, ALLNEEDS_FRONTEND_ORIGIN: 'http://127.0.0.1:5176', CORS_ORIGINS: '', ALLNEEDS_SESSION_SECRET: randomBytes(32).toString('hex'), SUPABASE_URL: '', SUPABASE_SERVICE_ROLE_KEY: '', SMTP_HOST: '' }

/** POST /api/auth/login avec des en-têtes choisis ; 403 = origine refusée, 400/401 = la requête est passée. */
function login(port, headers) {
  return new Promise((resolve, reject) => {
    const body = JSON.stringify({ email: 'personne@x.test', password: 'mauvais-mot-de-passe' })
    const req = request({ host: '127.0.0.1', port, method: 'POST', path: '/api/auth/login', headers: { 'content-type': 'application/json', 'content-length': Buffer.byteLength(body), ...headers } }, (res) => {
      let data = ''
      res.on('data', (chunk) => { data += chunk })
      res.on('end', () => resolve({ status: res.statusCode, error: JSON.parse(data || '{}').error }))
    })
    req.on('error', reject)
    req.end(body)
  })
}
async function waitFor(port) {
  for (let i = 0; i < 100; i++) { try { await login(port, {}); return } catch {} await new Promise((done) => setTimeout(done, 100)) }
  throw new Error(`serveur ${port} indisponible`)
}
let checks = 0
const trace = process.env.TRACE ? console.log : () => {}
const refused = (r) => r.status === 403 && r.error === 'origine refusée'
const check = (label, ok) => { trace(label, ok); assert.ok(ok, label); checks++ }

const children = []
try {
  /* Serveur classique */
  writeFileSync(join(dir, 'db.json'), JSON.stringify({ orgs: [], users: [] }))
  children.push(spawn(process.execPath, ['backend/server.mjs'], { env: { ...baseEnv, PORT: '9071', ALLNEEDS_DATA_DIR: dir }, stdio: 'ignore' }))
  await waitFor(9071)
  check('origine listée acceptée', !refused(await login(9071, { origin: 'http://127.0.0.1:5176' })))
  check('même hôte accepté sans être listé', !refused(await login(9071, { origin: 'http://127.0.0.1:9071' })))
  check('autre site refusé', refused(await login(9071, { origin: 'https://evil.example' })))
  check('x-forwarded-host ignoré hors Vercel', refused(await login(9071, { origin: 'https://evil.example', 'x-forwarded-host': 'evil.example', 'x-forwarded-proto': 'https' })))
  check('sans origine (outil serveur) accepté', !refused(await login(9071, {})))

  /* Mode Vercel : l'hôte public arrive dans x-forwarded-host (testé sur le module, Vercel exige la vraie base) */
  const vercel = (origin, host, proto = 'https') => isSameOrigin(origin, { headers: { host: 'interne.vercel', 'x-forwarded-host': host, 'x-forwarded-proto': proto }, socket: {} }, true)
  for (const host of ['allneeds.ma', 'devlop.allneeds.ma']) check(`https://${host} accepté (Vercel)`, vercel(`https://${host}`, host))
  check('majuscules dans l’origine acceptées', vercel('https://AllNeeds.ma', 'allneeds.ma'))
  check('autre site refusé (Vercel)', !vercel('https://evil.example', 'allneeds.ma'))
  check('http au lieu de https refusé (Vercel)', !vercel('http://allneeds.ma', 'allneeds.ma'))
  check('domaine ressemblant refusé (Vercel)', !vercel('https://allneeds.ma.evil.example', 'allneeds.ma'))
  check('sans origine : pas « même origine »', !vercel('', 'allneeds.ma'))
  console.log(`OK contrôle d'origine : ${checks} vérifications.`)
} finally {
  for (const child of children) child.kill()
  rmSync(dir, { recursive: true, force: true })
}
