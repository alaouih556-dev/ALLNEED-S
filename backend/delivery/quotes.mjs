import { isCreative, setChoice } from './catalog.mjs'
import { PREPARATION } from './states.mjs'
import { day, fail, list, newId, nowIso, number, round2, text, today } from './context.mjs'
import { safeUrl } from './files.mjs'

export const PAYMENT_METHODS = ['especes', 'virement', 'cheque', 'carte', 'autre']
const dh = (n) => `${String(n).replace('.', ',')}${n ? ' MAD' : ''}`

/** Demandes hors offre, devis versionnés et acomptes. */
export function createQuotes(ctx, { saveDb, audit }) {
  const { db, log, move, notify, managers, clients, experts, poleLeads, nameOf, orgById } = ctx
  const quotesOf = (m) => db.missionQuotes.filter((q) => q.missionId === m.id).sort((a, b) => a.version - b.version)
  const latest = (m) => quotesOf(m).at(-1) || null
  const accepted = (m) => quotesOf(m).findLast((q) => q.status === 'accepte') || null
  const paymentsOf = (m) => db.missionPayments.filter((p) => p.missionId === m.id)

  /** Situation financière : indépendante de l'exécution, jamais modifiée par la clôture. */
  function finance(m) {
    const quote = accepted(m)
    if (!quote) return null
    const rows = paymentsOf(m), sum = (status) => round2(rows.filter((p) => p.status === status).reduce((n, p) => n + p.amount, 0))
    const paid = sum('confirme'), pending = sum('enregistre'), deposit = quote.depositAmount
    const status = paid >= quote.total ? 'solde' : paid >= deposit && deposit > 0 ? 'acompte_recu' : paid > 0 ? 'partiel' : pending > 0 ? 'a_confirmer' : 'attendu'
    return { quoteId: quote.id, reference: quote.reference, version: quote.version, total: quote.total, deposit, paid, pending, remaining: round2(Math.max(0, quote.total - paid)), depositReached: paid >= deposit, status, instructions: quote.paymentConditions }
  }

  /* ---------- Demande ---------- */
  function requestFrom(body) {
    const links = (Array.isArray(body.links) ? body.links : []).slice(0, 10).filter(Boolean).map(safeUrl)
    return {
      title: text(body.title, 160, 'intitulé', true), description: text(body.description, 5000, 'description', true),
      request: { domain: text(body.domain, 120, 'domaine'), objectives: text(body.objectives, 3000, 'objectifs'), outcome: text(body.outcome, 3000, 'résultat souhaité'), wishedDate: day(body.wishedDate, 'date souhaitée', { future: true }), budget: number(body.budget, 'budget', { max: 1e9 }), links, instructions: text(body.instructions, 3000, 'instructions') },
    }
  }
  function createCustom(user, orgId, body, { state = 'demande_recue', extra = {}, byClient = false } = {}) {
    const values = requestFrom(body), key = text(body.key, 80, 'identifiant de la demande')
    const same = key && db.missions.find((m) => m.orgId === orgId && m.requestKey === key)
    if (same) return same
    const now = nowIso()
    const m = {
      id: newId('mis'), orgId, source: 'CUSTOM', offerRecordId: null, offerCode: null, templateId: null, axisKey: null, title: values.title, description: values.description, objectives: values.request.objectives, request: values.request, requestKey: key || null,
      state, status: 'a_faire', phase: 'propositions', poleId: null, collaboratingPoleIds: [], team: { expertIds: [], primaryExpertId: null }, assignments: [], priority: 'normale', weight: 1, dueDate: values.request.wishedDate, instructions: '', validation: '',
      deliverables: [], documents: [], clientFeedback: null, finalizationRequired: true, requestedBy: user.id, requestedByName: nameOf(user), createdAt: now, updatedAt: now, stateSince: now, completedAt: null, ...extra,
    }
    if (m.state === 'a_planifier') setChoice(m, isCreative(m.poleId))
    db.missions.push(m)
    log(m, 'demande', byClient ? 'Demande envoyée' : 'Mission personnalisée créée', user, { client: true })
    if (byClient) notify(managers(orgId), m, 'request', 'Nouvelle demande de mission', `${orgById(orgId)?.name || ''} demande « ${m.title} ».`, { by: user })
    audit('mission.custom.create', { by: user.id, org: orgId, mission: m.id })
    return m
  }
  const requirePreparation = (m) => { if (m.source !== 'CUSTOM' || m.coverage) fail(409, 'les missions incluses n’ont pas de devis', 'NO_QUOTE_NEEDED'); if (['terminee', 'annulee'].includes(m.state)) fail(409, 'cette mission est clôturée', 'MISSION_CLOSED') }

  /* ---------- Devis ---------- */
  function reference() {
    const year = today().slice(0, 4), prefix = `DEV-${year}-`
    const last = db.missionQuotes.reduce((n, q) => (q.reference.startsWith(prefix) ? Math.max(n, Number(q.reference.slice(prefix.length)) || 0) : n), 0)
    return prefix + String(last + 1).padStart(4, '0')
  }
  function quoteFrom(body, base) {
    const pick = (key, read, fallback) => (body[key] === undefined ? base?.[key] ?? fallback : read(body[key]))
    const items = pick('items', (rows) => {
      if (!Array.isArray(rows) || !rows.length || rows.length > 60) fail(400, 'ajoutez au moins une ligne au devis')
      return rows.map((r, i) => ({ label: text(r?.label, 300, `ligne ${i + 1}`, true), quantity: number(r?.quantity, `quantité, ligne ${i + 1}`, { min: .01, max: 100000 }) ?? 1, unitPrice: number(r?.unitPrice, `prix, ligne ${i + 1}`, { max: 1e8 }) ?? fail(400, `prix, ligne ${i + 1} : à remplir`) }))
    }, [])
    const subtotal = round2(items.reduce((n, i) => n + round2(i.quantity * i.unitPrice), 0))
    const discount = pick('discount', (v) => number(v, 'remise', { fallback: 0 }), 0), taxRate = pick('taxRate', (v) => number(v, 'taux de taxe', { max: 100, fallback: 0 }), 0)
    if (discount > subtotal) fail(400, 'la remise dépasse le sous-total')
    const taxAmount = round2((subtotal - discount) * taxRate / 100), total = round2(subtotal - discount + taxAmount)
    const depositType = pick('depositType', (v) => (['percent', 'amount'].includes(v) ? v : fail(400, 'type d’acompte invalide')), 'percent')
    const depositValue = pick('depositValue', (v) => number(v, 'acompte', { max: depositType === 'percent' ? 100 : 1e9 }) ?? fail(400, 'acompte : à remplir (0 si aucun acompte)'), null)
    const depositAmount = depositValue === null ? null : round2(depositType === 'percent' ? total * depositValue / 100 : depositValue)
    if (depositAmount > total) fail(400, 'l’acompte dépasse le total du devis')
    return {
      title: pick('title', (v) => text(v, 160, 'titre', true), ''), description: pick('description', (v) => text(v, 5000, 'description'), ''), scope: pick('scope', (v) => text(v, 6000, 'périmètre'), ''), services: pick('services', (v) => list(v, 40, 240, 'services'), []), deliverables: pick('deliverables', (v) => list(v, 40, 240, 'livrables'), []),
      items, subtotal, discount, taxRate, taxAmount, total, depositType, depositValue, depositAmount, durationDays: pick('durationDays', (v) => number(v, 'durée', { min: 1, max: 2000 }), null), deliveryDate: pick('deliveryDate', (v) => day(v, 'date de livraison'), null), validUntil: pick('validUntil', (v) => day(v, 'date de validité'), null),
      paymentConditions: pick('paymentConditions', (v) => text(v, 3000, 'conditions de paiement'), ''), terms: pick('terms', (v) => text(v, 5000, 'conditions'), ''),
    }
  }
  /** Un brouillon se modifie ; un devis envoyé ou accepté reste figé et donne une nouvelle version. */
  function saveQuote(user, m, body) {
    requirePreparation(m)
    const last = latest(m), draft = last?.status === 'brouillon' ? last : null
    if (!last && !PREPARATION.has(m.state)) fail(409, 'cette mission n’a pas de devis')
    if (last?.status === 'envoye' && !body.revise) fail(409, 'ce devis est envoyé : créez une nouvelle version pour le modifier', 'QUOTE_LOCKED')
    if (last?.status === 'accepte' && !body.revise) fail(409, 'ce devis est accepté : créez une nouvelle version, le client devra l’accepter à nouveau', 'QUOTE_LOCKED')
    const base = last || { title: m.title, description: m.description, deliverables: m.deliverables }
    const values = quoteFrom(body, base), now = nowIso()
    let quote = draft
    if (draft) Object.assign(draft, values, { updatedAt: now })
    else {
      quote = { id: newId('dvs'), missionId: m.id, orgId: m.orgId, reference: last?.reference || reference(), version: (last?.version || 0) + 1, status: 'brouillon', ...values, createdBy: user.id, createdByName: nameOf(user), createdAt: now, updatedAt: now, sentAt: null }
      db.missionQuotes.push(quote)
      log(m, 'devis', quote.version > 1 ? 'Nouvelle version du devis' : 'Devis créé', user, { note: `${quote.reference} v${quote.version}`, finance: true, entity: quote.id })
    }
    if (['demande_recue', 'en_etude', 'infos_demandees', 'devis_modification', 'devis_refuse'].includes(m.state)) move(m, 'devis_preparation', user)
    saveDb(db); audit('quote.save', { by: user.id, mission: m.id, quote: quote.id, version: quote.version })
    return quote
  }
  function sendQuote(user, m) {
    requirePreparation(m)
    const q = latest(m)
    if (!q) fail(409, 'préparez d’abord un devis')
    if (q.status === 'envoye') return
    if (q.status !== 'brouillon') fail(409, 'créez une nouvelle version avant d’envoyer')
    if (!q.items.length || !q.scope || q.depositAmount === null) fail(400, 'complétez le périmètre, les lignes et l’acompte avant d’envoyer')
    if (q.validUntil && q.validUntil < today()) fail(400, 'la date de validité est dépassée')
    for (const old of quotesOf(m)) if (old !== q && ['envoye', 'modification'].includes(old.status)) old.status = 'remplace'
    q.status = 'envoye'; q.sentAt = nowIso(); q.sentBy = user.id
    if (PREPARATION.has(m.state)) move(m, 'devis_envoye', user, `${q.reference} v${q.version}`)
    log(m, 'devis', 'Devis envoyé', user, { note: `${q.reference} v${q.version} : ${dh(q.total)}`, client: true, finance: true, entity: q.id })
    notify(clients(m), m, 'quote_sent', q.version > 1 ? 'Votre devis est mis à jour' : 'Votre devis est disponible', `Le devis ${q.reference} pour « ${m.title} » attend votre réponse.`)
    saveDb(db); audit('quote.send', { by: user.id, mission: m.id, quote: q.id })
  }
  function answerQuote(user, m, quoteId, decision, note) {
    const q = quotesOf(m).find((x) => x.id === quoteId && x.sentAt)
    if (!q) fail(404, 'devis introuvable')
    if (decision === 'accept' && q.status === 'accepte') return
    if (q !== quotesOf(m).filter((x) => x.sentAt).at(-1) || q.status !== 'envoye') fail(409, 'ce devis n’attend plus de réponse', 'QUOTE_NOT_OPEN')
    const ref = `${q.reference} v${q.version}`, preparing = PREPARATION.has(m.state), reason = decision === 'accept' ? '' : text(note, 3000, 'votre message', true)
    if (decision === 'accept') {
      if (q.validUntil && q.validUntil < today()) fail(409, 'ce devis n’est plus valable : demandez une mise à jour', 'QUOTE_EXPIRED')
      for (const old of quotesOf(m)) if (old !== q && old.status === 'accepte') old.status = 'remplace'
      Object.assign(q, { status: 'accepte', acceptedAt: nowIso(), acceptedBy: user.id, acceptedByName: nameOf(user) })
      m.quoteId = q.id
      if (preparing) Object.assign(m, { title: q.title, deliverables: [...q.deliverables], dueDate: q.deliveryDate || m.dueDate, durationDays: q.durationDays || m.durationDays || null })
      log(m, 'devis', 'Devis accepté', user, { note: `${ref} : ${dh(q.total)}`, client: true, finance: true, entity: q.id })
      if (preparing) { move(m, 'devis_accepte', user); q.depositAmount > 0 ? move(m, 'attente_acompte', user) : move(m, 'a_planifier', user, 'Aucun acompte demandé'); unlock(m, user) }
      notify(managers(m.orgId), m, 'quote_accepted', 'Devis accepté', `${orgById(m.orgId)?.name || ''} accepte ${ref} (${dh(q.total)}).${q.depositAmount ? ` Acompte attendu : ${dh(q.depositAmount)}.` : ''}`)
    } else {
      const refuse = decision === 'refuse'
      Object.assign(q, { status: refuse ? 'refuse' : 'modification', answeredAt: nowIso(), answeredBy: user.id, answer: reason })
      if (preparing) move(m, refuse ? 'devis_refuse' : 'devis_modification', user)
      log(m, 'devis', refuse ? 'Devis refusé' : 'Modification du devis demandée', user, { note: `${ref} : ${reason}`, client: true, finance: true, entity: q.id })
      notify(managers(m.orgId), m, refuse ? 'quote_refused' : 'quote_change', refuse ? 'Devis refusé' : 'Modification du devis demandée', `${orgById(m.orgId)?.name || ''} : ${reason}`)
    }
    saveDb(db); audit(`quote.${decision}`, { by: user.id, mission: m.id, quote: q.id, version: q.version })
  }

  /* ---------- Paiements ---------- */
  function recordPayment(user, m, body) {
    const f = finance(m)
    if (!f) fail(409, 'le devis doit être accepté avant tout paiement', 'QUOTE_REQUIRED')
    const key = text(body.key, 80, 'identifiant du paiement', true)
    if (paymentsOf(m).some((p) => p.key === key)) return
    const amount = number(body.amount, 'montant', { min: .01 }) ?? fail(400, 'montant : à remplir')
    if (amount > round2(f.remaining - f.pending)) fail(400, `le montant dépasse le reste à payer (${dh(round2(f.remaining - f.pending))})`)
    if (!PAYMENT_METHODS.includes(body.method)) fail(400, 'mode de paiement invalide')
    const evidence = body.evidenceFileId ? db.missionFiles.find((x) => x.id === body.evidenceFileId && x.missionId === m.id && x.purpose === 'evidence') || fail(400, 'justificatif introuvable') : null
    const p = { id: newId('mpy'), missionId: m.id, orgId: m.orgId, quoteId: f.quoteId, key, amount, currency: 'MAD', method: body.method, paidAt: day(body.paidAt, 'date du paiement', { past: true }) || fail(400, 'date du paiement : à remplir'), reference: text(body.reference, 160, 'référence'), note: text(body.note, 1000, 'note'), evidenceFileId: evidence?.id || null, status: 'enregistre', recordedBy: user.id, recordedByName: nameOf(user), recordedAt: nowIso() }
    db.missionPayments.push(p)
    log(m, 'paiement', 'Paiement enregistré', user, { note: `${dh(amount)}, à confirmer`, finance: true, entity: p.id })
    notify(managers(m.orgId), m, 'payment_recorded', 'Paiement enregistré', `${orgById(m.orgId)?.name || ''} : ${dh(amount)} pour « ${m.title} », à confirmer.`, { by: user })
    saveDb(db); audit('mission.payment.record', { by: user.id, mission: m.id, payment: p.id, amount })
  }
  function settlePayment(user, m, paymentId, decision, note) {
    const p = paymentsOf(m).find((x) => x.id === paymentId) || fail(404, 'paiement introuvable')
    if (p.status === (decision === 'confirm' ? 'confirme' : 'rejete')) return
    if (p.status !== 'enregistre') fail(409, 'ce paiement est déjà traité')
    if (decision === 'confirm') Object.assign(p, { status: 'confirme', confirmedAt: nowIso(), confirmedBy: user.id, confirmedByName: nameOf(user) })
    else Object.assign(p, { status: 'rejete', rejectedAt: nowIso(), rejectedBy: user.id, rejectReason: text(note, 1000, 'motif', true) })
    const f = finance(m)
    log(m, 'paiement', decision === 'confirm' ? 'Paiement confirmé' : 'Paiement rejeté', user, { note: `${dh(p.amount)}${f ? `, reste ${dh(f.remaining)}` : ''}`, client: decision === 'confirm', finance: true, entity: p.id })
    if (decision === 'confirm') {
      notify(managers(m.orgId), m, 'payment_confirmed', 'Paiement confirmé', `${orgById(m.orgId)?.name || ''} : ${dh(p.amount)} pour « ${m.title} ».`, { by: user })
      notify(clients(m), m, 'payment_confirmed', 'Paiement confirmé', `Votre paiement de ${dh(p.amount)} pour « ${m.title} » est confirmé.`)
      if (m.state === 'attente_acompte') unlock(m, user)
    }
    saveDb(db); audit(`mission.payment.${decision}`, { by: user.id, mission: m.id, payment: p.id, amount: p.amount })
  }
  /** Ouvre l'exécution dès que l'acompte confirmé est atteint, et prévient l'équipe déjà choisie. */
  function unlock(m, user) {
    if (m.state === 'attente_acompte') {
      if (!finance(m)?.depositReached) return
      move(m, 'acompte_confirme', user, '', { client: true }); move(m, 'a_planifier', user)
    }
    if (m.state !== 'a_planifier') return
    if (m.poleId && m.needsChoice === undefined) setChoice(m, isCreative(m.poleId))
    if (m.team.expertIds.length) {
      move(m, 'experts_affectes', user)
      notify(experts(m), m, 'assigned', 'Nouvelle mission', `« ${m.title} » vous est confiée.`, { important: true, role: 'Expert' })
    }
    notify(poleLeads(m), m, 'department', 'Mission prête à démarrer', `« ${m.title} » : l’acompte est confirmé, vous pouvez la démarrer.`, { important: true, role: 'Responsable de pôle' })
  }
  function requestInfo(user, m, question) {
    if (m.infoRequest?.open) fail(409, 'une demande d’informations est déjà en attente')
    m.infoRequest = { open: true, question: text(question, 3000, 'votre question', true), at: nowIso(), byUserId: user.id, resume: m.state }
    if (['demande_recue', 'en_etude', 'devis_preparation'].includes(m.state)) move(m, 'infos_demandees', user)
    log(m, 'informations', 'Informations demandées', user, { note: m.infoRequest.question, client: true })
    notify(clients(m), m, 'info_requested', 'Une précision est nécessaire', `« ${m.title} » : ${m.infoRequest.question}`)
    saveDb(db)
  }
  function answerInfo(user, m, answer) {
    if (!m.infoRequest?.open) fail(409, 'aucune information n’est demandée')
    const reply = text(answer, 5000, 'votre réponse', true)
    ;(m.infoAnswers ||= []).push({ question: m.infoRequest.question, answer: reply, at: nowIso(), byName: nameOf(user) })
    m.infoRequest = { ...m.infoRequest, open: false, answeredAt: nowIso() }
    if (m.state === 'infos_demandees') move(m, latest(m)?.status === 'brouillon' ? 'devis_preparation' : 'en_etude', user)
    log(m, 'informations', 'Réponse du client', user, { note: reply, client: true })
    notify([...managers(m.orgId), ...(ctx.executing(m) ? [...poleLeads(m), ...experts(m)] : [])], m, 'info_received', 'Informations reçues', `${orgById(m.orgId)?.name || ''} a répondu pour « ${m.title} ».`)
    saveDb(db)
  }
  return { quotesOf, latest, accepted, paymentsOf, finance, createCustom, saveQuote, sendQuote, answerQuote, recordPayment, settlePayment, requestInfo, answerInfo }
}
