import assert from 'node:assert/strict'
import { createStorage } from '../backend/storage.mjs'
import { createStudio } from '../backend/studio.mjs'

const db = { orgs: [{ id: 'org-1', name: 'Test' }], users: [], studioAvatars: [], studioProfiles: [], studioBrands: [], studioAssets: [], studioGenerations: [], studioWebsites: [], studioWebsiteVersions: [], studioNewsletters: [], studioSocialPosts: [], studioWorkspaces: [], studioSettings: [] }
let body
const json = (res, status, value) => { res.status = status; res.body = value }
const readBody = async () => body
const user = { id: 'user-1', role: 'admin' }
const access = { isAdmin: () => true, isClient: () => false, canUseStudio: () => true, canManageOrg: () => true, managedOrgIds: () => ['org-1'], isDeveloper: () => false }
const storage = { remote: true, status: async () => ({ available: true, configured: true, bucket: 'allneeds-private', message: 'ok' }) }
const studio = createStudio({ db, saveDb: () => undefined, json, readBody, audit: () => undefined, access, storage, signingSecret: 'test-signing-secret-1234567890', supabaseUrl: 'https://example.supabase.co' })
const request = async (method, path, value) => { body = value; const res = {}; await studio.handle({ method, headers: {}, socket: {} }, res, new URL(`http://localhost/api/studio${path}`), user, {}); return res }

let response = await request('POST', '/avatars', { organization_id: 'org-1', payload: { avatarId: 'generation-1', identity: { name: 'Aïcha', role: 'Conseillère' }, masterPrompt: 'locked prompt', negativeRules: ['no logo'], references: {}, status: 'draft', version: 1 } })
assert.equal(response.status, 201)
const id = response.body.id
response = await request('GET', '/avatars', undefined)
assert.equal(response.body.length, 1)
assert.equal(response.body[0].payload.avatarId, 'generation-1')
response = await request('PATCH', `/avatars/${id}`, { payload: { status: 'validated', masterPrompt: 'must stay locked' } })
assert.equal(response.body.payload.status, 'validated')
assert.equal(response.body.payload.masterPrompt, 'locked prompt')
assert.equal(response.body.payload.version, 2)
response = await request('GET', `/avatars/${id}`, undefined)
assert.equal(response.body.organization_id, 'org-1')
response = await request('POST', '/avatars', { organization_id: 'org-1', payload: { avatarId: 'generation-2', identity: { name: 'Aïcha 2' }, masterPrompt: 'second prompt', negativeRules: [], references: {}, status: 'validated', version: 1 } })
assert.equal(response.status, 201)
assert.equal(response.body.payload.avatarId, 'generation-2')
response = await request('GET', '/avatars', undefined)
assert.equal(response.body.length, 2)
response = await request('DELETE', `/avatars/${id}`, undefined)
assert.equal(response.status, 200)
assert.equal(db.studioAvatars.length, 1)
assert.equal(db.studioAvatars[0].payload.avatarId, 'generation-2')

const originalFetch = globalThis.fetch
globalThis.fetch = async () => new Response('', { status: 404 })
const unavailable = await createStorage({ supabaseUrl: 'https://example.supabase.co', serviceKey: 'service-key', localRoot: process.cwd() }).status()
assert.equal(unavailable.available, false)
globalThis.fetch = async () => new Response('{}', { status: 200 })
const available = await createStorage({ supabaseUrl: 'https://example.supabase.co', serviceKey: 'service-key', localRoot: process.cwd() }).status()
assert.equal(available.available, true)
globalThis.fetch = originalFetch

console.log('Studio avatars CRUD: OK')
console.log('Storage 404/200: OK')
