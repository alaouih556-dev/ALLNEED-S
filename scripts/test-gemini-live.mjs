// Test d'intégration RÉEL avec Google Gemini (aucune simulation).
// - Lit GEMINI_API_KEY / GEMINI_MODEL / GEMINI_FALLBACK_MODELS depuis l'environnement ou, à défaut, depuis .env (lecture seule).
// - N'affiche jamais la clé. Supabase et Magnific sont désactivés pour l'instance de test : rien n'est écrit en production.
// Étapes : ListModels → appel minimal par modèle → génération réelle d'un site (tâche + suivi) → aperçu HTML réel
//          → identité de marque (le type qui échouait) → demande développeur acceptée seulement avec l'aperçu.
import { spawn } from 'node:child_process'
import { randomBytes, scryptSync } from 'node:crypto'
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const fromFile = existsSync('.env') ? Object.fromEntries(readFileSync('.env', 'utf8').split('\n').filter((line) => /^[A-Z_]+=/.test(line)).map((line) => [line.slice(0, line.indexOf('=')), line.slice(line.indexOf('=') + 1).trim().replace(/^["']|["']$/g, '')])) : {}
const pick = (name) => process.env[name] ?? fromFile[name] ?? ''
const KEY = pick('GEMINI_API_KEY')
const MODEL = pick('GEMINI_MODEL') || 'gemini-3.5-flash-lite'
const FALLBACKS = pick('GEMINI_FALLBACK_MODELS')
if (!KEY) { console.log('GEMINI_API_KEY absent : test réel impossible.'); process.exit(2) }

let passed = 0, failed = 0
const check = (label, ok, info = '') => { if (ok) passed++; else failed++; console.log(`${ok ? 'PASS' : 'FAIL'} ${label}${info ? ` — ${info}` : ''}`) }
const GOOGLE = 'https://generativelanguage.googleapis.com/v1beta'

/* 1. Clé et modèle, directement auprès de Google */
const listStart = Date.now()
const list = await fetch(`${GOOGLE}/models?pageSize=200`, { headers: { 'x-goog-api-key': KEY } })
const listed = await list.json().catch(() => ({}))
check('ListModels : clé acceptée', list.status === 200, `HTTP ${list.status} en ${Date.now() - listStart} ms`)
const names = (listed.models || []).filter((item) => item.supportedGenerationMethods?.includes('generateContent')).map((item) => item.name.replace('models/', ''))
check(`GEMINI_MODEL « ${MODEL} » présent dans ListModels`, names.includes(MODEL))
const chain = [MODEL, ...(FALLBACKS || 'gemini-3.5-flash-lite').split(',').map((item) => item.trim()).filter(Boolean)].filter((item, index, all) => all.indexOf(item) === index)
for (const model of chain) {
  const started = Date.now()
  const response = await fetch(`${GOOGLE}/models/${encodeURIComponent(model)}:generateContent`, { method: 'POST', headers: { 'x-goog-api-key': KEY, 'content-type': 'application/json' }, body: JSON.stringify({ contents: [{ role: 'user', parts: [{ text: 'Reply with the single word: ok' }] }], generationConfig: { maxOutputTokens: 20 } }), signal: AbortSignal.timeout(180_000) }).catch((error) => ({ status: 0, error }))
  const body = response.json ? await response.json().catch(() => null) : null
  console.log(`INFO appel minimal ${model} : HTTP ${response.status} en ${Date.now() - started} ms${body?.error ? ` · ${body.error.status} : ${String(body.error.message).slice(0, 140)}` : ''}`)
}

/* 2. Instance isolée du backend avec la vraie clé */
const API = 9071, origin = 'http://127.0.0.1:9073', base = `http://127.0.0.1:${API}`
const password = randomBytes(18).toString('base64url')
const salt = randomBytes(8).toString('hex')
const passwordHash = `scrypt$${salt}$${scryptSync(password, salt, 64).toString('hex')}`
const account = (id, role, extra = {}) => ({ id, email: `${id}@x.test`, name: id, role, orgIds: role === 'admin' ? ['*'] : [], sectors: [], active: true, passwordHash, passwordConfigured: true, permissions: [], ...extra })
const dir = mkdtempSync(join(tmpdir(), 'allneeds-gemini-live-'))
writeFileSync(join(dir, 'db.json'), JSON.stringify({ orgs: [{ id: 'a', name: 'Cabinet Kiné Test', slug: 'a', sector: 'sante', active: true, modules: {} }], users: [account('admin', 'admin'), account('owner', 'dirigeant', { orgIds: ['a'] })] }))
const env = {
  PATH: process.env.PATH, HOME: process.env.HOME, PORT: String(API), ALLNEEDS_DATA_DIR: dir, ALLNEEDS_FRONTEND_ORIGIN: origin, ALLNEEDS_PUBLIC_URL: origin, ALLNEEDS_SESSION_SECRET: randomBytes(32).toString('hex'),
  SUPABASE_URL: '', SUPABASE_SERVICE_ROLE_KEY: '', MAGNIFIC_API_KEY: '', GEMINI_API_KEY: KEY, GEMINI_MODEL: MODEL, ...(FALLBACKS ? { GEMINI_FALLBACK_MODELS: FALLBACKS } : {}),
}
const logs = []
const backend = spawn(process.execPath, ['backend/server.mjs'], { env, stdio: ['ignore', 'pipe', 'pipe'] })
for (const stream of [backend.stdout, backend.stderr]) stream.on('data', (chunk) => logs.push(...String(chunk).split('\n').filter((line) => /\[gemini\]|\[studio\]/.test(line))))
const cookies = {}
async function call(who, method, path, body, raw) {
  const headers = { origin, cookie: cookies[who] || '' }
  if (body !== undefined && !raw) headers['content-type'] = 'application/json'
  const response = await fetch(base + path, { method, headers, body: raw ? body : body === undefined ? undefined : JSON.stringify(body) })
  const text = await response.text()
  let data = text
  try { data = JSON.parse(text) } catch {}
  return { status: response.status, data, text }
}
try {
  for (let i = 0; i < 100; i++) { try { if ((await fetch(`${base}/api/health`)).ok) break } catch {} await new Promise((done) => setTimeout(done, 100)) }
  for (const id of ['admin', 'owner']) {
    const response = await fetch(`${base}/api/auth/login`, { method: 'POST', headers: { origin, 'content-type': 'application/json' }, body: JSON.stringify({ email: `${id}@x.test`, password }) })
    cookies[id] = (response.headers.get('set-cookie') || '').split(';')[0]
  }
  const profile = await call('owner', 'POST', '/api/studio/profiles', { companyName: 'Cabinet Kiné Test', sector: 'Santé', description: 'Cabinet de kinésithérapie et de rééducation fonctionnelle à Rabat.', services: 'Rééducation post-opératoire, kinésithérapie du sport, massages thérapeutiques', city: 'Rabat', country: 'Maroc', phone: '+212 600 000 000', email: 'contact@kine.test' })
  check('profil Studio créé', profile.status === 201)
  const pid = profile.data.id

  /* Génération réelle d'un site, suivie comme dans le navigateur */
  const t0 = Date.now()
  const started = await call('owner', 'POST', `/api/studio/profiles/${pid}/sites`, { submissionKey: `live-${Date.now()}`, style: 'auto', sections: ['presentation', 'valeur', 'services', 'avantages', 'faq', 'contact'] })
  check('POST site : réponse immédiate 202 avec une tâche', started.status === 202 && started.data.job?.status === 'running', `en ${Date.now() - t0} ms`)
  let job = started.data.job
  let lastLine = ''
  while (job?.status === 'running' && Date.now() - t0 < 600_000) {
    await new Promise((done) => setTimeout(done, 1000))
    job = (await call('admin', 'GET', `/api/studio/jobs/${job.id}`)).data
    const line = `${job.stage} ${job.progress}% ${job.detail}`
    if (line !== lastLine) { console.log(`  [${((Date.now() - t0) / 1000).toFixed(1)} s] ${line}`); lastLine = line }
  }
  const seconds = ((Date.now() - t0) / 1000).toFixed(1)
  if (job.status !== 'completed') console.log('  diagnostic :', JSON.stringify(job.diagnostics || null))
  check('génération de site terminée avec Gemini réel', job.status === 'completed', `${seconds} s · modèle ${job.model}${job.fallbackFrom ? ` (repli depuis ${job.fallbackFrom})` : ''} · tentatives ${JSON.stringify((job.diagnostics?.attempts || []).map((a) => `${a.model}:${a.status ?? a.code}:${a.ms}ms`))}${job.error ? ` · erreur : ${job.error}` : ''}`)
  if (job.status === 'completed') {
    const site = await call('owner', 'GET', `/api/studio/sites/${job.websiteId}`)
    const preview = await call('owner', 'GET', `/api/studio/sites/${job.websiteId}/preview`)
    const headline = site.data.content?.hero?.headline || ''
    check('aperçu HTML réel servi au navigateur', preview.status === 200 && /<section id="services"/.test(preview.text) && preview.text.length > 3000, `${preview.text.length} octets`)
    check('contenu Gemini présent dans l’aperçu', headline.length > 5 && preview.text.includes(headline.slice(0, 12).replace(/&/g, '&amp;').replace(/'/g, '&#39;')), `titre : « ${headline} »`)
    writeFileSync(join(tmpdir(), 'allneeds-gemini-live-preview.html'), preview.text)
    const request = await call('owner', 'POST', '/api/websites', { orgId: 'a', submissionKey: `live-req-${Date.now()}`, brief: { company: 'Cabinet Kiné Test', sector: 'sante', description: 'Site vitrine', sections: ['home', 'contact'], languages: ['fr'], style: 'modern' }, studioWebsiteId: job.websiteId })
    check('demande développeur créée après l’aperçu réel', request.status === 201, `HTTP ${request.status}`)
  }

  /* Identité de marque : le type de génération qui échouait en « délai dépassé » */
  const b0 = Date.now()
  const brand = await call('owner', 'POST', `/api/studio/profiles/${pid}/brand/generate`, { submissionKey: `live-brand-${Date.now()}` })
  check('identité de marque générée avec Gemini réel', brand.status === 201 && brand.data.status === 'completed' && /^#[0-9a-f]{6}$/i.test(brand.data.output?.palette?.primary || ''), `${((Date.now() - b0) / 1000).toFixed(1)} s · HTTP ${brand.status} · modèle ${brand.data.model || '—'}${brand.data.error ? ` · ${brand.data.error}` : ''}`)
} finally {
  await new Promise((done) => setTimeout(done, 300))
  console.log('\nJournal fournisseur (clé masquée) :')
  for (const line of logs) console.log(`  ${line.slice(0, 400)}`)
  check('aucune clé dans les journaux', !logs.some((line) => line.includes(KEY)))
  console.log(`\n${passed} passed, ${failed} failed`)
  backend.kill()
  rmSync(dir, { recursive: true, force: true })
}
process.exit(failed ? 1 : 0)
