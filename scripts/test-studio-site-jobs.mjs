// Génération de site Studio IA : tâches persistées, échéance stricte, nouvel essai, reprise après redémarrage,
// annulation, relance, mode « piloté par requête » (Vercel), aperçu et export.
// Gemini est remplacé par un faux serveur local pour provoquer chaque panne à la demande : ce test valide notre
// exécution, pas la disponibilité de l'API réelle (vérifiée à part avec la vraie clé).
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { randomBytes, scryptSync } from 'node:crypto'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const API = 9081, FAKE = 9082
const base = `http://127.0.0.1:${API}`
const password = randomBytes(18).toString('base64url')
const salt = randomBytes(8).toString('hex')
const dir = mkdtempSync(join(tmpdir(), 'allneeds-sitejobs-'))
writeFileSync(join(dir, 'db.json'), JSON.stringify({
  orgs: [{ id: 'a', name: 'Org A', slug: 'a', sector: 'sante', active: true, modules: {} }],
  users: [{ id: 'admin', email: 'admin@x.test', name: 'Admin', role: 'admin', orgIds: ['*'], sectors: [], active: true, passwordHash: `scrypt$${salt}$${scryptSync(password, salt, 64).toString('hex')}`, passwordConfigured: true, permissions: [] }],
}))

/* ---------- Faux Gemini : chaque réponse est scriptée ---------- */
const plan = [] // { hang } | { delay } | { status, body } | { invalid }
let calls = 0
const sample = (schema, key = '') => {
  if (schema.enum) return schema.enum[0]
  if (schema.pattern) return '#1a5f7a'
  if (schema.type === 'array') return [0, 1, 2].map((i) => sample(schema.items, `${key}${i}`))
  if (schema.type === 'object') return Object.fromEntries(Object.entries(schema.properties).map(([name, child]) => [name, sample(child, name)]))
  return key === 'headline' ? 'Votre santé, notre priorité' : `Texte ${key}`
}
const fake = createServer(async (req, res) => {
  const chunks = []; for await (const chunk of req) chunks.push(chunk)
  const body = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}')
  calls++
  const step = plan.shift() || {}
  if (step.hang) return // ne répond jamais
  if (step.delay) await new Promise((done) => setTimeout(done, step.delay))
  const send = (code, payload) => { if (res.writableEnded || res.destroyed) return; res.writeHead(code, { 'content-type': 'application/json' }); res.end(JSON.stringify(payload)) }
  if (step.status) return send(step.status, step.body || { error: { status: 'ERROR', message: 'scripted' } })
  if (step.invalid) return send(200, { candidates: [{ content: { parts: [{ text: '{ pas du json' }] }, finishReason: 'STOP' }] })
  send(200, { candidates: [{ content: { parts: [{ text: JSON.stringify(sample(body.generationConfig.responseJsonSchema)) }] }, finishReason: 'STOP' }] })
})
await new Promise((done) => fake.listen(FAKE, '127.0.0.1', done))

/* ---------- Backend ---------- */
const secret = randomBytes(32).toString('hex')
let child = null
async function start(extra = {}) {
  child = spawn(process.execPath, ['backend/server.mjs'], {
    env: { PATH: process.env.PATH, HOME: process.env.HOME, PORT: String(API), ALLNEEDS_DATA_DIR: dir, ALLNEEDS_FRONTEND_ORIGIN: base, ALLNEEDS_PUBLIC_URL: base, ALLNEEDS_SESSION_SECRET: secret, SUPABASE_URL: '', SUPABASE_SERVICE_ROLE_KEY: '', SMTP_HOST: '', MAGNIFIC_API_KEY: '', GEMINI_API_KEY: 'fake-gemini-key', GEMINI_MODEL: 'gemini-test', GEMINI_FALLBACK_MODELS: 'gemini-test', GEMINI_RPM: '60', GEMINI_API_BASE: `http://127.0.0.1:${FAKE}`, STUDIO_SITE_TIMEOUT_MS: '10000', ...extra },
    stdio: ['ignore', 'pipe', 'pipe'],
  })
  const proc = child
  proc.logs = ''
  proc.stdout.on('data', (d) => { proc.logs += d })
  proc.stderr.on('data', (d) => { proc.logs += d })
  for (let i = 0; i < 100; i++) { try { await fetch(`${base}/api/me`); return } catch { await sleep(100) } }
  throw new Error('backend indisponible')
}
const stop = async (signal = 'SIGTERM') => { const c = child; child = null; if (!c || c.exitCode !== null) return; await new Promise((done) => { c.on('exit', done); c.kill(signal) }) }
const sleep = (ms) => new Promise((done) => setTimeout(done, ms))
let cookie = ''
async function call(method, path, body, raw = false) {
  const res = await fetch(base + path, { method, headers: { origin: base, cookie, ...(body && !raw ? { 'content-type': 'application/json' } : {}) }, body: body ? (raw ? body : JSON.stringify(body)) : undefined })
  const text = await res.text()
  let data = null; try { data = JSON.parse(text) } catch { data = text }
  return { status: res.status, data, text, type: res.headers.get('content-type') || '' }
}
async function login() {
  const res = await fetch(`${base}/api/auth/login`, { method: 'POST', headers: { origin: base, 'content-type': 'application/json' }, body: JSON.stringify({ email: 'admin@x.test', password }) })
  cookie = res.headers.get('set-cookie').split(';')[0]
}
const active = (job) => job.status === 'queued' || job.status === 'running'
async function waitJob(id, ms = 60_000, drive = false) {
  const end = Date.now() + ms
  let job
  for (;;) {
    job = drive ? (await call('POST', `/api/studio/jobs/${id}/run`, {})).data : (await call('GET', `/api/studio/jobs/${id}`)).data
    if (!active(job) || Date.now() > end) return job
    await sleep(drive ? 300 : 250)
  }
}
let checks = 0
const check = (label, ok, extra = '') => { if (!ok) console.error('ÉCHEC', label, extra); assert.ok(ok, label); checks++ }
const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(64)])
const newSite = (profileId, extra = {}) => call('POST', `/api/studio/profiles/${profileId}/sites`, { submissionKey: randomBytes(8).toString('hex'), sections: ['presentation', 'services', 'galerie', 'contact'], ...extra })

try {
  await start()
  await login()
  const withAssets = (await call('POST', '/api/studio/profiles', { companyName: 'Clinique Atlas', sector: 'Santé', description: 'Clinique de proximité', services: 'Consultations', phone: '+212600000000', email: 'contact@atlas.test', city: 'Rabat' })).data
  const logo = await call('POST', `/api/studio/profiles/${withAssets.id}/files?kind=logo-upload&name=logo.png`, PNG, true)
  const photo = await call('POST', `/api/studio/profiles/${withAssets.id}/files?kind=company-photo&name=photo.png`, PNG, true)
  check('logo et photo importés', logo.status === 201 && photo.status === 201, JSON.stringify([logo.data, photo.data]).slice(0, 200))
  const noImages = (await call('POST', '/api/studio/profiles', { companyName: 'Cabinet Nour', description: 'Cabinet dentaire', services: 'Soins dentaires' })).data

  /* 1. Avec logo et photos du client, images demandées : Magnific n'est PAS appelé, les fichiers du client sont utilisés. */
  let r = await newSite(withAssets.id, { generateImages: true })
  check('création : 202 immédiat, tâche enregistrée', r.status === 202 && r.data.job.status === 'queued' && r.data.job.active === true, JSON.stringify(r.data).slice(0, 300))
  let job = await waitJob(r.data.job.id)
  check('site avec logo/photos : terminé', job.status === 'completed' && job.output?.imagesSkipped === true, JSON.stringify(job).slice(0, 400))
  check('une seule requête Gemini', calls === 1)
  check('étapes réelles enregistrées', ['queued', 'content', 'images', 'render', 'done'].every((s) => job.stages.some((x) => x.stage === s)))
  const site = (await call('GET', `/api/studio/sites/${job.websiteId}`)).data
  const preview = await call('GET', `/api/studio/sites/${job.websiteId}/preview?v=${site.currentVersion}`)
  check('aperçu HTML servi', preview.status === 200 && preview.type.includes('text/html') && preview.text.includes('Votre santé, notre priorité'))
  check('aperçu : logo et photo du client', preview.text.includes(logo.data.id) && preview.text.includes(photo.data.id), preview.text.slice(0, 200))
  check('aperçu : navigation interne et responsive', /href="#[a-z]/.test(preview.text) && /@media/.test(preview.text) && /<nav\b/.test(preview.text))
  const download = await fetch(`${base}/api/studio/sites/${job.websiteId}/preview?download=1&v=${site.currentVersion}`, { headers: { cookie } })
  const exported = await download.text()
  check('export du code source', download.status === 200 && /attachment/.test(download.headers.get('content-disposition') || '') && exported.includes('<!doctype html') || exported.includes('<!DOCTYPE html'))
  check('export autonome (images intégrées)', !exported.includes('/api/studio/files/'))

  /* 2. Sans aucune image. */
  job = await waitJob((await newSite(noImages.id)).data.job.id)
  check('site sans image : terminé', job.status === 'completed', JSON.stringify(job).slice(0, 300))

  /* 3. Gemini ne répond jamais : échéance stricte, 2 tentatives, puis échec clair. */
  calls = 0; plan.push({ hang: true }, { hang: true })
  let t0 = Date.now()
  job = await waitJob((await newSite(noImages.id)).data.job.id, 60_000)
  check('délai dépassé : échec après 2 tentatives', job.status === 'failed' && job.errorCode === 'PROVIDER_TIMEOUT' && job.attempts === 2 && calls === 2, JSON.stringify({ s: job.status, c: job.errorCode, a: job.attempts, calls }))
  check('délai dépassé : borné (≈ 2 × 10 s)', Date.now() - t0 < 35_000, String(Date.now() - t0))
  check('délai dépassé : message clair, relance possible', /pas répondu à temps/.test(job.error) && job.canRetry === true && job.active === false)
  const failedId = job.id

  /* 4. Relance d'une tâche échouée. */
  calls = 0
  r = await call('POST', `/api/studio/jobs/${failedId}/retry`, {})
  check('relance : nouvelle tâche', r.status === 202 && r.data.job.id !== failedId && r.data.job.attempts === 0)
  job = await waitJob(r.data.job.id)
  check('relance : terminée', job.status === 'completed' && calls === 1)

  /* 5. Limite de débit (429 avec délai) puis succès au 2e essai. */
  calls = 0; plan.push({ status: 429, body: { error: { status: 'RESOURCE_EXHAUSTED', message: 'quota', details: [{ '@type': 'type.googleapis.com/google.rpc.RetryInfo', retryDelay: '2s' }] } } })
  job = await waitJob((await newSite(noImages.id)).data.job.id)
  check('429 : nouvel essai puis succès', job.status === 'completed' && job.attempts === 2 && calls === 2, JSON.stringify({ s: job.status, a: job.attempts, calls, e: job.error }))

  /* 6. Réponse illisible deux fois : échec explicite, aucun site créé. */
  calls = 0; plan.push({ invalid: true }, { invalid: true })
  const before = (await call('GET', `/api/studio/profiles/${noImages.id}/sites`)).data.length
  job = await waitJob((await newSite(noImages.id)).data.job.id)
  check('JSON invalide : échec après 2 tentatives', job.status === 'failed' && job.errorCode === 'INVALID_OUTPUT' && calls === 2, JSON.stringify({ s: job.status, c: job.errorCode, calls }))
  check('JSON invalide : aucun site fantôme', (await call('GET', `/api/studio/profiles/${noImages.id}/sites`)).data.length === before)

  /* 7. Annulation pendant l'appel Gemini. */
  calls = 0; plan.push({ delay: 4000 })
  r = await newSite(noImages.id)
  while (calls === 0) await sleep(50)
  job = (await call('POST', `/api/studio/jobs/${r.data.job.id}/cancel`, {})).data
  check('annulation : immédiate', job.status === 'cancelled' && job.active === false && job.canRetry === true)
  await sleep(4500)
  job = (await call('GET', `/api/studio/jobs/${r.data.job.id}`)).data
  check('annulation : reste annulée, aucun site', job.status === 'cancelled' && !job.output && (await call('GET', `/api/studio/profiles/${noImages.id}/sites`)).data.length === before)
  check('le bouton n’est pas bloqué après échec/annulation', (await newSite(noImages.id)).status === 202)
  await waitJob((await call('GET', `/api/studio/profiles/${noImages.id}/jobs`)).data.find(active)?.id || 'none')

  /* 8. Redémarrage brutal du serveur pendant l'appel Gemini : reprise, une seule nouvelle requête. */
  calls = 0; plan.push({ delay: 6000 }, { delay: 1500 })
  r = await newSite(withAssets.id)
  const crashId = r.data.job.id
  while (calls === 0) await sleep(50)
  await stop('SIGKILL')
  const stored = JSON.parse(readFileSync(join(dir, 'db.json'), 'utf8')).studioGenerations.find((x) => x.id === crashId)
  check('état persisté avant le crash', stored.status === 'running' && stored.attempts === 1 && stored.stage === 'content')
  await start()
  const list = (await call('GET', `/api/studio/profiles/${withAssets.id}/jobs`)).data
  check('actualisation : la tâche active est retrouvée', list.some((x) => x.id === crashId && x.active))
  job = await waitJob(crashId)
  check('reprise après redémarrage : terminée', job.status === 'completed' && job.attempts === 2 && calls === 2, JSON.stringify({ s: job.status, a: job.attempts, calls, e: job.error }))
  check('reprise journalisée', job.stages.some((x) => /Reprise/.test(x.detail)) && child.logs.includes('job.resume-on-start'))

  /* 9. Ancienne tâche bloquée (format précédent, sans plan) : jamais « en cours » indéfiniment. */
  await stop()
  const raw = JSON.parse(readFileSync(join(dir, 'db.json'), 'utf8'))
  raw.studioGenerations.push({ id: 'stj-legacy', job: true, type: 'site', status: 'running', profileId: noImages.id, ownerId: 'admin', stage: 'content', stages: [], createdAt: new Date(Date.now() - 3600_000).toISOString(), input: {} })
  writeFileSync(join(dir, 'db.json'), JSON.stringify(raw))
  await start()
  job = (await call('GET', '/api/studio/jobs/stj-legacy')).data
  check('tâche orpheline : marquée échouée', job.status === 'failed' && job.errorCode === 'INTERRUPTED' && job.active === false)

  /* 10. Mode piloté par requête (comme sur Vercel) : rien n'avance sans requête, /run exécute l'étape et la persiste. */
  await stop()
  await start({ STUDIO_JOB_DRIVER: 'request' })
  calls = 0
  r = await newSite(noImages.id)
  await sleep(1500)
  job = (await call('GET', `/api/studio/jobs/${r.data.job.id}`)).data
  check('serverless : aucune exécution cachée après la réponse', job.status === 'queued' && calls === 0 && job.driver === 'request')
  job = await waitJob(r.data.job.id, 30_000, true)
  check('serverless : /run termine la génération', job.status === 'completed' && calls === 1, JSON.stringify({ s: job.status, calls, e: job.error }))
  const persisted = JSON.parse(readFileSync(join(dir, 'db.json'), 'utf8')).studioGenerations.find((x) => x.id === job.id)
  check('serverless : résultat persisté', persisted.status === 'completed' && persisted.output?.websiteId === job.websiteId)

  /* Journal structuré, sans secret. */
  check('journal : étapes clés présentes', ['job.created', 'gemini.request.sent', 'gemini.parsed', 'render.done', 'preview.ready', 'job.completed'].every((e) => child.logs.includes(e)))
  check('journal : clé jamais écrite', !child.logs.includes('fake-gemini-key'))
  console.log(`OK tâches de site Studio IA : ${checks} vérifications (assets client, sans image, délai, 429, JSON invalide, annulation, relance, redémarrage, orpheline, serverless, aperçu, export).`)
} catch (error) {
  console.error(child?.logs?.split('\n').slice(-25).join('\n'))
  throw error
} finally {
  await stop()
  fake.close()
  rmSync(dir, { recursive: true, force: true })
}
