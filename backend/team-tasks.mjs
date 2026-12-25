import { randomBytes } from 'node:crypto'

/*
 * Pilotage de l'équipe par les Account Managers.
 * - Un Account Manager donne des tâches à tous les membres internes (commerciaux terrain, agents CRM,
 *   équipes marketing, autres Account Managers), jamais à l'administrateur ni aux clients.
 * - Il suit la progression de chacun : tâches et activité réelle (appels, rendez-vous, rencontres, deals).
 * - Chaque membre voit et fait avancer ses propres tâches (/api/my-tasks).
 * Les tâches sont rangées avec celles de l'organisation (db.orgTasks) : elles restent visibles dans l'espace Organisation.
 */

const TASK_STATUSES = ['todo', 'in_progress', 'review', 'blocked', 'done']
const TASK_PRIORITIES = ['low', 'normal', 'high', 'urgent']
const MEMBER_ROLES = new Set(['crm', 'sales', 'staff', 'concierge'])
const ROLE_LABELS = { crm: 'Agent CRM', sales: 'Commercial terrain', staff: 'Équipe', concierge: 'Account Manager' }
const SOURCE = 'account-manager'
// Ordre d'affichage : le terrain d'abord.
const ROLE_ORDER = ['sales', 'crm', 'staff', 'concierge']

const httpError = (status, message) => Object.assign(new Error(message), { status })
const nowIso = () => new Date().toISOString()
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/

function text(value, max, field, { required = false } = {}) {
  if (value === undefined || value === null || value === '') {
    if (required) throw httpError(400, `${field} requis`)
    return ''
  }
  if (typeof value !== 'string') throw httpError(400, `${field} invalide`)
  const v = value.trim()
  if (required && !v) throw httpError(400, `${field} requis`)
  if (v.length > max) throw httpError(400, `${field} trop long (${max} caractères au plus)`)
  return v
}
const oneOf = (value, list, field, fallback) => {
  if (value === undefined || value === null || value === '') return fallback
  if (!list.includes(value)) throw httpError(400, `${field} invalide`)
  return value
}
const dateOrNull = (value, field) => {
  if (value === undefined || value === null || value === '') return null
  if (!DATE_RE.test(String(value)) || Number.isNaN(Date.parse(String(value)))) throw httpError(400, `${field} invalide`)
  return String(value)
}

export function createTeamTasks({ db, saveDb, json, readBody, pushNotification, positionOf, teamLabel, workActivity }) {
  db.orgTasks ||= []
  const today = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Africa/Casablanca' })
  const isActive = (u) => u && u.active !== false && u.status !== 'suspended' && u.status !== 'inactive'
  const isMember = (u) => isActive(u) && MEMBER_ROLES.has(u.role)
  const isLead = (u) => isActive(u) && (u.role === 'concierge' || u.role === 'admin')
  const userById = (id) => db.users.find((u) => u.id === id)
  const nameOf = (u) => u?.name || u?.email || ''
  const roleLabel = (u) => {
    if (u.role === 'staff') return teamLabel(positionOf(u)?.teamId) || ROLE_LABELS.staff
    return ROLE_LABELS[u.role] || u.role
  }

  const isOverdue = (t) => Boolean(t.dueDate) && t.status !== 'done' && t.dueDate < today()
  const stats = (tasks) => {
    const done = tasks.filter((t) => t.status === 'done').length
    return {
      total: tasks.length, done, open: tasks.length - done,
      inProgress: tasks.filter((t) => t.status === 'in_progress' || t.status === 'review').length,
      blocked: tasks.filter((t) => t.status === 'blocked').length,
      overdue: tasks.filter(isOverdue).length,
      completion: tasks.length ? Math.round((done / tasks.length) * 100) : null,
    }
  }
  const taskOut = (t, viewer) => {
    const assignee = userById(t.assigneeId), creator = userById(t.createdBy)
    return {
      id: t.id, title: t.title, description: t.description || '', status: t.status, priority: t.priority || 'normal', dueDate: t.dueDate || null,
      assigneeId: t.assigneeId || null, assigneeName: nameOf(assignee), assigneeRole: assignee ? roleLabel(assignee) : '',
      createdBy: t.createdBy, createdByName: nameOf(creator), createdAt: t.createdAt, updatedAt: t.updatedAt, doneAt: t.doneAt || null,
      assigneeNote: t.assigneeNote || '', source: t.source || 'organisation', overdue: isOverdue(t),
      editable: Boolean(viewer && isLead(viewer) && t.source === SOURCE),
    }
  }
  const sortTasks = (list) => list.slice().sort((a, b) =>
    Number(a.status === 'done') - Number(b.status === 'done')
    || String(a.dueDate || '9999').localeCompare(String(b.dueDate || '9999'))
    || String(b.updatedAt).localeCompare(String(a.updatedAt)))

  function validateAssignee(id) {
    const target = userById(String(id || ''))
    if (!target) throw httpError(400, 'personne à qui confier la tâche introuvable')
    if (target.role === 'admin') throw httpError(403, 'une tâche ne peut pas être confiée à l’administrateur')
    if (!isMember(target)) throw httpError(400, 'cette personne ne fait pas partie de l’équipe ou son compte est désactivé')
    return target
  }
  const placeOf = (target) => {
    const p = positionOf(target)
    return { departmentId: p?.departmentId || 'commercial', teamId: p?.teamId || null }
  }

  async function handle(req, res, url, user, cors) {
    const path = url.pathname
    const send = (code, body) => { json(res, code, body, cors); return true }
    const M = req.method
    let m

    /* ---------- Mes tâches : chaque membre de l'équipe ---------- */
    if (path === '/api/my-tasks' && M === 'GET') {
      const mine = sortTasks(db.orgTasks.filter((t) => t.assigneeId === user.id))
      return send(200, { tasks: mine.map((t) => taskOut(t, null)), stats: stats(mine) })
    }
    if ((m = path.match(/^\/api\/my-tasks\/([^/]+)$/)) && M === 'PATCH') {
      const task = db.orgTasks.find((t) => t.id === m[1])
      if (!task || task.assigneeId !== user.id) throw httpError(404, 'tâche introuvable')
      const body = await readBody(req)
      const before = task.status
      // Tout est vérifié avant de modifier la tâche.
      const status = 'status' in body ? oneOf(body.status, TASK_STATUSES, 'statut', task.status) : task.status
      const note = 'note' in body ? text(body.note, 1000, 'note') : task.assigneeNote || ''
      if (status === 'blocked' && !note) throw httpError(400, 'expliquez ce qui bloque la tâche')
      task.status = status
      task.assigneeNote = note
      task.doneAt = task.status === 'done' ? task.doneAt || nowIso() : null
      task.updatedAt = nowIso()
      // L'auteur de la tâche est prévenu quand elle est terminée ou bloquée.
      if (task.status !== before && ['done', 'blocked'].includes(task.status) && task.createdBy && task.createdBy !== user.id) {
        pushNotification({ userId: task.createdBy, orgId: null, type: `org.task.${task.status}`, title: task.status === 'done' ? 'Tâche terminée' : 'Tâche bloquée', message: `${nameOf(user)} · ${task.title}`, meta: { taskId: task.id } })
      }
      saveDb(db)
      return send(200, taskOut(task, null))
    }

    if (!path.startsWith('/api/account-manager/team') && !path.startsWith('/api/account-manager/tasks')) return false
    // Réservé aux Account Managers (et à l'administrateur) : contrôlé ici, côté serveur.
    if (!isLead(user)) throw httpError(403, 'réservé aux Account Managers')

    /* ---------- Équipe et progression ---------- */
    if (path === '/api/account-manager/team' && M === 'GET') {
      const from = DATE_RE.test(url.searchParams.get('from') || '') ? url.searchParams.get('from') : null
      const to = DATE_RE.test(url.searchParams.get('to') || '') ? url.searchParams.get('to') : null
      const rows = db.users.filter(isMember).map((u) => {
        const tasks = db.orgTasks.filter((t) => t.assigneeId === u.id)
        const done = tasks.filter((t) => t.status === 'done' && (!from || String(t.doneAt || t.updatedAt).slice(0, 10) >= from) && (!to || String(t.doneAt || t.updatedAt).slice(0, 10) <= to)).length
        const activity = u.role === 'crm' || u.role === 'sales' ? workActivity(u.id, from, to) : null
        return {
          id: u.id, name: nameOf(u), email: u.email, role: u.role, roleLabel: roleLabel(u), isMe: u.id === user.id,
          lastLoginAt: u.lastLoginAt || null, tasks: { ...stats(tasks), doneInPeriod: done },
          crm: u.role === 'crm' ? activity.crm : null, sales: u.role === 'sales' ? activity.sales : null,
        }
      }).sort((a, b) => ROLE_ORDER.indexOf(a.role) - ROLE_ORDER.indexOf(b.role) || a.roleLabel.localeCompare(b.roleLabel) || a.name.localeCompare(b.name))
      const all = db.orgTasks.filter((t) => rows.some((r) => r.id === t.assigneeId))
      return send(200, { members: rows, stats: stats(all), from, to })
    }

    /* ---------- Tâches de l'équipe ---------- */
    if (path === '/api/account-manager/tasks' && M === 'GET') {
      const memberIds = new Set(db.users.filter(isMember).map((u) => u.id))
      let list = db.orgTasks.filter((t) => memberIds.has(t.assigneeId) || (t.source === SOURCE && t.assigneeId))
      const q = url.searchParams
      if (q.get('assigneeId')) list = list.filter((t) => t.assigneeId === q.get('assigneeId'))
      if (q.get('status') === 'open') list = list.filter((t) => t.status !== 'done')
      else if (q.get('status') === 'overdue') list = list.filter(isOverdue)
      else if (q.get('status')) list = list.filter((t) => t.status === q.get('status'))
      if (q.get('mine') === '1') list = list.filter((t) => t.createdBy === user.id)
      return send(200, { tasks: sortTasks(list).map((t) => taskOut(t, user)), stats: stats(list) })
    }
    if (path === '/api/account-manager/tasks' && M === 'POST') {
      const body = await readBody(req)
      const target = validateAssignee(body.assigneeId)
      const task = {
        id: `task-${randomBytes(10).toString('hex')}`, source: SOURCE,
        title: text(body.title, 200, 'titre', { required: true }), description: text(body.description, 4000, 'description'),
        ...placeOf(target), assigneeId: target.id, status: 'todo', priority: oneOf(body.priority, TASK_PRIORITIES, 'priorité', 'normal'),
        dueDate: dateOrNull(body.dueDate, 'échéance'), strategyId: null, objectiveId: null, assigneeNote: '', doneAt: null,
        createdBy: user.id, createdAt: nowIso(), updatedAt: nowIso(),
      }
      db.orgTasks.push(task)
      if (target.id !== user.id) pushNotification({ userId: target.id, orgId: null, type: 'org.task.assigned', title: 'Nouvelle tâche', message: `${task.title}${task.dueDate ? ` · avant le ${task.dueDate}` : ''}`, meta: { taskId: task.id } })
      saveDb(db)
      return send(201, taskOut(task, user))
    }
    if ((m = path.match(/^\/api\/account-manager\/tasks\/([^/]+)$/))) {
      const task = db.orgTasks.find((t) => t.id === m[1])
      if (!task) throw httpError(404, 'tâche introuvable')
      // Les tâches données par l'organisation (responsables, PDG) restent en lecture seule ici.
      if (task.source !== SOURCE) throw httpError(403, 'cette tâche a été donnée depuis l’espace Organisation')
      if (M === 'PATCH') {
        const body = await readBody(req)
        const target = 'assigneeId' in body && body.assigneeId !== task.assigneeId ? validateAssignee(body.assigneeId) : null
        const next = {
          title: 'title' in body ? text(body.title, 200, 'titre', { required: true }) : task.title,
          description: 'description' in body ? text(body.description, 4000, 'description') : task.description,
          priority: 'priority' in body ? oneOf(body.priority, TASK_PRIORITIES, 'priorité', task.priority) : task.priority,
          dueDate: 'dueDate' in body ? dateOrNull(body.dueDate, 'échéance') : task.dueDate,
          status: 'status' in body ? oneOf(body.status, TASK_STATUSES, 'statut', task.status) : task.status,
        }
        Object.assign(task, next, { doneAt: next.status === 'done' ? task.doneAt || nowIso() : null })
        if (target) {
          Object.assign(task, placeOf(target), { assigneeId: target.id, assigneeNote: '' })
          if (target.id !== user.id) pushNotification({ userId: target.id, orgId: null, type: 'org.task.assigned', title: 'Nouvelle tâche', message: task.title, meta: { taskId: task.id } })
        }
        task.updatedAt = nowIso()
        saveDb(db)
        return send(200, taskOut(task, user))
      }
      if (M === 'DELETE') {
        db.orgTasks = db.orgTasks.filter((t) => t.id !== task.id)
        saveDb(db)
        return send(200, { ok: true })
      }
    }
    return send(404, { error: 'route introuvable' })
  }

  return { handle }
}
