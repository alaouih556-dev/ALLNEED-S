import { POLE_EXPERT, POLE_MANAGER, POLE_ROLES, isCreative } from './catalog.mjs'
import { CLOSED, STATES } from './states.mjs'
import { day, fail, list, newId, nowIso, number, priority, text } from './context.mjs'

export const AVAILABILITY = { disponible: 'Disponible', partielle: 'Partiellement disponible', indisponible: 'Indisponible' }
const OFFER_CODES = ['BASIQUE', 'PRO', 'PERFORMANCE']

/** Pôles, responsables, experts et modèles de mission. L'administrateur et l'Account Manager passent par le même code. */
export function createPoles(ctx, { saveDb, audit, createInvitation, sendInvitationEmail }) {
  const { db, usable, userById, poleById, nameOf, poleLog, log, notify, missions } = ctx
  const members = () => db.users.filter((u) => POLE_ROLES.has(u.role))
  const servicesFrom = (value) => {
    if (!Array.isArray(value) || value.length > 30) fail(400, 'services invalides')
    return value.map((group) => ({ name: text(group?.name, 120, 'famille de services', true), items: list(group?.items, 60, 200, 'services') }))
  }
  const poleFrom = (body, pole = {}) => ({
    name: body.name === undefined ? pole.name : text(body.name, 120, 'nom du pôle', true),
    description: body.description === undefined ? pole.description || '' : text(body.description, 600, 'description'),
    mission: body.mission === undefined ? pole.mission || '' : text(body.mission, 1500, 'mission principale'),
    managerTitle: body.managerTitle === undefined ? pole.managerTitle || '' : text(body.managerTitle, 160, 'titre du responsable'),
    services: body.services === undefined ? pole.services || [] : servicesFrom(body.services),
    specializations: body.specializations === undefined ? pole.specializations || [] : list(body.specializations, 80, 120, 'spécialisations'),
  })
  function savePole(user, body, pole) {
    const values = poleFrom(body, pole)
    if (db.poles.some((p) => p !== pole && p.name.toLowerCase() === values.name.toLowerCase())) fail(409, 'un pôle porte déjà ce nom')
    if (body.active === false && pole?.active !== false && missions().some((m) => ctx.polesOf(m).includes(pole?.id) && !CLOSED.has(m.state))) fail(409, 'ce pôle a des missions en cours : réaffectez-les avant de le désactiver')
    if (pole) { Object.assign(pole, values, { updatedAt: nowIso() }, typeof body.active === 'boolean' ? { active: body.active } : {}); poleLog(pole, 'Pôle modifié', user, Object.keys(body).length === 1 && body.services ? 'Services' : '') }
    else { pole = { id: newId('pole'), ...values, order: db.poles.length, managerId: null, active: true, history: [], createdAt: nowIso(), createdBy: user.id }; poleLog(pole, 'Pôle créé', user); db.poles.push(pole) }
    saveDb(db); audit('pole.save', { by: user.id, pole: pole.id })
    return pole
  }
  function setManager(user, pole, userId) {
    const next = userId ? userById(userId) : null
    if (userId && (!next || next.role !== POLE_MANAGER || !usable(next))) fail(400, 'choisissez un responsable de pôle actif')
    if (pole.managerId === (next?.id || null)) return
    const previous = userById(pole.managerId), other = next && db.poles.find((p) => p.managerId === next.id)
    if (other) { other.managerId = null; poleLog(other, 'Responsable parti vers un autre pôle', user, nameOf(next)) }
    pole.managerId = next?.id || null; pole.updatedAt = nowIso()
    if (next) next.expert = { ...next.expert, poleId: pole.id }
    poleLog(pole, next ? 'Responsable désigné' : 'Responsable retiré', user, [previous ? `avant : ${nameOf(previous)}` : '', nameOf(next)].filter(Boolean).join(' · '))
    audit('pole.manager', { by: user.id, pole: pole.id, manager: pole.managerId })
  }

  function profileFrom(body, current = {}) {
    const pick = (key, read) => (body[key] === undefined ? current[key] : read(body[key]))
    if (body.availability !== undefined && !AVAILABILITY[body.availability]) fail(400, 'disponibilité invalide')
    return {
      ...current,
      jobTitle: pick('jobTitle', (v) => text(v, 120, 'fonction', true)) || '',
      specializations: pick('specializations', (v) => list(v, 20, 120, 'spécialisations')) || [],
      skills: pick('skills', (v) => list(v, 40, 80, 'compétences')) || [],
      availability: body.availability ?? current.availability ?? 'disponible',
      availabilityNote: pick('availabilityNote', (v) => text(v, 300, 'précision sur la disponibilité')) || '',
      weeklyHours: pick('weeklyHours', (v) => number(v, 'heures par semaine', { min: 1, max: 60 })) || 40,
    }
  }
  async function invite(user, target) {
    const { invitation, token } = createInvitation({ email: target.email, name: target.name, role: target.role, permissions: [], createdBy: user.id, kind: 'staff', metadata: { poleId: target.expert?.poleId || null } })
    return sendInvitationEmail(invitation, token)
  }
  async function createMember(user, body) {
    const role = body.role === 'responsable' ? POLE_MANAGER : POLE_EXPERT, pole = poleById(body.poleId)
    if (!pole || pole.active === false) fail(400, 'choisissez un pôle')
    const firstName = text(body.firstName, 80, 'prénom', true), lastName = text(body.lastName, 80, 'nom', true)
    const email = text(body.email, 200, 'e-mail', true).toLowerCase()
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) fail(400, 'e-mail invalide')
    if (db.users.some((u) => u.email?.toLowerCase() === email)) fail(409, 'cet e-mail possède déjà un compte')
    const profile = profileFrom({ ...body, jobTitle: body.jobTitle || (role === POLE_MANAGER ? pole.managerTitle || `Responsable ${pole.name}` : '') })
    const target = { id: newId('usr'), email, name: `${firstName} ${lastName}`, firstName, lastName, role, orgIds: [], sectors: [], permissions: [], active: true, passwordHash: null, passwordConfigured: false, expert: { ...profile, poleId: pole.id }, createdAt: nowIso(), createdBy: user.id }
    db.users.push(target)
    poleLog(pole, role === POLE_MANAGER ? 'Compte responsable créé' : 'Expert ajouté', user, target.name)
    if (role === POLE_MANAGER) setManager(user, pole, target.id)
    const delivery = await invite(user, target)
    saveDb(db); audit('pole.member.create', { by: user.id, member: target.id, role, pole: pole.id })
    return { member: target, delivery }
  }
  function updateMember(user, target, body) {
    const profile = profileFrom(body, target.expert), pole = body.poleId === undefined ? null : poleById(body.poleId)
    if (body.poleId !== undefined && (!pole || pole.active === false)) fail(400, 'choisissez un pôle')
    const first = body.firstName === undefined ? target.firstName : text(body.firstName, 80, 'prénom', true), last = body.lastName === undefined ? target.lastName : text(body.lastName, 80, 'nom', true)
    if (body.active === false) {
      const primary = missions().filter((m) => !CLOSED.has(m.state) && m.team?.expertIds.includes(target.id))
      if (primary.length && !body.confirm) fail(409, `${target.name} travaille sur ${primary.length} mission(s) en cours : réaffectez-les ou confirmez la désactivation`, 'ACTIVE_MISSIONS')
    }
    const before = poleById(target.expert?.poleId)
    Object.assign(target, { firstName: first, lastName: last, name: [first, last].filter(Boolean).join(' ') || target.name, expert: { ...profile, poleId: target.expert?.poleId || null } })
    if (pole && pole !== before) {
      if (before?.managerId === target.id) setManager(user, before, null)
      target.expert.poleId = pole.id
      ;(target.expert.transfers ||= []).push({ from: before?.id || null, to: pole.id, at: nowIso(), by: user.id })
      if (before) poleLog(before, 'Transfert vers un autre pôle', user, `${target.name} → ${pole.name}`)
      poleLog(pole, 'Arrivée dans le pôle', user, target.name)
    }
    if (typeof body.active === 'boolean' && body.active !== (target.active !== false)) {
      target.active = body.active
      const home = poleById(target.expert.poleId)
      if (home) poleLog(home, body.active ? 'Compte réactivé' : 'Compte désactivé', user, target.name)
      if (!body.active) {
        for (const inv of db.invitations) if (inv.email === target.email && !inv.usedAt && !inv.revokedAt) inv.revokedAt = nowIso()
        for (const p of db.poles) if (p.managerId === target.id) setManager(user, p, null)
      }
    }
    saveDb(db); audit('pole.member.update', { by: user.id, member: target.id })
    return target
  }

  /* ---------- Modèles de mission ---------- */
  function templateFrom(body, current = {}) {
    const pick = (key, read, fallback) => (body[key] === undefined ? current[key] ?? fallback : read(body[key]))
    const poleId = pick('poleId', (v) => (poleById(v) ? v : fail(400, 'choisissez un pôle')), null)
    if (!poleId) fail(400, 'choisissez un pôle')
    const tasks = pick('tasks', (rows) => {
      if (!Array.isArray(rows) || rows.length > 40) fail(400, 'tâches invalides')
      return rows.map((t, i) => ({
        title: text(t?.title, 160, `tâche ${i + 1}`, true), description: text(t?.description, 1000, 'description de la tâche'), poleId: t?.poleId && poleById(t.poleId) ? t.poleId : poleId,
        estimateHours: number(t?.estimateHours, 'charge estimée', { max: 2000, fallback: null }), weight: number(t?.weight, 'poids', { min: .1, max: 100, fallback: 1 }),
        // Une tâche ne dépend que de tâches placées avant elle : aucun cycle possible.
        dependsOn: [...new Set(Array.isArray(t?.dependsOn) ? t.dependsOn : [])].map(Number).filter((n) => Number.isInteger(n) && n >= 0 && n < i),
      }))
    }, [])
    return {
      title: pick('title', (v) => text(v, 160, 'titre', true)) || fail(400, 'titre : à remplir'), description: pick('description', (v) => text(v, 2000, 'description'), ''), objectives: pick('objectives', (v) => text(v, 2000, 'objectifs'), ''), poleId,
      expertise: pick('expertise', (v) => list(v, 20, 120, 'expertises'), []), deliverables: pick('deliverables', (v) => list(v, 40, 240, 'livrables'), []), durationDays: pick('durationDays', (v) => number(v, 'durée', { min: 1, max: 1000 }), null),
      priority: priority(body.priority, current.priority || 'normale'), validation: pick('validation', (v) => text(v, 1000, 'exigences de validation'), ''), tasks, weight: pick('weight', (v) => number(v, 'poids', { min: .1, max: 100, fallback: 1 }), 1), needsChoice: pick('needsChoice', Boolean, isCreative(poleId)),
      finalizationRequired: pick('finalizationRequired', Boolean, true), offerCodes: pick('offerCodes', (v) => list(v, 3, 20, 'offres').map((c) => (OFFER_CODES.includes(c) ? c : fail(400, 'offre inconnue'))), []),
    }
  }
  function saveTemplate(user, body, template) {
    const values = templateFrom(body, template)
    if (template) Object.assign(template, values, { contentStatus: 'valide', updatedAt: nowIso(), updatedBy: user.id }, typeof body.active === 'boolean' ? { active: body.active } : {})
    else { template = { id: newId('tpl'), ...values, order: db.missionTemplates.length, active: true, contentStatus: 'valide', createdAt: nowIso(), createdBy: user.id }; db.missionTemplates.push(template) }
    saveDb(db); audit('mission.template.save', { by: user.id, template: template.id })
    return template
  }
  const templatesFor = (code) => db.missionTemplates.filter((t) => t.active !== false && t.offerCodes.includes(code)).sort((a, b) => (a.order ?? 0) - (b.order ?? 0))

  /**
   * Missions d'une offre activée : une seule fois par offre, copiées du modèle (une modification du modèle ne change jamais une mission existante).
   */
  function generateForOffer(offer, code, user, { silent = false } = {}) {
    const existing = db.missions.filter((m) => m.offerRecordId === offer.id && m.state)
    if (offer.missionsGeneratedAt) return existing
    const now = nowIso(), created = []
    for (const [order, t] of templatesFor(code).entries()) {
      if (existing.some((m) => m.templateId === t.id)) continue
      const m = {
        id: newId('mis'), orgId: offer.orgId, source: 'OFFER', offerRecordId: offer.id, offerCode: code, templateId: t.id, axisKey: t.axisKey || t.id, title: t.title, description: t.description, objectives: t.objectives || '', expertise: [...(t.expertise || [])],
        contentStatus: t.contentStatus, state: 'a_planifier', status: 'a_faire', needsChoice: t.needsChoice === true, phase: t.needsChoice === true ? 'propositions' : 'final', poleId: t.poleId, collaboratingPoleIds: [...new Set((t.tasks || []).map((x) => x.poleId).filter((id) => id && id !== t.poleId))],
        team: { expertIds: [], primaryExpertId: null }, assignments: [], priority: t.priority, weight: t.weight || 1, dueDate: t.durationDays ? new Date(Date.now() + t.durationDays * 86400000).toISOString().slice(0, 10) : null, durationDays: t.durationDays || null,
        assignedConciergeId: offer.acceptedByConciergeId || null, instructions: '', validation: t.validation || '', deliverables: [...(t.deliverables || [])], documents: [], clientFeedback: null, finalizationRequired: t.finalizationRequired !== false, order, createdAt: now, updatedAt: now, stateSince: now, completedAt: null,
      }
      db.missions.push(m); created.push(m)
      const ids = (t.tasks || []).map(() => newId('tsk'))
      ;(t.tasks || []).forEach((x, i) => db.missionTasks.push({ id: ids[i], missionId: m.id, orgId: m.orgId, parentId: null, poleId: x.poleId || t.poleId, title: x.title, description: x.description || '', instructions: '', criteria: '', assigneeIds: [], status: 'a_faire', priority: t.priority, startDate: null, dueDate: null, estimateHours: x.estimateHours || null, weight: x.weight || 1, dependsOn: (x.dependsOn || []).map((n) => ids[n]), progress: 0, time: [], createdAt: now, createdBy: null }))
      log(m, 'creation', 'Mission créée', user, { note: `Incluse dans l’offre ${code}`, client: true })
    }
    offer.missionsGeneratedAt = now
    if (created.length && !silent) {
      const sample = created[0], titles = created.map((m) => m.title).join(', ')
      notify([...ctx.managers(offer.orgId), ...ctx.crmOf(sample)], sample, 'generated', 'Nouvelles missions', `${ctx.orgById(offer.orgId)?.name || ''} : ${created.length} mission(s) créée(s) avec l’offre ${code}. ${titles}.`)
      for (const m of created) notify(ctx.poleLeads(m), m, 'department', 'Nouvelle mission pour votre pôle', `${ctx.orgById(m.orgId)?.name || ''} : « ${m.title} ». Choisissez l’expert, puis démarrez la mission.`, { important: true, role: 'Responsable de pôle' })
      // Un pôle sans responsable ne peut pas démarrer seul : la direction le sait tout de suite.
      const alone = created.filter((m) => !ctx.poleLeads(m, [m.poleId]).length)
      if (alone.length) notify(ctx.managers(offer.orgId), alone[0], 'no_lead', 'Missions sans responsable de pôle', `Démarrez-les vous-même ou nommez un responsable : ${alone.map((m) => m.title).join(', ')}.`)
      notify(ctx.clients(sample), sample, 'available', 'Vos missions sont disponibles', `${created.length} mission(s) de votre offre ${code} sont ouvertes dans votre espace.`, { link: '/app/missions' })
    }
    return [...existing, ...created]
  }

  /* ---------- Charge ---------- */
  function workload(userId) {
    const live = new Set(missions().filter((m) => !CLOSED.has(m.state) && ctx.executing(m)).map((m) => m.id))
    const tasks = db.missionTasks.filter((t) => live.has(t.missionId) && t.assigneeIds.includes(userId) && !['validee', 'annulee'].includes(t.status))
    const active = missions().filter((m) => live.has(m.id) && m.team?.expertIds.includes(userId))
    const soon = new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10)
    const remaining = (t) => (t.estimateHours || 0) * (1 - (t.progress || 0) / 100) / (t.assigneeIds.length || 1)
    // Une tâche qui dépasse les 14 jours compte pour la part de son calendrier qui tombe dedans.
    const now = new Date().toISOString().slice(0, 10), days = (from, to) => Math.max(0, Math.round((Date.parse(to) - Date.parse(from)) / 86400000)) + 1
    const share = (t) => { if (!t.dueDate || t.dueDate <= soon) return 1; const from = t.startDate && t.startDate > now ? t.startDate : now; return from > soon ? 0 : days(from, soon) / days(from, t.dueDate) }
    const hours = Math.round(tasks.reduce((n, t) => n + remaining(t) * share(t), 0) * 10) / 10
    const weekly = userById(userId)?.expert?.weeklyHours || 40
    return { activeMissions: active.length, openTasks: tasks.length, hours, percent: Math.round((hours / (weekly * 2)) * 100), deadlines: [...active.map((m) => ({ label: m.title, date: m.dueDate })), ...tasks.map((t) => ({ label: t.title, date: t.dueDate }))].filter((d) => d.date).sort((a, b) => a.date.localeCompare(b.date)).slice(0, 4) }
  }
  function memberOut(u, { detail = true } = {}) {
    const pole = poleById(u.expert?.poleId)
    const base = { id: u.id, name: nameOf(u), role: u.role === POLE_MANAGER ? 'responsable' : 'expert', poleId: pole?.id || null, poleName: pole?.name || '', jobTitle: u.expert?.jobTitle || '', active: u.active !== false }
    if (!detail) return base
    return { ...base, firstName: u.firstName || '', lastName: u.lastName || '', email: u.email, managerName: nameOf(userById(pole?.managerId)), specializations: u.expert?.specializations || [], skills: u.expert?.skills || [], availability: u.expert?.availability || 'disponible', availabilityNote: u.expert?.availabilityNote || '', weeklyHours: u.expert?.weeklyHours || 40, accountReady: u.passwordConfigured === true, workload: workload(u.id) }
  }
  return { members, savePole, setManager, createMember, updateMember, invite, saveTemplate, templatesFor, generateForOffer, workload, memberOut, stateLabel: (s) => STATES[s], day }
}
