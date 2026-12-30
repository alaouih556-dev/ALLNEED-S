import { longDate } from './pdf.mjs'
import { POLE_EXPERT, POLE_MANAGER, POLE_ROLES } from './catalog.mjs'
import { CLOSED, PREPARATION } from './states.mjs'
import { CLIENT_ROLES, createContext, fail, newId, nowIso, text, today } from './context.mjs'
import { createPoles } from './poles.mjs'
import { createQuotes } from './quotes.mjs'
import { createWork } from './work.mjs'
import { createViews } from './views.mjs'
import { hashOf, identifyFile } from './files.mjs'
import { quotePdf } from './pdf.mjs'
import { MAX_UPLOAD_BYTES, cleanFileName, newStoragePath, readRawBody, sniffImage } from '../storage.mjs'

const LOCAL_UPLOAD_BYTES = 50 * 1024 * 1024
const FILES_PER_MISSION = 400

/** Pôles d'expertise, missions, devis, propositions et livrables. Toutes les règles d'accès sont ici, jamais dans l'écran. */
export function createDelivery({ db, saveDb, json, readBody, audit, pushNotification, createInvitation, sendInvitationEmail, storage, serverless, ready, viewerOf, accessOf, publishedDiagnostic, normalizeOfferCode }) {
  const ctx = createContext({ db, pushNotification, viewerOf, accessOf }), poles = createPoles(ctx, { saveDb, audit, createInvitation, sendInvitationEmail }), quotes = createQuotes(ctx, { saveDb, audit }), work = createWork(ctx, { saveDb, audit, quotes })
  const views = createViews(ctx, { quotes, work, poles, publishedDiagnostic, offerName: (m) => { const o = db.offers.find((x) => x.id === m.offerRecordId); return normalizeOfferCode(o?.offerCode) || o?.offerName || m.offerCode || '' } })
  const maxUpload = serverless ? MAX_UPLOAD_BYTES : LOCAL_UPLOAD_BYTES

  /** Rappels d'échéance : vérifiés au plus toutes les dix minutes, chacun envoyé une seule fois par date. */
  let swept = 0
  function sweepDeadlines() {
    if (Date.now() - swept < 600000) return
    swept = Date.now()
    const soon = new Date(Date.now() + 2 * 86400000).toISOString().slice(0, 10)
    let changed = false
    for (const m of ctx.missions()) {
      if (CLOSED.has(m.state) || PREPARATION.has(m.state)) continue
      if (views.overdue(m) && m.overdueNotified !== m.dueDate) { m.overdueNotified = m.dueDate; changed = true; ctx.notify([...ctx.managers(m.orgId), ...ctx.poleLeads(m), ...ctx.experts(m), ...ctx.crmOf(m)], m, 'overdue', 'Mission en retard', `« ${m.title} » devait être livrée le ${longDate(m.dueDate)}.`) }
      for (const t of work.tasksOf(m)) {
        if (!t.dueDate || ['validee', 'annulee'].includes(t.status)) continue
        const mark = t.dueDate < today() ? `late:${t.dueDate}` : t.dueDate <= soon ? `soon:${t.dueDate}` : null
        if (!mark || t.reminded === mark) continue
        t.reminded = mark; changed = true
        const late = mark.startsWith('late')
        ctx.notify([...t.assigneeIds.map(ctx.userById), ...ctx.poleLeads(m, [t.poleId])], m, late ? 'task_overdue' : 'task_soon', late ? 'Tâche en retard' : 'Échéance proche', `${t.title} (« ${m.title} ») : ${longDate(t.dueDate)}.`, { taskId: t.id })
      }
    }
    if (changed) saveDb(db)
  }

  /** Offres activées avant ce module et jamais ouvertes : leurs missions sont créées sans notification. */
  function backfill() {
    const old = db.offers.filter((o) => o.status === 'actif' && !o.missionsGeneratedAt && normalizeOfferCode(o.offerCode))
    for (const offer of old) poles.generateForOffer(offer, normalizeOfferCode(offer.offerCode), null, { silent: true })
    if (old.length) saveDb(db)
  }

  /* ---------- Fichiers ---------- */
  function publishedFiles(m) {
    const ids = new Set(), add = (...rows) => rows.flat().forEach((id) => id && ids.add(id)), shown = (d) => d?.publishedAt && add(d.fileId)
    for (const p of work.versionsOf(m)) if (p.publishedAt) { add(p.coverFileId); for (const b of p.blocks) add(b.fileId, b.fileIds || [], b.beforeFileId, b.afterFileId, b.imageFileId); p.deliverableIds.forEach((id) => shown(db.missionDeliverables.find((d) => d.id === id))) }
    for (const d of work.deliverablesOf(m)) if (d.slot === 'FINAL') shown(d)
    return ids
  }
  function canRead(user, f) {
    const m = db.missions.find((x) => x.id === f.missionId), role = m?.state ? ctx.viewer(user, m) : null
    if (!role || role === 'commercial') return false
    if (f.purpose === 'evidence') return role === 'manager' || role === 'observer'
    if (role === 'client') return f.purpose === 'request' || publishedFiles(m).has(f.id)
    if (role === 'crm') return publishedFiles(m).has(f.id)
    return true
  }
  async function upload(req, url, user, m, role) {
    const purpose = url.searchParams.get('purpose'), live = !CLOSED.has(m.state), prep = PREPARATION.has(m.state)
    const allowed = { request: role === 'client' && live && (prep || m.infoRequest?.open), reference: (role === 'manager' || role === 'lead') && live, evidence: role === 'manager', work: role === 'expert' && live }[purpose]
    if (!allowed) fail(403, 'vous ne pouvez pas ajouter de fichier ici')
    if (db.missionFiles.filter((f) => f.missionId === m.id).length >= FILES_PER_MISSION) fail(409, 'cette mission contient déjà trop de fichiers')
    const name = cleanFileName(url.searchParams.get('name')), buffer = await readRawBody(req, maxUpload).catch((e) => fail(e.status || 400, e.status === 413 ? `fichier trop volumineux (${Math.round(maxUpload / 1048576)} Mo maximum) : partagez-le plutôt par un lien` : 'envoi interrompu'))
    if (!buffer.length) fail(400, 'fichier vide')
    const type = identifyFile(buffer, name), storagePath = newStoragePath(`missions/${m.id}`, type.ext)
    await storage.put(storagePath, buffer, type.mime)
    const f = { id: newId('fil'), missionId: m.id, orgId: m.orgId, purpose, name, kind: type.kind, mime: type.mime, ext: type.ext, size: buffer.length, hash: hashOf(buffer), storagePath, thumbPath: null, uploadedBy: user.id, uploadedByName: ctx.nameOf(user), createdAt: nowIso() }
    db.missionFiles.push(f)
    if (purpose !== 'work') ctx.log(m, 'fichier', 'Fichier ajouté', user, { note: name, client: purpose === 'request', finance: purpose === 'evidence', entity: f.id })
    saveDb(db); audit('mission.file.upload', { by: user.id, mission: m.id, file: f.id, size: f.size, kind: f.kind })
    return f
  }
  async function files(req, res, url, user, cors, id, sub) {
    const f = db.missionFiles.find((x) => x.id === id)
    if (!f || !canRead(user, f)) fail(404, 'fichier introuvable')
    if (req.method === 'POST' && sub === 'thumb') {
      if (f.uploadedBy !== user.id) fail(403, 'action non autorisée')
      const buffer = await readRawBody(req, 400 * 1024), type = sniffImage(buffer)
      if (!type) fail(400, 'aperçu invalide')
      const path = newStoragePath(`missions/${f.missionId}/apercus`, type.ext)
      await storage.put(path, buffer, type.mime)
      const duration = Number(url.searchParams.get('duration'))
      Object.assign(f, { thumbPath: path, thumbMime: type.mime, ...(duration > 0 && duration < 86400 ? { duration: Math.round(duration) } : {}) }); saveDb(db)
      json(res, 200, views.fileOut(f), cors); return true
    }
    if (req.method !== 'GET') fail(405, 'méthode non autorisée')
    const thumb = sub === 'thumb' && f.thumbPath, download = url.searchParams.get('download') === '1' || !['image', 'video', 'pdf'].includes(f.kind)
    await storage.serve(res, { ...cors, ...(f.ext === 'svg' ? { 'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'; sandbox" } : {}) }, thumb ? { ...f, storagePath: f.thumbPath, mime: f.thumbMime } : f, { download: download && !thumb, range: req.headers.range })
    return true
  }

  /* ---------- Besoins (abonnement) ---------- */
  function decideNeed(user, id, body) {
    const need = db.needs.find((n) => n.id === id)
    if (!need || ctx.orgViewer(user, need.orgId) !== 'manager') fail(404, 'besoin introuvable')
    if (need.missionId) return db.missions.find((m) => m.id === need.missionId)
    if (['cloture', 'annule'].includes(need.status)) fail(409, 'ce besoin est clôturé')
    if (typeof body.covered !== 'boolean') fail(400, 'indiquez si l’abonnement couvre ce besoin')
    if (!ctx.poleById(body.poleId)) fail(400, 'choisissez un pôle')
    if (body.covered && !db.needsSubscriptions.some((s) => s.orgId === need.orgId && s.status === 'active')) fail(409, 'le client n’a pas d’abonnement actif', 'NEEDS_SUBSCRIPTION_REQUIRED')
    const note = text(body.note, 2000, 'note')
    const m = quotes.createCustom(user, need.orgId, { title: need.title.slice(0, 160), description: need.description, objectives: need.objective || '', key: `need:${need.id}` }, { state: body.covered ? 'a_planifier' : 'en_etude', extra: { needId: need.id, poleId: body.poleId, coverage: body.covered ? 'abonnement' : null, dueDate: need.deadline ? String(need.deadline).slice(0, 10) : null, priority: ['faible', 'normale', 'haute'].includes(need.urgency) ? need.urgency : 'normale' } })
    Object.assign(need, { missionId: m.id, status: 'en_analyse', updatedAt: nowIso(), decision: { covered: body.covered, poleId: body.poleId, note, at: nowIso(), by: user.id, byName: ctx.nameOf(user) } })
    ;(need.timeline ||= []).push({ at: nowIso(), label: body.covered ? 'Couvert par l’abonnement : mission ouverte' : 'Hors abonnement : un devis sera préparé' })
    ctx.log(m, 'besoin', body.covered ? 'Couvert par l’abonnement' : 'Hors abonnement, devis nécessaire', user, { note, client: true })
    ctx.notify(ctx.clients(m), m, 'need_decided', 'Votre besoin est étudié', body.covered ? `« ${m.title} » est couvert par votre abonnement : la mission est ouverte.` : `« ${m.title} » demande un devis : vous le recevrez bientôt.`)
    if (body.covered) ctx.notify(ctx.poleLeads(m), m, 'department', 'Nouvelle mission pour votre pôle', `« ${m.title} ». Choisissez l’expert, puis démarrez la mission.`, { important: true, role: 'Responsable de pôle' })
    saveDb(db); audit('need.decide', { by: user.id, need: need.id, mission: m.id, covered: body.covered })
    return m
  }

  /* ---------- Routes ---------- */
  async function handle(req, res, url, user, cors) {
    if (!url.pathname.startsWith('/api/delivery/')) return false
    if (!ready()) fail(503, 'cette partie attend la mise à jour de la base de données (migration « poles-missions »)', 'MIGRATION_REQUIRED')
    const send = (code, body) => { json(res, code, body, cors); return true }
    const parts = url.pathname.slice('/api/delivery/'.length).split('/').map(decodeURIComponent), M = req.method, [head, id, action, sub, last] = parts
    const management = ctx.isManagement(user), isClient = CLIENT_ROLES.has(user.role), inPole = POLE_ROLES.has(user.role)
    if (!management && !isClient && !inPole && !['sales', 'crm'].includes(user.role)) fail(403, 'accès non autorisé')
    const onlyManagement = () => { if (!management) fail(403, 'action réservée à l’administration et à l’Account Manager') }
    backfill(); sweepDeadlines()

    if (head === 'files' && id) return files(req, res, url, user, cors, id, action)

    const visible = () => ctx.missions().map((m) => [m, ctx.viewer(user, m)]).filter(([, role]) => role)
    const findMission = () => { const m = db.missions.find((x) => x.id === id && x.state), role = m ? ctx.viewer(user, m) : null; if (!role) fail(404, 'mission introuvable'); return [m, role] }

    if (head === 'missions' && id && action === 'files' && M === 'POST') { const [m, role] = findMission(); return send(201, views.fileOut(await upload(req, url, user, m, role), !isClient)) }
    if (head === 'quotes' && id && action === 'pdf' && M === 'GET') {
      const q = db.missionQuotes.find((x) => x.id === id), role = q ? ctx.orgViewer(user, q.orgId) : null
      if (!q || !(role === 'manager' || role === 'observer' || (role === 'client' && q.sentAt))) fail(404, 'devis introuvable')
      const reg = ctx.regOf(q.orgId), pdf = quotePdf({ quote: q, client: ctx.orgById(q.orgId)?.name || '', contact: reg?.name || '' })
      res.writeHead(200, { ...cors, 'content-type': 'application/pdf', 'content-length': pdf.length, 'content-disposition': `${url.searchParams.get('download') === '1' ? 'attachment' : 'inline'}; filename="${q.reference}-v${q.version}.pdf"`, 'x-content-type-options': 'nosniff', 'cache-control': 'private, no-store' }); res.end(pdf); return true
    }
    const body = ['POST', 'PATCH', 'PUT'].includes(M) ? await readBody(req) : {}

    /* Pôles et experts */
    if (head === 'poles') {
      const own = ctx.managedPoles(user).map((p) => p.id)
      if (M === 'GET') {
        if (!management && user.role !== POLE_MANAGER) fail(403, 'accès non autorisé')
        const mine = db.poles.filter((p) => management || own.includes(p.id)).sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
        if (!id) return send(200, { poles: mine.map((p) => views.poleOut(p)), managers: management ? poles.members().filter((u) => u.role === POLE_MANAGER).map((u) => poles.memberOut(u)) : [] })
        const p = mine.find((x) => x.id === id) || fail(404, 'pôle introuvable')
        return send(200, views.poleOut(p, { detail: true }))
      }
      onlyManagement()
      const p = id ? ctx.poleById(id) || fail(404, 'pôle introuvable') : null
      if (M === 'POST' && !id) return send(201, views.poleOut(poles.savePole(user, body)))
      if (M === 'PATCH' && !action) return send(200, views.poleOut(poles.savePole(user, body, p), { detail: true }))
      if (M === 'PUT' && action === 'manager') { poles.setManager(user, p, body.userId || null); saveDb(db); return send(200, views.poleOut(p, { detail: true })) }
    }
    if (head === 'experts') {
      const own = ctx.managedPoles(user).map((p) => p.id)
      if (M === 'GET' && !id) { if (!management && user.role !== POLE_MANAGER) fail(403, 'accès non autorisé'); return send(200, { experts: poles.members().filter((u) => management || (u.role === POLE_EXPERT && own.includes(u.expert?.poleId))).map((u) => poles.memberOut(u)) }) }
      if (M === 'POST' && !id) { onlyManagement(); const { member, delivery } = await poles.createMember(user, body); return send(201, { member: poles.memberOut(member), delivery }) }
      const target = poles.members().find((u) => u.id === id) || fail(404, 'compte introuvable')
      if (M === 'PATCH') {
        // Le responsable tient à jour son équipe ; les comptes et les transferts restent à la direction.
        if (user.role === POLE_MANAGER && own.includes(target.expert?.poleId) && target.role === POLE_EXPERT) { const { availability, availabilityNote, skills, specializations, weeklyHours } = body; return send(200, { member: poles.memberOut(poles.updateMember(user, target, { availability, availabilityNote, skills, specializations, weeklyHours })) }) }
        onlyManagement(); return send(200, { member: poles.memberOut(poles.updateMember(user, target, body)) })
      }
      if (M === 'POST' && action === 'invite') {
        onlyManagement()
        if (target.active === false) fail(409, 'réactivez d’abord ce compte')
        if (target.passwordConfigured) fail(409, 'ce compte est déjà activé')
        const delivery = await poles.invite(user, target); saveDb(db); return send(200, { delivery })
      }
    }
    if (head === 'templates') {
      onlyManagement()
      if (M === 'GET') return send(200, { templates: [...db.missionTemplates].sort((a, b) => (a.order ?? 0) - (b.order ?? 0)), poles: db.poles.map((p) => ({ id: p.id, name: p.name, specializations: p.specializations })) })
      if (M === 'POST' && !id) return send(201, poles.saveTemplate(user, body))
      if (M === 'PATCH') return send(200, poles.saveTemplate(user, body, db.missionTemplates.find((t) => t.id === id) || fail(404, 'modèle introuvable')))
    }

    /* Vues d'ensemble */
    if (head === 'overview' && M === 'GET') {
      const rows = visible(), only = rows.map(([m]) => m)
      if (management) return send(200, { role: 'management', stats: views.globalStats(only) })
      if (!inPole) fail(403, 'accès non autorisé')
      const ids = new Set(only.map((m) => m.id)), own = ctx.managedPoles(user), tasks = db.missionTasks.filter((t) => ids.has(t.missionId) && t.status !== 'annulee' && (user.role === POLE_EXPERT ? t.assigneeIds.includes(user.id) : own.some((p) => p.id === t.poleId)))
      const recent = db.missionEvents.filter((e) => ids.has(e.missionId) && !e.finance && (!e.poleId || user.role === POLE_EXPERT || own.some((p) => p.id === e.poleId) || own.some((p) => p.id === db.missions.find((m) => m.id === e.missionId)?.poleId))).slice(-12).reverse().map((e) => ({ id: e.id, label: e.label, note: e.note, at: e.at, byName: e.byName, missionId: e.missionId, missionTitle: db.missions.find((m) => m.id === e.missionId)?.title }))
      return send(200, { role: user.role === POLE_MANAGER ? 'responsable' : 'expert', poles: own.map((p) => views.poleOut(p)), profile: poles.memberOut(user), stats: views.stats(only), missions: only.map((m) => views.row(m)), tasks: tasks.map(views.taskOut), recent, team: own.flatMap((p) => poles.members().filter((u) => u.role === POLE_EXPERT && u.expert?.poleId === p.id && u.active !== false).map((u) => poles.memberOut(u))), expert: user.role === POLE_EXPERT ? views.expertStats(user.id) : null })
    }
    if (head === 'tasks' && M === 'GET') {
      if (!management && !inPole) fail(403, 'accès non autorisé')
      const roles = new Map(visible().map(([m, role]) => [m.id, role])), own = ctx.managedPoles(user).map((p) => p.id)
      return send(200, { tasks: db.missionTasks.filter((t) => roles.has(t.missionId) && t.status !== 'annulee' && (roles.get(t.missionId) !== 'partner' || own.includes(t.poleId)) && (user.role !== POLE_EXPERT || t.assigneeIds.includes(user.id))).map(views.taskOut), missions: visible().filter(([m]) => !PREPARATION.has(m.state)).map(([m]) => views.row(m)) })
    }
    if (head === 'work' && M === 'GET') {
      if (!management && !inPole) fail(403, 'accès non autorisé')
      const rows = visible().map(([m]) => m), title = (missionId) => { const m = rows.find((x) => x.id === missionId); return { missionId, missionTitle: m.title, clientName: ctx.orgById(m.orgId)?.name || '' } }, ids = new Set(rows.map((m) => m.id))
      return send(200, { proposals: rows.flatMap((m) => ['A', 'B'].map((s) => work.latest(m, s)).filter(Boolean)).map((p) => ({ ...views.proposalOut(p, true), ...title(p.missionId) })), deliverables: db.missionDeliverables.filter((d) => ids.has(d.missionId) && !['remplace', 'retire'].includes(d.status)).map((d) => ({ ...views.deliverableOut(d, true), ...title(d.missionId) })) })
    }
    if (head === 'history' && M === 'GET') {
      onlyManagement()
      const rows = new Map(visible().map(([m]) => [m.id, m]))
      return send(200, { events: db.missionEvents.filter((e) => rows.has(e.missionId)).slice(-500).reverse().map(({ orgId: _o, ...e }) => ({ ...e, missionTitle: rows.get(e.missionId).title, clientName: ctx.orgById(rows.get(e.missionId).orgId)?.name || '' })) })
    }
    if (head === 'orgs' && id && M === 'GET') {
      const role = ctx.orgViewer(user, id)
      if (!role) fail(404, 'client introuvable')
      const rows = visible().filter(([m]) => m.orgId === id)
      return send(200, { viewer: role, missions: rows.map(([m, r]) => (['crm', 'commercial', 'client'].includes(r) ? views.outside(user, m, r) : views.row(m, { money: true }))), offers: [...new Set(rows.filter(([m]) => m.offerRecordId).map(([m]) => m.offerRecordId))].map((offerId) => ({ id: offerId, name: normalizeOfferCode(db.offers.find((o) => o.id === offerId)?.offerCode) || '', progress: views.offerProgress(offerId) })) })
    }
    if (head === 'needs' && id && action === 'decide' && M === 'POST') { onlyManagement(); const m = decideNeed(user, id, body); return send(201, views.row(m, { money: true })) }

    /* Missions */
    if (head === 'missions' && !id) {
      if (M === 'GET') {
        if (isClient) { const orgId = user.orgIds?.[0], org = ctx.orgById(orgId); if (!org) fail(404, 'entreprise introuvable'); return send(200, views.clientHome(user, orgId, accessOf(org).missions)) }
        return send(200, { missions: visible().map(([m, role]) => (['crm', 'commercial'].includes(role) ? views.outside(user, m, role) : views.row(m, { money: ['manager', 'observer'].includes(role) }))) })
      }
      if (M === 'POST') {
        const orgId = isClient ? user.orgIds?.[0] : text(body.orgId, 120, 'client', true), org = ctx.orgById(orgId)
        if (!isClient) onlyManagement()
        if (!org || (!isClient && ctx.orgViewer(user, orgId) !== 'manager')) fail(404, 'client introuvable')
        if (isClient && !accessOf(org).missions) fail(403, 'les missions s’ouvrent avec votre offre', 'OFFER_REQUIRED')
        const m = quotes.createCustom(user, orgId, body, isClient ? { byClient: true } : { state: 'en_etude' }); saveDb(db)
        return send(201, views.forViewer(user, m, ctx.viewer(user, m)))
      }
    }
    if (head === 'missions' && id) {
      const [m, role] = findMission(), done = (code = 200) => { const now = ctx.viewer(user, m); return send(code, now ? views.forViewer(user, m, now) : { ok: true }) }
      const only = (...roles) => { if (!roles.includes(role)) fail(403, role === 'observer' ? 'ce client est suivi par un autre Account Manager' : 'votre rôle ne permet pas cette action') }
      const decider = () => { only('client'); if (user.role !== 'dirigeant') fail(403, 'cette décision revient au dirigeant de l’entreprise') }
      if (M === 'GET' && !action) return done()
      if (M === 'PATCH' && !action) { only('manager'); work.editMission(user, m, body); return done() }
      if (action === 'tasks') {
        const t = sub ? db.missionTasks.find((x) => x.id === sub && x.missionId === m.id) || fail(404, 'tâche introuvable') : null
        if (M === 'POST' && !sub) { only('manager', 'lead', 'partner'); if (PREPARATION.has(m.state)) fail(409, 'l’exécution n’est pas encore ouverte'); work.saveTask(user, m, role, body); return done(201) }
        if (M === 'PATCH' && !last) { only('manager', 'lead', 'partner'); work.saveTask(user, m, role, body, t); return done() }
        if (M === 'POST' && last) { only('manager', 'lead', 'partner', 'expert'); work.taskAction(user, m, role, t, last, body); return done() }
      }
      if (action === 'proposals' && M === 'PUT') { only('expert'); work.saveProposal(user, m, sub, body); return done() }
      if (action === 'deliverables') {
        only('expert')
        if (M === 'POST' && !sub) { work.saveDeliverable(user, m, body); return done(201) }
        if (M === 'DELETE' && sub) { work.removeDeliverable(user, m, sub); return done() }
      }
      if (M === 'POST') switch (action) {
        case 'assign': only('manager', 'lead'); work.assign(user, m, role, body); return done()
        case 'start': only('manager', 'lead'); work.launch(user, m, role, body); return done()
        case 'block': only('manager', 'lead'); if (PREPARATION.has(m.state)) fail(409, 'la mission n’a pas commencé'); work.pause(user, m, 'bloquee', body.reason); return done()
        case 'suspend': only('manager'); work.pause(user, m, 'suspendue', body.reason); return done()
        case 'cancel': only('manager'); work.pause(user, m, 'annulee', body.reason); return done()
        case 'resume': only('manager', 'lead'); if (role === 'lead' && m.state === 'suspendue') fail(403, 'une mission suspendue se reprend par la direction'); work.resume(user, m); return done()
        case 'reassign-request': only('lead', 'partner'); work.requestReassign(user, m, body.note); return done()
        case 'submit': only('expert'); m.phase === 'final' ? work.submitFinal(user, m) : work.submitProposals(user, m); return done()
        case 'review': work.review(user, m, role, body); return done()
        case 'publication': only('manager'); work.publish(user, m, body); return done()
        case 'finalization': only('manager', 'lead'); work.requireFinalization(user, m); return done()
        case 'comments': only('manager', 'lead', 'partner', 'expert', 'client'); work.comment(user, m, role, body); return done(201)
        case 'info': if (sub === 'answer') { only('client'); quotes.answerInfo(user, m, body.answer) } else { only('manager'); if (CLOSED.has(m.state)) fail(409, 'cette mission est clôturée'); quotes.requestInfo(user, m, body.question) } return done()
        case 'quote': only('manager'); if (sub === 'send') quotes.sendQuote(user, m); else quotes.saveQuote(user, m, body); return done()
        case 'quotes': decider(); if (!['accept', 'refuse', 'change'].includes(last)) fail(404, 'action inconnue'); if (CLOSED.has(m.state)) fail(409, 'cette mission est clôturée'); quotes.answerQuote(user, m, sub, last, body.note); return done()
        case 'payments': only('manager'); if (!sub) { quotes.recordPayment(user, m, body); return done(201) } if (!['confirm', 'reject'].includes(last)) fail(404, 'action inconnue'); quotes.settlePayment(user, m, sub, last, body.note); return done()
        case 'feedback':
          if (!sub) { only('client'); work.feedback(user, m, body); return done(201) }
          if (last === 'address') { only('expert'); work.addressFeedback(user, m, sub, body.response); return done() }
          if (last === 'out-of-scope') { only('manager'); work.outOfScope(user, m, sub, body.note); return done() }
          break
        case 'select': decider(); work.select(user, m, body); return done()
        case 'approve': decider(); work.approve(user, m, body); return done()
        case 'satisfaction': only('client'); work.satisfaction(user, m, body); return done(201)
        default:
      }
    }
    return send(404, { error: 'route inconnue' })
  }

  return {
    async handle(req, res, url, user, cors) {
      try { return await handle(req, res, url, user, cors) } catch (error) {
        if (!error.status) throw error
        json(res, error.status, { error: error.message, ...(error.publicCode ? { code: error.publicCode } : {}) }, cors)
        return true
      }
    },
    templatesFor: poles.templatesFor, sweepDeadlines: () => { if (ready()) sweepDeadlines() },
    /** Appelé à l'activation d'une offre, y compris si la migration manque encore : les missions elles-mêmes sont dans une table existante. */
    generateForOffer: (offer, user = null) => poles.generateForOffer(offer, normalizeOfferCode(offer.offerCode), user),
  }
}
