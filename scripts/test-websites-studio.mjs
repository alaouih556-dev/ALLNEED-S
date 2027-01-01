// Parcours complet sur une base temporaire. Magnific est remplacé par un faux serveur local :
// ce test valide notre intégration, il ne prouve pas que l'API réelle répond.
// Gemini et Magnific (images) sont aussi simulés : la génération réelle reste à vérifier avec de vraies clés.
import { spawn } from 'node:child_process'
import { randomBytes, scryptSync } from 'node:crypto'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const API = 9061, FAKE = 9062, origin = 'http://127.0.0.1:9063', base = `http://127.0.0.1:${API}`
const password = randomBytes(18).toString('base64url')
const salt = randomBytes(8).toString('hex')
const passwordHash = `scrypt$${salt}$${scryptSync(password, salt, 64).toString('hex')}`
const pos = (level, departmentId, teamId = null) => ({ level, departmentId, teamId, strategyManager: false })
const account = (id, role, extra = {}) => ({ id, email: `${id}@x.test`, name: id, role, orgIds: role === 'admin' ? ['*'] : [], sectors: [], active: true, passwordHash, passwordConfigured: true, permissions: [], ...extra })
const dir = mkdtempSync(join(tmpdir(), 'allneeds-projects-'))
writeFileSync(join(dir, 'db.json'), JSON.stringify({
  orgs: [{ id: 'a', name: 'Org A', slug: 'a', sector: 'sante', active: true, modules: {} }, { id: 'b', name: 'Org B', slug: 'b', sector: 'sante', active: true, modules: {} }],
  users: [
    account('admin', 'admin'), account('dev', 'staff', { orgPosition: pos('member', 'marketing', 'dev-ai') }), account('dev2', 'staff', { orgPosition: pos('member', 'marketing', 'dev-ai') }),
    account('design', 'staff', { orgPosition: pos('member', 'marketing', 'design') }), account('am', 'concierge', { orgIds: ['a'] }), account('sales', 'sales'),
    account('ownerA', 'dirigeant', { orgIds: ['a'] }), account('collabA', 'collaborateur', { orgIds: ['a'] }), account('ownerB', 'dirigeant', { orgIds: ['b'] }), account('agent1', 'agent'),
  ],
}))

/* Faux Magnific, conforme à la forme documentée. */
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=', 'base64')
const runs = new Map()
let runCalls = 0
let geminiCalls = 0
/** Réponses imposées au faux Gemini, consommées dans l'ordre (statut HTTP, délai, corps). */
const geminiPlan = []
const geminiModels = []
const geminiRequests = []
let imageCalls = 0
const imageRequests = []
/** Réponse factice conforme au schéma JSON demandé. */
const sample = (schema, key = '') => {
  if (schema.enum) return schema.enum[0]
  if (schema.pattern) return '#1a5f7a'
  if (schema.type === 'array') return [0, 1, 2].map((i) => sample(schema.items, `${key}${i}`))
  if (schema.type === 'object') return Object.fromEntries(Object.entries(schema.properties).map(([name, child]) => [name, sample(child, name)]))
  return key === 'hashtags' ? 'allneeds' : `Texte ${key}`
}
const readJson = async (req) => { const chunks = []; for await (const chunk of req) chunks.push(chunk); return chunks.length ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : {} }
const fake = createServer(async (req, res) => {
  const send = (code, body) => { res.writeHead(code, { 'content-type': 'application/json' }); res.end(JSON.stringify(body)) }
  if (req.url.startsWith('/v1beta/models/')) {
    if (req.headers['x-goog-api-key'] !== 'fake-gemini-key') return send(400, { error: { status: 'INVALID_ARGUMENT', message: 'API key not valid' } })
    const body = await readJson(req)
    geminiCalls++
    geminiRequests.push(body)
    geminiModels.push(decodeURIComponent(req.url.split('/models/')[1].split(':')[0]))
    const step = geminiPlan.shift()
    if (step?.delay) await new Promise((done) => setTimeout(done, step.delay))
    if (step?.status) return send(step.status, step.body || { error: { status: step.reason || 'ERROR', message: step.message || 'scripted failure' } })
    if (JSON.stringify(body).includes('QUOTA-TEST')) return send(429, { error: { status: 'RESOURCE_EXHAUSTED' } })
    return send(200, { candidates: [{ content: { parts: [{ text: JSON.stringify(sample(body.generationConfig.responseJsonSchema)) }] }, finishReason: 'STOP' }] })
  }
  if (req.headers['x-magnific-api-key'] === 'fake-test-key' && req.method === 'POST' && req.url === '/v1/ai/text-to-image') {
    const body = await readJson(req)
    imageCalls++
    imageRequests.push(body)
    const dimensions = body.image.size === 'portrait_2_3' ? { width: 1024, height: 1536 } : { width: 1024, height: 1024 }
    return send(200, { data: Array.from({ length: body.num_images }, () => ({ base64: PNG.toString('base64'), has_nsfw: false })), meta: { image: { size: body.image.size, ...dimensions } } })
  }
  if (req.headers['x-magnific-api-key'] !== 'fake-test-key') return send(401, {})
  if (req.method === 'GET' && /^\/v1\/ai\/flows\/[A-Za-z0-9]+$/.test(req.url)) return send(200, { data: { sqid: req.url.split('/').pop(), name: 'Flow', tool_metadata: { total_cost: 5 }, inputs: [{ id: 'n1', api_key: 'photo', type: 'creation', label: 'Photo', required: true, config: { mediaType: 'image' } }, { id: 'n2', api_key: 'prompt', type: 'text', label: 'Prompt', required: true }] } })
  if (req.method === 'POST' && req.url.endsWith('/run')) { runCalls++; const id = `run${runCalls}`; runs.set(id, 0); return send(202, { status: 'running', workflow_run_identifier: id }) }
  const run = req.url.match(/\/runs\/([^/]+)$/)
  if (run) {
    if (!runs.has(run[1])) return send(404, {})
    const seen = runs.get(run[1]); runs.set(run[1], seen + 1)
    return send(200, { data: { run_id: run[1], status: seen ? 'completed' : 'running', app_id: 'xUPRjfWKMO', result: seen ? { images: [{ id: 'i1', url: 'https://127.0.0.1/blocked.png', width: 10, height: 10 }] } : null } })
  }
  send(404, {})
})
await new Promise((resolve) => fake.listen(FAKE, '127.0.0.1', resolve))

const env = { ...process.env, PORT: String(API), ALLNEEDS_DATA_DIR: dir, ALLNEEDS_FRONTEND_ORIGIN: origin, ALLNEEDS_PUBLIC_URL: origin, ALLNEEDS_SESSION_SECRET: randomBytes(32).toString('hex'), MAGNIFIC_API_KEY: 'fake-test-key', MAGNIFIC_API_BASE: `http://127.0.0.1:${FAKE}`, GEMINI_API_KEY: 'fake-gemini-key', GEMINI_MODEL: 'gemini-test-model', GEMINI_FALLBACK_MODELS: 'gemini-test-fallback', GEMINI_RPM: '60', GEMINI_TIMEOUT_MS: '5000', GEMINI_API_BASE: `http://127.0.0.1:${FAKE}` }
for (const key of ['SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY', 'NODE_ENV', 'VERCEL', 'EMAIL_HOST', 'ALLNEEDS_ADMIN_PASSWORD', 'ALLNEEDS_SALES_PASSWORD']) delete env[key]
const backend = spawn(process.execPath, ['backend/server.mjs'], { env, stdio: 'ignore' })
for (let i = 0; i < 80; i++) { try { if ((await fetch(`${base}/api/health`)).ok) break } catch {} await new Promise((done) => setTimeout(done, 100)) }

let passed = 0, failed = 0
const check = (label, ok) => { if (ok) passed++; else { failed++; console.log(`FAIL ${label}`) } }
/** Attend la fin réelle d'une tâche de génération (interrogation, comme le navigateur). */
async function waitJob(who, job, timeoutMs = 60_000) {
  const end = Date.now() + timeoutMs
  let current = job
  while (current?.status === 'running' && Date.now() < end) { await new Promise((done) => setTimeout(done, 150)); current = (await call(who, 'GET', `/api/studio/jobs/${job.id}`)).data }
  return current
}
async function siteFrom(who, path, body) {
  const started = await call(who, 'POST', path, body)
  const job = await waitJob(who, started.data.job)
  const site = job?.websiteId && job.status === 'completed' ? await call(who, 'GET', `/api/studio/sites/${job.websiteId}`) : { status: 0, data: {} }
  return { started, job, site, status: site.status, data: site.data }
}
const cookies = {}
async function call(who, method, path, body, raw) {
  const headers = { origin, cookie: cookies[who] || '' }
  if (body !== undefined && !raw) headers['content-type'] = 'application/json'
  const response = await fetch(base + path, { method, headers, redirect: 'manual', body: raw ? body : body === undefined ? undefined : JSON.stringify(body) })
  const bytes = Buffer.from(await response.arrayBuffer())
  const text = bytes.toString('utf8')
  let data = text
  try { data = JSON.parse(text) } catch {}
  return { status: response.status, data, text, bytes, headers: response.headers }
}
for (const id of ['admin', 'dev', 'dev2', 'design', 'am', 'sales', 'ownerA', 'collabA', 'ownerB', 'agent1']) {
  const response = await fetch(`${base}/api/auth/login`, { method: 'POST', headers: { origin, 'content-type': 'application/json' }, body: JSON.stringify({ email: `${id}@x.test`, password }) })
  cookies[id] = response.headers.get('set-cookie').split(';')[0]
  check(`login ${id}`, response.ok)
}
const brief = { company: 'Clinique Test', sector: 'sante', description: 'Une description', sections: ['home', 'contact'], languages: ['fr'], style: 'modern' }
const unread = async (who, type) => (await call(who, 'GET', '/api/notifications')).data.filter((item) => item.type === type).length

try {
  /* Accès */
  check('sales blocked from websites', (await call('sales', 'GET', '/api/websites')).status === 403)
  check('sales blocked from studio', (await call('sales', 'GET', '/api/studio/workflows')).status === 403)
  check('non-dev staff blocked from websites', (await call('design', 'GET', '/api/websites')).status === 403)
  check('developer blocked from studio', (await call('dev', 'GET', '/api/studio/workflows')).status === 403)

  /* Fichiers */
  check('fake image refused', (await call('ownerA', 'POST', '/api/websites/files?orgId=a&kind=logo&name=x.png', Buffer.from('<svg onload=alert(1)></svg>'), true)).status === 400)
  check('upload to other org refused', (await call('ownerA', 'POST', '/api/websites/files?orgId=b&kind=logo&name=x.png', PNG, true)).status === 403)
  check('oversized file refused', (await call('ownerA', 'POST', '/api/websites/files?orgId=a&kind=logo&name=x.png', Buffer.concat([PNG, Buffer.alloc(4.2 * 1024 * 1024)]), true)).status === 413)
  const logo = await call('ownerA', 'POST', '/api/websites/files?orgId=a&kind=logo&name=logo.png', PNG, true)
  check('valid upload', logo.status === 201)
  check('pending file hidden from other client', (await call('ownerB', 'GET', logo.data.url)).status === 404)

  /* Soumission */
  check('other org refused', (await call('ownerA', 'POST', '/api/websites', { orgId: 'b', submissionKey: 'x1', brief })).status === 403)
  check('missing company refused', (await call('ownerA', 'POST', '/api/websites', { orgId: 'a', submissionKey: 'x2', brief: { ...brief, company: '' } })).status === 400)
  check('javascript link refused', (await call('ownerA', 'POST', '/api/websites', { orgId: 'a', submissionKey: 'x3', brief: { ...brief, inspirationUrls: ['javascript:alert(1)'] } })).status === 400)
  const created = await call('ownerA', 'POST', '/api/websites', { orgId: 'a', submissionKey: 'k1', brief, fileIds: [logo.data.id] })
  check('request created', created.status === 201 && created.data.status === 'new')
  const id = created.data.id
  check('double submit is deduplicated', (await call('ownerA', 'POST', '/api/websites', { orgId: 'a', submissionKey: 'k1', brief })).data.id === id && (await call('admin', 'GET', '/api/websites')).data.length === 1)
  check('client notified', await unread('ownerA', 'website.submitted') === 1)
  check('admin notified', await unread('admin', 'website.new') === 1)

  /* Isolation */
  check('other org cannot read', (await call('ownerB', 'GET', `/api/websites/${id}`)).status === 404)
  check('other org list empty', (await call('ownerB', 'GET', '/api/websites')).data.length === 0)
  check('other org cannot read asset', (await call('ownerB', 'GET', logo.data.url)).status === 404)
  check('same-org collaborator cannot read other member request', (await call('collabA', 'GET', `/api/websites/${id}`)).status === 404)
  check('assigned commercial can read', (await call('am', 'GET', `/api/websites/${id}`)).status === 200)
  check('unassigned developer cannot read', (await call('dev', 'GET', `/api/websites/${id}`)).status === 404)

  /* Attribution et droits */
  check('client cannot assign', (await call('ownerA', 'POST', `/api/websites/${id}/assign`, { developerId: 'dev' })).status === 403)
  check('client cannot change status', (await call('ownerA', 'POST', `/api/websites/${id}/status`, { status: 'delivered' })).status === 403)
  check('non-developer cannot be assigned', (await call('admin', 'POST', `/api/websites/${id}/assign`, { developerId: 'design' })).status === 400)
  const assigned = await call('admin', 'POST', `/api/websites/${id}/assign`, { developerId: 'dev' })
  check('admin assigns', assigned.data.status === 'assigned')
  check('developer notified', await unread('dev', 'website.assigned') === 1)
  check('other developer still blocked', (await call('dev2', 'GET', `/api/websites/${id}`)).status === 404)
  check('developer cannot publish', (await call('dev', 'POST', `/api/websites/${id}/publish`, {})).status === 403)
  check('developer cannot reassign', (await call('dev', 'POST', `/api/websites/${id}/assign`, { developerId: 'dev2' })).status === 403)
  check('developer cannot jump to delivered', (await call('dev', 'POST', `/api/websites/${id}/status`, { status: 'delivered' })).status === 409)
  check('developer starts', (await call('dev', 'POST', `/api/websites/${id}/status`, { status: 'in_progress' })).data.status === 'in_progress')
  check('client told creation started', await unread('ownerA', 'website.started') === 1)

  /* Notes internes */
  await call('dev', 'POST', `/api/websites/${id}/notes`, { text: 'SECRET-INTERNAL-NOTE' })
  const clientView = await call('ownerA', 'GET', `/api/websites/${id}`)
  check('internal note hidden from client', !clientView.text.includes('SECRET-INTERNAL-NOTE') && clientView.data.notes === undefined)
  check('developer identity hidden from client', clientView.data.developerId === undefined && clientView.data.developerName === null)

  /* Livraison */
  for (const bad of ['javascript:alert(1)', 'http://example.com', 'https://localhost/x', 'https://169.254.169.254/', 'https://u:p@example.com']) check(`unsafe url refused: ${bad}`, (await call('dev', 'POST', `/api/websites/${id}/submit`, { previewUrl: bad })).status === 400)
  const submitted = await call('dev', 'POST', `/api/websites/${id}/submit`, { previewUrl: 'https://preview.invalid/site' })
  check('submitted for review', submitted.data.status === 'ready_for_review')
  check('admin told to review', await unread('admin', 'website.review') === 1)
  const before = await call('ownerA', 'GET', `/api/websites/${id}`)
  check('unapproved preview hidden from client', !before.text.includes('preview.invalid'))
  check('client not told ready before approval', await unread('ownerA', 'website.ready') === 0)
  const published = await call('admin', 'POST', `/api/websites/${id}/publish`, {})
  check('admin publishes', published.data.status === 'delivered')
  const after = await call('ownerA', 'GET', `/api/websites/${id}`)
  check('client sees delivered link', after.data.websiteUrl === 'https://preview.invalid/site')
  check('unreachable site is not embedded', after.data.embeddable === false)
  check('client told ready', await unread('ownerA', 'website.ready') === 1)

  /* Modification */
  check('other client cannot request revision', (await call('ownerB', 'POST', `/api/websites/${id}/revisions`, { message: 'x' })).status === 404)
  check('revision requested', (await call('ownerA', 'POST', `/api/websites/${id}/revisions`, { message: 'Changer le logo' })).data.status === 'revision_requested')
  check('admin told of revision', await unread('admin', 'website.revision') === 1)
  check('developer restarts revision', (await call('dev', 'POST', `/api/websites/${id}/status`, { status: 'in_progress' })).data.status === 'in_progress')
  check('client told revision update', await unread('ownerA', 'website.revision_update') === 1)

  /* Imports */
  await call('admin', 'POST', '/api/websites/imports', { records: [{ sourceId: 's1', name: 'Ancien site', url: 'https://old.invalid/' }] })
  check('import hidden until reviewed', (await call('ownerA', 'GET', '/api/websites/imports')).data.length === 0)
  const imported = (await call('admin', 'GET', '/api/websites/imports')).data[0]
  await call('admin', 'PATCH', `/api/websites/imports/${imported.id}`, { orgId: 'a' })
  check('import visible to assigned org', (await call('ownerA', 'GET', '/api/websites/imports')).data.length === 1)
  check('import hidden from other org', (await call('ownerB', 'GET', '/api/websites/imports')).data.length === 0)
  check('import not duplicated', (await call('admin', 'POST', '/api/websites/imports', { records: [{ sourceId: 's1', name: 'Ancien site', url: 'https://old.invalid/' }] })).data.skipped === 1)

  /* Studio, contre le faux serveur */
  const flows = await call('ownerA', 'GET', '/api/studio/workflows')
  check('workflows listed', flows.data.workflows.length === 4 && flows.data.workflows.every((flow) => flow.state === 'available'))
  check('credit cost hidden from client', !('cost' in flows.data.workflows[0]))
  check('api key never returned', !flows.text.includes('fake-test-key'))
  const photo = await call('ownerA', 'POST', '/api/studio/uploads?name=p.png', PNG, true)
  check('studio upload', photo.status === 201)
  check('other user photo refused', (await call('ownerB', 'POST', '/api/studio/generations', { submissionKey: 'g0', workflowKey: 'photo-image', inputs: { photo: photo.data.id, prompt: 'x' } })).status === 400)
  check('unknown input refused', (await call('ownerA', 'POST', '/api/studio/generations', { submissionKey: 'g1', workflowKey: 'photo-image', inputs: { photo: photo.data.id, prompt: 'x', hack: 1 } })).status === 400)
  check('missing input refused', (await call('ownerA', 'POST', '/api/studio/generations', { submissionKey: 'g2', workflowKey: 'photo-image', inputs: { photo: photo.data.id } })).status === 400)
  const generation = await call('ownerA', 'POST', '/api/studio/generations', { submissionKey: 'g3', workflowKey: 'photo-image', inputs: { photo: photo.data.id, prompt: 'Un visuel' } })
  check('generation running', generation.status === 201 && generation.data.status === 'running')
  check('duplicate generation not re-run', (await call('ownerA', 'POST', '/api/studio/generations', { submissionKey: 'g3', workflowKey: 'photo-image', inputs: { photo: photo.data.id, prompt: 'Un visuel' } })).status === 200 && runCalls === 1)
  check('cooldown enforced', (await call('ownerA', 'POST', '/api/studio/generations', { submissionKey: 'g4', workflowKey: 'photo-image', inputs: { photo: photo.data.id, prompt: 'Un visuel' } })).status === 429 && runCalls === 1)
  check('other org cannot read generation', (await call('ownerB', 'GET', `/api/studio/generations/${generation.data.id}`)).status === 404)
  check('commercial of org can read', (await call('am', 'GET', `/api/studio/generations/${generation.data.id}`)).status === 200)
  await call('ownerA', 'GET', `/api/studio/generations/${generation.data.id}`)
  await new Promise((done) => setTimeout(done, 3200))
  await call('ownerA', 'GET', `/api/studio/generations/${generation.data.id}`)
  await new Promise((done) => setTimeout(done, 3200))
  const finished = await call('ownerA', 'GET', `/api/studio/generations/${generation.data.id}`)
  check('generation completes', finished.data.status === 'completed' && finished.data.assets.length === 1)
  check('private-address output not copied', finished.data.assets[0]?.temporary === true)
  check('run id hidden from client', finished.data.runId === undefined)
  const forbiddenImport = await call('ownerA', 'POST', '/api/studio/imports', { runId: 'run1' })
  check('client cannot import', forbiddenImport.status === 403)
  runs.set('runX', 1)
  const importedRun = await call('admin', 'POST', '/api/studio/imports', { runId: 'runX' })
  check('run imported as pending', importedRun.status === 201 && importedRun.data.reviewStatus === 'pending')
  check('pending import hidden from client', !(await call('ownerA', 'GET', '/api/studio/generations')).data.some((item) => item.id === importedRun.data.id))
  check('import owner must belong to org', (await call('admin', 'PATCH', `/api/studio/imports/${importedRun.data.id}`, { orgId: 'a', ownerId: 'ownerB' })).status === 400)
  await call('admin', 'PATCH', `/api/studio/imports/${importedRun.data.id}`, { orgId: 'a', ownerId: 'ownerA' })
  check('assigned import visible', (await call('ownerA', 'GET', '/api/studio/generations')).data.some((item) => item.id === importedRun.data.id))

  /* ===== Studio IA reconstruit ===== */
  const config = await call('ownerA', 'GET', '/api/studio/config')
  check('studio config: providers configured', config.data.gemini.configured && config.data.magnific.configured && config.data.gemini.model === 'gemini-test-model')
  check('studio config: no key leaked', !config.text.includes('fake-gemini-key') && !config.text.includes('fake-test-key'))
  check('studio: developer blocked', (await call('dev', 'GET', '/api/studio/profiles')).status === 403)
  check('studio: sales blocked', (await call('sales', 'GET', '/api/studio/profiles')).status === 403)

  /* Profils et isolation */
  check('profile: company name required', (await call('ownerA', 'POST', '/api/studio/profiles', { sector: 'Santé' })).status === 400)
  check('profile: javascript link refused', (await call('ownerA', 'POST', '/api/studio/profiles', { companyName: 'X', socialLinks: ['javascript:alert(1)'] })).status === 400)
  const profile = await call('ownerA', 'POST', '/api/studio/profiles', { companyName: 'Clinique <script>alert(1)</script>', orgId: 'b', sector: 'Santé', description: 'Soins dentaires', services: 'Implants, détartrage', phone: '+212 600 000 000', email: 'contact@clinique.test', city: 'Rabat', socialLinks: ['instagram.com/clinique'] })
  check('profile: client profile forced to own org', profile.status === 201 && profile.data.orgId === 'a')
  const pid = profile.data.id
  check('profile: other org cannot read', (await call('ownerB', 'GET', `/api/studio/profiles/${pid}`)).status === 404)
  check('profile: other org list excludes', !(await call('ownerB', 'GET', '/api/studio/profiles')).data.some((item) => item.id === pid))
  check('profile: org commercial can read', (await call('am', 'GET', `/api/studio/profiles/${pid}`)).status === 200)

  /* Avatar IA (Gemini prompt -> Magnific image, 2:3 portrait) */
  const avatarGeminiBefore = geminiCalls
  const avatarImageBefore = imageCalls
  const avatar = await call('ownerA', 'POST', `/api/studio/profiles/${pid}/avatars`, {
    submissionKey: 'avatar-portrait-2-3',
    persona: 'modern tech founder',
    personaDetails: 'Gender: Female',
    faceStyle: 'photorealistic',
    faceDetails: 'Expression: Friendly smile; Aspect ratio: 2:3 Portrait',
    bodyShape: 'average',
    framing: 'head-and-shoulders',
    aspectRatio: '2:3 Portrait',
    bodyDetails: 'Dress code: Smart Casual; Navy blazer',
    skinTone: 'brown',
    skinToneDetails: '#D4A373',
    outfitPalette: 'Navy #1D3557; Teal #168C8C',
    backgroundTone: 'Modern blurred office; soft daylight',
    hairColor: 'dark brown',
    hairDetails: 'Short textured; #281810',
    language: 'Français',
    languageDetails: '',
    voiceStyle: 'warm and confident',
    voiceDetails: '',
  })
  const avatarImageRequest = imageRequests[avatarImageBefore]
  const avatarPromptRequest = geminiRequests[avatarGeminiBefore]
  check('avatar: Gemini prompt generated then Magnific image created', avatar.status === 201 && avatar.data?.status === 'completed' && geminiCalls === avatarGeminiBefore + 1 && imageCalls === avatarImageBefore + 1 && avatarPromptRequest?.contents?.[0]?.parts?.[0]?.text?.includes('Write one polished English prompt'))
  check('avatar: 2:3 portrait maps to Magnific portrait_2_3', avatarImageRequest?.image?.size === 'portrait_2_3' && avatar.data?.input?.aspectRatio === '2:3 Portrait')
  check('avatar: Gemini prompt passed to Magnific and portrait dimensions returned', avatar.data?.output?.prompt === avatarImageRequest?.prompt && avatar.data?.assets?.length === 1 && avatar.data?.assets?.[0]?.width === 1024 && avatar.data?.assets?.[0]?.height === 1536)
  const avatarHistory = await call('ownerA', 'GET', `/api/studio/profiles/${pid}/generations?type=avatar`)
  check('avatar: generation is persisted in history', avatarHistory.status === 200 && Array.isArray(avatarHistory.data) && avatarHistory.data.some((item) => item.id === avatar.data?.id && item.output?.prompt === avatar.data?.output?.prompt))
  const avatarDownload = avatar.data?.assets?.[0] ? await call('ownerA', 'GET', avatar.data.assets[0].downloadUrl) : { status: 0 }
  check('avatar: generated asset download is available', avatarDownload.status === 200)

  check('profile: commercial cannot create for foreign org', (await call('am', 'POST', '/api/studio/profiles', { companyName: 'B', orgId: 'b' })).status === 403)
  const prospect = await call('agent1', 'POST', '/api/studio/profiles', { companyName: 'Prospect Riad', prospectName: 'M. Test' })
  check('profile: field commercial creates prospect workspace', prospect.status === 201 && prospect.data.isProspect)
  check('profile: prospect hidden from clients', (await call('ownerA', 'GET', `/api/studio/profiles/${prospect.data.id}`)).status === 404)
  check('profile: field commercial cannot attach to client', (await call('agent1', 'POST', `/api/studio/profiles/${prospect.data.id}/attach`, { orgId: 'a' })).status === 403)
  const amProspect = await call('am', 'POST', '/api/studio/profiles', { companyName: 'Prospect AM' })
  const attached = await call('am', 'POST', `/api/studio/profiles/${amProspect.data.id}/attach`, { orgId: 'a' })
  check('profile: commercial attaches prospect to its client', attached.status === 200 && attached.data.orgId === 'a')
  check('profile: attached workspace visible to client', (await call('ownerA', 'GET', `/api/studio/profiles/${amProspect.data.id}`)).status === 200)
  check('profile: attach is not repeatable', (await call('am', 'POST', `/api/studio/profiles/${amProspect.data.id}/attach`, { orgId: 'a' })).status === 409)

  /* Fichiers */
  check('studio file: fake image refused', (await call('ownerA', 'POST', `/api/studio/profiles/${pid}/files?kind=product-photo&name=x.png`, Buffer.from('<svg onload=alert(1)>'), true)).status === 400)
  check('studio file: unknown kind refused', (await call('ownerA', 'POST', `/api/studio/profiles/${pid}/files?kind=exe&name=x.png`, PNG, true)).status === 400)
  const uploadedLogo = await call('ownerA', 'POST', `/api/studio/profiles/${pid}/files?kind=logo-upload&name=logo.png`, PNG, true)
  check('studio file: logo upload becomes official logo', uploadedLogo.status === 201 && (await call('ownerA', 'GET', `/api/studio/profiles/${pid}`)).data.logo?.id === uploadedLogo.data.id)
  const product = await call('ownerA', 'POST', `/api/studio/profiles/${pid}/files?kind=product-photo&name=p.png`, PNG, true)
  check('studio file: other org cannot read', (await call('ownerB', 'GET', product.data.url)).status === 404)

  /* Descriptions (Gemini) */
  const callsBefore = geminiCalls
  const descriptions = await call('ownerA', 'POST', `/api/studio/profiles/${pid}/descriptions/generate`, { submissionKey: 'd1' })
  check('descriptions generated', descriptions.status === 201 && descriptions.data.status === 'completed' && Object.keys(descriptions.data.output).length === 13)
  check('descriptions: duplicate submission not re-run', (await call('ownerA', 'POST', `/api/studio/profiles/${pid}/descriptions/generate`, { submissionKey: 'd1' })).data.id === descriptions.data.id && geminiCalls === callsBefore + 1)
  const quota = await call('ownerA', 'POST', `/api/studio/profiles/${pid}/descriptions/generate`, { submissionKey: 'd2', instructions: 'QUOTA-TEST' })
  check('descriptions: provider quota reported clearly', quota.status === 429 && /quota Gemini/.test(quota.data.error))
  check('descriptions: failed generation recorded, nothing simulated', (await call('ownerA', 'GET', `/api/studio/profiles/${pid}/generations?type=descriptions`)).data.some((item) => item.status === 'failed' && !item.output))
  const saved = await call('ownerA', 'PUT', `/api/studio/profiles/${pid}/descriptions`, { ...descriptions.data.output, slogan: 'Votre sourire, notre métier' })
  check('descriptions saved to profile', saved.data.descriptions.slogan === 'Votre sourire, notre métier')
  check('descriptions: other org cannot generate', (await call('ownerB', 'POST', `/api/studio/profiles/${pid}/descriptions/generate`, { submissionKey: 'd3' })).status === 404)

  /* Logo (Magnific) */
  const logos = await call('ownerA', 'POST', `/api/studio/profiles/${pid}/logos/generate`, { submissionKey: 'l1', style: 'modern' })
  check('logos: three proposals', logos.status === 201 && logos.data.assets.length === 3)
  const oneMore = await call('ownerA', 'POST', `/api/studio/profiles/${pid}/logos/generate`, { submissionKey: 'l2', style: 'luxury', index: 1 })
  const afterOne = (await call('ownerA', 'GET', `/api/studio/profiles/${pid}`)).data
  check('logos: single proposal regenerated in place', oneMore.data.assets.length === 1 && afterOne.logoProposals[1].id === oneMore.data.assets[0].id && afterOne.logoProposals[0].id === logos.data.assets[0].id)
  check('logos: custom style needs a description', (await call('ownerA', 'POST', `/api/studio/profiles/${pid}/logos/generate`, { submissionKey: 'l3', style: 'custom' })).status === 400)
  const selected = await call('ownerA', 'PUT', `/api/studio/profiles/${pid}/logo`, { assetId: logos.data.assets[2].id })
  check('logo selected as official', selected.data.logo.id === logos.data.assets[2].id)
  const derivatives = selected.data.assets.filter((asset) => asset.kind === 'logo-derivative' && asset.generationId === selected.data.logo.id)
  check('logo selection generates four local derivatives', derivatives.length === 4 && ['monochrome', 'inverse', 'transparent', 'square-1024'].every((name) => derivatives.some((asset) => asset.name.includes(`-${name}.svg`))))
  check('logo derivatives are downloadable', derivatives.every((asset) => asset.mime === 'image/svg+xml' && asset.width === 1024 && asset.height === 1024 && asset.downloadUrl && asset.url))
  const reloadedLogo = await call('ownerA', 'GET', `/api/studio/profiles/${pid}`)
  check('logo derivatives persist after reload', reloadedLogo.data.assets.filter((asset) => asset.kind === 'logo-derivative' && asset.generationId === reloadedLogo.data.logo.id).length === 4)
  for (const derivative of derivatives) {
    const downloaded = await call('ownerA', 'GET', derivative.downloadUrl)
    const visual = downloaded.text
    check(`logo derivative ${derivative.name} route`, downloaded.status === 200 && downloaded.data?.includes?.('<svg'))
    if (derivative.name.includes('-monochrome.')) check('logo monochrome keeps contrast', visual.includes('0.2126 0.7152 0.0722') && !visual.includes('0.08 0 0 0 0.08'))
    if (derivative.name.includes('-transparent.')) check('logo transparent has alpha filter', visual.includes('id="transparent"') && visual.includes('-0.2126 -0.7152 -0.0722 0 1') && visual.includes('fill="none"'))
  }
  check('logo: product photo cannot be the logo', (await call('ownerA', 'PUT', `/api/studio/profiles/${pid}/logo`, { assetId: product.data.id })).status === 400)

  /* Identité de marque */
  const brandProposal = await call('ownerA', 'POST', `/api/studio/profiles/${pid}/brand/generate`, { submissionKey: 'b1' })
  check('brand: proposal generated', brandProposal.data.status === 'completed' && /^#[0-9a-f]{6}$/.test(brandProposal.data.output.palette.primary))
  check('brand: invalid palette refused', (await call('ownerA', 'PUT', `/api/studio/profiles/${pid}/brand`, { palette: { primary: 'red' }, typography: { heading: 'Inter', body: 'Inter' } })).status === 400)
  check('brand: unlicensed font refused', (await call('ownerA', 'PUT', `/api/studio/profiles/${pid}/brand`, { ...brandProposal.data.output, typography: { heading: 'Comic Sans', body: 'Inter' } })).status === 400)
  const brandSaved = await call('ownerA', 'PUT', `/api/studio/profiles/${pid}/brand`, { ...brandProposal.data.output, palette: { ...brandProposal.data.output.palette, primary: '#0B4F8A' } })
  check('brand: identity persisted', brandSaved.data.brand.palette.primary === '#0b4f8a' && brandSaved.data.brand.version === 1)
  const brandPdf = await call('ownerA', 'GET', `/api/studio/profiles/${pid}/brand/export.pdf`)
  const pdfLatin = brandPdf.bytes.toString('latin1'); const xrefAt = pdfLatin.indexOf('xref\n'); const startxref = Number(pdfLatin.match(/startxref\n(\d+)/)?.[1] || 0); const xrefHeader = pdfLatin.slice(xrefAt).match(/^xref\n0 (\d+)\n/); const xrefSize = Number(xrefHeader?.[1] || 0); const xrefLines = xrefHeader ? pdfLatin.slice(xrefAt + xrefHeader[0].length).split('\n') : []; const xrefValid = xrefAt >= 0 && startxref === xrefAt && xrefSize > 0 && Array.from({ length: xrefSize - 1 }, (_, index) => { const entry = xrefLines[index + 1]; const objectOffset = Number(entry?.slice(0, 10)); return entry?.includes(' n ') && pdfLatin.startsWith(`${index + 1} 0 obj`, objectOffset) }).every(Boolean)
  check('brand: combined identity PDF exports four pages with WinAnsi and intact xref', brandPdf.status === 200 && brandPdf.headers.get('content-type') === 'application/pdf' && Number(brandPdf.headers.get('content-length')) === brandPdf.bytes.length && brandPdf.bytes.subarray(0, 8).toString() === '%PDF-1.4' && pdfLatin.includes('/WinAnsiEncoding') && pdfLatin.includes('/Count 4') && (pdfLatin.match(/\/Type \/Page \/Parent/g) || []).length === 4 && pdfLatin.endsWith('%%EOF\n') && xrefValid)
  const card = await call('ownerA', 'GET', `/api/studio/profiles/${pid}/brand/documents/card-back`)
  check('brand: business card rendered and isolated', card.status === 200 && card.text.includes('#0b4f8a') && !card.text.includes('<script'))
  check('brand: cover visual generated', (await call('ownerA', 'POST', `/api/studio/profiles/${pid}/brand/visuals`, { submissionKey: 'bv1', kind: 'cover' })).data.assets.length === 1)

  /* Réseaux sociaux */
  const post = await call('ownerA', 'POST', `/api/studio/profiles/${pid}/social`, { submissionKey: 's1', format: 'linkedin-landscape', objective: 'Notoriété', message: 'Ouverture', tone: 'friendly' })
  check('social: caption and image generated', post.status === 201 && post.data.caption && post.data.hashtags.length && post.data.image && post.data.formatSpec.width === 1200)
  check('social: obvious hashtag typo corrected', (await call('ownerA', 'PATCH', `/api/studio/social/${post.data.id}`, { hashtags: ['#ComicheCasablanca'] })).data.hashtags[0] === '#CornicheCasablanca')
  check('social: unknown format refused', (await call('ownerA', 'POST', `/api/studio/profiles/${pid}/social`, { submissionKey: 's2', format: 'tiktok' })).status === 400)
  check('social: caption edited', (await call('ownerA', 'PATCH', `/api/studio/social/${post.data.id}`, { caption: 'Nouvelle légende' })).data.caption === 'Nouvelle légende')
  check('social: text regenerated as new version', (await call('ownerA', 'POST', `/api/studio/social/${post.data.id}/regenerate`, { part: 'text' })).data.version === 2)
  check('social: other org cannot edit', (await call('ownerB', 'PATCH', `/api/studio/social/${post.data.id}`, { caption: 'x' })).status === 404)

  /* Photo IA */
  check('photo: generated from description', (await call('ownerA', 'POST', `/api/studio/profiles/${pid}/photos`, { submissionKey: 'p1', mode: 'white', category: 'Cosmétique' })).data.assets.length === 1)
  check('photo: retouching an upload needs remote storage', (await call('ownerA', 'POST', `/api/studio/profiles/${pid}/photos`, { submissionKey: 'p2', mode: 'luxury', sourceAssetId: product.data.id })).data.error?.includes('Supabase'))

  /* Mini-site */
  const siteRun = await siteFrom('ownerA', `/api/studio/profiles/${pid}/sites`, { submissionKey: 'w1', style: 'auto' })
  const site = siteRun.site
  check('site job: answered immediately with 202 and a running job', siteRun.started.status === 202 && siteRun.started.data.job.status === 'running' && siteRun.started.data.job.stage)
  check('site job: real stages recorded up to the preview', siteRun.job.status === 'completed' && ['queued', 'content', 'images', 'render', 'done'].every((stage) => siteRun.job.stages.some((item) => item.stage === stage)) && siteRun.job.progress === 100)
  check('site: created with version 1', site.status === 200 && site.data.currentVersion === 1)
  check('site job: same submission returns the same job', (await call('ownerA', 'POST', `/api/studio/profiles/${pid}/sites`, { submissionKey: 'w1', style: 'auto' })).data.job.id === siteRun.job.id)
  const preview = await call('ownerA', 'GET', site.data.previewUrl)
  const policy = (await fetch(base + site.data.previewUrl, { headers: { cookie: cookies.ownerA } })).headers.get('content-security-policy') || ''
  check('site: real HTML document with anchor navigation', preview.status === 200 && /<section id="services"/.test(preview.text) && /href="#services"/.test(preview.text) && /@media\(max-width:820px\)/.test(preview.text))
  check('site: no script, sandboxed and CSP protected', !/<script/i.test(preview.text) && /sandbox/.test(policy) && /form-action 'none'/.test(policy) && !/allow-same-origin|allow-scripts/.test(policy))
  check('site: company name escaped', preview.text.includes('Clinique &lt;script&gt;'))
  check('site: tel, mail and WhatsApp links', preview.text.includes('href="tel:+212600000000"') && preview.text.includes('mailto:contact@clinique.test') && preview.text.includes('https://wa.me/212600000000'))
  check('site: no testimonials without genuine ones', !preview.text.includes('id="temoignages"'))
  const media = preview.text.match(/(\/api\/studio\/media\/[^"?]+)\?exp=(\d+)&amp;sig=([^"]+)/)
  check('site: images served by signed links', Boolean(media))
  if (media) {
    check('site: signed image works without cookie', (await fetch(`${base}${media[1]}?exp=${media[2]}&sig=${media[3]}`)).status === 200)
    check('site: tampered signature refused', (await fetch(`${base}${media[1]}?exp=${media[2]}&sig=x${media[3].slice(1)}`)).status === 403)
  }
  check('site: other org cannot preview', (await call('ownerB', 'GET', site.data.previewUrl)).status === 404)
  const design = await siteFrom('ownerA', `/api/studio/sites/${site.data.id}/regenerate`, { submissionKey: 'r1', mode: 'design' })
  check('site: new design keeps content, changes layout', design.data.currentVersion === 2 && design.data.layout !== site.data.layout && design.data.content.hero.headline === site.data.content.hero.headline)
  const imagesBefore = imageCalls
  const newImages = await siteFrom('ownerA', `/api/studio/sites/${site.data.id}/regenerate`, { submissionKey: 'r2', mode: 'images' })
  check('site: new images version', newImages.data.currentVersion === 3 && imageCalls === imagesBefore + 2)
  const everything = await siteFrom('ownerA', `/api/studio/sites/${site.data.id}/regenerate`, { submissionKey: 'r3', mode: 'all' })
  check('site: full regeneration keeps history', everything.data.currentVersion === 4 && everything.data.versions.length === 4)
  check('site: regeneration deduplicated', (await call('ownerA', 'POST', `/api/studio/sites/${site.data.id}/regenerate`, { submissionKey: 'r3', mode: 'all' })).data.job.id === everything.job.id && (await call('ownerA', 'GET', `/api/studio/sites/${site.data.id}`)).data.currentVersion === 4)

  /* Gemini : erreurs, nouvelles tentatives, repli, doublons, Magnific évité */
  const imagesBeforeSkip = imageCalls
  const skipped = await siteFrom('ownerA', `/api/studio/profiles/${pid}/sites`, { submissionKey: 'w-skip', generateImages: true })
  check('site: client logo + photos → Magnific not called', skipped.job.status === 'completed' && skipped.job.output?.imagesSkipped === true && imageCalls === imagesBeforeSkip)
  geminiPlan.push({ status: 503, reason: 'UNAVAILABLE', message: 'This model is currently experiencing high demand.' })
  geminiModels.length = 0
  const retried = await siteFrom('ownerA', `/api/studio/profiles/${pid}/sites`, { submissionKey: 'w-503' })
  check('gemini 503: retried with backoff then succeeded on the configured model', retried.job.status === 'completed' && geminiModels.join(',') === 'gemini-test-model,gemini-test-model')
  geminiPlan.push({ status: 404, reason: 'NOT_FOUND', message: 'model not found' })
  geminiModels.length = 0
  const fellBack = await siteFrom('ownerA', `/api/studio/profiles/${pid}/sites`, { submissionKey: 'w-404' })
  check('gemini 404: no retry, falls back to the free fallback model', fellBack.job.status === 'completed' && geminiModels.join(',') === 'gemini-test-model,gemini-test-fallback' && fellBack.job.model === 'gemini-test-fallback' && fellBack.job.fallbackFrom === 'gemini-test-model')
  geminiPlan.push({ delay: 5600 })
  geminiModels.length = 0
  const slow = await siteFrom('ownerA', `/api/studio/profiles/${pid}/sites`, { submissionKey: 'w-slow' })
  check('gemini timeout: aborted at GEMINI_TIMEOUT_MS, fallback model answers', slow.job.status === 'completed' && geminiModels.join(',') === 'gemini-test-model,gemini-test-fallback')
  for (const [status, reason, code] of [[401, 'UNAUTHENTICATED', 'PROVIDER_AUTH'], [403, 'PERMISSION_DENIED', 'PROVIDER_FORBIDDEN']]) {
    geminiPlan.push({ status, reason, message: 'denied AIzaSyFAKEFAKEFAKEFAKEFAKEFAKEFAKE12345' })
    geminiModels.length = 0
    const denied = await siteFrom('ownerA', `/api/studio/profiles/${pid}/sites`, { submissionKey: `w-${status}` })
    check(`gemini ${status}: failed as ${code}, no retry, no fallback, no generated site`, denied.job.status === 'failed' && denied.job.errorCode === code && geminiModels.length === 1 && !denied.job.output)
  }
  geminiPlan.push({ status: 400, reason: 'INVALID_ARGUMENT', message: 'bad schema' }, { status: 400, reason: 'INVALID_ARGUMENT', message: 'bad schema' })
  const bad = await siteFrom('ownerA', `/api/studio/profiles/${pid}/sites`, { submissionKey: 'w-400' })
  check('gemini 400: reported as PROVIDER_REJECTED', bad.job.status === 'failed' && bad.job.errorCode === 'PROVIDER_REJECTED')
  geminiPlan.push(...[0, 1, 2, 3, 4, 5].map(() => ({ status: 500, reason: 'INTERNAL', message: 'internal' })))
  geminiModels.length = 0
  const down = await siteFrom('ownerA', `/api/studio/profiles/${pid}/sites`, { submissionKey: 'w-500' }, )
  check('gemini 500: limited retries (3 per model) then a clear failure', down.job.status === 'failed' && down.job.errorCode === 'PROVIDER_ERROR' && geminiModels.length === 6)
  const adminView = (await call('admin', 'GET', `/api/studio/jobs/${down.job.id}`)).data
  check('admin sees provider diagnostics (status, model, duration), never the key', adminView.diagnostics?.attempts?.length === 6 && adminView.diagnostics.attempts.every((a) => a.status === 500 && a.model && typeof a.ms === 'number') && !JSON.stringify(adminView).includes('fake-gemini-key'))
  const deniedJob = (await call('admin', 'GET', '/api/studio/admin/activity')).data.recent.find((item) => item.errorCode === 'PROVIDER_AUTH')
  check('provider message logged with the key masked', Boolean(deniedJob) && !JSON.stringify(deniedJob).includes('AIzaSyFAKE') && JSON.stringify(deniedJob).includes('clé masquée'))
  check('client does not receive raw diagnostics', !('diagnostics' in (await call('ownerA', 'GET', `/api/studio/jobs/${down.job.id}`)).data))
  geminiPlan.push({ delay: 1500 })
  const first = await call('ownerA', 'POST', `/api/studio/profiles/${pid}/sites`, { submissionKey: 'w-dup1' })
  const second = await call('ownerA', 'POST', `/api/studio/profiles/${pid}/sites`, { submissionKey: 'w-dup2' })
  check('duplicate generation while one runs returns the running job', first.data.job.id === second.data.job.id)
  check('running job listed for resume after navigation', (await call('ownerA', 'GET', `/api/studio/profiles/${pid}/jobs`)).data.some((item) => item.id === first.data.job.id && item.status === 'running'))
  check('duplicate job finishes once', (await waitJob('ownerA', first.data.job)).status === 'completed')
  check('site: earlier version still viewable', (await call('ownerA', 'GET', `${site.data.previewUrl}?v=1`)).status === 200)
  check('site: download as HTML file', /attachment/.test((await fetch(`${base}${site.data.downloadUrl}`, { headers: { cookie: cookies.ownerA } })).headers.get('content-disposition') || ''))
  const copy = await call('ownerA', 'POST', `/api/studio/sites/${site.data.id}/duplicate`, {})
  void design; void newImages
  check('site: duplicated', copy.status === 201 && copy.data.duplicatedFrom === site.data.id && copy.data.currentVersion === 1)

  /* Newsletter */
  const newsletter = await call('ownerA', 'POST', `/api/studio/profiles/${pid}/newsletters`, { submissionKey: 'n1', type: 'promotion', tone: 'dynamic', subject: 'Offre', ctaLabel: 'Réserver', ctaUrl: 'https://clinique.test/rdv' })
  check('newsletter generated', newsletter.status === 201 && newsletter.data.content.subject)
  check('newsletter: unsafe button link refused', (await call('ownerA', 'POST', `/api/studio/profiles/${pid}/newsletters`, { submissionKey: 'n2', ctaUrl: 'javascript:alert(1)' })).status === 400)
  const mail = await call('ownerA', 'GET', newsletter.data.previewUrl)
  check('newsletter: responsive e-mail HTML', /<table role="presentation"/.test(mail.text) && mail.text.includes('https://clinique.test/rdv') && !/<script/i.test(mail.text))
  check('newsletter: edited as new version', (await call('ownerA', 'PATCH', `/api/studio/newsletters/${newsletter.data.id}`, { content: { ...newsletter.data.content, subject: 'Offre modifiée' } })).data.version === 2)
  check('newsletter: other org cannot read', (await call('ownerB', 'GET', newsletter.data.previewUrl)).status === 404)

  /* Mes créations */
  const library = await call('ownerA', 'GET', `/api/studio/creations?profileId=${pid}`)
  const types = new Set(library.data.map((item) => item.type))
  check('library: all creation types listed', ['description', 'logo', 'brand', 'social', 'photo', 'site', 'newsletter'].every((type) => types.has(type)))
  check('library: filter by type', (await call('ownerA', 'GET', '/api/studio/creations?type=newsletter')).data.every((item) => item.type === 'newsletter'))
  check('library: other org sees nothing of A', !(await call('ownerB', 'GET', '/api/studio/creations')).data.some((item) => item.profileId === pid))
  check('library: other org cannot archive', (await call('ownerB', 'POST', '/api/studio/creations/archive', { kind: 'site', id: copy.data.id })).status === 404)
  await call('ownerA', 'POST', '/api/studio/creations/archive', { kind: 'site', id: copy.data.id })
  check('library: archived creation hidden', !(await call('ownerA', 'GET', '/api/studio/creations')).data.some((item) => item.ref.id === copy.data.id))

  /* Site professionnel avec mini-site joint */
  const foreignSiteProfile = await call('ownerB', 'POST', '/api/studio/profiles', { companyName: 'Org B' })
  const foreignSite = await siteFrom('ownerB', `/api/studio/profiles/${foreignSiteProfile.data.id}/sites`, { submissionKey: 'wb' })
  check('pro site: foreign mini-site refused', (await call('ownerA', 'POST', '/api/websites', { orgId: 'a', submissionKey: 'pw0', brief, studioWebsiteId: foreignSite.data.id })).status === 400)
  const proRequest = await call('ownerA', 'POST', '/api/websites', { orgId: 'a', submissionKey: 'pw1', brief, studioWebsiteId: site.data.id })
  check('pro site: request saved with AI reference', proRequest.status === 201 && (await call('ownerA', 'GET', `/api/websites/${proRequest.data.id}`)).data.studioWebsite?.id === site.data.id)
  check('pro site: unassigned developer cannot view reference', (await call('dev2', 'GET', site.data.previewUrl)).status === 404)
  await call('admin', 'POST', `/api/websites/${proRequest.data.id}/assign`, { developerId: 'dev2' })
  check('pro site: assigned developer views AI reference', (await call('dev2', 'GET', site.data.previewUrl)).status === 200)
  check('pro site: developer cannot edit the mini-site', (await call('dev2', 'POST', `/api/studio/sites/${site.data.id}/regenerate`, { submissionKey: 'x', mode: 'design' })).status === 403)

  /* Contrôles d'administration */
  check('admin controls: client cannot disable', (await call('ownerA', 'PATCH', '/api/studio/admin/settings', { enabled: false })).status === 403)
  await call('admin', 'PATCH', '/api/studio/admin/settings', { geminiEnabled: false })
  const disabled = await call('ownerA', 'POST', `/api/studio/profiles/${pid}/descriptions/generate`, { submissionKey: 'd9' })
  check('admin controls: disabled provider refuses generation', disabled.status === 503 && disabled.data.code === undefined && /désactivée/.test(disabled.data.error))
  await call('admin', 'PATCH', '/api/studio/admin/settings', { geminiEnabled: true })
  check('admin controls: activity visible to admin only', (await call('admin', 'GET', '/api/studio/admin/activity')).data.last7Days.total > 0 && (await call('ownerA', 'GET', '/api/studio/admin/activity')).status === 403)

  /* Clés absentes : message clair, aucune génération simulée */
  const bare = spawn(process.execPath, ['backend/server.mjs'], { env: { ...env, PORT: String(API + 10), GEMINI_API_KEY: '', MAGNIFIC_API_KEY: '' }, stdio: 'ignore' })
  try {
    const bareBase = `http://127.0.0.1:${API + 10}`
    for (let i = 0; i < 80; i++) { try { if ((await fetch(`${bareBase}/api/health`)).ok) break } catch {} await new Promise((done) => setTimeout(done, 100)) }
    const login = await fetch(`${bareBase}/api/auth/login`, { method: 'POST', headers: { origin, 'content-type': 'application/json' }, body: JSON.stringify({ email: 'ownerA@x.test', password }) })
    const jar = login.headers.get('set-cookie').split(';')[0]
    const bareConfig = await (await fetch(`${bareBase}/api/studio/config`, { headers: { cookie: jar } })).json()
    check('missing keys: reported as not configured', bareConfig.gemini.configured === false && bareConfig.magnific.configured === false)
    const refused = await fetch(`${bareBase}/api/studio/profiles/${pid}/descriptions/generate`, { method: 'POST', headers: { origin, cookie: jar, 'content-type': 'application/json' }, body: JSON.stringify({ submissionKey: 'nk' }) })
    check('missing keys: clear message, no fake result', refused.status === 503 && (await refused.json()).error.includes('pas encore configuré'))
  } finally { bare.kill() }
} finally {
  console.log(`${passed} passed, ${failed} failed`)
  backend.kill()
  fake.close()
  rmSync(dir, { recursive: true, force: true })
}
process.exit(failed ? 1 : 0)
