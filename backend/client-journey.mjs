import { createHmac, randomBytes } from 'node:crypto'
import { buildReport } from './diagnostic-report.mjs'
import { DOMAINS } from './diagnostic/build.mjs'
import { createQuestionnaires, activitiesOf, allStrings } from './diagnostic/registry.mjs'
import { createDiagnosticSession, isV2, publicReport } from './diagnostic/session.mjs'
import { resolveSector, sectorLabel } from './sectors.mjs'
import { cleanFileName } from './storage.mjs'

/*
 * Parcours client, de la demande publique à l'accès « Besoins » (voir docs/parcours-client.md).
 * L'étape et les droits sont toujours recalculés depuis les enregistrements, jamais lus dans un statut du navigateur.
 */
export const LIFECYCLE = ['NEW_LEAD', 'ACCOUNT_CREATED', 'INITIAL_DIAGNOSTIC_PENDING', 'INITIAL_DIAGNOSTIC_COMPLETED', 'TEAM_ASSIGNED', 'MEETING_SCHEDULED',
  'ADVANCED_DIAGNOSTIC_IN_PROGRESS', 'REPORT_PENDING_VALIDATION', 'REPORT_VALIDATED', 'OFFER_ACTIVATED', 'SUBSCRIPTION_PENDING_PAYMENT', 'SUBSCRIPTION_PENDING_VALIDATION', 'SUBSCRIPTION_ACTIVE', 'BESOINS_ACCESS_GRANTED']
export const APPOINTMENT_SLOTS = ['09:00 – 10:30', '10:00 – 11:30', '14:00 – 15:30', '16:00 – 17:30']
export const PAYMENT_METHODS = ['especes', 'virement', 'cheque', 'carte', 'autre']
const MEETING_FORMATS = { visio: { mode: 'online', type: 'Visioconférence' }, sur_site: { mode: 'physical', type: 'Sur site' }, telephone: { mode: 'online', type: 'Téléphone' } }
const SITUATIONS = ['entreprise_existante', 'creation', 'investisseur']
const ACCOUNT_TTL_MS = 48 * 3600_000, RESEND_DELAY_MS = 60_000, MAX_SENDS = 6
const DRAFT = 'brouillon'
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/

const httpError = (status, message, code) => Object.assign(new Error(message), { status, publicCode: code })
const nowIso = () => new Date().toISOString()
const newId = (prefix) => `${prefix}-${randomBytes(12).toString('hex')}`
const round2 = (n) => Math.round(n * 100) / 100
const today = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Africa/Casablanca' })
const nowTime = () => new Date().toLocaleTimeString('fr-FR', { timeZone: 'Africa/Casablanca', hour: '2-digit', minute: '2-digit', hour12: false })
const validDate = (d) => DATE_RE.test(d) && !Number.isNaN(Date.parse(`${d}T12:00:00Z`)) && new Date(`${d}T12:00:00Z`).toISOString().startsWith(d)
const addDays = (day, n) => new Date(Date.parse(`${day}T12:00:00Z`) + n * 86400000).toISOString().slice(0, 10)
const newest = (rows, key = 'createdAt') => rows.slice().sort((a, b) => String(b[key] || '').localeCompare(String(a[key] || '')))[0] || null
function text(value, max, field, required = false) {
  if (value === undefined || value === null) value = ''
  if (typeof value !== 'string') throw httpError(400, `${field} invalide`)
  const v = value.trim()
  if (required && !v) throw httpError(400, `${field} requis`)
  if (v.length > max) throw httpError(400, `${field} trop long (${max} caractères maximum)`)
  return v
}
/** « 10:00 – 11:30 » ou « 10:00 » → heures de début et de fin. */
export function parseSlot(slot) {
  const [start, end] = String(slot || '').match(/\d{1,2}:\d{2}/g) || []
  if (!start) return null
  const pad = (t) => t.padStart(5, '0')
  const [h, m] = pad(start).split(':').map(Number), after = h * 60 + m + 90
  return { start: pad(start), end: end ? pad(end) : `${String(Math.floor(after / 60) % 24).padStart(2, '0')}:${String(after % 60).padStart(2, '0')}` }
}

/** Qui confirme l'abonnement d'un client : l'administrateur, son Account Manager, son commercial et son agent CRM. */
const SUBSCRIPTION_VIEWERS = ['admin', 'am', 'commercial', 'crm']
export function createClientJourney(deps) {
  const { db, saveDb, json, readBody, audit, pushNotification, notifyAdmins, pushRegistrationEvent, sendSmtpMail, hashPassword, openSession, accountPayload,
    ensureOrgForRegistration, ownerPermissions, crm, offers, needs, publishedDiagnostic, isPublished, notifyRestitutionPublished, sendRestitutionPublishedEmails, sessionSecret, appOrigin, storage, serverless, questionnairesReady } = deps
  const userById = (id) => (id ? db.users.find((u) => u.id === id) || null : null)
  const usable = (u) => Boolean(u && u.active !== false && !['suspended', 'inactive'].includes(u.status))
  const orgById = (id) => (id ? db.orgs.find((o) => o.id === id) || null : null)
  const regForOrg = (orgId) => newest(db.registrations.filter((r) => r.orgId === orgId && r.status !== 'refusee'))
  const isClient = (u) => ['dirigeant', 'manager', 'collaborateur'].includes(u?.role)
  const questionnaires = createQuestionnaires({ db, saveDb, json, readBody, audit, ready: questionnairesReady })
  const session = createDiagnosticSession({ db, text, questionnaires, storage, serverless, offers, sectorName: sectorLabel })
  /** Un diagnostic répond toujours à la version avec laquelle il a commencé ; un nouveau prend la version active de son secteur. */
  const questionnaireOf = (org, reg, diag = null) => (diag ? questionnaires.forDiagnostic(diag) : questionnaires.forNew(org?.sector || reg?.sector, activitiesOf(reg)))

  /* ---------- Périmètre ---------- */
  /** Account Manager responsable : désigné sur la demande, sinon celui qui a déjà l'entreprise. */
  const managerOf = (reg) => {
    const named = userById(reg.conciergeId)
    if (named?.role === 'concierge' && usable(named)) return named
    return reg.orgId ? db.users.find((u) => u.role === 'concierge' && usable(u) && u.orgIds?.includes(reg.orgId)) || null : null
  }
  /**
   * admin | am | observer | commercial | crm, ou null si le compte n'a aucun droit sur ce dossier.
   * Tous les Account Managers voient toutes les demandes ; « observer » : un collègue suit déjà ce client, lecture seule.
   */
  function viewerOf(user, reg) {
    if (user.role === 'admin') return 'admin'
    if (user.role === 'concierge') { const am = managerOf(reg); return !am || am.id === user.id || user.orgIds?.includes(reg.orgId) ? 'am' : 'observer' }
    if (user.role === 'sales') return reg.commercialId === user.id ? 'commercial' : null
    if (user.role === 'crm') return reg.crmUserId === user.id ? 'crm' : null
    return null
  }
  const notifyUser = (user, reg, type, title, message, meta = {}) => usable(user) && pushNotification({ userId: user.id, orgId: reg.orgId || null, type: `journey.${type}`, title, message, meta: { registrationId: reg.id, clientName: reg.orgName, ...meta } })
  /** L'Account Manager responsable ; tant que personne n'a pris le dossier, tous les Account Managers ; à défaut, l'administration. */
  function notifyManagers(reg, type, title, message, meta) {
    const am = managerOf(reg)
    const list = am ? [am] : db.users.filter((u) => u.role === 'concierge' && usable(u))
    if (!list.length) return notifyAdmins({ type: `journey.${type}`, title, message, meta: { registrationId: reg.id, clientName: reg.orgName, ...meta } })
    for (const u of list) notifyUser(u, reg, type, title, message, meta)
  }
  /** Administration et Account Manager responsable, une seule fois chacun. */
  function notifyDirection(reg, type, title, message, meta) {
    notifyAdmins({ type: `journey.${type}`, title, message, meta: { registrationId: reg.id, clientName: reg.orgName, ...meta } })
    if (db.users.some((u) => u.role === 'concierge' && usable(u))) notifyManagers(reg, type, title, message, meta)
  }
  const notifyTeam = (reg, ...args) => { for (const id of new Set([reg.commercialId, reg.crmUserId])) notifyUser(userById(id), reg, ...args) }
  const notifyClients = (reg, type, title, message, link) => { for (const u of db.users) if (isClient(u) && u.orgIds?.includes(reg.orgId)) notifyUser(u, reg, type, title, message, { link }) }
  const event = (reg, type, user, note = '') => pushRegistrationEvent(reg, type, { byUserId: user?.id || null, note })
  /** Le premier Account Manager qui agit devient responsable du dossier. */
  function claim(user, reg) {
    if (user.role !== 'concierge') return
    const org = ensureOrgForRegistration(reg)
    if (!managerOf(reg)) { reg.conciergeId = user.id; reg.assignedAt = nowIso(); event(reg, 'concierge_affecte', user, user.name || '') }
    if (!user.orgIds?.includes(org.id)) user.orgIds = [...(user.orgIds || []), org.id]
  }

  /* ---------- Créneaux ---------- */
  const holdsSlot = (r) => r.status !== 'refusee' && r.appointmentStatus !== 'annule'
  const slotTaken = (date, slot, exceptId = null) => { const s = parseSlot(slot); return db.registrations.some((r) => r.id !== exceptId && holdsSlot(r) && r.appointmentDate === date && parseSlot(r.appointmentSlot)?.start === s.start) }
  const slotPast = (date, slot) => date < today() || (date === today() && parseSlot(slot).start <= nowTime())
  const slotsFor = (date) => APPOINTMENT_SLOTS.map((slot) => ({ slot, available: !slotPast(date, slot) && !slotTaken(date, slot) }))
  function checkSlot(date, slot) {
    if (!validDate(date) || !APPOINTMENT_SLOTS.includes(slot)) throw httpError(400, 'créneau (date et heure) invalide')
    if (slotPast(date, slot)) throw httpError(409, 'ce créneau est déjà passé, choisissez-en un autre', 'SLOT_UNAVAILABLE')
    if (date > addDays(today(), 180)) throw httpError(400, 'choisissez une date dans les six prochains mois')
    if (slotTaken(date, slot)) throw httpError(409, 'ce créneau vient d’être réservé, choisissez-en un autre', 'SLOT_UNAVAILABLE')
  }

  /* ---------- Création du compte : l'e-mail n'est pas vérifié, sauf si la personne passe par son lien personnel ---------- */
  const digest = (kind, value) => createHmac('sha256', sessionSecret).update(`onboarding:${kind}:${value}`).digest('hex')
  const hasAccount = (email) => db.users.some((u) => u.email?.toLowerCase() === email)
  const esc = (v = '') => String(v).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]))
  /** Nouveau lien personnel, envoyé uniquement à l'adresse de la demande. */
  async function sendAccess(reg) {
    const o = (reg.onboarding ||= { sends: 0 })
    const recent = Date.parse(o.sentAt || 0) > Date.now() - 24 * 3600_000 ? o.sends : 0
    if (o.sentAt && Date.now() - Date.parse(o.sentAt) < RESEND_DELAY_MS) throw httpError(429, 'un e-mail vient d’être envoyé, patientez une minute')
    if (recent >= MAX_SENDS) throw httpError(429, 'trop d’envois pour cette demande, réessayez demain')
    const link = randomBytes(32).toString('base64url')
    Object.assign(o, { linkHash: digest('link', link), sentAt: nowIso(), sends: recent + 1, expiresAt: new Date(Date.now() + ACCOUNT_TTL_MS).toISOString() })
    saveDb(db)
    const url = `${appOrigin.replace(/\/$/, '')}/creer-compte?token=${link}`
    try {
      await sendSmtpMail({ to: reg.email, subject: 'Créez votre compte ALLNEEDS', html: `<div style="font-family:Arial,sans-serif;max-width:620px;margin:auto;color:#0f172a"><h2>ALLNEEDS</h2><p>Bonjour ${esc(reg.name)},</p><p>Nous avons bien reçu la demande de <strong>${esc(reg.orgName)}</strong>. Rendez-vous demandé : ${esc(reg.appointmentDate || '—')} ${esc(reg.appointmentSlot || '')}.</p><p>Si vous n’avez pas encore créé votre compte, continuez avec votre lien personnel, valable 48 heures :</p><p><a href="${url}" style="display:inline-block;padding:12px 18px;background:#087bfa;color:#fff;text-decoration:none;border-radius:8px;font-weight:700">Créer mon compte</a></p><p style="color:#64748b;font-size:13px">Si vous n’êtes pas à l’origine de cette demande, ignorez cet e-mail.</p></div>` })
      reg.ackEmailAt = nowIso(); reg.ackEmailStatus = 'sent'
    } catch (error) {
      reg.ackEmailAt = nowIso(); reg.ackEmailStatus = 'failed'
      o.sentAt = null // l'envoi a échoué : la personne peut réessayer tout de suite
      console.error('EMAIL ERROR (onboarding):', error instanceof Error ? error.message : String(error))
    }
    saveDb(db)
    return { sent: reg.ackEmailStatus === 'sent' }
  }
  function findOnboarding(token) {
    if (typeof token !== 'string' || token.length < 20 || token.length > 200) return null
    const t = digest('token', token), l = digest('link', token)
    const reg = db.registrations.find((r) => r.onboarding && (r.onboarding.tokenHash === t || r.onboarding.linkHash === l))
    if (!reg || reg.status === 'refusee' || Date.parse(reg.onboarding.expiresAt || 0) <= Date.now()) return null
    return { reg, verified: reg.onboarding.linkHash === l }
  }
  /** Après l'enregistrement d'une demande publique : jeton de la page suivante, e-mail et notifications. */
  async function onRegistration(reg) {
    const token = randomBytes(32).toString('base64url')
    reg.onboarding = { tokenHash: digest('token', token), sends: 0, expiresAt: new Date(Date.now() + ACCOUNT_TTL_MS).toISOString() }
    const message = `${reg.orgName} · ${reg.name} · ${sectorLabel(reg.sector)} · rendez-vous ${reg.appointmentDate} ${reg.appointmentSlot}.`
    const meta = { registrationId: reg.id, clientName: reg.orgName, appointmentDate: reg.appointmentDate, appointmentSlot: reg.appointmentSlot }
    notifyAdmins({ type: 'journey.submission', title: 'Nouvelle demande client', message, meta })
    for (const u of db.users) if (u.role === 'concierge') notifyUser(u, reg, 'submission', 'Nouvelle demande client', message, meta)
    const delivery = await sendAccess(reg)
    return { accountToken: token, delivery }
  }
  /** Même e-mail, compte pas encore créé : on renvoie l'accès par e-mail, sans rien révéler ni remplacer. */
  async function duplicateRegistration(email) {
    if (hasAccount(email)) throw httpError(409, 'un compte existe déjà avec cet e-mail : connectez-vous', 'ACCOUNT_EXISTS')
    const reg = db.registrations.find((r) => r.email?.toLowerCase() === email && r.status !== 'refusee')
    if (!reg) return
    try { await sendAccess(reg) } catch (error) { if (error.status !== 429) throw error }
    throw httpError(409, 'une demande existe déjà pour cet e-mail : ouvrez l’e-mail que nous vous avons envoyé pour créer votre compte', 'REGISTRATION_EXISTS')
  }
  const publicRegistration = (reg) => { if (!reg) return reg; const { onboarding: _secret, ...rest } = reg; return rest }

  async function handlePublic(req, res, url, cors) {
    const send = (code, body, headers = {}) => { json(res, code, body, { ...cors, ...headers }); return true }
    const path = url.pathname
    if (path === '/api/registrations/slots' && req.method === 'GET') {
      const date = url.searchParams.get('date') || ''
      if (!validDate(date)) throw httpError(400, 'date invalide')
      return send(200, { date, slots: slotsFor(date) })
    }
    if (path === '/api/auth/onboarding' && req.method === 'GET') {
      const found = findOnboarding(url.searchParams.get('token') || '')
      if (!found) throw httpError(404, 'lien invalide ou expiré')
      const { reg } = found
      return send(200, { email: reg.email, name: reg.name, orgName: reg.orgName, appointmentDate: reg.appointmentDate, appointmentSlot: reg.appointmentSlot })
    }
    if (path === '/api/auth/onboarding/account' && req.method === 'POST') {
      const body = await readBody(req)
      const found = findOnboarding(body.token)
      if (!found) throw httpError(404, 'lien invalide ou expiré')
      const { reg, verified } = found
      const password = typeof body.password === 'string' ? body.password : ''
      if (password.length < 12 || password.length > 1024) throw httpError(400, 'le mot de passe doit contenir au moins 12 caractères')
      if (body.confirmPassword !== password) throw httpError(400, 'les deux mots de passe sont différents')
      // Sans preuve que l'e-mail lui appartient, personne ne peut prendre la place d'une personne déjà invitée.
      if (!verified && db.invitations.some((i) => i.email?.toLowerCase() === reg.email && !i.usedAt && !i.revokedAt && Date.parse(i.expiresAt) > Date.now() && !(i.kind === 'owner' && i.orgId && i.orgId === reg.orgId))) throw httpError(409, 'une invitation attend déjà cette adresse : utilisez le lien reçu par e-mail', 'INVITATION_PENDING')
      if (hasAccount(reg.email)) throw httpError(409, 'un compte existe déjà avec cet e-mail : connectez-vous', 'ACCOUNT_EXISTS')
      const passwordHash = await hashPassword(password)
      // Un double envoi peut arriver pendant le calcul : on revérifie avant de créer.
      if (hasAccount(reg.email)) throw httpError(409, 'un compte existe déjà avec cet e-mail : connectez-vous', 'ACCOUNT_EXISTS')
      const org = ensureOrgForRegistration(reg)
      if (org.active === false) throw httpError(403, 'compte entreprise désactivé')
      const now = nowIso()
      const user = { id: `usr-${randomBytes(10).toString('hex')}`, email: reg.email, role: 'dirigeant', orgIds: [org.id], sectors: [], name: reg.name, phone: reg.phone || '', jobTitle: reg.contactRole || '', active: true, passwordHash, passwordConfigured: true, permissions: [...ownerPermissions], emailVerifiedAt: verified ? now : null, createdAt: now, lastLoginAt: now }
      db.users.push(user)
      for (const inv of db.invitations) if (inv.email === reg.email && !inv.usedAt && !inv.revokedAt) inv.revokedAt = now
      Object.assign(reg, { status: 'actif', activatedAt: now, userId: user.id })
      delete reg.onboarding
      event(reg, 'compte_active', user)
      notifyUser(user, reg, 'welcome', 'Bienvenue sur ALLNEEDS', 'Votre compte est créé. Répondez au Diagnostic 360° pour ouvrir votre espace.', { link: '/app/diagnostic-auto' })
      saveDb(db); audit('journey.account.create', { by: user.id, registration: reg.id })
      return send(201, { user: accountPayload(user) }, { 'set-cookie': openSession(user) })
    }
    return false
  }

  /* ---------- Diagnostic initial ---------- */
  /** Même secteur que l'entreprise aujourd'hui. Après un changement de secteur, l'ancien diagnostic reste dans l'historique et un nouveau est demandé. */
  const sameSector = (d) => { const sector = orgById(d.orgId)?.sector; return !sector || !d.sector || (resolveSector(sector)?.key || sector) === (resolveSector(d.sector)?.key || d.sector) }
  const submittedDiagnostic = (orgId) => (orgId ? newest(db.diagnostics.filter((d) => d.orgId === orgId && d.status !== DRAFT && sameSector(d))) : null)
  /** Rapport publié pour le secteur actuel. */
  const publishedNow = (orgId) => { const d = orgId ? publishedDiagnostic(orgId) : null; return d && sameSector(d) ? d : null }
  /** Diagnostic qui fait foi : le rapport publié d'abord, sinon le dernier envoyé. */
  const currentDiagnostic = (orgId) => (orgId ? publishedNow(orgId) || submittedDiagnostic(orgId) : null)
  const draftOf = (orgId) => (orgId ? db.diagnostics.find((d) => d.orgId === orgId && d.status === DRAFT && sameSector(d)) || null : null)
  function mergeAnswers(questionnaire, current, incoming) {
    if (!questionnaire.legacy) return session.mergeChoices(questionnaire, current, incoming)
    if (!incoming || typeof incoming !== 'object' || Array.isArray(incoming)) throw httpError(400, 'réponses invalides')
    const out = { ...current }
    for (const q of questionnaire.questions) {
      const a = incoming[q.id]
      if (a === undefined) continue
      const score = Number(a?.score)
      if (!Number.isInteger(score) || score < 0 || score > 5) throw httpError(400, `réponse invalide à la question ${q.id}`)
      out[q.id] = { score, comment: text(a.comment, 2000, 'commentaire'), completed: a.completed === true }
    }
    return out
  }
  const progressOf = (questionnaire, answers) => ({ answered: questionnaire ? questionnaire.questions.filter((q) => answers?.[q.id]?.completed === true).length : 0, total: questionnaire?.questions.length || 0 })
  const canAnswer = (user) => ['dirigeant', 'manager'].includes(user.role)
  function saveDraft(user, org, answers) {
    if (!canAnswer(user)) throw httpError(403, 'le diagnostic est rempli par le dirigeant ou un manager')
    if (submittedDiagnostic(org.id)) throw httpError(409, 'votre diagnostic a déjà été envoyé', 'DIAGNOSTIC_ALREADY_SUBMITTED')
    let draft = draftOf(org.id)
    const reg = regForOrg(org.id), questionnaire = questionnaireOf(org, reg, draft)
    if (!questionnaire) throw httpError(409, 'le questionnaire de votre secteur est en préparation', 'QUESTIONNAIRE_PENDING')
    const merged = mergeAnswers(questionnaire, draft?.answers || {}, answers)
    const now = nowIso()
    if (!draft) { draft = { id: newId('diag'), orgId: org.id, format: 'Complet', sector: org.sector, questionnaireVersion: questionnaire.version, activities: activitiesOf(reg), status: DRAFT, startedAt: now, createdAt: now, createdBy: user.id, answers: {} }; db.diagnostics.push(draft) }
    draft.answers = merged; draft.updatedAt = now
    return { draft, questionnaire }
  }
  /** Envoi définitif : refusé tant qu'une question reste sans réponse. */
  function submitDiagnostic(user, org, answers = {}) {
    const { draft, questionnaire } = saveDraft(user, org, answers)
    const missing = questionnaire.questions.filter((q) => draft.answers[q.id]?.completed !== true).map((q) => q.id)
    if (missing.length) { saveDb(db); throw Object.assign(httpError(400, `il reste ${missing.length} question(s) sans réponse`, 'DIAGNOSTIC_INCOMPLETE'), { missing }) }
    const now = nowIso()
    Object.assign(draft, { status: 'soumis', createdAt: now, submittedAt: now, updatedAt: now, createdBy: user.id, conciergeRequest: null, conciergeRequestedAt: null, notes: '', questionNotes: {}, questionComments: {}, synthesis: null, analysis: null, publishedAt: null, publishedBy: null, restitutionVisible: true, rendezVousAt: null, restoredAt: null })
    // Étape 2 : échanges et documents s'ouvrent ; rapport, offres, missions, abonnement et besoins restent fermés.
    org.modules = { ...(org.modules || {}), documents: true, messages: true, notifications: true }
    const reg = regForOrg(org.id)
    if (reg) {
      const args = ['diagnostic_completed', 'Diagnostic 360° terminé', `${reg.orgName} a répondu à toutes les questions de son diagnostic.`]
      event(reg, 'diagnostic_termine', user)
      notifyDirection(reg, ...args, { diagnosticId: draft.id }); notifyTeam(reg, ...args, { diagnosticId: draft.id })
    } else notifyAdmins({ type: 'journey.diagnostic_completed', title: 'Diagnostic 360° terminé', message: `${org.name} a répondu à toutes les questions de son diagnostic.` })
    saveDb(db); audit('journey.diagnostic.submit', { by: user.id, org: org.id, id: draft.id })
    return draft
  }

  /* ---------- Paiements ---------- */
  function paymentState(record, total) {
    const payments = Array.isArray(record?.payments) ? record.payments : []
    const paid = round2(payments.reduce((sum, p) => sum + p.amount, 0))
    return { total, paid, remaining: round2(Math.max(0, total - paid)), status: paid <= 0 && total > 0 ? 'unpaid' : paid < total ? 'partially_paid' : 'fully_paid', payments }
  }
  /** Contrôle un paiement avant toute écriture ; null si le montant est zéro et que c'est permis. */
  function readPayment(body, remaining, { allowZero = false } = {}) {
    const raw = body.amount
    const amount = typeof raw === 'number' ? raw : typeof raw === 'string' && raw.trim() ? Number(raw.replace(',', '.')) : allowZero ? 0 : NaN
    if (!Number.isFinite(amount) || amount < 0 || round2(amount) !== amount) throw httpError(400, 'montant reçu invalide')
    if (amount === 0) { if (allowZero) return null; throw httpError(400, 'indiquez un montant supérieur à 0') }
    if (amount > remaining) throw httpError(400, `le montant dépasse le reste à payer (${remaining} MAD)`)
    if (!PAYMENT_METHODS.includes(body.method)) throw httpError(400, 'mode de paiement invalide')
    const paidAt = String(body.paidAt || '')
    if (!validDate(paidAt) || paidAt > today()) throw httpError(400, 'date de paiement invalide')
    return { amount, method: body.method, paidAt, note: text(body.note, 1000, 'note') }
  }
  const requestKey = (body) => { const key = text(body.key, 80, 'identifiant de la demande', true); return key }
  /** Ajout seul : un paiement enregistré n'est jamais modifié ni remplacé. */
  function appendPayment(record, payment, key, user) {
    record.payments = [...(record.payments || []), { id: newId('pay'), key, ...payment, currency: 'MAD', recordedBy: user.id, recordedByName: user.name || '', recordedAt: nowIso() }]
    record.updatedAt = nowIso()
  }
  const alreadyPaid = (record, key) => (record.payments || []).some((p) => p.key === key)

  /* ---------- Étape et droits ---------- */
  const pendingSubscription = (orgId) => newest(db.needsSubscriptions.filter((s) => s.orgId === orgId && s.status === 'pending'))
  /** Montant dû pour l'abonnement choisi ; un changement de formule ne facture que la différence. */
  function subscriptionDue(sub) {
    const price = needs.plan(sub.planCode)?.price ?? Number(sub.price) ?? 0
    const previous = sub.requestType === 'change' ? db.needsSubscriptions.find((s) => s.id === sub.previousSubscriptionId) : null
    return previous ? Math.max(0, price - (needs.plan(previous.planCode)?.price ?? 0)) : price
  }
  /** Sections ouvertes au client, calculées depuis les enregistrements validés. */
  function accessOf(org) {
    if (!org || org.active === false) return { diagnosticCompleted: false, report: false, offers: false, missions: false, subscription: false, needs: false }
    const published = Boolean(publishedDiagnostic(org.id)), offer = Boolean(offers.active(org.id))
    // Un client déjà accompagné garde son espace ouvert même si un changement de secteur demande un nouveau diagnostic.
    return { diagnosticCompleted: Boolean(submittedDiagnostic(org.id)) || offer, report: published, offers: Boolean(publishedNow(org.id)) || offer, missions: offer, subscription: offer, needs: offer && org.modules?.besoins === true && Boolean(needs.active(org.id)) }
  }
  function meetingOf(reg) {
    const a = reg.crmAppointmentId ? db.crmAppointments.find((x) => x.id === reg.crmAppointmentId) : null
    const slot = a ? { start: a.start, end: a.end } : parseSlot(reg.appointmentSlot)
    const status = a?.status === 'cancelled' || reg.appointmentStatus === 'annule' ? 'cancelled' : a?.status === 'completed' ? 'completed' : a?.status === 'confirmed' || reg.appointmentStatus === 'valide' ? 'confirmed' : 'requested'
    const date = a?.date || reg.appointmentDate || null
    return date ? { id: a?.id || null, date, start: slot?.start || '', end: slot?.end || '', format: reg.appointmentFormat || null, status } : null
  }
  function statusesOf(reg) {
    const orgId = reg.orgId, diag = currentDiagnostic(orgId), draft = diag ? null : draftOf(orgId), questionnaire = questionnaireOf(orgById(orgId), reg, diag || draft)
    const offer = offers.active(orgId), sub = needs.active(orgId), pending = orgId ? pendingSubscription(orgId) : null
    const advanced = diag?.advanced, report = diag?.report
    const pay = pending ? paymentState(pending, subscriptionDue(pending)) : null
    return {
      account: Boolean(reg.userId || db.users.some((u) => u.email?.toLowerCase() === reg.email?.toLowerCase() && u.passwordConfigured)),
      questionnaireAvailable: Boolean(questionnaire),
      diagnostic: diag ? 'completed' : draft ? 'in_progress' : 'pending',
      diagnosticProgress: diag ? { answered: questionnaire?.questions.length || 0, total: questionnaire?.questions.length || 0 } : progressOf(questionnaire, draft?.answers),
      team: { commercial: Boolean(reg.commercialId), crm: Boolean(reg.crmUserId) },
      meeting: meetingOf(reg)?.status || null,
      advanced: advanced?.status || 'none',
      report: diag && isPublished(diag) ? 'validated' : report ? 'draft' : 'none',
      offer: offer ? 'active' : 'none',
      offerPayment: offer ? paymentState(offer, Number(offer.price) || 0).status : null,
      subscription: sub ? 'active' : pending ? (pay.paid > 0 || pay.total === 0 ? 'pending_validation' : 'pending_payment') : 'none',
      needs: accessOf(orgById(orgId)).needs,
    }
  }
  function lifecycleOf(reg, s = statusesOf(reg)) {
    if (s.needs) return 'BESOINS_ACCESS_GRANTED'
    if (s.subscription === 'active') return 'SUBSCRIPTION_ACTIVE'
    if (s.offer === 'active' && s.subscription === 'pending_validation') return 'SUBSCRIPTION_PENDING_VALIDATION'
    if (s.offer === 'active' && s.subscription === 'pending_payment') return 'SUBSCRIPTION_PENDING_PAYMENT'
    if (s.offer === 'active') return 'OFFER_ACTIVATED'
    if (s.report === 'validated') return 'REPORT_VALIDATED'
    if (s.advanced === 'validated') return 'REPORT_PENDING_VALIDATION'
    if (s.advanced === 'draft') return 'ADVANCED_DIAGNOSTIC_IN_PROGRESS'
    if (!s.account) return 'NEW_LEAD'
    if (s.diagnostic === 'in_progress') return 'INITIAL_DIAGNOSTIC_PENDING'
    if (s.diagnostic === 'pending') return 'ACCOUNT_CREATED'
    if (s.team.commercial && ['confirmed', 'completed'].includes(s.meeting)) return 'MEETING_SCHEDULED'
    if (s.team.commercial || s.team.crm) return 'TEAM_ASSIGNED'
    return 'INITIAL_DIAGNOSTIC_COMPLETED'
  }

  /* ---------- Vues ---------- */
  const person = (u) => (u ? { id: u.id, name: u.name || u.email, email: u.email } : null)
  const teamOf = (reg) => ({ manager: person(managerOf(reg)), commercial: person(userById(reg.commercialId)), crm: person(userById(reg.crmUserId)) })
  function rowOut(reg) {
    const statuses = statusesOf(reg)
    return { id: reg.id, orgId: reg.orgId || null, company: orgById(reg.orgId)?.name || reg.orgName, contact: reg.name, email: reg.email, phone: reg.phone || '', sector: sectorLabel(reg.sector) || reg.sector || '', city: reg.city || '', createdAt: reg.createdAt, meeting: meetingOf(reg), team: teamOf(reg), lifecycle: lifecycleOf(reg, statuses), statuses }
  }
  /** Question de suivi des anciens questionnaires : le texte d'approfondissement de la grille, complété selon le niveau choisi. */
  const followUp = (q, score) => ({ question: q.relance, kind: score === 0 ? 'unknown' : score >= 4 ? 'keep' : 'gap', target: score > 0 && score < 4 ? q.levels[score] : null })
  function questionsOut(diag) {
    const questionnaire = questionnaireOf(null, null, diag)
    if (!questionnaire || !diag) return []
    if (!questionnaire.legacy) return session.questionsOut(diag, questionnaire)
    return questionnaire.questions.map((q) => {
      const a = diag.answers?.[q.id] || {}, score = Number(a.score) || 0
      return { id: q.id, volet: q.volet, voletTitle: questionnaire.volets.find((v) => v.id === q.volet)?.title || '', title: q.title, question: q.question, score, answer: score ? q.levels[score - 1] : null, comment: a.comment || '', followUp: followUp(q, score) }
    })
  }
  /** Tout ce que l'équipe lit d'un diagnostic, en cours ou ancien. */
  function diagnosticOut(diag, viewer) {
    if (!diag) return { questions: [], diagnosticSubmittedAt: null, advanced: null, report: null, reportValidatedAt: null, legacyDiagnosticId: null, results: null, questionnaire: null, i18n: {} }
    const questionnaire = questionnaireOf(null, null, diag), v2 = isV2(diag), published = isPublished(diag), team = viewer !== 'crm'
    const report = diag.report && (published || ['commercial', 'admin', 'am'].includes(viewer)) ? { ...diag.report } : null
    if (report && !team) delete report.removed
    return {
      questions: questionsOut(diag), diagnosticSubmittedAt: diag.submittedAt || diag.createdAt || null,
      questionnaire: questionnaire ? { version: diag.questionnaireVersion || 1, legacy: questionnaire.legacy, domains: questionnaire.legacy ? questionnaire.volets : DOMAINS } : null,
      advanced: v2 ? session.assessmentOut(diag, viewer) : diag.advanced ? { ...diag.advanced } : null, results: v2 && questionnaire ? session.resultsOut(diag, questionnaire, viewer) : null,
      report, reportValidatedAt: published ? diag.publishedAt : null, legacyDiagnosticId: published && !diag.report ? diag.id : null, reportHistory: team ? (diag.reportHistory || []).map((r) => ({ generatedAt: r.generatedAt, archivedAt: r.archivedAt })) : [],
      clarifications: diag.clarifications || [],
      i18n: v2 && questionnaire ? questionnaires.translationsFor(diag.sector, diag.questionnaireVersion, session.staffStrings(questionnaire)) : {},
    }
  }
  const historyOut = (orgId, currentId) => db.diagnostics.filter((d) => orgId && d.orgId === orgId && d.status !== DRAFT).sort((a, b) => String(b.submittedAt || b.createdAt).localeCompare(String(a.submittedAt || a.createdAt)))
    .map((d) => ({ id: d.id, current: d.id === currentId, sector: sectorLabel(d.sector) || d.sector || '', version: d.questionnaireVersion || 1, submittedAt: d.submittedAt || d.createdAt || null, validatedAt: isPublished(d) ? d.publishedAt || null : null }))
  function detailOut(user, reg, viewer) {
    const org = orgById(reg.orgId), diag = currentDiagnostic(reg.orgId), offer = offers.active(reg.orgId), sub = needs.active(reg.orgId), pending = reg.orgId ? pendingSubscription(reg.orgId) : null
    const statuses = statusesOf(reg), money = viewer !== 'crm', published = statuses.report === 'validated'
    const wanted = !offer && reg.orgId ? newest(db.offers.filter((o) => o.orgId === reg.orgId && o.status === 'en_attente_validation')) : null
    return {
      ...rowOut(reg), viewer,
      can: {
        assign: ['admin', 'am'].includes(viewer), changeSector: ['admin', 'am'].includes(viewer) && Boolean(reg.orgId), clarify: viewer === 'commercial' && Boolean(diag) && !published, confirmMeeting: ['admin', 'am'].includes(viewer),
        advanced: viewer === 'commercial' && Boolean(diag) && !published, report: viewer === 'commercial' && statuses.advanced === 'validated' && !published,
        offer: viewer === 'commercial' && published && !offer, offerPayment: viewer === 'commercial' && Boolean(offer),
        subscription: SUBSCRIPTION_VIEWERS.includes(viewer) && Boolean(pending),
      },
      form: { situation: reg.situation || null, contactRole: reg.contactRole || '', source: reg.source || null, assessment: reg.assessment || [] },
      ...diagnosticOut(diag, viewer), history: historyOut(reg.orgId, diag?.id), sectorKey: org?.sector || reg.sector || null,
      catalog: { offers: offers.catalog(), methods: PAYMENT_METHODS },
      requestedOffer: wanted ? { code: wanted.offerCode, name: wanted.offerName } : null,
      offer: offer ? { id: offer.id, code: offer.offerCode, name: offer.offerName || offer.offerCode, activatedAt: offer.acceptedAt || offer.decidedAt || null, note: money ? offer.note || '' : '', payment: money ? paymentState(offer, Number(offer.price) || 0) : null } : null,
      subscription: sub || pending ? {
        active: sub ? { planCode: sub.planCode, planName: needs.plan(sub.planCode)?.name || sub.planCode, startDate: sub.startDate, periodEnd: sub.periodEnd, payment: sub.payments ? paymentState(sub, subscriptionDue(sub)) : null } : null,
        pending: pending ? { id: pending.id, planCode: pending.planCode, planName: needs.plan(pending.planCode)?.name || pending.planCode, requestType: pending.requestType || 'activation', requestedAt: pending.requestedAt, payment: paymentState(pending, subscriptionDue(pending)) } : null,
      } : null,
      events: (reg.events || []).filter((e) => money || e.type !== 'paiement_offre').map((e) => ({ id: e.id, type: e.type, at: e.at, note: e.note, by: userById(e.byUserId)?.name || '' })).reverse(),
      active: org ? org.active !== false : true,
    }
  }
  function clientOut(user, org) {
    const reg = regForOrg(org.id), diag = submittedDiagnostic(org.id), draft = diag ? null : draftOf(org.id), questionnaire = questionnaireOf(org, reg, diag || draft)
    const offer = offers.active(org.id), pending = pendingSubscription(org.id)
    const statuses = reg ? statusesOf(reg) : null
    return {
      access: accessOf(org), lifecycle: reg ? lifecycleOf(reg, statuses) : null, meeting: reg ? meetingOf(reg) : null,
      diagnostic: { available: Boolean(questionnaire), canAnswer: canAnswer(user), status: diag ? 'completed' : draft ? 'in_progress' : 'pending', submittedAt: diag?.submittedAt || diag?.createdAt || null, answers: draft && questionnaire?.legacy ? draft.answers : {}, ...progressOf(questionnaire, (diag || draft)?.answers), version: questionnaire?.version || null, renewed: !diag && db.diagnostics.some((d) => d.orgId === org.id && d.status !== DRAFT) },
      offer: offer ? { code: offer.offerCode, name: offer.offerName || offer.offerCode, payment: paymentOut(paymentState(offer, Number(offer.price) || 0)) } : null,
      subscriptionRequest: pending ? { planCode: pending.planCode, planName: needs.plan(pending.planCode)?.name || pending.planCode, status: pending && statuses ? statuses.subscription === 'active' ? 'pending_validation' : statuses.subscription : 'pending_payment', payment: paymentOut(paymentState(pending, subscriptionDue(pending))) } : null,
    }
  }
  /** Le questionnaire du client et ses propres réponses : en cours, ou envoyées et en lecture seule. */
  function clientDiagnosticOut(user, org) {
    const diag = submittedDiagnostic(org.id), draft = diag ? null : draftOf(org.id), questionnaire = questionnaireOf(org, regForOrg(org.id), diag || draft)
    if (!questionnaire) throw httpError(409, 'le questionnaire de votre secteur est en préparation', 'QUESTIONNAIRE_PENDING')
    const content = session.clientQuestionnaire(questionnaire)
    return { legacy: !content, sector: sectorLabel(org.sector), canAnswer: canAnswer(user) && !diag, reportReady: Boolean(diag && isPublished(diag)), submittedAt: diag?.submittedAt || diag?.createdAt || null, savedAt: draft?.updatedAt || null, questionnaire: content, answers: content ? session.choicesOf((diag || draft)?.answers) : {}, i18n: content ? questionnaires.translationsFor(org.sector, questionnaire.version, allStrings(content)) : {} }
  }
  const paymentOut = (p) => ({ ...p, payments: p.payments.map(({ id, amount, method, paidAt }) => ({ id, amount, method, paidAt })) })

  /* ---------- Affectation et rendez-vous ---------- */
  const meetingText = (reg) => { const m = meetingOf(reg); return m ? `Rendez-vous le ${m.date} de ${m.start} à ${m.end}.` : 'Aucun rendez-vous.' }
  /** Le rendez-vous du formulaire devient un vrai rendez-vous dans les agendas Commercial et CRM (un seul par dossier). */
  function syncMeeting(reg, actor) {
    const slot = parseSlot(reg.appointmentSlot)
    let a = reg.crmAppointmentId ? db.crmAppointments.find((x) => x.id === reg.crmAppointmentId) : null
    const now = nowIso()
    if (!a) {
      if (!slot || !validDate(String(reg.appointmentDate || '').slice(0, 10))) return
      const format = MEETING_FORMATS[reg.appointmentFormat] || MEETING_FORMATS.visio
      a = {
        id: newId('rdv'), registrationId: reg.id, contactId: reg.crmContactId || null, title: `Premier rendez-vous · ${reg.orgName}`, phone: reg.phone || '', agentId: reg.crmUserId || null, commercialId: reg.commercialId || null,
        date: reg.appointmentDate.slice(0, 10), start: slot.start, end: slot.end, address: '', city: reg.city || '', region: '', lat: null, lng: null, type: format.type, meetingMode: format.mode,
        status: reg.appointmentStatus === 'valide' ? 'confirmed' : 'pending', salesStage: 'scheduled', notes: '', requirements: (reg.assessment || []).map((x) => `${x.question} ${x.labels.join(', ')}`).join('\n').slice(0, 4000),
        campaignId: null, databaseId: null, createdBy: actor.id, createdAt: now, updatedAt: now, history: [{ at: now, by: actor.id, byName: actor.name || '', action: 'Création depuis la demande du client' }],
      }
      db.crmAppointments.push(a); reg.crmAppointmentId = a.id
      return
    }
    if (a.registrationId !== reg.id || ['completed', 'cancelled', 'no_show'].includes(a.status)) return
    a.commercialId = reg.commercialId || null; a.agentId = reg.crmUserId || a.agentId || null; a.updatedAt = now
    a.history = [...(a.history || []), { at: now, by: actor.id, byName: actor.name || '', action: 'Équipe du dossier mise à jour' }].slice(-100)
  }
  const busyState = (u, reg) => { const m = meetingOf(reg); return m && m.date >= today() && !['cancelled', 'completed'].includes(m.status) ? crm.meetingAvailability(u, m.date, m.start, m.end, m.id) : null }
  function assign(user, reg, body) {
    const next = {}
    if (body.commercialId) {
      const u = userById(String(body.commercialId))
      if (u?.role !== 'sales' || !usable(u)) throw httpError(400, 'commercial introuvable')
      if (u.id !== reg.commercialId) { if (busyState(u, reg) === 'busy') throw httpError(409, `${u.name || 'Ce commercial'} a déjà un rendez-vous sur ce créneau`, 'COMMERCIAL_BUSY'); next.commercialId = u.id }
    }
    if (body.crmUserId) {
      const u = userById(String(body.crmUserId))
      if (u?.role !== 'crm' || !usable(u)) throw httpError(400, 'agent CRM introuvable')
      if (u.id !== reg.crmUserId) next.crmUserId = u.id
    }
    if (!body.commercialId && !body.crmUserId) throw httpError(400, 'choisissez un commercial ou un agent CRM')
    if (!Object.keys(next).length) return
    claim(user, reg)
    ensureOrgForRegistration(reg)
    const previous = { commercialId: reg.commercialId, crmUserId: reg.crmUserId }
    Object.assign(reg, next)
    syncMeeting(reg, user)
    const m = meetingOf(reg)
    for (const [key, id] of Object.entries(next)) {
      const u = userById(id), role = key === 'commercialId' ? 'Commercial' : 'Agent CRM'
      event(reg, key === 'commercialId' ? 'commercial_affecte' : 'crm_affecte', user, u.name || u.email)
      notifyUser(u, reg, 'assigned', 'Nouveau client affecté', `${reg.orgName} vous est confié en tant que ${role}. ${meetingText(reg)}`, { important: true, role, appointmentDate: m?.date || null, appointmentStart: m?.start || null, appointmentEnd: m?.end || null, assignedBy: user.name || '' })
      if (previous[key]) notifyUser(userById(previous[key]), reg, 'unassigned', 'Dossier client réaffecté', `${reg.orgName} est désormais suivi par ${u.name || u.email}.`, { link: '' })
    }
    saveDb(db); audit('journey.assign', { by: user.id, registration: reg.id, ...next })
  }

  /* ---------- Diagnostic approfondi et rapport ---------- */
  function requireDiagnostic(reg) {
    const diag = currentDiagnostic(reg.orgId)
    if (!diag) throw httpError(409, 'le client n’a pas encore terminé son diagnostic initial', 'DIAGNOSTIC_INCOMPLETE')
    if (!questionnaireOf(null, null, diag)) throw httpError(409, 'le questionnaire de ce secteur est en préparation', 'QUESTIONNAIRE_PENDING')
    if (isPublished(diag)) throw httpError(409, 'le rapport est validé : il ne peut plus être modifié', 'REPORT_VALIDATED')
    return diag
  }
  function saveAdvanced(user, reg, body) {
    const diag = requireDiagnostic(reg)
    if (diag.advanced?.status === 'validated') throw httpError(409, 'le diagnostic approfondi est déjà validé')
    const now = nowIso(), first = !diag.advanced, questionnaire = questionnaireOf(null, null, diag)
    const started = () => { if (first) { diag.status = 'en_analyse'; event(reg, 'diagnostic_approfondi_commence', user) } diag.updatedAt = now; return diag }
    if (!questionnaire.legacy) {
      const before = diag.advanced?.changes?.length || 0
      session.saveAssessment(user, diag, questionnaire, body)
      for (const c of diag.advanced.changes.slice(before)) audit('journey.advanced.score', { by: user.id, registration: reg.id, diagnostic: diag.id, question: c.question, from: c.from, to: c.to })
      return started()
    }
    const known = new Set(questionnaire.questions.map((q) => q.id)), answers = { ...(diag.advanced?.answers || {}) }
    if (body.answers !== undefined) {
      if (!body.answers || typeof body.answers !== 'object' || Array.isArray(body.answers)) throw httpError(400, 'réponses invalides')
      for (const [id, a] of Object.entries(body.answers)) {
        if (!known.has(id)) throw httpError(400, 'question inconnue')
        answers[id] = { answer: text(a?.answer, 4000, 'réponse'), observation: text(a?.observation, 2000, 'observation') }
      }
    }
    const clean = {}
    for (const key of ['problems', 'objectives', 'observations']) if (key in body) clean[key] = text(body[key], 4000, 'texte')
    diag.advanced = { problems: '', objectives: '', observations: '', startedAt: now, by: user.id, ...diag.advanced, ...clean, answers, status: 'draft', savedAt: now }
    return started()
  }
  function generate(user, reg, diag) {
    const questionnaire = questionnaireOf(null, null, diag), company = orgById(reg.orgId)?.name || reg.orgName, commercial = userById(diag.advanced?.validatedBy)
    if (isV2(diag)) session.archiveReport(diag)
    const built = isV2(diag) ? session.buildFor(diag, questionnaire, { company, client: reg.name, commercial: commercial?.name || commercial?.email || '' }) : buildReport({ questionnaire, answers: diag.answers, advanced: diag.advanced, orgName: company })
    diag.report = { ...built, status: 'draft', generatedAt: nowIso(), generatedBy: user.id, updatedAt: nowIso() }
    diag.status = 'pret_a_valider'
    event(reg, 'rapport_genere', user)
    notifyDirection(reg, 'report_generated', 'Rapport de diagnostic généré', `Le rapport de ${reg.orgName} est prêt à être relu et validé par le commercial.`, { diagnosticId: diag.id })
  }
  const reportList = (value, field, max = 12) => {
    if (!Array.isArray(value) || value.length > max) throw httpError(400, `${field} : liste invalide`)
    return value.map((x) => ({ title: text(x?.title, 200, `${field} : titre`, true), text: text(x?.text, 3000, field) }))
  }
  function editReport(diag, body) {
    if (isV2(diag)) return session.editReport(diag, body)
    const next = { ...diag.report }
    if ('summary' in body) next.overall = { ...next.overall, summary: text(body.summary, 6000, 'synthèse') }
    for (const [key, field] of [['strengths', 'Points forts'], ['weaknesses', 'Points faibles'], ['improvements', 'Points à améliorer'], ['risks', 'Risques'], ['opportunities', 'Opportunités'], ['recommendations', 'Recommandations']]) if (key in body) next[key] = reportList(body[key], field)
    if ('priorities' in body) {
      if (!Array.isArray(body.priorities) || body.priorities.length > 12) throw httpError(400, 'priorités : liste invalide')
      next.priorities = body.priorities.map((p) => ({ title: text(p?.title, 200, 'priorité : titre', true), description: text(p?.description, 3000, 'description'), importance: ['haute', 'moyenne', 'faible'].includes(p?.importance) ? p.importance : 'moyenne', impact: text(p?.impact, 2000, 'impact attendu'), action: text(p?.action, 2000, 'action recommandée') }))
    }
    diag.report = { ...next, updatedAt: nowIso() }
  }
  function requireDraftReport(reg) {
    const diag = requireDiagnostic(reg)
    if (diag.advanced?.status !== 'validated' || !diag.report) throw httpError(409, 'validez d’abord le diagnostic approfondi', 'ADVANCED_REQUIRED')
    return diag
  }
  function validateReport(user, reg, diag) {
    const r = diag.report, v2 = isV2(diag), missing = v2 ? session.reportProblems(diag) : []
    if (!v2) {
    if (!r.overall.summary.trim()) missing.push('la synthèse')
    if (!r.priorities.length) missing.push('au moins une priorité')
    if (r.priorities.some((p) => !p.description || !p.impact || !p.action)) missing.push('la description, l’impact et l’action de chaque priorité')
    if (!r.recommendations.length || r.recommendations.some((x) => !x.text)) missing.push('au moins une recommandation rédigée')
    }
    if (missing.length) throw httpError(400, `Rapport incomplet : ${missing.join(', ')}.`, 'REPORT_INCOMPLETE')
    const now = nowIso(), line = (x) => (x.text ? `${x.title} : ${x.text}` : x.title)
    r.status = 'validated'; r.validatedAt = now; r.validatedBy = user.id; r.validatedByName = user.name || ''
    // Même contenu pour les écrans d'analyse déjà en place.
    const shape = v2 ? session.legacyShape(r) : {
      analysis: { strengths: r.strengths.map(line), weaknesses: r.weaknesses.map(line), risks: r.risks.map(line), opportunities: r.opportunities.map(line), priorities: r.priorities.map((p) => p.title), recommendations: r.recommendations.map(line), actionPlan: r.priorities.map((p) => p.action) },
      synthesis: { confirmed: r.strengths.map((x) => x.title), priorities: r.priorities.map((p) => p.title), watch: r.risks.map((x) => x.title), opportunities: r.opportunities.map((x) => x.title), actions: r.priorities.map((p) => p.action) },
    }
    Object.assign(diag, { status: 'restitue', publishedAt: now, publishedBy: user.id, restitutionVisible: true, updatedAt: now, notes: r.overall.summary, analysis: { ...(diag.analysis || {}), ...shape.analysis }, synthesis: shape.synthesis })
    event(reg, 'rapport_valide', user)
    notifyRestitutionPublished(diag, reg.orgName)
    const args = ['report_validated', 'Rapport de diagnostic validé', `Le rapport de ${reg.orgName} est validé et visible par le client.`, { diagnosticId: diag.id }]
    notifyDirection(reg, ...args); notifyUser(userById(reg.crmUserId), reg, ...args)
    notifyClients(reg, 'offers_available', 'Vos recommandations et vos offres sont disponibles', 'Vos recommandations sont dans votre rapport. Les offres adaptées à vos besoins sont maintenant ouvertes.', '/app/offres')
  }

  /** Le commercial a besoin d'une précision : le client, l'Account Manager, l'administration et l'agent CRM sont prévenus. */
  function askClarification(user, reg, body) {
    const diag = requireDiagnostic(reg), message = text(body.message, 1500, 'message', true), question = text(body.question, 40, 'question')
    if (question && !questionnaireOf(null, null, diag).questions.some((q) => q.id === question)) throw httpError(400, 'question inconnue')
    diag.clarifications = [...(diag.clarifications || []), { id: newId('prec'), question: question || null, message, by: user.id, byName: user.name || user.email, at: nowIso() }].slice(-100)
    event(reg, 'precision_demandee', user, message.slice(0, 200))
    notifyClients(reg, 'clarification', 'Une précision est nécessaire pour votre diagnostic', `${message} Répondez dans vos messages.`, '/app/messages')
    const args = ['clarification', 'Précision demandée au client', `${reg.orgName} : ${message}`, { diagnosticId: diag.id }]
    notifyDirection(reg, ...args); notifyUser(userById(reg.crmUserId), reg, ...args)
    saveDb(db); audit('journey.clarification', { by: user.id, registration: reg.id, diagnostic: diag.id })
  }
  /** Changement de secteur : rien n'est effacé, le client répond au questionnaire de son nouveau secteur. */
  function changeSector(user, reg, body) {
    const sector = resolveSector(String(body.sector || ''))?.key, org = orgById(reg.orgId)
    if (!sector || !org) throw httpError(400, 'secteur invalide')
    if (sector === (resolveSector(org.sector)?.key || org.sector)) return
    claim(user, reg)
    const from = org.sector, done = Boolean(submittedDiagnostic(org.id))
    org.sector = sector; reg.sector = sector
    // Les réponses du formulaire décrivent l'ancienne activité : elles sont gardées à part et ne choisissent plus les formulations.
    if (reg.assessment?.length) { reg.previousAssessments = [...(reg.previousAssessments || []), { sector: from, assessment: reg.assessment, at: nowIso() }]; reg.assessment = [] }
    event(reg, 'secteur_modifie', user, `${sectorLabel(from)} → ${sectorLabel(sector)}`)
    if (done && !submittedDiagnostic(org.id)) notifyClients(reg, 'diagnostic_available', 'Un nouveau diagnostic vous attend', `Votre secteur est maintenant « ${sectorLabel(sector)} ». Répondez au questionnaire de ce secteur. Votre ancien diagnostic est conservé.`, '/app/diagnostic-auto')
    saveDb(db); audit('journey.sector.change', { by: user.id, registration: reg.id, org: org.id, from, to: sector })
  }

  /* ---------- Offre et abonnement ---------- */
  function activateOffer(user, reg, body) {
    const key = requestKey(body), current = offers.active(reg.orgId)
    if (current) { if (current.activationKey === key) return; throw httpError(409, 'une offre est déjà active pour ce client', 'OFFER_ALREADY_ACCEPTED') }
    const diag = publishedNow(reg.orgId)
    if (!diag) throw httpError(409, 'validez le rapport avant d’activer une offre', 'REPORT_REQUIRED')
    const item = offers.item(body.offerCode)
    if (!item) throw httpError(400, 'offre invalide')
    const payment = readPayment(body, item.price, { allowZero: true }), note = text(body.activationNote ?? '', 1000, 'note')
    const now = nowIso()
    for (const o of db.offers) if (o.orgId === reg.orgId && o.status === 'en_attente_validation') Object.assign(o, { status: 'refuse', decidedAt: now, decidedBy: user.id, decisionReason: `Remplacée par l’activation de l’offre ${item.name}`, updatedAt: now })
    const offer = { id: newId('off'), orgId: reg.orgId, organizationId: reg.orgId, diagnosticId: diag.id, offerCode: item.code, offerName: item.name, price: item.price, status: 'actif', note, activationKey: key, activatedBy: user.id, activatedByName: user.name || '', acceptedAt: now, decidedAt: now, decidedBy: user.id, acceptedByConciergeId: managerOf(reg)?.id || null, payments: [], createdAt: now, updatedAt: now }
    db.offers.push(offer)
    if (payment) appendPayment(offer, payment, key, user)
    offers.ensureMissions(offer, user)
    const org = orgById(reg.orgId)
    org.modules = { ...(org.modules || {}), missions: true, abonnement: true }
    const state = paymentState(offer, item.price)
    event(reg, 'offre_activee', user, item.name)
    if (payment) event(reg, 'paiement_offre', user, `${payment.amount} MAD`)
    notifyManagers(reg, 'offer_activated', 'Offre activée', `${reg.orgName} : offre ${item.name} (${item.price} MAD), reçu ${state.paid} MAD, reste ${state.remaining} MAD.`)
    notifyClients(reg, 'offer_activated', 'Votre offre est active', `L’offre ${item.name} est active. Vos missions et le choix de votre abonnement sont ouverts.`, '/app/missions')
    saveDb(db); audit('journey.offer.activate', { by: user.id, org: reg.orgId, offer: offer.id, code: item.code, amount: payment?.amount || 0 })
  }
  function addOfferPayment(user, reg, body) {
    const offer = offers.active(reg.orgId)
    if (!offer) throw httpError(409, 'aucune offre active pour ce client', 'OFFER_REQUIRED')
    const key = requestKey(body)
    if (alreadyPaid(offer, key)) return
    const payment = readPayment(body, paymentState(offer, Number(offer.price) || 0).remaining)
    appendPayment(offer, payment, key, user)
    const state = paymentState(offer, Number(offer.price) || 0)
    event(reg, 'paiement_offre', user, `${payment.amount} MAD`)
    notifyManagers(reg, 'payment_received', 'Paiement reçu', `${reg.orgName} : ${payment.amount} MAD reçus pour l’offre ${offer.offerName}, reste ${state.remaining} MAD.`)
    saveDb(db); audit('journey.offer.payment', { by: user.id, org: reg.orgId, offer: offer.id, amount: payment.amount })
  }
  function requirePending(reg) {
    const sub = reg.orgId ? pendingSubscription(reg.orgId) : null
    if (!sub) throw httpError(409, 'aucun abonnement en attente pour ce client', 'SUBSCRIPTION_REQUIRED')
    return sub
  }
  /** Commercial et agent CRM du dossier : ils enregistrent le paiement et valident comme l'Account Manager. */
  function notifySubscriptionTeam(reg, by, type, title, message) {
    notifyManagers(reg, type, title, message)
    for (const id of new Set([reg.commercialId, reg.crmUserId])) if (id && id !== by?.id) notifyUser(userById(id), reg, type, title, message)
  }
  function addSubscriptionPayment(user, reg, body) {
    const key = requestKey(body), sub = requirePending(reg)
    if (alreadyPaid(sub, key)) return
    const payment = readPayment(body, paymentState(sub, subscriptionDue(sub)).remaining)
    claim(user, reg)
    appendPayment(sub, payment, key, user)
    event(reg, 'paiement_abonnement', user, `${payment.amount} MAD`)
    notifyClients(reg, 'payment_received', 'Paiement reçu', `Votre paiement de ${payment.amount} MAD est enregistré. Votre abonnement sera activé après validation.`, '/app/mon-abonnement-besoins')
    notifySubscriptionTeam(reg, user, 'subscription_payment', 'Paiement de l’abonnement reçu', `${reg.orgName} : ${payment.amount} MAD enregistrés par ${user.name || user.email}.`)
    saveDb(db); audit('journey.subscription.payment', { by: user.id, org: reg.orgId, subscription: sub.id, amount: payment.amount })
  }
  /** Une demande d'abonnement de ce parcours ne s'active qu'entièrement payée. */
  function assertSubscriptionPaid(sub) {
    const { remaining } = paymentState(sub, subscriptionDue(sub))
    if (remaining > 0) throw httpError(409, `paiement incomplet : il reste ${remaining} MAD à enregistrer`, 'PAYMENT_REQUIRED')
  }
  async function activateSubscription(user, reg) {
    const sub = requirePending(reg)
    if (!offers.active(reg.orgId)) throw httpError(409, 'aucune offre active pour ce client', 'OFFER_REQUIRED')
    assertSubscriptionPaid(sub)
    claim(user, reg)
    const now = nowIso(), org = orgById(reg.orgId)
    Object.assign(sub, { paymentConfirmedAt: now, paymentConfirmedBy: user.id, needsGrantedAt: now, needsGrantedBy: user.id })
    needs.activate(sub, org, user, now)
    event(reg, 'abonnement_active', user, needs.plan(sub.planCode)?.name || '')
    event(reg, 'besoins_ouvert', user)
    notifyClients(reg, 'needs_granted', 'Votre espace Besoins est ouvert', 'Votre paiement est validé et votre abonnement est actif. Vous pouvez déposer vos besoins.', '/app/besoins')
    notifySubscriptionTeam(reg, user, 'subscription_activated', 'Abonnement activé', `${reg.orgName} : l’abonnement ${needs.plan(sub.planCode)?.name || ''} est validé par ${user.name || user.email}.`)
    saveDb(db); audit('journey.subscription.activate', { by: user.id, org: org.id, subscription: sub.id })
    await needs.sendEmails(org, sub)
  }

  /* ---------- Routes ---------- */
  function sendPdf(res, cors, diag, user) {
    if (!isV2(diag) || !isPublished(diag) || diag.report?.status !== 'validated') throw httpError(404, 'aucun rapport validé à télécharger')
    const pdf = session.pdf(diag.report), name = cleanFileName(`Diagnostic 360 - ${diag.report.info.company}.pdf`)
    audit('journey.report.pdf', { by: user.id, diagnostic: diag.id })
    res.writeHead(200, { ...cors, 'content-type': 'application/pdf', 'content-length': pdf.length, 'content-disposition': `attachment; filename="diagnostic-360.pdf"; filename*=UTF-8''${encodeURIComponent(name)}`, 'cache-control': 'private, no-store', 'x-content-type-options': 'nosniff' })
    res.end(pdf)
    return true
  }
  async function handle(req, res, url, user, cors) {
    if (await questionnaires.handle(req, res, url, user, cors)) return true
    if (!url.pathname.startsWith('/api/journey/')) return false
    const send = (code, body) => { json(res, code, body, cors); return true }
    const path = url.pathname.slice('/api/journey'.length), M = req.method

    if (path === '/me' || path.startsWith('/me/')) {
      if (!isClient(user)) throw httpError(403, 'espace réservé aux clients')
      const org = db.orgs.find((o) => user.orgIds?.includes(o.id))
      if (!org || org.active === false) throw httpError(403, 'entreprise introuvable ou désactivée')
      if (path === '/me' && M === 'GET') return send(200, clientOut(user, org))
      if (path === '/me/diagnostic' && M === 'GET') return send(200, clientDiagnosticOut(user, org))
      if (path === '/me/report/pdf' && M === 'GET') return sendPdf(res, cors, publishedDiagnostic(org.id), user)
      if (path === '/me/diagnostic' && M === 'PUT') {
        const { draft, questionnaire } = saveDraft(user, org, (await readBody(req)).answers)
        saveDb(db)
        return send(200, { savedAt: draft.updatedAt, ...progressOf(questionnaire, draft.answers) })
      }
      if (path === '/me/diagnostic/submit' && M === 'POST') {
        const body = await readBody(req)
        submitDiagnostic(user, org, body.answers ?? {})
        return send(201, clientOut(user, org))
      }
      return send(404, { error: 'route inconnue' })
    }

    if (!['admin', 'concierge', 'sales', 'crm'].includes(user.role)) throw httpError(403, 'accès non autorisé')
    if (path === '/clients' && M === 'GET') return send(200, { rows: db.registrations.filter((r) => r.status !== 'refusee' && viewerOf(user, r)).sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || ''))).map(rowOut) })

    const route = path.match(/^\/clients\/([^/]+)(?:\/(.+))?$/)
    if (!route) return send(404, { error: 'route inconnue' })
    const reg = db.registrations.find((r) => r.id === route[1] && r.status !== 'refusee'), viewer = reg ? viewerOf(user, reg) : null
    // Même réponse pour un dossier absent ou hors périmètre : rien n'est révélé.
    if (!viewer) throw httpError(404, 'dossier introuvable')
    const only = (...allowed) => { if (!allowed.includes(viewer)) throw httpError(403, 'votre rôle ne permet pas cette action') }
    const done = (code = 200) => send(code, detailOut(user, reg, viewer))
    const action = `${M} ${route[2] || ''}`
    if (action === 'GET ') return done()
    if (action === 'GET team') {
      only('admin', 'am')
      const list = (role) => db.users.filter((u) => u.role === role && usable(u)).map(person).sort((a, b) => a.name.localeCompare(b.name, 'fr'))
      return send(200, { commercials: list('sales').map((p) => ({ ...p, availability: busyState(userById(p.id), reg) })), crm: list('crm') })
    }
    const old = route[2]?.match(/^diagnostics\/([^/]+)$/), file = route[2]?.match(/^evidence\/([^/]+)(\/remove)?$/)
    if (M === 'GET' && old) {
      const diag = db.diagnostics.find((d) => d.id === old[1] && reg.orgId && d.orgId === reg.orgId && d.status !== DRAFT)
      if (!diag) throw httpError(404, 'diagnostic introuvable')
      audit('journey.diagnostic.history', { by: user.id, id: diag.id })
      return send(200, { ...historyOut(reg.orgId).find((h) => h.id === diag.id), ...diagnosticOut(diag, viewer) })
    }
    if (M === 'GET' && file) {
      only('commercial', 'admin', 'am', 'observer')
      const diag = db.diagnostics.find((d) => reg.orgId && d.orgId === reg.orgId && d.advanced?.files?.some((f) => f.id === file[1]))
      await session.serveEvidence(req, res, url, cors, session.findEvidence(diag, file[1]))
      return true
    }
    if (action === 'GET report/pdf') return sendPdf(res, cors, currentDiagnostic(reg.orgId), user)
    if (M === 'POST' && (route[2] === 'evidence' || file?.[2])) {
      only('commercial')
      const diag = requireDiagnostic(reg)
      if (!isV2(diag)) throw httpError(409, 'les documents sont réservés au nouveau questionnaire')
      if (diag.advanced?.status === 'validated') throw httpError(409, 'le diagnostic approfondi est déjà validé')
      if (file) {
        const f = session.findEvidence(diag, file[1])
        // Le fichier reste stocké : seule la liste de travail change, et l'action est tracée.
        f.removedAt = nowIso(); f.removedBy = user.id
        saveDb(db); audit('journey.evidence.remove', { by: user.id, registration: reg.id, file: f.id })
        return done()
      }
      const f = await session.addEvidence(req, url, user, diag, questionnaireOf(null, null, diag))
      saveDb(db); audit('journey.evidence.add', { by: user.id, registration: reg.id, file: f.id, question: f.question })
      return done(201)
    }
    const body = M === 'GET' ? {} : await readBody(req)
    switch (action) {
      case 'POST assign': only('admin', 'am'); assign(user, reg, body); return done()
      case 'POST meeting/confirm': {
        only('admin', 'am')
        const m = meetingOf(reg)
        if (!m || m.status !== 'requested') throw httpError(409, 'aucun rendez-vous à confirmer')
        claim(user, reg)
        reg.appointmentStatus = 'valide'; reg.appointmentValidatedAt = nowIso()
        const a = m.id ? db.crmAppointments.find((x) => x.id === m.id) : null
        if (a) { a.status = 'confirmed'; a.updatedAt = nowIso(); a.history = [...(a.history || []), { at: nowIso(), by: user.id, byName: user.name || '', action: 'Rendez-vous confirmé' }].slice(-100) }
        event(reg, 'creneau_valide', user)
        notifyTeam(reg, 'meeting_confirmed', 'Rendez-vous confirmé', `${reg.orgName} : ${meetingText(reg)}`)
        if (reg.orgId) notifyClients(reg, 'meeting_confirmed', 'Votre rendez-vous est confirmé', meetingText(reg), '/app')
        saveDb(db); audit('journey.meeting.confirm', { by: user.id, registration: reg.id })
        return done()
      }
      case 'PUT advanced': only('commercial'); saveAdvanced(user, reg, body); saveDb(db); return done()
      case 'POST advanced/validate': {
        only('commercial')
        const diag = saveAdvanced(user, reg, body)
        const questionnaire = questionnaireOf(null, null, diag), v2 = !questionnaire.legacy
        const { answers: missing, justifications } = v2 ? session.missingAssessment(diag, questionnaire) : { answers: questionnaire.questions.filter((q) => !diag.advanced.answers[q.id]?.answer).map((q) => q.id), justifications: [] }
        if (justifications.length) { saveDb(db); throw Object.assign(httpError(400, `justifiez chaque note modifiée : ${justifications.length} justification(s) manquante(s)`, 'JUSTIFICATION_REQUIRED'), { missing: justifications }) }
        if (missing.length) { saveDb(db); throw Object.assign(httpError(400, `il reste ${missing.length} question(s) approfondie(s) sans réponse`, 'ADVANCED_INCOMPLETE'), { missing }) }
        Object.assign(diag.advanced, { status: 'validated', validatedAt: nowIso(), validatedBy: user.id })
        event(reg, 'diagnostic_approfondi_termine', user)
        generate(user, reg, diag)
        const args = ['advanced_completed', 'Diagnostic approfondi terminé', `Le diagnostic approfondi de ${reg.orgName} est terminé. Le rapport est en cours de relecture.`, { diagnosticId: diag.id }]
        notifyDirection(reg, ...args); notifyUser(userById(reg.crmUserId), reg, ...args)
        saveDb(db); audit('journey.advanced.validate', { by: user.id, registration: reg.id })
        return done()
      }
      case 'POST advanced/reopen': {
        only('commercial')
        const diag = requireDraftReport(reg)
        if (isV2(diag)) session.archiveReport(diag)
        diag.advanced.status = 'draft'; delete diag.report; diag.status = 'en_analyse'; diag.updatedAt = nowIso()
        event(reg, 'diagnostic_approfondi_rouvert', user)
        saveDb(db); return done()
      }
      case 'POST report/generate': { only('commercial'); const diag = requireDraftReport(reg); generate(user, reg, diag); saveDb(db); return done() }
      case 'PUT report': { only('commercial'); editReport(requireDraftReport(reg), body); saveDb(db); return done() }
      case 'POST report/validate': {
        only('commercial')
        const diag = requireDraftReport(reg)
        editReport(diag, body)
        validateReport(user, reg, diag)
        saveDb(db); audit('journey.report.validate', { by: user.id, registration: reg.id, diagnostic: diag.id })
        await sendRestitutionPublishedEmails(diag, reg.orgName)
        return done()
      }
      case 'POST clarification': only('commercial'); askClarification(user, reg, body); return done(201)
      case 'POST sector': only('admin', 'am'); changeSector(user, reg, body); return done()
      case 'POST offer': only('commercial'); activateOffer(user, reg, body); return done(201)
      case 'POST offer/payments': only('commercial'); addOfferPayment(user, reg, body); return done(201)
      case 'POST subscription/payments': only(...SUBSCRIPTION_VIEWERS); addSubscriptionPayment(user, reg, body); return done(201)
      case 'POST subscription/activate': only(...SUBSCRIPTION_VIEWERS); await activateSubscription(user, reg); return done()
      default: return send(404, { error: 'route inconnue' })
    }
  }

  const wrap = (fn) => async (req, res, ...args) => {
    try { return await fn(req, res, ...args) } catch (error) {
      if (!error.status) throw error
      json(res, error.status, { error: error.message, ...(error.publicCode ? { code: error.publicCode } : {}), ...(error.missing ? { missing: error.missing } : {}) }, args.at(-1) || {})
      return true
    }
  }
  /** Rapport validé tel que le client le lit, avec les traductions de ses seuls textes. */
  const reportI18n = (diag) => (isV2(diag) && diag.report ? questionnaires.translationsFor(diag.sector, diag.questionnaireVersion, allStrings(publicReport(diag.report))) : {})
  /** Le client a choisi une offre ou un abonnement : l'équipe concernée est prévenue. */
  function onSubscriptionSelected(org, planName) {
    const reg = regForOrg(org.id)
    if (!reg) return
    event(reg, 'abonnement_choisi', db.users.find((u) => u.id === reg.userId), planName)
    for (const id of new Set([reg.commercialId, reg.crmUserId])) if (id) notifyUser(userById(id), reg, 'subscription_requested', 'Abonnement à valider', `${reg.orgName} a choisi l’abonnement ${planName}. Enregistrez son paiement puis validez l’abonnement.`)
  }
  return {
    handle: wrap(handle), handlePublic: wrap(handlePublic), accessOf, submitDiagnostic, reportI18n, fileIdOf: (orgId) => regForOrg(orgId)?.id || null, checkSlot, onRegistration, duplicateRegistration, publicRegistration, assertSubscriptionPaid, onSubscriptionSelected,
    viewerOf, situations: SITUATIONS, formats: Object.keys(MEETING_FORMATS), notifyCommercial: (orgId, ...args) => { const reg = regForOrg(orgId); if (reg) notifyUser(userById(reg.commercialId), reg, ...args) },
  }
}
