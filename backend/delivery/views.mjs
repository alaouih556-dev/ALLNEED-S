import { CLOSED, PREPARATION, READY, STATES, TASK_STATES, clientStatus, missionProgress, missionStep, nextStep, taskProgress } from './states.mjs'
import { isCreative } from './catalog.mjs'
import { today } from './context.mjs'
import { embedOf } from './files.mjs'
import { AVAILABILITY } from './poles.mjs'

const avg = (rows) => (rows.length ? rows.reduce((a, b) => a + b, 0) / rows.length : null)
const rate = (n, total) => (total ? Math.round((n / total) * 100) : null)

/** Ce que chaque rôle reçoit. Les données réservées ne quittent jamais le serveur. */
export function createViews(ctx, { quotes, work, poles, publishedDiagnostic, offerName }) {
  const { db, userById, orgById, poleById, nameOf, polesOf, missions, usable } = ctx
  const poleName = (id) => poleById(id)?.name || ''
  const progressOf = (m) => missionProgress(m, work.tasksOf(m))
  const overdue = (m) => Boolean(m.dueDate) && m.dueDate < today() && !CLOSED.has(m.state) && !PREPARATION.has(m.state)
  const taskLate = (t) => Boolean(t.dueDate) && t.dueDate < today() && !['validee', 'annulee'].includes(t.status)

  const fileOut = (f, internal = true) => (f ? { id: f.id, name: f.name, kind: f.kind, mime: f.mime, ext: f.ext, size: f.size, thumb: Boolean(f.thumbPath), duration: f.duration || null, createdAt: f.createdAt, ...(internal ? { uploadedByName: f.uploadedByName, purpose: f.purpose } : {}) } : null)
  const fileById = (id) => db.missionFiles.find((f) => f.id === id)
  const linkOut = (url) => (url ? { url, domain: new URL(url).hostname.replace(/^www\./, ''), embed: embedOf(url) } : null)
  const VISIBILITY = { brouillon: 'Interne au pôle', soumis: 'Interne au pôle', corrections: 'Interne au pôle', approuve: 'Direction', publie: 'Publié au client', valide: 'Livrable final approuvé', remplace: 'Version précédente', retire: 'Retiré' }
  const deliverableOut = (d, internal) => ({
    id: d.id, key: d.key, version: d.version, slot: d.slot, title: d.title, description: d.description, file: fileOut(fileById(d.fileId), internal), link: linkOut(d.url), createdAt: d.createdAt, publishedAt: d.publishedAt || null, approved: d.status === 'valide',
    ...(internal ? { status: d.status, visibility: VISIBILITY[d.status], taskId: d.taskId, uploadedByName: d.uploadedByName, reviews: d.reviews || [], missionId: d.missionId } : {}),
  })
  const deliverable = (id) => db.missionDeliverables.find((d) => d.id === id)
  const blockOut = (b, internal) => ({ ...b, file: fileOut(fileById(b.fileId), internal), files: (b.fileIds || []).map((id) => fileOut(fileById(id), internal)).filter(Boolean), before: fileOut(fileById(b.beforeFileId), internal), after: fileOut(fileById(b.afterFileId), internal), image: fileOut(fileById(b.imageFileId), internal), link: linkOut(b.url) })
  const proposalOut = (p, internal) => ({
    id: p.id, slot: p.slot, version: p.version, title: p.title, summary: p.summary, approach: p.approach, objectives: p.objectives, results: p.results, explanation: p.explanation, difference: p.difference, keyResults: p.keyResults, cover: fileOut(fileById(p.coverFileId), internal),
    blocks: p.blocks.map((b) => blockOut(b, internal)), deliverables: p.deliverableIds.map(deliverable).filter(Boolean).map((d) => deliverableOut(d, internal)), publishedAt: p.publishedAt || null, selected: ['selectionnee', 'validee'].includes(p.status), status: internal ? p.status : ['publiee', 'corrections_client', 'selectionnee', 'ecartee', 'validee'].includes(p.status) ? p.status : 'publiee',
    ...(internal ? { reviews: p.reviews, submittedAt: p.submittedAt || null, submittedByName: p.submittedByName || '', createdByName: p.createdByName, updatedAt: p.updatedAt, missing: p.status === 'brouillon' ? work.missing(p) : [] } : {}),
  })
  function taskOut(t) {
    const loggedHours = Math.round((t.time || []).reduce((n, x) => n + x.hours, 0) * 10) / 10, m = db.missions.find((x) => x.id === t.missionId)
    return { ...t, statusLabel: TASK_STATES[t.status], progress: taskProgress(t), late: taskLate(t), loggedHours, poleName: poleName(t.poleId), assignees: t.assigneeIds.map(userById).filter(Boolean).map((u) => ({ id: u.id, name: nameOf(u) })), waitingFor: work.depsLeft(t).map((d) => d.title), missionTitle: m?.title || '', clientName: orgById(t.orgId)?.name || '' }
  }
  /** Qui doit agir maintenant. Sans responsable de pôle, la direction prend sa place. */
  function nextOf(m) {
    if (m.infoRequest?.open && m.state !== 'infos_demandees') return { who: 'client', action: 'Répondre à la demande d’informations' }
    const next = nextStep(m)
    return next.who === 'lead' && !usable(userById(poleById(m.poleId)?.managerId)) ? { ...next, who: 'management' } : next
  }
  function responsible(m, next) {
    if (next.who === 'management') { const am = ctx.managers(m.orgId).filter((u) => u.role === 'concierge'); return am.length === 1 ? nameOf(am[0]) : 'Admin ou Account Manager' }
    if (next.who === 'lead') return nameOf(userById(poleById(m.poleId)?.managerId)) || 'Responsable de pôle à désigner'
    if (next.who === 'experts') return ctx.experts(m).map(nameOf).join(', ') || 'Experts'
    return next.who === 'client' ? orgById(m.orgId)?.name || 'Client' : ''
  }
  /** Ligne de liste pour l'équipe interne. money : direction seulement. */
  function row(m, { money = false } = {}) {
    const next = nextOf(m), tasks = work.tasksOf(m).filter((t) => t.status !== 'annulee'), quote = quotes.latest(m)
    return {
      id: m.id, title: m.title, source: m.source, coverage: m.coverage || null, needId: m.needId || null, orgId: m.orgId, clientName: orgById(m.orgId)?.name || '', offerRecordId: m.offerRecordId, offerName: m.offerRecordId ? offerName(m) : null,
      state: m.state, stateLabel: STATES[m.state], stateSince: m.stateSince || m.updatedAt, phase: m.phase, step: missionStep(m), needsChoice: m.needsChoice ?? null, priority: m.priority, dueDate: m.dueDate, overdue: overdue(m), progress: progressOf(m), poleId: m.poleId, poleName: poleName(m.poleId), collaborators: (m.collaboratingPoleIds || []).map((id) => ({ id, name: poleName(id) })),
      experts: m.team.expertIds.map(userById).filter(Boolean).map((u) => ({ id: u.id, name: nameOf(u), primary: u.id === m.team.primaryExpertId })), tasks: { total: tasks.length, done: tasks.filter((t) => t.status === 'validee').length, blocked: tasks.filter((t) => t.status === 'bloquee').length }, next: { ...next, responsible: responsible(m, next) },
      blockReason: ['bloquee', 'suspendue', 'annulee'].includes(m.state) ? m.blockReason || '' : null, reassignRequest: m.reassignRequest || null, openFeedback: work.openFeedback(m).length, satisfaction: m.satisfaction?.score || null, createdAt: m.createdAt, completedAt: m.completedAt || null, updatedAt: m.updatedAt,
      ...(money ? { quote: quote ? { id: quote.id, reference: quote.reference, version: quote.version, status: quote.status, total: quote.total, sentAt: quote.sentAt, validUntil: quote.validUntil } : null, finance: quotes.finance(m) } : {}),
    }
  }
  function diagnosticOf(orgId) {
    const a = publishedDiagnostic(orgId)?.analysis
    // Anciens rapports : certains points sont des objets { title, text }.
    const words = (rows) => (Array.isArray(rows) ? rows : []).map((x) => (typeof x === 'string' ? x : x?.title || x?.text || '')).filter(Boolean)
    return a ? { strengths: words(a.strengths), weaknesses: words(a.weaknesses), priorities: words(a.priorities), recommendations: words(a.recommendations) } : null
  }
  const feedbackOut = (f, internal) => ({ id: f.id, slot: f.slot, versionId: f.versionId, version: f.version || null, deliverableId: f.deliverableId, deliverableTitle: deliverable(f.deliverableId)?.title || null, text: f.text, rejection: f.rejection, status: f.status, response: f.response || '', at: f.at, byName: f.byName, addressedAt: f.addressedAt || null, extraMissionId: f.extraMissionId || null, ...(internal ? { addressedByName: f.addressedByName || '' } : {}) })
  const paymentOut = (p, internal) => ({ id: p.id, amount: p.amount, method: p.method, paidAt: p.paidAt, reference: p.reference, status: p.status, recordedAt: p.recordedAt, confirmedAt: p.confirmedAt || null, ...(internal ? { note: p.note, recordedByName: p.recordedByName, confirmedByName: p.confirmedByName || '', rejectReason: p.rejectReason || '', evidence: fileOut(fileById(p.evidenceFileId)) } : {}) })
  const quoteOut = (q, internal) => { const { createdBy: _a, sentBy: _b, acceptedBy: _c, answeredBy: _d, ...rest } = q; if (!internal) { delete rest.createdByName; delete rest.updatedAt } return rest }
  const eventsOf = (m, keep) => db.missionEvents.filter((e) => e.missionId === m.id && keep(e)).map(({ orgId: _o, ...e }) => e).reverse()

  /** Fiche interne : direction, responsables de pôle et experts affectés. */
  function internal(user, m, role) {
    const money = role === 'manager' || role === 'observer', own = ctx.managedPoles(user).map((p) => p.id), partner = role === 'partner', org = orgById(m.orgId), reg = ctx.regOf(m.orgId)
    const mine = (poleId) => !partner || !poleId || own.includes(poleId), live = !CLOSED.has(m.state) && !['bloquee', 'suspendue'].includes(m.state), prep = PREPARATION.has(m.state), manage = role === 'manager'
    const files = db.missionFiles.filter((f) => f.missionId === m.id && ['request', 'reference'].includes(f.purpose)), review = work.canReview(user, m, role)
    const editing = role === 'expert' && live && m.phase === 'propositions' && ['en_cours', 'propositions', 'corrections_internes', 'corrections_client'].includes(m.state)
    return {
      ...row(m, { money }), viewer: role, ownPoleIds: own, description: m.description, objectives: m.objectives, instructions: m.instructions, validation: m.validation || '', expectedDeliverables: m.deliverables || [], expertise: m.expertise || [], request: m.request ? { ...m.request, budget: money ? m.request.budget : null, links: m.request.links.map(linkOut), byName: m.requestedByName || '' } : null, infoRequest: m.infoRequest || null, infoAnswers: m.infoAnswers || [],
      client: { id: m.orgId, name: org?.name || '', sector: org?.sector || '', city: org?.city || reg?.city || '', ...(money ? { contact: reg?.name || org?.contactName || '', email: reg?.email || '', phone: reg?.phone || '', fileId: org?.journey ? reg?.id || null : null } : {}) }, diagnostic: diagnosticOf(m.orgId),
      primaryExpertId: m.team.primaryExpertId, managerName: nameOf(userById(poleById(m.poleId)?.managerId)), managerTitle: poleById(m.poleId)?.managerTitle || '', poles: polesOf(m).map((id) => ({ id, name: poleName(id), managerName: nameOf(userById(poleById(id)?.managerId)), specializations: poleById(id)?.specializations || [] })),
      team: m.team.expertIds.map(userById).filter(Boolean).map((u) => ({ ...poles.memberOut(u, { detail: false }), specializations: u.expert?.specializations || [], ...(role === 'expert' ? {} : { workload: poles.workload(u.id) }) })), assignments: role === 'expert' ? [] : (m.assignments || []).map((a) => ({ at: a.at, byName: a.byName, experts: a.expertIds.map((id) => nameOf(userById(id))), added: a.added.map((id) => nameOf(userById(id))), removed: a.removed.map((id) => nameOf(userById(id))) })).reverse(),
      taskRows: work.tasksOf(m).filter((t) => mine(t.poleId)).map(taskOut), proposals: work.versionsOf(m).map((p) => proposalOut(p, true)), finals: work.deliverablesOf(m).filter((d) => d.slot === 'FINAL' && d.status !== 'retire').map((d) => deliverableOut(d, true)), finalReviews: m.finalReviews || [], selectedSlot: m.selectedSlot || null, finalizationRequired: m.finalizationRequired !== false, secondCheck: m.secondCheck === true, approval: m.approval || null, satisfactionDetail: m.satisfaction || null,
      files: files.map((f) => fileOut(f)), feedback: db.missionFeedback.filter((f) => f.missionId === m.id).map((f) => feedbackOut(f, true)).reverse(), comments: db.missionComments.filter((c) => c.missionId === m.id).map(({ orgId: _o, ...c }) => c), events: eventsOf(m, (e) => (money || !e.finance) && mine(e.poleId)),
      ...(money ? { quotes: quotes.quotesOf(m).map((q) => quoteOut(q, true)).reverse(), payments: quotes.paymentsOf(m).map((p) => paymentOut(p, true)).reverse() } : {}), quoteReference: quotes.accepted(m)?.reference || null, startedAt: m.startedAt || null, planned: ['manager', 'lead'].includes(role) && READY.has(m.state) ? work.plannedTasks(m).map(({ id, title, assigneeId }) => ({ id: id || null, title, assigneeId: assigneeId || null })) : [],
      can: {
        edit: manage && live, assign: (manage && live && (!prep || m.state === 'attente_acompte')) || (role === 'lead' && live), start: ['manager', 'lead'].includes(role) && live && READY.has(m.state), quote: manage && live && m.source === 'CUSTOM' && !m.coverage, pay: manage && Boolean(quotes.accepted(m)), askInfo: manage && live && !m.infoRequest?.open && !['devis_envoye', 'devis_accepte', 'attente_acompte'].includes(m.state), block: ['manager', 'lead'].includes(role) && live && !prep, suspend: manage && live && !prep, cancel: manage && !CLOSED.has(m.state), resume: ['manager', 'lead'].includes(role) && ['bloquee', 'suspendue'].includes(m.state) && (manage || m.state === 'bloquee'),
        tasks: ['manager', 'lead', 'partner'].includes(role) && live && !prep, reassign: ['lead', 'partner'].includes(role) && live, propose: editing, review: review && live && ['validation_interne', 'corrections_internes'].includes(m.state), publish: manage && m.state === 'attente_publication', final: role === 'expert' && live && !READY.has(m.state) && work.finalOpen(m), finalize: ['manager', 'lead'].includes(role) && m.state === 'proposition_selectionnee', scope: manage && live, address: role === 'expert' && live, comment: role !== 'observer', upload: (manage || role === 'lead') && live,
      },
    }
  }

  /** Fiche client, CRM et commercial : uniquement ce qui est publié. */
  function outside(user, m, role) {
    const isClient = role === 'client', crm = role === 'crm', [status, statusLabel] = clientStatus(m), open = !CLOSED.has(m.state) && !['bloquee', 'suspendue'].includes(m.state)
    const base = {
      id: m.id, title: m.title, source: m.source, description: m.description, objectives: m.objectives, offerRecordId: m.offerRecordId, offerName: m.offerRecordId ? offerName(m) : null, poleId: m.poleId, poleName: poleName(m.poleId), poles: polesOf(m).map(poleName), status, statusLabel, step: missionStep(m), waiting: CLOSED.has(m.state) ? null : m.state === 'attente_acompte' || nextOf(m).who === 'client' ? 'client' : 'team', progress: progressOf(m), dueDate: m.dueDate, overdue: overdue(m), updatedAt: m.stateSince || m.updatedAt, createdAt: m.createdAt, completedAt: m.completedAt || null,
      paused: ['bloquee', 'suspendue'].includes(m.state), blocker: crm && m.state === 'bloquee' ? m.blockReason : null, satisfaction: m.satisfaction ? { score: m.satisfaction.score, comment: role === 'commercial' ? '' : m.satisfaction.comment, at: m.satisfaction.at } : null, clientName: orgById(m.orgId)?.name || '', viewer: role,
    }
    if (role === 'commercial') return base
    const versions = work.versionsOf(m).filter((p) => p.publishedAt), current = ['A', 'B'].map((s) => versions.findLast((p) => p.slot === s)).filter(Boolean), finals = work.deliverablesOf(m).filter((d) => d.slot === 'FINAL' && d.publishedAt), keys = [...new Set(finals.map((d) => d.key))], latestFinals = keys.map((k) => finals.findLast((d) => d.key === k)).filter((d) => d.status !== 'retire')
    const decide = isClient && user.role === 'dirigeant', awaiting = open && m.state === 'attente_client', sent = isClient ? quotes.quotesOf(m).filter((q) => q.sentAt) : []
    return {
      ...base, phase: m.phase, expectedDeliverables: m.deliverables || [], proposals: current.map((p) => proposalOut(p, false)), history: versions.filter((p) => !current.includes(p)).map((p) => proposalOut(p, false)).reverse(), selectedSlot: m.selectedSlot || null, finals: latestFinals.map((d) => deliverableOut(d, false)), finalizationRequired: m.finalizationRequired !== false,
      approval: m.approval ? { at: m.approval.at, byName: m.approval.byName, slot: m.approval.slot, proposalVersion: m.approval.proposalVersion } : null, feedback: db.missionFeedback.filter((f) => f.missionId === m.id).map((f) => feedbackOut(f, false)).reverse(), infoRequest: m.infoRequest?.open ? { question: m.infoRequest.question, at: m.infoRequest.at } : null, infoAnswers: m.infoAnswers || [],
      events: eventsOf(m, (e) => e.client && (isClient || !e.finance)).map((e) => ({ id: e.id, label: e.label, note: e.note, at: e.at, byName: ctx.db.users.find((u) => u.id === e.byUserId)?.orgIds?.includes(m.orgId) && !ctx.isManagement(userById(e.byUserId)) ? e.byName : 'ALLNEEDS' })),
      ...(isClient ? {
        request: m.request ? { ...m.request, links: m.request.links.map(linkOut) } : null, files: db.missionFiles.filter((f) => f.missionId === m.id && f.purpose === 'request').map((f) => fileOut(f, false)), quotes: sent.map((q) => quoteOut(q, false)).reverse(), finance: quotes.finance(m), payments: quotes.paymentsOf(m).filter((p) => p.status !== 'rejete').map((p) => paymentOut(p, false)).reverse(),
        comments: db.missionComments.filter((c) => c.missionId === m.id && c.scope === 'client').map((c) => ({ id: c.id, text: c.text, at: c.at, mine: c.byRole === 'client', byName: c.byRole === 'client' ? c.byName : 'ALLNEEDS' })),
        can: { decide, answerQuote: decide && sent.at(-1)?.status === 'envoye' && !CLOSED.has(m.state), select: decide && awaiting && m.phase === 'propositions', feedback: (awaiting || (open && m.state === 'proposition_selectionnee')), approve: decide && open && ((awaiting && m.phase === 'final') || m.state === 'proposition_selectionnee'), answerInfo: Boolean(m.infoRequest?.open), upload: Boolean(m.infoRequest?.open) || (m.source === 'CUSTOM' && PREPARATION.has(m.state)), rate: m.state === 'terminee' && !m.satisfaction, comment: m.state !== 'annulee' },
      } : { requestedByName: m.requestedByName || '' }),
    }
  }
  const forViewer = (user, m, role) => (['client', 'crm', 'commercial'].includes(role) ? outside(user, m, role) : internal(user, m, role))

  function clientHome(user, orgId, canRequest) {
    const rows = missions().filter((m) => m.orgId === orgId).map((m) => { const o = outside(user, m, 'client'); return { ...o, proposalsReady: o.proposals.length, deliverablesReady: o.finals.length, files: undefined, proposals: undefined, history: undefined, events: undefined, finals: undefined, comments: undefined, deliverableKinds: [...new Set([...o.finals, ...o.proposals.flatMap((p) => p.deliverables)].map((d) => d.file?.kind || 'link'))], quote: o.quotes[0] ? { reference: o.quotes[0].reference, total: o.quotes[0].total, status: o.quotes[0].status } : null, quotes: undefined } })
    const offers = [...new Set(rows.filter((r) => r.source === 'OFFER').map((r) => r.offerRecordId))].map((id) => { const own = rows.filter((r) => r.offerRecordId === id), offer = db.offers.find((o) => o.id === id); return { id, name: own[0].offerName, activatedAt: offer?.acceptedAt || offer?.decidedAt || offer?.createdAt || null, progress: offerProgress(id), total: own.length, active: own.filter((r) => !['terminee', 'annulee'].includes(r.status)).length, completed: own.filter((r) => r.status === 'terminee').length, awaiting: own.filter((r) => ['propositions', 'livrables'].includes(r.status)).length } })
    return { offers, missions: rows, canRequest, canDecide: user.role === 'dirigeant', poles: db.poles.filter((p) => p.active !== false).map((p) => ({ id: p.id, name: p.name })) }
  }
  function offerProgress(offerId) {
    const rows = missions().filter((m) => m.offerRecordId === offerId && m.state !== 'annulee'), weight = rows.reduce((n, m) => n + (m.weight || 1), 0)
    return weight ? Math.floor(rows.reduce((n, m) => n + (m.weight || 1) * progressOf(m), 0) / weight) : 0
  }

  /* ---------- Indicateurs, calculés sur les données enregistrées ---------- */
  function stats(rows) {
    const done = rows.filter((m) => m.state === 'terminee'), live = rows.filter((m) => !CLOSED.has(m.state)), ids = new Set(rows.map((m) => m.id)), dated = done.filter((m) => m.dueDate && m.completedAt)
    const versions = [...db.missionProposals.filter((p) => ids.has(p.missionId)).map((p) => p.reviews), ...rows.filter((m) => !m.needsChoice).map((m) => m.finalReviews || [])].filter((reviews) => reviews.length), shown = rows.filter((m) => [db.missionProposals, db.missionDeliverables].some((all) => all.some((x) => x.missionId === m.id && x.publishedAt))), scores = rows.filter((m) => m.satisfaction).map((m) => m.satisfaction.score), days = avg(done.filter((m) => m.completedAt).map((m) => (Date.parse(m.completedAt) - Date.parse(m.startedAt || m.createdAt)) / 86400000)), tasks = db.missionTasks.filter((t) => ids.has(t.missionId))
    return {
      total: rows.length, active: live.filter((m) => !PREPARATION.has(m.state) && m.state !== 'a_planifier').length, pending: live.filter((m) => m.state === 'a_planifier' || PREPARATION.has(m.state)).length, completed: done.length, overdue: live.filter(overdue).length, blocked: live.filter((m) => m.state === 'bloquee').length, awaitingClient: live.filter((m) => ['attente_client', 'proposition_selectionnee'].includes(m.state)).length, awaitingReview: live.filter((m) => m.state === 'validation_interne').length, awaitingPublication: live.filter((m) => m.state === 'attente_publication').length,
      completionRate: rate(done.length, rows.filter((m) => m.state !== 'annulee').length), onTimeRate: rate(dated.filter((m) => m.completedAt.slice(0, 10) <= m.dueDate).length, dated.length), averageDays: days === null ? null : Math.round(days * 10) / 10, internalCorrectionRate: rate(versions.filter((reviews) => reviews.some((r) => r.decision === 'corrections')).length, versions.length),
      clientCorrectionRate: rate(shown.filter((m) => db.missionFeedback.some((f) => f.missionId === m.id)).length, shown.length), satisfaction: scores.length ? Math.round(avg(scores) * 10) / 10 : null, satisfactionCount: scores.length, tasksToReview: tasks.filter((t) => t.status === 'a_valider').length, tasksOverdue: tasks.filter(taskLate).length,
    }
  }
  const poleMissions = (poleId) => missions().filter((m) => polesOf(m).includes(poleId))
  function poleOut(p, { detail = false } = {}) {
    const team = db.users.filter((u) => u.expert?.poleId === p.id && u.role === 'employe_pole'), rows = poleMissions(p.id).filter((m) => !PREPARATION.has(m.state)), active = team.filter(usable), loads = active.map((u) => poles.workload(u.id).percent), manager = userById(p.managerId)
    const base = { id: p.id, name: p.name, creative: isCreative(p.id), description: p.description, mission: p.mission, managerTitle: p.managerTitle, active: p.active !== false, manager: manager ? { id: manager.id, name: nameOf(manager), email: manager.email, active: usable(manager), accountReady: manager.passwordConfigured === true } : null, experts: active.length, workload: loads.length ? Math.round(avg(loads)) : null, stats: stats(rows), services: p.services, specializations: p.specializations }
    return detail ? { ...base, team: team.map((u) => poles.memberOut(u)), history: [...(p.history || [])].reverse(), missions: rows.map((m) => row(m)), tasks: db.missionTasks.filter((t) => t.poleId === p.id && t.status !== 'annulee' && rows.some((m) => m.id === t.missionId)).map(taskOut), deliverables: db.missionDeliverables.filter((d) => rows.some((m) => m.id === d.missionId) && !['remplace', 'retire'].includes(d.status)).map((d) => ({ ...deliverableOut(d, true), missionTitle: db.missions.find((m) => m.id === d.missionId)?.title })), expertStats: team.map((u) => ({ id: u.id, name: nameOf(u), ...expertStats(u.id) })) } : base
  }
  function expertStats(userId) {
    const tasks = db.missionTasks.filter((t) => t.assigneeIds.includes(userId) && t.status !== 'annulee'), done = tasks.filter((t) => t.status === 'validee'), dated = done.filter((t) => t.dueDate && t.completedAt), logged = db.missionTasks.flatMap((t) => t.time || []).filter((x) => x.userId === userId)
    return { missions: missions().filter((m) => m.team?.expertIds.includes(userId) && !PREPARATION.has(m.state)).length, tasks: tasks.length, completed: done.length, onTimeRate: rate(dated.filter((t) => t.completedAt.slice(0, 10) <= t.dueDate).length, dated.length), proposals: db.missionProposals.filter((p) => p.submittedBy === userId).length, awaiting: tasks.filter((t) => t.status === 'a_valider').length, corrections: tasks.filter((t) => t.status === 'corrections').length, estimatedHours: tasks.reduce((n, t) => n + (t.estimateHours || 0) / (t.assigneeIds.length || 1), 0), actualHours: Math.round(logged.reduce((n, x) => n + x.hours, 0) * 10) / 10, workload: poles.workload(userId).percent }
  }
  function globalStats(rows) {
    const sent = db.missionQuotes.filter((q) => q.sentAt && rows.some((m) => m.id === q.missionId)), custom = rows.filter((m) => m.source === 'CUSTOM'), offerIds = [...new Set(rows.filter((m) => m.source === 'OFFER').map((m) => m.offerRecordId))]
    return { ...stats(rows), included: rows.filter((m) => m.source === 'OFFER').length, custom: custom.length, requests: custom.filter((m) => ['demande_recue', 'en_etude', 'infos_demandees'].includes(m.state)).length, quotesSent: sent.length, quotesAccepted: sent.filter((q) => q.status === 'accepte').length, quotesWaiting: sent.filter((q) => q.status === 'envoye').length, depositsWaiting: custom.filter((m) => m.state === 'attente_acompte').length, activeCustom: custom.filter((m) => !CLOSED.has(m.state) && !PREPARATION.has(m.state)).length, activeOffers: offerIds.filter((id) => db.offers.find((o) => o.id === id)?.status === 'actif').length, offerCompletion: offerIds.length ? Math.floor(avg(offerIds.map(offerProgress))) : null, byPole: db.poles.map((p) => ({ id: p.id, name: p.name, count: rows.filter((m) => polesOf(m).includes(p.id) && !CLOSED.has(m.state)).length })) }
  }
  return { row, internal, outside, forViewer, clientHome, offerProgress, poleOut, stats, globalStats, expertStats, taskOut, proposalOut, deliverableOut, fileOut, overdue, taskLate, quoteOut, AVAILABILITY }
}
