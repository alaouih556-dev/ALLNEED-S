import { longDate } from './pdf.mjs'
import { CLOSED, PREPARATION, READY, TASK_STATES, canMoveTask } from './states.mjs'
import { day, fail, list, newId, nowIso, number, priority, text } from './context.mjs'
import { safeUrl } from './files.mjs'
import { POLE_EXPERT, isCreative, setChoice } from './catalog.mjs'

const BLOCKS = new Set(['text', 'image', 'gallery', 'video', 'document', 'link', 'file', 'comparison', 'results'])
const SLOTS = ['A', 'B']
const plain = (v) => String(v || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim()

/** Affectation, tâches, propositions A et B, livrables, retours client et clôture. */
export function createWork(ctx, { saveDb, audit, quotes }) {
  const { db, usable, userById, poleById, nameOf, orgById, log, move, requireOpen, notify, managers, poleLeads, experts, clients, crmOf, polesOf } = ctx
  const client = (m) => orgById(m.orgId)?.name || ''
  const save = (action, user, m, extra = {}) => { m.updatedAt = nowIso(); saveDb(db); audit(action, { by: user.id, mission: m.id, ...extra }) }

  /* ---------- Affectation ---------- */
  /** Un responsable compose l'équipe avec ses propres experts ; ceux d'un autre pôle, déjà choisis par la direction, peuvent rester. */
  function assign(user, m, role, input) {
    requireOpen(m)
    const lead = role === 'lead', own = lead ? ctx.managedPoles(user).map((p) => p.id) : [], body = lead ? { ...input, poleId: m.poleId, collaboratingPoleIds: undefined } : input
    if (lead && list(body.expertIds, 30, 60, 'experts').some((id) => !m.team.expertIds.includes(id) && !own.includes(userById(id)?.expert?.poleId))) fail(403, 'choisissez des experts de votre pôle')
    if (PREPARATION.has(m.state) && m.state !== 'attente_acompte') fail(409, 'les experts s’affectent une fois le devis accepté', 'QUOTE_REQUIRED')
    const ids = list(body.expertIds, 30, 60, 'experts'), people = ids.map((id) => { const u = userById(id); if (!u || u.role !== POLE_EXPERT || !usable(u)) fail(400, 'un des experts n’est plus disponible'); return u })
    if (!people.length) fail(400, 'choisissez au moins un expert')
    const poleId = body.poleId || m.poleId || people[0].expert?.poleId, primary = body.primaryExpertId || ids[0]
    if (!poleById(poleId) || poleById(poleId).active === false) fail(400, 'choisissez le pôle responsable')
    if (!ids.includes(primary)) fail(400, 'l’expert principal doit faire partie de l’équipe')
    const partners = [...new Set([...list(body.collaboratingPoleIds ?? m.collaboratingPoleIds, 10, 60, 'pôles'), ...people.map((u) => u.expert?.poleId)])].filter((id) => id && id !== poleId)
    if (partners.some((id) => !poleById(id))) fail(400, 'pôle inconnu')
    const values = {
      objectives: body.objectives === undefined ? m.objectives : text(body.objectives, 3000, 'objectifs'), instructions: body.instructions === undefined ? m.instructions : text(body.instructions, 5000, 'instructions'),
      deliverables: body.deliverables === undefined ? m.deliverables : list(body.deliverables, 40, 240, 'livrables'), dueDate: body.dueDate === undefined ? m.dueDate : day(body.dueDate, 'échéance'), priority: priority(body.priority, m.priority),
    }
    const before = m.team.expertIds, leadsBefore = polesOf(m), added = ids.filter((id) => !before.includes(id)), removed = before.filter((id) => !ids.includes(id))
    const changed = !before.length || added.length || removed.length || primary !== m.team.primaryExpertId || poleId !== m.poleId, oldDue = m.dueDate
    Object.assign(m, values, { poleId, collaboratingPoleIds: partners, team: { expertIds: ids, primaryExpertId: primary }, reassignRequest: null })
    if (!PREPARATION.has(m.state)) {
      if (m.needsChoice === undefined) setChoice(m, isCreative(poleId))
      if (oldDue !== m.dueDate) log(m, 'modification', 'Modification : échéance', user, { before: oldDue || '—', after: m.dueDate || '—', client: true })
    }
    if (!changed) return save('mission.assign', user, m, { experts: ids })
    if (removed.length) for (const t of db.missionTasks) if (t.missionId === m.id && !['validee', 'annulee'].includes(t.status)) t.assigneeIds = t.assigneeIds.filter((id) => !removed.includes(id))
    const names = (rows) => rows.map((id) => nameOf(userById(id))).join(', ')
    m.assignments.push({ at: nowIso(), by: user.id, byName: nameOf(user), expertIds: ids, primaryExpertId: primary, poleId, collaboratingPoleIds: partners, added, removed })
    log(m, before.length ? 'reaffectation' : 'affectation', before.length ? 'Équipe modifiée' : 'Experts affectés', user, { note: names(ids), before: names(before) || null, after: names(ids) })
    if (PREPARATION.has(m.state)) return save('mission.assign', user, m, { experts: ids }) // l'équipe est prévenue quand l'acompte est confirmé
    if (m.state === 'a_planifier') move(m, 'experts_affectes', user)
    notify(added.map(userById), m, 'assigned', 'Nouvelle mission', `« ${m.title} » vous est confiée pour ${client(m)}.`, { important: true, role: 'Expert', assignedBy: nameOf(user), dueDate: m.dueDate })
    const touched = [...new Set([...added, ...removed].map((id) => userById(id)?.expert?.poleId))], fresh = polesOf(m).filter((id) => !leadsBefore.includes(id) || !before.length)
    notify(poleLeads(m, [...touched, ...fresh, poleId]), m, 'team', before.length ? 'Équipe de mission modifiée' : 'Mission confiée à votre pôle', `« ${m.title} » (${client(m)}) : ${names(ids)}.`, { by: user, important: !before.length, role: 'Responsable de pôle', assignedBy: nameOf(user), dueDate: m.dueDate })
    notify(removed.map(userById), m, 'unassigned', 'Vous quittez une mission', `Vous n’êtes plus affecté à « ${m.title} ».`, { link: '/pole/missions' })
    save('mission.assign', user, m, { experts: ids })
  }
  function editMission(user, m, body) {
    requireOpen(m)
    const next = {}, read = {
      title: (v) => text(v, 160, 'titre', true), description: (v) => text(v, 5000, 'description'), objectives: (v) => text(v, 3000, 'objectifs'), instructions: (v) => text(v, 5000, 'instructions'), validation: (v) => text(v, 1000, 'exigences'), secondCheck: Boolean,
      deliverables: (v) => list(v, 40, 240, 'livrables'), priority: (v) => priority(v), dueDate: (v) => day(v, 'échéance'), weight: (v) => number(v, 'poids', { min: .1, max: 100, fallback: 1 }), finalizationRequired: Boolean,
      poleId: (v) => (v === null || poleById(v) ? v : fail(400, 'pôle inconnu')), collaboratingPoleIds: (v) => list(v, 10, 60, 'pôles').filter((id) => poleById(id)),
    }
    for (const key of Object.keys(read)) if (body[key] !== undefined) next[key] = read[key](body[key])
    if ('poleId' in next && !PREPARATION.has(m.state) && !next.poleId) fail(400, 'une mission garde toujours un pôle responsable')
    if (next.collaboratingPoleIds) next.collaboratingPoleIds = next.collaboratingPoleIds.filter((id) => id !== (next.poleId ?? m.poleId))
    const labels = { title: 'titre', description: 'description', objectives: 'objectifs', instructions: 'instructions', deliverables: 'livrables attendus', priority: 'priorité', dueDate: 'échéance', weight: 'poids', finalizationRequired: 'finalisation', poleId: 'pôle', collaboratingPoleIds: 'pôles associés', validation: 'exigences', secondCheck: 'relecture par la direction' }
    const changed = Object.keys(next).filter((k) => JSON.stringify(next[k]) !== JSON.stringify(m[k]))
    if (!changed.length) return
    const show = (k, v) => (k === 'poleId' ? poleById(v)?.name : Array.isArray(v) ? v.map((x) => poleById(x)?.name || x).join(', ') : v === true ? 'oui' : v === false ? 'non' : v) || '—'
    for (const k of changed) log(m, 'modification', `Modification : ${labels[k]}`, user, { before: String(show(k, m[k])), after: String(show(k, next[k])), client: k === 'dueDate' })
    if (PREPARATION.has(m.state) && m.state === 'demande_recue') move(m, 'en_etude', user)
    Object.assign(m, next)
    if (!PREPARATION.has(m.state)) {
      if (changed.includes('dueDate')) notify([...experts(m), ...poleLeads(m)], m, 'deadline', 'Échéance modifiée', `« ${m.title} » : ${longDate(m.dueDate) || 'sans date'}.`, { by: user })
      if (['instructions', 'objectives', 'deliverables'].some((k) => changed.includes(k))) notify([...experts(m), ...poleLeads(m)], m, 'instructions', 'Consignes mises à jour', `Relisez les consignes de « ${m.title} ».`, { by: user })
      if (changed.includes('poleId') || changed.includes('collaboratingPoleIds')) notify(poleLeads(m), m, 'department', 'Mission confiée à votre pôle', `« ${m.title} » (${client(m)}).`, { by: user })
    }
    save('mission.update', user, m, { changed })
  }
  /** Blocage, suspension et annulation : toujours motivés, et l'état d'origine est repris ensuite. */
  function pause(user, m, to, reason) {
    if (CLOSED.has(m.state)) fail(409, 'cette mission est clôturée', 'MISSION_CLOSED')
    const why = text(reason, 1500, 'motif', true)
    if (!['bloquee', 'suspendue'].includes(m.state)) m.resumeState = m.state
    move(m, to, user, why, { client: to !== 'bloquee' })
    m.blockReason = why; m.blockedAt = nowIso()
    const title = { bloquee: 'Mission bloquée', suspendue: 'Mission suspendue', annulee: 'Mission annulée' }[to]
    notify([...managers(m.orgId), ...poleLeads(m), ...(PREPARATION.has(m.resumeState) ? [] : experts(m)), ...crmOf(m), ...(to === 'bloquee' ? [] : clients(m))], m, to === 'bloquee' ? 'blocked' : to === 'suspendue' ? 'suspended' : 'cancelled', title, to === 'bloquee' ? `« ${m.title} » : ${why}` : `« ${m.title} ».`, { by: user })
    save(`mission.${to}`, user, m)
  }
  function resume(user, m) {
    if (!['bloquee', 'suspendue'].includes(m.state)) return
    const to = m.resumeState || 'en_cours'
    move(m, to, user, 'Mission reprise'); m.blockReason = null; m.resumeState = null
    notify([...managers(m.orgId), ...poleLeads(m), ...experts(m)], m, 'resumed', 'Mission reprise', `« ${m.title} » peut continuer.`, { by: user })
    save('mission.resume', user, m)
  }
  function start(user, m) {
    if (!['experts_affectes', 'planifiee'].includes(m.state)) return
    move(m, 'en_cours', user, '', { client: true }); m.startedAt ||= nowIso()
    notify(clients(m), m, 'started', 'Votre mission a commencé', `L’équipe travaille sur « ${m.title} ».`)
    notify([...managers(m.orgId), ...crmOf(m)], m, 'started', 'Mission démarrée', `« ${m.title} » (${client(m)}), ${experts(m).map(nameOf).join(', ')}${m.dueDate ? `, échéance ${longDate(m.dueDate)}` : ''}.`, { by: user })
  }
  /** Tâches proposées au démarrage : celles de la mission, sinon celles du modèle, sinon une par livrable attendu. */
  function plannedTasks(m) {
    const live = tasksOf(m).filter((t) => t.status !== 'annulee')
    if (live.length) return live.map((t) => ({ id: t.id, title: t.title, assigneeId: t.assigneeIds[0] || null }))
    const template = db.missionTemplates.find((t) => t.id === m.templateId)
    if (template?.tasks?.length) return template.tasks.map((t) => ({ ...t }))
    return (m.deliverables?.length ? m.deliverables : [m.title]).map((title) => ({ title: title.slice(0, 160) }))
  }
  /** Un seul geste pour commencer : l'expert, l'échéance et les tâches. Tout est vérifié avant la première écriture. */
  function launch(user, m, role, body) {
    if (m.state === 'en_cours' && m.startedAt) return
    requireOpen(m)
    if (PREPARATION.has(m.state)) fail(409, 'la mission démarre une fois le devis accepté et l’acompte confirmé', 'QUOTE_REQUIRED')
    if (!READY.has(m.state)) fail(409, 'cette mission a déjà commencé', 'INVALID_TRANSITION')
    const ids = list(body.expertIds ?? m.team.expertIds, 30, 60, 'experts'), primary = body.primaryExpertId || (ids.includes(m.team.primaryExpertId) ? m.team.primaryExpertId : ids[0])
    if (!ids.length) fail(400, 'choisissez au moins un expert')
    const dueDate = day(body.dueDate ?? m.dueDate, 'échéance', { future: true }) || fail(400, 'choisissez une échéance')
    const planned = plannedTasks(m), source = body.tasks ?? planned
    if (!Array.isArray(source) || source.length > 40) fail(400, 'tâches invalides')
    const rows = source.map((t, i) => {
      const title = text(t?.title, 160, `tâche ${i + 1}`, true), assigneeId = t?.assigneeId || primary
      if (!ids.includes(assigneeId)) fail(400, 'une tâche se confie à un expert de l’équipe de la mission')
      if (t?.id && !planned.some((x) => x.id === t.id)) fail(400, 'tâche introuvable')
      return { id: t?.id || null, title, assigneeId, from: planned.findIndex((x) => !x.id && x.title === title) }
    })
    const already = m.team.expertIds
    assign(user, m, role, { poleId: body.poleId, expertIds: ids, primaryExpertId: primary, dueDate, instructions: body.instructions })
    setChoice(m, body.needsChoice ?? m.needsChoice)
    if (typeof body.finalizationRequired === 'boolean') m.finalizationRequired = body.finalizationRequired
    const now = nowIso(), created = new Map()
    for (const t of tasksOf(m)) if (t.status !== 'annulee' && !rows.some((r) => r.id === t.id)) Object.assign(t, { status: 'annulee', updatedAt: now })
    for (const r of rows) {
      const old = r.id && db.missionTasks.find((t) => t.id === r.id)
      if (old) { Object.assign(old, { title: r.title, assigneeIds: [...new Set([r.assigneeId, ...old.assigneeIds.slice(1)])].filter((id) => ids.includes(id)), dueDate: old.dueDate || dueDate, updatedAt: now }); continue }
      const src = planned[r.from] || {}, expertPole = userById(r.assigneeId).expert?.poleId
      const t = { id: newId('tsk'), missionId: m.id, orgId: m.orgId, parentId: null, poleId: polesOf(m).includes(src.poleId) ? src.poleId : polesOf(m).includes(expertPole) ? expertPole : m.poleId, title: r.title, description: src.description || '', instructions: '', criteria: '', assigneeIds: [r.assigneeId], status: 'a_faire', priority: m.priority, startDate: null, dueDate, estimateHours: src.estimateHours || null, weight: src.weight || 1, dependsOn: (src.dependsOn || []).map((n) => created.get(n)).filter(Boolean), progress: 0, time: [], createdAt: now, createdBy: user.id, updatedAt: now }
      if (r.from >= 0) created.set(r.from, t.id)
      db.missionTasks.push(t)
    }
    // Une tâche retirée ne doit plus en retenir une autre.
    const live = new Set(tasksOf(m).filter((t) => t.status !== 'annulee').map((t) => t.id))
    for (const t of tasksOf(m)) t.dependsOn = t.dependsOn.filter((id) => live.has(id))
    start(user, m)
    notify(ids.filter((id) => already.includes(id)).map(userById), m, 'planned', 'Mission démarrée', `Vous pouvez commencer « ${m.title} ».`, { by: user })
    save('mission.launch', user, m, { experts: ids, tasks: rows.length })
  }

  /* ---------- Tâches ---------- */
  const tasksOf = (m) => db.missionTasks.filter((t) => t.missionId === m.id)
  const taskPole = (user, m, role, poleId) => { if (role === 'partner' && !ctx.managedPoles(user).some((p) => p.id === poleId)) fail(403, 'cette tâche appartient à un autre pôle') }
  function taskFrom(m, body, t = {}) {
    const pick = (key, read, fallback) => (body[key] === undefined ? t[key] ?? fallback : read(body[key]))
    const siblings = tasksOf(m), poleId = pick('poleId', (v) => (polesOf(m).includes(v) ? v : fail(400, 'ce pôle ne participe pas à la mission')), m.poleId)
    const assigneeIds = pick('assigneeIds', (v) => list(v, 10, 60, 'experts').map((id) => (m.team.expertIds.includes(id) ? id : fail(400, 'une tâche se confie à un expert de l’équipe de la mission'))), [])
    const dependsOn = pick('dependsOn', (v) => list(v, 20, 60, 'dépendances').map((id) => (siblings.some((s) => s.id === id && s.id !== t.id) ? id : fail(400, 'dépendance inconnue'))), [])
    const parentId = pick('parentId', (v) => { if (!v) return null; const p = siblings.find((s) => s.id === v); if (!p || p.id === t.id || p.parentId || siblings.some((s) => s.parentId === t.id)) fail(400, 'tâche parente invalide'); return v }, null)
    const reaches = (id, seen = new Set()) => id === t.id || (!seen.has(id) && Boolean(seen.add(id)) && (siblings.find((s) => s.id === id)?.dependsOn || []).some((d) => reaches(d, seen)))
    if (t.id && dependsOn.some((id) => reaches(id))) fail(400, 'ces dépendances tournent en boucle')
    const startDate = pick('startDate', (v) => day(v, 'début'), null), dueDate = pick('dueDate', (v) => day(v, 'échéance'), null)
    if (startDate && dueDate && startDate > dueDate) fail(400, 'l’échéance précède le début')
    return { title: pick('title', (v) => text(v, 160, 'titre', true)) || fail(400, 'titre : à remplir'), description: pick('description', (v) => text(v, 2000, 'description'), ''), instructions: pick('instructions', (v) => text(v, 3000, 'consignes'), ''), criteria: pick('criteria', (v) => text(v, 2000, 'critères d’acceptation'), ''), poleId, assigneeIds, dependsOn, parentId, startDate, dueDate, priority: priority(body.priority, t.priority || 'normale'), estimateHours: pick('estimateHours', (v) => number(v, 'charge estimée', { max: 2000 }), null), weight: pick('weight', (v) => number(v, 'poids', { min: .1, max: 100, fallback: 1 }), 1), needsReview: pick('needsReview', Boolean, false) }
  }
  function saveTask(user, m, role, body, t) {
    requireOpen(m)
    if (t) { taskPole(user, m, role, t.poleId); if (['validee', 'annulee'].includes(t.status)) fail(409, 'cette tâche est terminée') }
    const own = role === 'partner' ? ctx.managedPoles(user).find((p) => polesOf(m).includes(p.id))?.id : undefined
    const values = taskFrom(m, own && !body.poleId && !t ? { ...body, poleId: own } : body, t); taskPole(user, m, role, values.poleId)
    const before = t ? { ...t } : null, now = nowIso()
    if (t) Object.assign(t, values, { updatedAt: now })
    else { t = { id: newId('tsk'), missionId: m.id, orgId: m.orgId, ...values, status: 'a_faire', progress: 0, time: [], createdAt: now, createdBy: user.id, updatedAt: now }; db.missionTasks.push(t) }
    if (before && before.dueDate !== t.dueDate) t.reminded = null
    const added = t.assigneeIds.filter((id) => !before?.assigneeIds.includes(id))
    log(m, 'tache', before ? 'Tâche modifiée' : 'Tâche créée', user, { note: t.title, poleId: t.poleId, entity: t.id })
    notify(added.map(userById), m, 'task', 'Nouvelle tâche', `${t.title} (« ${m.title} »)${t.dueDate ? `, échéance ${longDate(t.dueDate)}` : ''}.`, { by: user, taskId: t.id })
    if (before && (before.instructions !== t.instructions || before.dueDate !== t.dueDate)) notify(t.assigneeIds.filter((id) => !added.includes(id)).map(userById), m, 'task_changed', 'Tâche mise à jour', `${t.title} : consignes ou échéance modifiées.`, { by: user, taskId: t.id })
    save('mission.task.save', user, m, { task: t.id })
    return t
  }
  function moveTask(t, to) { if (t.status !== to) { if (!canMoveTask(t.status, to)) fail(409, `action impossible : la tâche est « ${TASK_STATES[t.status]} »`, 'INVALID_TRANSITION'); t.status = to } }
  const depsLeft = (t) => t.dependsOn.map((id) => db.missionTasks.find((x) => x.id === id)).filter((d) => d && !['validee', 'annulee'].includes(d.status))
  /** Prévient l'expert dont la tâche n'attend plus rien. */
  const freeNext = (m, t) => { for (const next of tasksOf(m)) if (next.dependsOn.includes(t.id) && next.status === 'a_faire' && !depsLeft(next).length) notify(next.assigneeIds.map(userById), m, 'task_ready', 'Vous pouvez commencer', `${next.title} n’attend plus rien.`, { taskId: next.id }) }
  function taskAction(user, m, role, t, action, body) {
    requireOpen(m)
    const mine = role === 'expert' && t.assigneeIds.includes(user.id), leads = ['manager', 'lead', 'partner'].includes(role)
    if (leads) taskPole(user, m, role, t.poleId)
    const byExpert = () => { if (!mine) fail(403, 'cette tâche ne vous est pas confiée') }, byLead = () => { if (!leads) fail(403, 'action réservée au responsable du pôle') }
    const now = nowIso(), note = { note: t.title, poleId: t.poleId, entity: t.id }, leadsOf = () => { const l = poleLeads(m, [t.poleId]); return l.length ? l : managers(m.orgId) }
    if (action === 'start') {
      byExpert()
      const left = depsLeft(t)
      if (left.length) fail(409, `cette tâche attend : ${left.map((d) => d.title).join(', ')}`, 'DEPENDENCY')
      moveTask(t, 'en_cours'); t.startedAt ||= now; start(user, m); log(m, 'tache', 'Tâche démarrée', user, note)
    } else if (action === 'progress') {
      byExpert(); if (t.status !== 'en_cours') fail(409, 'démarrez d’abord la tâche')
      const value = number(body.progress, 'avancement', { max: 95 }) ?? fail(400, 'avancement : à remplir')
      log(m, 'tache', 'Avancement mis à jour', user, { ...note, before: `${t.progress} %`, after: `${value} %` }); t.progress = value
    } else if (action === 'time') {
      byExpert()
      const hours = number(body.hours, 'temps passé', { min: .1, max: 24 }) ?? fail(400, 'temps passé : à remplir')
      t.time.push({ id: newId('tim'), userId: user.id, name: nameOf(user), hours, date: day(body.date, 'date', { past: true }) || now.slice(0, 10), note: text(body.note, 500, 'note'), at: now })
    } else if (action === 'block') {
      if (!leads) byExpert()
      const why = text(body.reason, 1500, 'motif', true)
      moveTask(t, 'bloquee'); t.blocker = { reason: why, at: now, by: user.id, byName: nameOf(user) }
      log(m, 'blocage', 'Tâche bloquée', user, { ...note, note: `${t.title} : ${why}` })
      notify([...poleLeads(m, [t.poleId, m.poleId]), ...managers(m.orgId)], m, 'task_blocked', 'Tâche bloquée', `${t.title} (« ${m.title} ») : ${why}`, { by: user, taskId: t.id })
    } else if (action === 'unblock') {
      if (!leads) byExpert()
      moveTask(t, t.startedAt ? 'en_cours' : 'a_faire'); t.blocker = null; log(m, 'blocage', 'Tâche débloquée', user, note)
      notify(t.assigneeIds.map(userById), m, 'task_unblocked', 'Tâche débloquée', `Vous pouvez reprendre ${t.title}.`, { by: user, taskId: t.id })
    } else if (action === 'submit') {
      byExpert()
      if (tasksOf(m).some((s) => s.parentId === t.id && !['validee', 'annulee'].includes(s.status))) fail(409, 'terminez d’abord les sous-tâches')
      const submitNote = text(body.note, 2000, 'note')
      // Le contrôle du responsable porte sur les livrables. Une tâche ne passe par lui que s'il l'a demandé.
      if (!t.needsReview) {
        if (t.status === 'validee') return
        moveTask(t, 'validee'); Object.assign(t, { progress: 100, submittedAt: now, completedAt: now, submitNote }); log(m, 'tache', 'Tâche terminée', user, note); freeNext(m, t)
        t.updatedAt = now; return save('mission.task.submit', user, m, { task: t.id })
      }
      moveTask(t, 'a_valider'); t.progress = 95; t.submittedAt = now; t.submitNote = submitNote; log(m, 'tache', 'Tâche soumise', user, note)
      notify(leadsOf(), m, 'task_review', 'Tâche à valider', `${t.title} (« ${m.title} »), par ${nameOf(user)}.`, { taskId: t.id })
    } else if (action === 'review') {
      byLead()
      if (!['approve', 'corrections'].includes(body.decision)) fail(400, 'décision invalide')
      const ok = body.decision === 'approve', comment = text(body.comment, 2000, 'corrections attendues', !ok)
      if (ok && t.status === 'validee') return
      if (t.status !== 'a_valider') fail(409, 'cette tâche n’attend pas de validation')
      moveTask(t, ok ? 'validee' : 'corrections'); (t.reviews ||= []).push({ decision: body.decision, comment, at: now, by: user.id, byName: nameOf(user) })
      if (ok) { t.progress = 100; t.completedAt = now } else t.progress = 80
      log(m, 'validation_interne', ok ? 'Tâche validée' : 'Corrections demandées sur une tâche', user, { ...note, note: comment ? `${t.title} : ${comment}` : t.title })
      notify(t.assigneeIds.map(userById), m, ok ? 'task_approved' : 'task_corrections', ok ? 'Tâche validée' : 'Corrections demandées', `${t.title}${comment ? ` : ${comment}` : ''}`, { taskId: t.id })
      if (ok) freeNext(m, t)
    } else if (action === 'cancel') {
      byLead(); moveTask(t, 'annulee'); log(m, 'tache', 'Tâche annulée', user, note)
    } else fail(404, 'action inconnue')
    t.updatedAt = now; save(`mission.task.${action}`, user, m, { task: t.id })
  }

  /* ---------- Livrables ---------- */
  const deliverablesOf = (m) => db.missionDeliverables.filter((d) => d.missionId === m.id)
  const fileOf = (m, id, purposes = ['work']) => db.missionFiles.find((f) => f.id === id && f.missionId === m.id && purposes.includes(f.purpose)) || fail(400, 'fichier introuvable dans cette mission')
  const currentFinals = (m) => deliverablesOf(m).filter((d) => d.slot === 'FINAL' && !['remplace', 'retire'].includes(d.status))
  const finalOpen = (m) => m.phase === 'final' && ['experts_affectes', 'planifiee', 'en_cours', 'finalisation', 'corrections_internes', 'corrections_client'].includes(m.state)
  function saveDeliverable(user, m, body) {
    requireOpen(m)
    const slot = body.slot, old = body.replaces ? deliverablesOf(m).find((d) => d.id === body.replaces && d.slot === slot && !['remplace', 'retire'].includes(d.status)) || fail(404, 'livrable introuvable') : null
    if (slot === 'FINAL') { if (!finalOpen(m)) fail(409, m.phase === 'final' ? 'les livrables ne sont pas modifiables à cette étape' : 'les livrables finaux s’ajoutent après le choix du client') } else if (!SLOTS.includes(slot)) fail(400, 'proposition invalide')
    const draft = slot === 'FINAL' ? null : openDraft(user, m, slot)
    if (old && draft && !draft.deliverableIds.includes(old.id)) fail(409, 'ce livrable a déjà une version plus récente')
    if (Boolean(body.fileId) === Boolean(body.url)) fail(400, 'ajoutez un fichier ou un lien')
    const file = body.fileId ? fileOf(m, body.fileId) : null
    const d = {
      id: newId('liv'), key: old?.key || newId('lk'), version: (old?.version || 0) + 1, missionId: m.id, orgId: m.orgId, slot, title: text(body.title ?? old?.title, 160, 'titre du livrable', true), description: text(body.description ?? old?.description, 2000, 'description'),
      fileId: file?.id || null, url: body.url ? safeUrl(body.url) : null, taskId: body.taskId && tasksOf(m).some((t) => t.id === body.taskId) ? body.taskId : old?.taskId || null, status: 'brouillon', uploadedBy: user.id, uploadedByName: nameOf(user), createdAt: nowIso(),
    }
    if (slot === 'FINAL') start(user, m)
    db.missionDeliverables.push(d)
    // Une version déjà soumise ou publiée reste dans l'historique ; un simple brouillon est remplacé.
    if (old && (slot === 'FINAL' || old.status === 'brouillon')) old.status = 'remplace'
    if (draft) { draft.deliverableIds = old ? draft.deliverableIds.map((id) => (id === old.id ? d.id : id)) : [...draft.deliverableIds, d.id]; draft.updatedAt = nowIso() }
    log(m, 'livrable', old ? 'Nouvelle version d’un livrable' : 'Livrable ajouté', user, { note: `${d.title} v${d.version} (${slot === 'FINAL' ? (m.needsChoice ? 'final' : 'livrable') : `proposition ${slot}`})`, entity: d.id })
    save('mission.deliverable.add', user, m, { deliverable: d.id })
    return d
  }
  function removeDeliverable(user, m, id) {
    requireOpen(m)
    const d = deliverablesOf(m).find((x) => x.id === id) || fail(404, 'livrable introuvable')
    if (d.slot === 'FINAL') { if (!finalOpen(m) || d.status !== 'brouillon') fail(409, 'ce livrable ne peut plus être retiré') } else { const draft = openDraft(user, m, d.slot); if (!draft.deliverableIds.includes(id)) fail(409, 'ce livrable n’est plus dans la version en cours'); draft.deliverableIds = draft.deliverableIds.filter((x) => x !== id) }
    if (d.status === 'brouillon') d.status = 'retire'
    log(m, 'livrable', 'Livrable retiré', user, { note: d.title, entity: d.id }); save('mission.deliverable.remove', user, m, { deliverable: id })
  }

  /* ---------- Propositions ---------- */
  const versionsOf = (m, slot) => db.missionProposals.filter((p) => p.missionId === m.id && (!slot || p.slot === slot)).sort((a, b) => a.version - b.version)
  const latest = (m, slot) => versionsOf(m, slot).at(-1) || null
  const published = (m, slot) => versionsOf(m, slot).findLast((p) => p.publishedAt) || null
  const FIELDS = { title: ['titre', 160], summary: ['résumé', 600], approach: ['approche', 5000], objectives: ['objectifs couverts', 4000], results: ['résultats attendus', 4000], explanation: ['explications', 6000], difference: ['différence avec l’autre proposition', 2000] }
  function openDraft(user, m, slot) {
    if (m.phase !== 'propositions' || !['en_cours', 'propositions', 'corrections_internes', 'corrections_client', 'experts_affectes', 'planifiee'].includes(m.state)) fail(409, 'les propositions ne sont pas modifiables à cette étape', 'PROPOSAL_LOCKED')
    const last = latest(m, slot)
    if (last?.status === 'brouillon') return last
    if (last && !['corrections', 'corrections_client'].includes(last.status)) fail(409, `la proposition ${slot} est déjà en validation ou publiée`, 'PROPOSAL_LOCKED')
    start(user, m); if (m.state === 'en_cours') move(m, 'propositions', user)
    const now = nowIso(), base = last ? Object.fromEntries([...Object.keys(FIELDS), 'keyResults', 'blocks', 'coverFileId', 'deliverableIds'].map((k) => [k, structuredClone(last[k])])) : { title: '', summary: '', approach: '', objectives: '', results: '', explanation: '', difference: '', keyResults: [], blocks: [], coverFileId: null, deliverableIds: [] }
    const p = { id: newId('prp'), missionId: m.id, orgId: m.orgId, slot, version: (last?.version || 0) + 1, status: 'brouillon', ...base, reviews: [], createdBy: user.id, createdByName: nameOf(user), createdAt: now, updatedAt: now }
    db.missionProposals.push(p)
    log(m, 'proposition', last ? 'Nouvelle version de proposition' : 'Proposition créée', user, { note: `Proposition ${slot} v${p.version}`, entity: p.id })
    return p
  }
  function blockFrom(m, b, i) {
    if (!BLOCKS.has(b?.type)) fail(400, `bloc ${i + 1} : type inconnu`)
    const file = (id, kinds) => { const f = fileOf(m, id); if (kinds && !kinds.includes(f.kind)) fail(400, `bloc ${i + 1} : ce fichier n’a pas le bon format`); return f.id }
    const base = { id: /^[\w-]{4,60}$/.test(b.id || '') ? b.id : newId('blk'), type: b.type, title: text(b.title, 200, 'titre du bloc'), text: text(b.text, 8000, 'texte du bloc') }
    if (b.type === 'image') return { ...base, fileId: file(b.fileId, ['image']) }
    if (b.type === 'gallery') { const ids = list(b.fileIds, 40, 60, 'images'); if (!ids.length) fail(400, `bloc ${i + 1} : ajoutez des images`); return { ...base, fileIds: ids.map((id) => file(id, ['image'])) } }
    if (b.type === 'video') return b.url ? { ...base, url: safeUrl(b.url) } : { ...base, fileId: file(b.fileId, ['video']) }
    if (b.type === 'document' || b.type === 'file') return { ...base, fileId: file(b.fileId) }
    if (b.type === 'link') return { ...base, url: safeUrl(b.url), imageFileId: b.imageFileId ? file(b.imageFileId, ['image']) : null }
    if (b.type === 'comparison') return { ...base, beforeFileId: file(b.beforeFileId, ['image']), afterFileId: file(b.afterFileId, ['image']) }
    if (b.type === 'results') return { ...base, items: resultsFrom(b.items) }
    return base
  }
  const resultsFrom = (rows) => (Array.isArray(rows) ? rows : []).slice(0, 12).map((r) => ({ label: text(r?.label, 120, 'indicateur', true), value: text(r?.value, 60, 'valeur', true) }))
  function saveProposal(user, m, slot, body) {
    requireOpen(m)
    if (!SLOTS.includes(slot)) fail(404, 'proposition inconnue')
    const last = latest(m, slot)
    if (last?.status === 'brouillon' && body.baseUpdatedAt && body.baseUpdatedAt !== last.updatedAt) fail(409, 'un collègue vient de modifier cette proposition : rechargez-la', 'CONFLICT')
    const values = {}
    for (const [key, [label, max]] of Object.entries(FIELDS)) if (body[key] !== undefined) values[key] = text(body[key], max, label)
    if (body.keyResults !== undefined) values.keyResults = resultsFrom(body.keyResults)
    if (body.coverFileId !== undefined) values.coverFileId = body.coverFileId ? (fileOf(m, body.coverFileId).kind === 'image' ? body.coverFileId : fail(400, 'la couverture doit être une image')) : null
    if (body.blocks !== undefined) { if (!Array.isArray(body.blocks) || body.blocks.length > 60) fail(400, 'contenu invalide'); values.blocks = body.blocks.map((b, i) => blockFrom(m, b, i)) }
    const p = openDraft(user, m, slot)
    if (body.deliverableOrder !== undefined) { const order = list(body.deliverableOrder, 200, 60, 'ordre'); values.deliverableIds = [...order.filter((id) => p.deliverableIds.includes(id)), ...p.deliverableIds.filter((id) => !order.includes(id))] }
    Object.assign(p, values, { updatedAt: nowIso(), updatedBy: user.id })
    save('mission.proposal.save', user, m, { proposal: p.id })
    return p
  }
  /** Ce qui manque à une proposition avant de pouvoir être soumise. */
  function missing(p) {
    if (!p) return ['la proposition']
    const out = Object.entries(FIELDS).filter(([k]) => k !== 'difference' && !p[k]?.trim()).map(([, [label]]) => label)
    if (!p.deliverableIds.length) out.push('un livrable')
    return out
  }
  /** Deux propositions identiques : même titre, même approche ou exactement les mêmes fichiers. */
  function identical(a, b) {
    const content = (p) => p.deliverableIds.map((id) => { const d = db.missionDeliverables.find((x) => x.id === id); return d?.url || db.missionFiles.find((f) => f.id === d?.fileId)?.hash }).sort().join('|')
    return plain(a.title) === plain(b.title) || plain(a.approach) === plain(b.approach) || content(a) === content(b)
  }
  const openFeedback = (m, slot) => db.missionFeedback.filter((f) => f.missionId === m.id && f.status === 'ouvert' && (!slot || f.slot === slot))
  function submitProposals(user, m) {
    requireOpen(m)
    const [a, b] = SLOTS.map((s) => latest(m, s)), drafts = [a, b].filter((p) => p?.status === 'brouillon')
    if (!drafts.length) { if (m.state === 'validation_interne') return; fail(409, 'aucune modification à soumettre') }
    for (const p of [a, b]) { const slot = p === a ? 'A' : 'B', gaps = missing(p); if (gaps.length) fail(409, `proposition ${slot} incomplète : ${gaps.join(', ')}`, 'PROPOSAL_INCOMPLETE') }
    const waiting = [a, b].find((p) => ['corrections', 'corrections_client'].includes(p.status))
    if (waiting) fail(409, `la proposition ${waiting.slot} attend encore ses corrections`, 'PROPOSAL_INCOMPLETE')
    if (identical(a, b)) fail(409, 'les deux propositions se ressemblent trop : titre, approche et livrables doivent être différents', 'PROPOSALS_IDENTICAL')
    const left = drafts.find((p) => openFeedback(m, p.slot).length)
    if (left) fail(409, `répondez d’abord à chaque retour du client sur la proposition ${left.slot}`, 'FEEDBACK_OPEN')
    const now = nowIso()
    for (const p of drafts) { Object.assign(p, { status: 'soumise', submittedAt: now, submittedBy: user.id, submittedByName: nameOf(user) }); for (const id of p.deliverableIds) { const d = db.missionDeliverables.find((x) => x.id === id); if (d.status === 'brouillon') d.status = 'soumis' } }
    move(m, 'validation_interne', user, drafts.map((p) => `Proposition ${p.slot} v${p.version}`).join(', '))
    notify([...poleLeads(m, [m.poleId]), ...managers(m.orgId)], m, 'proposals_submitted', 'Propositions à contrôler', `« ${m.title} » (${client(m)}) : ${drafts.map((p) => `proposition ${p.slot} v${p.version}`).join(' et ')}.`, { by: user })
    save('mission.proposal.submit', user, m)
  }
  /** Contrôle qualité : le responsable du pôle principal ; la direction seulement si le pôle n'a pas de responsable. */
  const canReview = (user, m, role) => role === 'lead' || (role === 'manager' && !usable(userById(poleById(m.poleId)?.managerId)))
  function review(user, m, role, body) {
    requireOpen(m)
    if (!canReview(user, m, role)) fail(403, 'le contrôle qualité revient au responsable du pôle')
    if (!['approve', 'corrections'].includes(body.decision)) fail(400, 'décision invalide')
    const ok = body.decision === 'approve', comment = text(body.comment, 4000, 'corrections attendues', !ok), now = nowIso()
    const entry = { decision: body.decision, comment, at: now, by: user.id, byName: nameOf(user) }
    if (m.phase === 'final') {
      if (m.state !== 'validation_interne') { if (ok && m.state === 'attente_publication') return; fail(409, 'aucun livrable n’attend de contrôle') }
      if (ok && body.complete !== true) fail(400, 'confirmez que tous les livrables attendus sont présents', 'DELIVERABLES_INCOMPLETE')
      ;(m.finalReviews ||= []).push(entry)
      for (const d of currentFinals(m)) if (d.status === 'soumis') { d.status = ok ? 'approuve' : 'corrections'; (d.reviews ||= []).push(entry) }
      log(m, 'validation_interne', ok ? 'Livrables approuvés' : 'Corrections demandées sur les livrables', user, { note: comment })
      return afterReview(user, m, ok, comment, 'les livrables', ok)
    }
    const p = SLOTS.includes(body.slot) ? latest(m, body.slot) : null
    if (!p || p.id !== body.versionId) fail(409, 'une version plus récente existe : rechargez la page', 'STALE_VERSION')
    if (p.status === (ok ? 'approuvee' : 'corrections')) return
    if (p.status !== 'soumise') fail(409, 'cette version n’attend pas de contrôle')
    p.status = ok ? 'approuvee' : 'corrections'; p.reviews.push(entry); if (ok) p.approvedAt = now
    log(m, 'validation_interne', ok ? 'Proposition approuvée' : 'Corrections internes demandées', user, { note: `Proposition ${p.slot} v${p.version}${comment ? ` : ${comment}` : ''}`, entity: p.id })
    afterReview(user, m, ok, comment, `la proposition ${p.slot}`, SLOTS.every((s) => ['approuvee', 'publiee'].includes(latest(m, s)?.status)))
  }
  function afterReview(user, m, ok, comment, what, ready) {
    if (!ok) { move(m, 'corrections_internes', user, comment); notify(experts(m), m, 'corrections', 'Corrections demandées', `« ${m.title} », ${what} : ${comment}`, { by: user }) }
    else {
      // Un seul contrôle : l'accord du responsable publie. La direction ne relit que si elle l'a demandé sur cette mission.
      if (ready && !m.secondCheck) { release(user, m); return save('mission.review', user, m, { decision: 'approve', published: true }) }
      notify(experts(m), m, 'approved', 'Travail approuvé', `« ${m.title} » : ${what}.`, { by: user })
      if (ready) { move(m, 'attente_publication', user); notify(managers(m.orgId), m, 'ready_to_publish', 'Prêt à publier', `« ${m.title} » (${client(m)}) : ${m.phase === 'final' ? 'les livrables ont' : 'les deux propositions ont'} passé le contrôle qualité.`, { by: user }) }
    }
    save('mission.review', user, m, { decision: ok ? 'approve' : 'corrections' })
  }
  function publish(user, m, body) {
    requireOpen(m)
    if (m.state !== 'attente_publication') { if (body.decision === 'publish' && m.state === 'attente_client') return; fail(409, 'rien n’attend de publication', 'INVALID_TRANSITION') }
    const now = nowIso()
    if (body.decision === 'corrections') {
      const comment = text(body.comment, 4000, 'corrections attendues', true), entry = { decision: 'corrections', comment, at: now, by: user.id, byName: nameOf(user) }
      if (m.phase === 'final') { for (const d of currentFinals(m)) if (d.status === 'approuve') { d.status = 'corrections'; (d.reviews ||= []).push(entry) } }
      else {
        const targets = (SLOTS.includes(body.slot) ? [body.slot] : SLOTS).map((s) => latest(m, s)).filter((p) => p.status === 'approuvee')
        if (!targets.length) fail(409, 'cette proposition est déjà publiée')
        for (const p of targets) { p.status = 'corrections'; p.reviews.push(entry) }
      }
      move(m, 'corrections_internes', user, comment)
      notify([...experts(m), ...poleLeads(m, [m.poleId])], m, 'corrections', 'Corrections demandées avant publication', `« ${m.title} » : ${comment}`)
      return save('mission.publication.corrections', user, m)
    }
    if (body.decision !== 'publish') fail(400, 'décision invalide')
    if (typeof body.finalizationRequired === 'boolean' && m.phase !== 'final') m.finalizationRequired = body.finalizationRequired
    release(user, m)
    save('mission.publish', user, m, { phase: m.phase })
  }
  /** Mise à disposition du client : statuts, historique et notifications. */
  function release(user, m) {
    const now = nowIso(), again = Boolean(m.correctionRound), final = m.phase === 'final'
    const mark = (d) => { if (!['publie', 'valide'].includes(d.status)) { d.status = 'publie'; d.publishedAt = now } }
    if (final) currentFinals(m).forEach(mark)
    else for (const s of SLOTS) { const p = latest(m, s); if (p.status === 'approuvee') { p.status = 'publiee'; p.publishedAt = now; p.publishedBy = user.id; for (const id of p.deliverableIds) mark(db.missionDeliverables.find((x) => x.id === id)) } }
    move(m, 'attente_client', user)
    log(m, 'publication', final ? 'Livrables publiés' : again ? 'Propositions révisées publiées' : 'Propositions publiées', user, { client: true })
    const [title, message] = final ? ['Vos livrables sont prêts', `Les livrables de « ${m.title} » attendent votre validation.`] : again ? ['Propositions mises à jour', `Vos corrections sont prises en compte pour « ${m.title} ».`] : ['Vos propositions sont prêtes', 'Deux propositions sont disponibles pour votre mission.']
    notify(clients(m), m, final ? 'final_published' : 'proposals_published', title, message, { important: true, kind: 'client' })
    notify([...managers(m.orgId), ...crmOf(m), ...experts(m), ...poleLeads(m)], m, 'published', 'Publié au client', `« ${m.title} » attend la réponse de ${client(m)}.`, { by: user })
  }

  /* ---------- Client ---------- */
  function feedback(user, m, body) {
    requireOpen(m)
    if (!['attente_client', 'proposition_selectionnee'].includes(m.state)) fail(409, 'aucun contenu n’attend votre retour', 'INVALID_TRANSITION')
    const final = m.phase === 'final', rows = Array.isArray(body.items) ? body.items.slice(0, 40) : []
    if (!rows.length) fail(400, 'décrivez au moins une modification')
    const items = rows.map((r) => {
      const message = text(r?.text, 4000, 'votre retour', true)
      if (final) { const shown = m.state === 'proposition_selectionnee' ? published(m, m.selectedSlot).deliverableIds : currentFinals(m).map((d) => d.id); if (r.deliverableId && !shown.includes(r.deliverableId)) fail(400, 'livrable inconnu'); return { slot: 'FINAL', versionId: m.selectedVersionId || null, deliverableId: r.deliverableId || null, text: message } }
      const p = SLOTS.includes(r?.slot) ? latest(m, r.slot) : null
      if (!p || p.status !== 'publiee' || p.id !== r.versionId) fail(409, 'cette version n’est plus la version affichée : rechargez la page', 'STALE_VERSION')
      if (r.deliverableId && !p.deliverableIds.includes(r.deliverableId)) fail(400, 'livrable inconnu')
      return { slot: p.slot, versionId: p.id, version: p.version, deliverableId: r.deliverableId || null, text: message }
    })
    if (body.rejectBoth && !final && !SLOTS.every((s) => items.some((i) => i.slot === s))) fail(400, 'expliquez votre refus pour les deux propositions')
    const now = nowIso()
    for (const i of items) db.missionFeedback.push({ id: newId('fbk'), missionId: m.id, orgId: m.orgId, ...i, rejection: Boolean(body.rejectBoth), status: 'ouvert', at: now, byUserId: user.id, byName: nameOf(user) })
    for (const slot of new Set(items.map((i) => i.slot))) if (slot !== 'FINAL') latest(m, slot).status = 'corrections_client'
    if (m.state === 'proposition_selectionnee') m.finalizationRequired = true
    if (final) for (const d of currentFinals(m)) if (items.some((i) => i.deliverableId === d.id || !i.deliverableId)) d.status = 'corrections'
    m.correctionRound = (m.correctionRound || 0) + 1
    m.clientFeedback = items.map((i) => i.text).join('\n').slice(0, 2000)
    move(m, 'corrections_client', user)
    log(m, 'retour_client', body.rejectBoth ? 'Les deux propositions sont refusées' : 'Modifications demandées', user, { note: items.map((i) => `${i.slot === 'FINAL' ? 'Livrables' : `Proposition ${i.slot} v${i.version}`} : ${i.text}`).join(' · ').slice(0, 3000), client: true })
    notify([...managers(m.orgId), ...poleLeads(m), ...experts(m), ...crmOf(m)], m, 'client_feedback', body.rejectBoth ? 'Propositions refusées par le client' : 'Le client demande des modifications', `${client(m)}, « ${m.title} » : ${items[0].text}`)
    save('mission.client.feedback', user, m, { items: items.length })
  }
  function addressFeedback(user, m, id, response) {
    requireOpen(m)
    const f = db.missionFeedback.find((x) => x.id === id && x.missionId === m.id) || fail(404, 'retour introuvable')
    if (f.status === 'traite') return
    if (f.status !== 'ouvert') fail(409, 'ce retour est hors périmètre')
    Object.assign(f, { status: 'traite', response: text(response, 2000, 'ce qui a été fait', true), addressedAt: nowIso(), addressedBy: user.id, addressedByName: nameOf(user) })
    log(m, 'retour_client', 'Retour traité', user, { note: f.response, client: true, entity: f.id }); save('mission.feedback.address', user, m, { feedback: id })
  }
  /** Demande au-delà du périmètre : elle devient une mission personnalisée, avec son propre devis. */
  function outOfScope(user, m, id, note) {
    requireOpen(m)
    const f = db.missionFeedback.find((x) => x.id === id && x.missionId === m.id) || fail(404, 'retour introuvable')
    if (f.status === 'hors_perimetre') return
    if (f.status !== 'ouvert') fail(409, 'ce retour est déjà traité')
    const extra = quotes.createCustom(user, m.orgId, { title: `Complément : ${m.title}`.slice(0, 160), description: f.text }, { state: 'en_etude', extra: { parentMissionId: m.id, poleId: m.poleId } })
    Object.assign(f, { status: 'hors_perimetre', response: text(note, 2000, 'explication pour le client', true), addressedAt: nowIso(), addressedBy: user.id, addressedByName: nameOf(user), extraMissionId: extra.id })
    log(m, 'retour_client', 'Demande hors périmètre', user, { note: f.response, client: true, entity: f.id })
    notify([...clients(m), ...experts(m)], m, 'out_of_scope', 'Demande hors périmètre', `« ${m.title} » : ${f.response} Un devis complémentaire sera préparé.`)
    // Plus rien à corriger : le client retrouve la version déjà publiée.
    if (m.state === 'corrections_client') {
      if (f.slot === 'FINAL') { if (!openFeedback(m).length && currentFinals(m).length && currentFinals(m).every((d) => d.publishedAt)) { for (const d of currentFinals(m)) d.status = 'publie'; move(m, 'attente_client', user) } }
      else {
        const p = latest(m, f.slot)
        if (p.status === 'corrections_client' && !db.missionFeedback.some((x) => x.versionId === p.id && x.status !== 'hors_perimetre')) p.status = 'publiee'
        if (SLOTS.every((s) => latest(m, s).status === 'publiee')) move(m, 'attente_client', user)
      }
    }
    save('mission.feedback.scope', user, m, { feedback: id, extra: extra.id })
  }
  function select(user, m, body) {
    if (m.selectedVersionId && m.selectedVersionId === body.versionId) return
    requireOpen(m)
    if (m.state !== 'attente_client' || m.phase !== 'propositions') fail(409, 'le choix n’est pas possible à cette étape', 'INVALID_TRANSITION')
    const p = SLOTS.includes(body.slot) ? latest(m, body.slot) : null
    if (!p || p.status !== 'publiee' || p.id !== body.versionId) fail(409, 'cette version n’est plus la version affichée : rechargez la page', 'STALE_VERSION')
    const other = latest(m, p.slot === 'A' ? 'B' : 'A')
    p.status = 'selectionnee'; p.selectedAt = nowIso(); if (other) other.status = 'ecartee'
    Object.assign(m, { phase: 'final', selectedSlot: p.slot, selectedVersionId: p.id, correctionRound: 0 })
    move(m, 'proposition_selectionnee', user, '', {})
    log(m, 'selection', 'Proposition sélectionnée', user, { note: `Proposition ${p.slot} v${p.version} : ${p.title}`, client: true, entity: p.id })
    if (m.finalizationRequired) move(m, 'finalisation', user)
    notify([...managers(m.orgId), ...poleLeads(m), ...experts(m), ...crmOf(m)], m, 'selected', 'Proposition choisie', `${client(m)} choisit la proposition ${p.slot} pour « ${m.title} ».${m.finalizationRequired ? ' Les livrables finaux restent à produire.' : ''}`)
    save('mission.client.select', user, m, { slot: p.slot, proposal: p.id })
  }
  function requireFinalization(user, m) {
    if (m.state === 'finalisation') return
    requireOpen(m); move(m, 'finalisation', user); m.finalizationRequired = true
    notify([...experts(m), ...poleLeads(m), ...clients(m)], m, 'finalization', 'Finalisation nécessaire', `« ${m.title} » : l’équipe termine les livrables.`, { by: user })
    save('mission.finalization', user, m)
  }
  function submitFinal(user, m) {
    requireOpen(m)
    if (m.phase !== 'final' || !finalOpen(m)) { if (m.state === 'validation_interne') return; fail(409, 'les livrables ne s’envoient pas à cette étape', 'INVALID_TRANSITION') }
    const rows = currentFinals(m)
    if (!rows.length) fail(409, 'ajoutez au moins un livrable avant d’envoyer', 'DELIVERABLES_INCOMPLETE')
    const stale = rows.filter((d) => d.status === 'corrections')
    if (stale.length && !rows.some((d) => d.status === 'brouillon')) fail(409, 'déposez au moins une version corrigée', 'DELIVERABLES_INCOMPLETE')
    if (openFeedback(m).length) fail(409, 'répondez d’abord à chaque retour du client', 'FEEDBACK_OPEN')
    for (const d of rows) if (['brouillon', 'corrections'].includes(d.status)) d.status = 'soumis'
    move(m, 'validation_interne', user, 'Livrables')
    notify([...poleLeads(m, [m.poleId]), ...managers(m.orgId)], m, 'final_submitted', 'Livrables à contrôler', `« ${m.title} » (${client(m)}).`, { by: user })
    save('mission.final.submit', user, m)
  }
  function approve(user, m, body) {
    if (m.state === 'terminee' && m.approval) return
    requireOpen(m)
    if (body.confirm !== true) fail(400, 'confirmez la clôture de la mission')
    const direct = m.state === 'proposition_selectionnee'
    if (m.phase !== 'final' || !(direct || m.state === 'attente_client')) fail(409, 'la mission ne peut pas encore être clôturée', 'INVALID_TRANSITION')
    const p = db.missionProposals.find((x) => x.id === m.selectedVersionId), finals = direct ? p.deliverableIds.map((id) => db.missionDeliverables.find((d) => d.id === id)) : currentFinals(m), now = nowIso()
    if (!finals.length || finals.some((d) => d.status !== 'publie')) fail(409, 'tous les livrables ne sont pas publiés', 'DELIVERABLES_INCOMPLETE')
    for (const d of finals) d.status = 'valide'
    if (p) p.status = 'validee'
    m.approval = { byUserId: user.id, byName: nameOf(user), at: now, slot: p?.slot || null, proposalId: p?.id || null, proposalVersion: p?.version || null, deliverableIds: finals.map((d) => d.id) }
    move(m, 'terminee', user, '', {}); m.completedAt = now
    log(m, 'cloture', 'Livrables validés, mission terminée', user, { note: `${p ? `Proposition ${p.slot} v${p.version}, ` : ''}${finals.length} livrable(s)`, client: true })
    const f = quotes.finance(m)
    notify([...experts(m), ...poleLeads(m), ...crmOf(m), ...ctx.commercialOf(m)], m, 'completed', 'Mission terminée', `${client(m)} a validé « ${m.title} ».`)
    notify(managers(m.orgId), m, 'completed', 'Mission terminée', `${client(m)} a validé « ${m.title} ».${f?.remaining ? ` Reste à payer : ${String(f.remaining).replace('.', ',')} MAD.` : ''}`)
    notify(clients(m), m, 'completed', 'Mission terminée', `« ${m.title} » est clôturée. Vos livrables restent disponibles.`)
    const need = m.needId && db.needs.find((n) => n.id === m.needId)
    if (need) { need.status = 'cloture'; need.updatedAt = now; (need.timeline ||= []).push({ at: now, label: 'Mission terminée et validée par le client' }) }
    save('mission.client.approve', user, m, { proposal: p?.id || null, deliverables: finals.length })
  }
  function satisfaction(user, m, body) {
    if (m.state !== 'terminee') fail(409, 'votre avis se donne une fois la mission terminée')
    if (m.satisfaction) fail(409, 'votre avis est déjà enregistré')
    const score = number(body.score, 'note', { min: 1, max: 5 })
    if (!Number.isInteger(score)) fail(400, 'choisissez une note de 1 à 5')
    m.satisfaction = { score, comment: text(body.comment, 2000, 'commentaire'), at: nowIso(), byUserId: user.id, byName: nameOf(user) }
    log(m, 'satisfaction', 'Avis du client', user, { note: `${score}/5${m.satisfaction.comment ? ` : ${m.satisfaction.comment}` : ''}`, client: true })
    notify([...managers(m.orgId), ...poleLeads(m), ...crmOf(m)], m, 'satisfaction', 'Avis du client', `${client(m)} note « ${m.title} » ${score}/5.`)
    save('mission.satisfaction', user, m, { score })
  }

  /* ---------- Échanges ---------- */
  function comment(user, m, role, body) {
    const message = text(body.text, 4000, 'message', true), kind = body.kind === 'clarification' ? 'clarification' : 'message', scope = role === 'client' || (role === 'manager' && body.scope === 'client') ? 'client' : 'internal'
    const c = { id: newId('msg'), missionId: m.id, orgId: m.orgId, scope, kind, text: message, at: nowIso(), byUserId: user.id, byName: nameOf(user), byRole: role }
    db.missionComments.push(c)
    const team = [...managers(m.orgId), ...(ctx.executing(m) ? [...poleLeads(m), ...experts(m)] : [])]
    if (scope === 'client') notify(role === 'client' ? team : clients(m), m, 'message', role === 'client' ? 'Message du client' : 'Nouveau message', `« ${m.title} » : ${message.slice(0, 200)}`, { by: user })
    else notify(team, m, kind === 'clarification' ? 'clarification' : 'comment', kind === 'clarification' ? 'Précision demandée' : 'Nouveau commentaire interne', `« ${m.title} » : ${message.slice(0, 200)}`, { by: user })
    save('mission.comment', user, m, { scope })
  }
  function requestReassign(user, m, note) {
    requireOpen(m)
    m.reassignRequest = { note: text(note, 2000, 'motif', true), at: nowIso(), byUserId: user.id, byName: nameOf(user) }
    log(m, 'reaffectation', 'Réaffectation demandée', user, { note: m.reassignRequest.note })
    notify(managers(m.orgId), m, 'reassign_requested', 'Réaffectation demandée', `« ${m.title} », ${nameOf(user)} : ${m.reassignRequest.note}`)
    save('mission.reassign.request', user, m)
  }
  return { assign, launch, plannedTasks, editMission, pause, resume, tasksOf, saveTask, taskAction, depsLeft, deliverablesOf, currentFinals, finalOpen, saveDeliverable, removeDeliverable, versionsOf, latest, published, missing, canReview, saveProposal, submitProposals, review, publish, feedback, addressFeedback, outOfScope, select, requireFinalization, submitFinal, approve, satisfaction, comment, requestReassign, openFeedback }
}
