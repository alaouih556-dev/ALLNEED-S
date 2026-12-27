import { randomBytes } from 'node:crypto'
import { CLOSED, PREPARATION, STATES, canMove, legacyStatus } from './states.mjs'
import { POLE_EXPERT, POLE_MANAGER } from './catalog.mjs'

export const httpError = (status, message, publicCode) => Object.assign(new Error(message), { status, publicCode })
export const fail = (status, message, publicCode) => { throw httpError(status, message, publicCode) }
export const nowIso = () => new Date().toISOString()
export const today = () => nowIso().slice(0, 10)
export const round2 = (n) => Math.round((n + Number.EPSILON) * 100) / 100
export const newId = (prefix) => `${prefix}-${randomBytes(10).toString('hex')}`
export const CLIENT_ROLES = new Set(['dirigeant', 'manager', 'collaborateur'])

export function text(value, max, field, required = false) {
  if (value === undefined || value === null || value === '') { if (required) fail(400, `${field} : à remplir`); return '' }
  if (typeof value !== 'string') fail(400, `${field} invalide`)
  const out = value.trim()
  if (required && !out) fail(400, `${field} : à remplir`)
  if (out.length > max) fail(400, `${field} : ${max} caractères au plus`)
  return out
}
export function list(value, max, length, field) {
  if (value === undefined || value === null) return []
  if (!Array.isArray(value) || value.length > max) fail(400, `${field} : ${max} éléments au plus`)
  return [...new Set(value.map((v) => text(v, length, field)).filter(Boolean))]
}
export function day(value, field, { future = false, past = false } = {}) {
  if (!value) return null
  const out = String(value).slice(0, 10)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(out) || Number.isNaN(Date.parse(out)) || new Date(out).toISOString().slice(0, 10) !== out) fail(400, `${field} invalide`)
  if (future && out < today()) fail(400, `${field} : choisissez une date à venir`)
  if (past && out > today()) fail(400, `${field} : cette date n’est pas encore passée`)
  return out
}
export function number(value, field, { min = 0, max = 1e9, fallback = null } = {}) {
  if (value === undefined || value === null || value === '') return fallback
  const n = typeof value === 'number' ? value : Number(String(value).replace(/\s/g, '').replace(',', '.'))
  if (!Number.isFinite(n) || n < min || n > max) fail(400, `${field} invalide`)
  return round2(n)
}
export const PRIORITIES = ['faible', 'normale', 'haute']
export const priority = (value, fallback = 'normale') => (value === undefined ? fallback : PRIORITIES.includes(value) ? value : fail(400, 'priorité invalide'))

/** Accès, historique et notifications communs à tout le module. */
export function createContext({ db, pushNotification, viewerOf, accessOf }) {
  const usable = (u) => Boolean(u) && u.active !== false && !['suspended', 'inactive'].includes(u.status)
  const userById = (id) => db.users.find((u) => u.id === id) || null
  const orgById = (id) => db.orgs.find((o) => o.id === id) || null
  const poleById = (id) => db.poles.find((p) => p.id === id) || null
  const nameOf = (u) => u?.name || u?.email || ''
  const regOf = (orgId) => db.registrations.filter((r) => r.orgId === orgId && r.status !== 'refusee').sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')))[0] || null
  const polesOf = (m) => [...new Set([m.poleId, ...(m.collaboratingPoleIds || [])].filter(Boolean))]
  const managedPoles = (user) => (user.role === POLE_MANAGER ? db.poles.filter((p) => p.managerId === user.id) : [])
  const isManagement = (user) => user.role === 'admin' || user.role === 'concierge'
  const executing = (m) => !PREPARATION.has(m.state)
  const missions = () => db.missions.filter((m) => m.state)

  /** manage : décide ; observe : lit tout sans agir (client suivi par un collègue). */
  function orgViewer(user, orgId) {
    if (user.role === 'admin') return 'manager'
    if (user.role === 'concierge') {
      const reg = regOf(orgId)
      if ((user.orgIds || []).includes(orgId)) return 'manager'
      if (reg) return viewerOf(user, reg) === 'am' ? 'manager' : 'observer'
      return db.users.some((u) => u.role === 'concierge' && usable(u) && u.orgIds?.includes(orgId)) ? 'observer' : 'manager'
    }
    if (CLIENT_ROLES.has(user.role)) return user.orgIds?.includes(orgId) ? 'client' : null
    if (user.role === 'sales') return regOf(orgId)?.commercialId === user.id ? 'commercial' : null
    if (user.role === 'crm') return regOf(orgId)?.crmUserId === user.id ? 'crm' : null
    return null
  }
  /** manager | observer | lead | partner | expert | client | commercial | crm | null */
  function viewer(user, m) {
    if (user.role === POLE_MANAGER) {
      if (!executing(m)) return null
      const mine = managedPoles(user).map((p) => p.id)
      return mine.includes(m.poleId) ? 'lead' : (m.collaboratingPoleIds || []).some((id) => mine.includes(id)) ? 'partner' : null
    }
    if (user.role === POLE_EXPERT) return executing(m) && m.team?.expertIds.includes(user.id) ? 'expert' : null
    const role = orgViewer(user, m.orgId)
    return role === 'commercial' && m.source !== 'OFFER' ? null : role
  }

  /** Historique permanent : ajout seul. client = visible du client ; finance = réservé à la direction (et au client). */
  function log(m, type, label, user, { note = '', before = null, after = null, client = false, finance = false, poleId = null, entity = null } = {}) {
    db.missionEvents.push({ id: newId('mev'), missionId: m.id, orgId: m.orgId, type, label, note, before, after, client, finance, poleId, entity, at: nowIso(), byUserId: user?.id || null, byName: nameOf(user) || 'ALLNEEDS', byRole: user?.role || null })
  }
  function poleLog(pole, label, user, note = '') { (pole.history ||= []).push({ id: newId('pev'), label, note, at: nowIso(), byUserId: user?.id || null, byName: nameOf(user) }) }

  /** Seul endroit où l'état d'une mission change. */
  function move(m, to, user, note = '', options = {}) {
    if (m.state === to) return
    if (!canMove(m.state, to, m.resumeState)) fail(409, `action impossible : la mission est « ${STATES[m.state]} »`, 'INVALID_TRANSITION')
    const before = m.state
    m.state = to; m.status = legacyStatus(m); m.updatedAt = nowIso(); m.stateSince = m.updatedAt
    // Une tâche inachevée ne reste ni ouverte ni en retard sur une mission close.
    if (CLOSED.has(to)) for (const t of db.missionTasks) if (t.missionId === m.id && !['validee', 'annulee'].includes(t.status)) Object.assign(t, { status: 'annulee', closedWithMission: true, updatedAt: m.updatedAt })
    // Une annonce d'affectation restée non lue n'a plus de sens quand la mission est close.
    if (CLOSED.has(to)) for (const n of db.notifications) if (n.meta?.missionId === m.id && n.meta.important && !n.readAt) n.readAt = m.updatedAt
    log(m, 'statut', STATES[to], user, { note, before: STATES[before], after: STATES[to], ...options })
  }
  const requireOpen = (m) => { if (CLOSED.has(m.state)) fail(409, 'cette mission est clôturée', 'MISSION_CLOSED'); if (['bloquee', 'suspendue'].includes(m.state)) fail(409, `la mission est « ${STATES[m.state]} » : reprenez-la d’abord`, 'MISSION_PAUSED') }

  /* ---------- Destinataires ---------- */
  function managers(orgId) {
    const reg = regOf(orgId)
    const own = db.users.filter((u) => u.role === 'concierge' && usable(u) && (u.id === reg?.conciergeId || u.orgIds?.includes(orgId)))
    return [...db.users.filter((u) => u.role === 'admin' && usable(u)), ...(own.length ? own : db.users.filter((u) => u.role === 'concierge' && usable(u)))]
  }
  const poleLeads = (m, only) => polesOf(m).filter((id) => !only || only.includes(id)).map((id) => userById(poleById(id)?.managerId)).filter(usable)
  const experts = (m) => (m.team?.expertIds || []).map(userById).filter(usable)
  const clients = (m) => db.users.filter((u) => CLIENT_ROLES.has(u.role) && usable(u) && u.orgIds?.includes(m.orgId))
  const crmOf = (m) => [userById(regOf(m.orgId)?.crmUserId)].filter(usable)
  const commercialOf = (m) => [userById(regOf(m.orgId)?.commercialId)].filter(usable)
  function pathFor(u, m) {
    if (u.role === 'admin') return `/admin/missions/${m.id}`
    if (u.role === 'concierge') return `/account-manager/missions/${m.id}`
    if (CLIENT_ROLES.has(u.role)) return `/app/missions/${m.id}`
    if (u.role === POLE_MANAGER || u.role === POLE_EXPERT) return `/pole/missions/${m.id}`
    const reg = regOf(m.orgId)
    return reg ? `/${u.role === 'sales' ? 'commercial' : 'crm'}/dossiers/${reg.id}` : ''
  }
  function notify(users, m, type, title, message, { by, ...meta } = {}) {
    const seen = new Set([by?.id])
    for (const u of users) {
      if (!usable(u) || seen.has(u.id)) continue
      seen.add(u.id)
      pushNotification({ userId: u.id, orgId: m.orgId || null, type: `mission.${type}`, title, message, meta: { missionId: m.id, missionTitle: m.title, clientName: orgById(m.orgId)?.name || '', link: pathFor(u, m), ...meta } })
    }
  }
  return { db, accessOf, usable, userById, orgById, poleById, nameOf, regOf, polesOf, managedPoles, isManagement, executing, missions, orgViewer, viewer, log, poleLog, move, requireOpen, managers, poleLeads, experts, clients, crmOf, commercialOf, notify, pathFor }
}
