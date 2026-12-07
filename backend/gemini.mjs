/*
 * Google Gemini (texte) côté serveur uniquement. La clé ne quitte jamais ce module et n'apparaît dans aucun journal.
 * API : POST {base}/v1beta/models/{model}:generateContent, en-tête x-goog-api-key.
 * Sortie JSON structurée : generationConfig.responseMimeType = application/json + responseJsonSchema.
 *
 * Robustesse (niveau gratuit uniquement, aucun fournisseur payant, aucun modèle local) :
 *  - délai par appel : GEMINI_TIMEOUT_MS (180 s par défaut, 180 s maximum) ;
 *  - chaque statut HTTP (400, 401, 403, 404, 429, 500, 503) a son propre code d'erreur ;
 *  - nouvelles tentatives limitées avec attente exponentielle, seulement sur erreur passagère (500, 503, réseau, quota minute) ;
 *  - repli sur un autre modèle Gemini gratuit (GEMINI_FALLBACK_MODELS) si le modèle configuré est saturé, introuvable ou trop lent ;
 *  - cadence limitée par modèle (GEMINI_RPM) et pause imposée après un refus de quota, pour respecter le niveau gratuit ;
 *  - journal de chaque appel : modèle, statut HTTP, durée, code et message réel du fournisseur (clé masquée).
 */
/** Modèle stable avec niveau gratuit, recommandé par Google pour les nouveaux projets. */
export const DEFAULT_GEMINI_MODEL = 'gemini-3.5-flash-lite'
const MAX_TIMEOUT_MS = 180_000
const MAX_ATTEMPTS_PER_MODEL = 3
const MODEL_RE = /^[a-z0-9][a-z0-9.\-]{1,80}$/i

const httpError = (status, message, code, extra = {}) => Object.assign(new Error(message), { status, code, ...extra })
const sleep = (ms) => new Promise((done) => setTimeout(done, ms))
const intEnv = (name, fallback, min, max) => { const n = Number.parseInt(process.env[name] || '', 10); return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback }

export function geminiConfig() {
  const key = (process.env.GEMINI_API_KEY || '').trim()
  const raw = (process.env.GEMINI_MODEL || '').trim() || DEFAULT_GEMINI_MODEL
  const model = MODEL_RE.test(raw) ? raw : DEFAULT_GEMINI_MODEL
  const listed = (process.env.GEMINI_FALLBACK_MODELS ?? DEFAULT_GEMINI_MODEL).split(',').map((item) => item.trim()).filter((item) => MODEL_RE.test(item))
  const fallbacks = [...new Set(listed)].filter((item) => item !== model).slice(0, 3)
  return { configured: Boolean(key), model, fallbacks, timeoutMs: intEnv('GEMINI_TIMEOUT_MS', MAX_TIMEOUT_MS, 5_000, MAX_TIMEOUT_MS), rpm: intEnv('GEMINI_RPM', 10, 1, 60) }
}

/* ---------- Journal (sans secret) ---------- */
function scrub(value) {
  const key = (process.env.GEMINI_API_KEY || '').trim()
  let out = String(value || '').replace(/AIza[0-9A-Za-z_\-]{20,}/g, '[clé masquée]').replace(/([?&]key=)[^&\s]+/gi, '$1[masquée]')
  if (key.length >= 8) out = out.split(key).join('[clé masquée]')
  return out.replace(/\s+/g, ' ').trim().slice(0, 400)
}
function log(entry) {
  console.log(`[gemini] ${JSON.stringify({ at: new Date().toISOString(), ...entry })}`)
}

/* ---------- Cadence du niveau gratuit ---------- */
const recentCalls = new Map() // modèle -> horodatages des appels de la dernière minute
const cooldownUntil = new Map() // modèle -> fin de la pause imposée après un 429
async function respectQuota(model, rpm, onWait, noWait = false) {
  const pause = (cooldownUntil.get(model) || 0) - Date.now()
  if (pause > 60_000) throw httpError(429, `quota Gemini atteint pour ${model} (niveau gratuit) : réessayez dans ${Math.ceil(pause / 60_000)} min`, 'QUOTA', { retryable: false, providerStatus: 429 })
  const waitOrThrow = async (wait) => {
    if (noWait) throw httpError(429, `cadence du niveau gratuit Gemini atteinte : nouvel essai dans ${Math.ceil(wait / 1000)} s`, 'QUOTA', { retryable: true, retryMs: wait, providerStatus: null, model, local: true })
    onWait?.(wait)
    await sleep(wait)
  }
  if (pause > 0) await waitOrThrow(pause)
  for (;;) {
    const now = Date.now()
    const calls = (recentCalls.get(model) || []).filter((at) => now - at < 60_000)
    if (calls.length < rpm) { calls.push(now); recentCalls.set(model, calls); return }
    await waitOrThrow(60_000 - (now - calls[0]) + 50)
  }
}
/** Délai demandé par Google (RetryInfo) et nature du quota (minute ou journée). */
function quotaDetails(body) {
  const details = Array.isArray(body?.error?.details) ? body.error.details : []
  const retry = details.find((item) => String(item?.['@type'] || '').includes('RetryInfo'))?.retryDelay
  const retryMs = typeof retry === 'string' && /^\d+(\.\d+)?s$/.test(retry) ? Math.ceil(Number.parseFloat(retry) * 1000) : null
  const ids = details.flatMap((item) => (Array.isArray(item?.violations) ? item.violations : [])).map((v) => String(v?.quotaId || v?.quotaMetric || ''))
  return { retryMs, daily: ids.some((id) => /PerDay|per_day/i.test(id)) }
}

/* ---------- Erreurs du fournisseur, une par statut ---------- */
function providerError(status, body, model) {
  const reason = String(body?.error?.status || '')
  const message = scrub(body?.error?.message)
  const base = { providerStatus: status, providerReason: reason || null, providerMessage: message || null, model }
  if (status === 400) {
    if (/API key|API_KEY_INVALID/i.test(message) || /API_KEY/i.test(JSON.stringify(body?.error?.details || ''))) return httpError(503, 'clé Gemini refusée : vérifiez GEMINI_API_KEY', 'PROVIDER_AUTH', { ...base, retryable: false, fallback: false })
    if (reason === 'FAILED_PRECONDITION') return httpError(503, 'Gemini indisponible pour ce projet ou cette région (niveau gratuit)', 'PROVIDER_PRECONDITION', { ...base, retryable: false, fallback: false })
    return httpError(502, 'Gemini a refusé la requête (paramètres invalides)', 'PROVIDER_REJECTED', { ...base, retryable: false, fallback: true })
  }
  if (status === 401) return httpError(503, 'authentification Gemini refusée : vérifiez GEMINI_API_KEY', 'PROVIDER_AUTH', { ...base, retryable: false, fallback: false })
  if (status === 403) return httpError(503, 'accès Gemini interdit : clé restreinte ou API non activée sur le projet Google', 'PROVIDER_FORBIDDEN', { ...base, retryable: false, fallback: false })
  if (status === 404) return httpError(503, `modèle Gemini « ${model} » introuvable : vérifiez GEMINI_MODEL`, 'PROVIDER_MODEL', { ...base, retryable: false, fallback: true })
  if (status === 429 || reason === 'RESOURCE_EXHAUSTED') {
    const { retryMs, daily } = quotaDetails(body)
    return httpError(429, daily ? `quota journalier Gemini atteint pour ${model} (niveau gratuit) : réessayez demain` : 'quota Gemini atteint (niveau gratuit) : réessayez plus tard', 'QUOTA', { ...base, providerStatus: 429, retryable: !daily && retryMs !== null && retryMs <= 30_000, retryMs, daily, fallback: true })
  }
  if (status === 503) return httpError(503, `Gemini est saturé (modèle ${model}) : réessayez dans un instant`, 'PROVIDER_OVERLOADED', { ...base, retryable: true, fallback: true })
  if (status >= 500) return httpError(502, 'erreur interne de Gemini', 'PROVIDER_ERROR', { ...base, retryable: true, fallback: true })
  return httpError(502, `réponse Gemini inattendue (HTTP ${status})`, 'PROVIDER_UNEXPECTED', { ...base, retryable: false, fallback: false })
}

/** Attente exponentielle avec gigue : 2 s, 4 s, 8 s… plafonnée. */
const backoff = (attempt, hint) => Math.min(30_000, Math.max(hint || 0, 2000 * 2 ** attempt) + Math.floor(Math.random() * 500))

/**
 * Envoi + lecture complète de la réponse sous une échéance stricte. La minuterie est la nôtre (setTimeout actif) et
 * la course rejette même si fetch ou la lecture du corps ignoraient l'annulation : un appel ne peut plus rester bloqué.
 * `signal` (facultatif) permet d'annuler depuis l'extérieur (bouton « Annuler »).
 */
async function exchange({ url, init, timeout, signal, model, started }) {
  const controller = new AbortController()
  const onCancel = () => controller.abort(new Error('cancelled'))
  if (signal?.aborted) onCancel()
  signal?.addEventListener('abort', onCancel, { once: true })
  let timer
  const deadline = new Promise((_, reject) => {
    timer = setTimeout(() => {
      controller.abort(new Error('deadline'))
      reject(httpError(504, `Gemini ne répond pas (délai de ${Math.round(timeout / 1000)} s dépassé, modèle ${model})`, 'PROVIDER_TIMEOUT', { model, providerStatus: null, retryable: true, fallback: true, durationMs: Date.now() - started }))
    }, timeout)
  })
  const work = (async () => {
    const response = await fetch(url, { ...init, signal: controller.signal })
    const data = await response.json().catch(() => null)
    return { response, data }
  })()
  work.catch(() => {}) // la course peut finir avant : pas de rejet non géré
  try {
    return await Promise.race([work, deadline])
  } catch (error) {
    if (error?.code) throw error
    if (signal?.aborted) throw httpError(499, 'génération annulée', 'CANCELLED', { model, providerStatus: null, retryable: false, fallback: false, durationMs: Date.now() - started })
    throw httpError(504, 'service Gemini injoignable', 'PROVIDER_UNREACHABLE', { model, providerStatus: null, providerMessage: scrub(error?.cause?.code || error?.message), retryable: true, fallback: true, durationMs: Date.now() - started })
  } finally {
    clearTimeout(timer)
    signal?.removeEventListener('abort', onCancel)
  }
}

async function callModel({ base, key, model, body, timeoutMs, budgetEnd, signal }) {
  const started = Date.now()
  const timeout = Math.max(1000, Math.min(timeoutMs, budgetEnd - started))
  const { response, data } = await exchange({ url: `${base}/v1beta/models/${encodeURIComponent(model)}:generateContent`, init: { method: 'POST', headers: { 'x-goog-api-key': key, 'content-type': 'application/json' }, body }, timeout, signal, model, started })
  const durationMs = Date.now() - started
  if (!response.ok) throw Object.assign(providerError(response.status, data, model), { durationMs })
  if (data?.promptFeedback?.blockReason) throw httpError(422, 'Gemini a bloqué cette demande : reformulez les informations', 'BLOCKED', { model, providerStatus: 200, providerReason: data.promptFeedback.blockReason, retryable: false, fallback: false, durationMs })
  const candidate = data?.candidates?.[0]
  const text = (candidate?.content?.parts || []).map((part) => (typeof part?.text === 'string' && !part.thought ? part.text : '')).join('')
  if (!text) throw httpError(502, candidate?.finishReason === 'SAFETY' ? 'Gemini a bloqué le résultat pour raison de sécurité' : 'Gemini n’a renvoyé aucun contenu', 'EMPTY', { model, providerStatus: 200, providerReason: candidate?.finishReason || null, retryable: candidate?.finishReason !== 'SAFETY', fallback: false, durationMs })
  try {
    return { value: JSON.parse(text.replace(/^```(?:json)?\s*|\s*```$/g, '')), finishReason: candidate?.finishReason || null, usage: data?.usageMetadata || null, durationMs }
  } catch {
    throw httpError(502, candidate?.finishReason === 'MAX_TOKENS' ? 'réponse Gemini tronquée : réessayez' : 'réponse Gemini illisible', 'INVALID_OUTPUT', { model, providerStatus: 200, providerReason: candidate?.finishReason || null, retryable: true, fallback: true, durationMs })
  }
}

/**
 * Génère un objet JSON conforme au schéma. Ne renvoie jamais de contenu inventé en cas d'échec : l'appelant reçoit
 * une erreur portant `diagnostics` (modèles essayés, statuts HTTP, durées, message réel du fournisseur).
 * `onProgress({ model, attempt, phase, waitMs })` permet d'afficher l'étape réelle ; `budgetMs` borne la durée totale.
 */
export async function geminiJson({ system, prompt, schema, maxOutputTokens = 4096, onProgress, budgetMs = 170_000, label = 'generation', maxAttempts = MAX_ATTEMPTS_PER_MODEL, useFallbacks = true, timeoutMs: timeoutOverride, signal, noQuotaWait = false }) {
  const key = (process.env.GEMINI_API_KEY || '').trim()
  if (!key) throw httpError(503, 'Le service IA n’est pas encore configuré. Veuillez contacter votre administrateur.', 'NOT_CONFIGURED')
  const config = geminiConfig()
  const { model: primary, rpm } = config
  const fallbacks = useFallbacks ? config.fallbacks : []
  const timeoutMs = timeoutOverride ? Math.max(1000, Math.min(timeoutOverride, MAX_TIMEOUT_MS)) : config.timeoutMs
  const base = (process.env.GEMINI_API_BASE || 'https://generativelanguage.googleapis.com').replace(/\/$/, '')
  const body = JSON.stringify({
    systemInstruction: { parts: [{ text: system }] },
    contents: [{ role: 'user', parts: [{ text: prompt }] }],
    generationConfig: { responseMimeType: 'application/json', responseJsonSchema: schema, maxOutputTokens },
  })
  const started = Date.now()
  const budgetEnd = started + budgetMs
  const attempts = []
  const diagnostics = () => ({ configuredModel: primary, attempts, totalMs: Date.now() - started, promptChars: prompt.length + system.length })
  let last = null
  for (const model of [primary, ...fallbacks]) {
    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      if (Date.now() > budgetEnd - 2000) break
      try {
        await respectQuota(model, rpm, (waitMs) => onProgress?.({ model, attempt: attempt + 1, phase: 'quota-wait', waitMs }), noQuotaWait)
      } catch (error) {
        attempts.push({ model, attempt: attempt + 1, status: error.providerStatus ?? null, code: error.code, ms: 0, message: error.message })
        last = error
        break
      }
      onProgress?.({ model, attempt: attempt + 1, phase: 'request', fallback: model !== primary })
      try {
        const result = await callModel({ base, key, model, body, timeoutMs, budgetEnd, signal })
        attempts.push({ model, attempt: attempt + 1, status: 200, code: 'OK', ms: result.durationMs })
        log({ label, model, configuredModel: primary, status: 200, durationMs: result.durationMs, attempt: attempt + 1, outputTokens: result.usage?.candidatesTokenCount ?? null, finishReason: result.finishReason })
        return { value: result.value, model, finishReason: result.finishReason, fallbackFrom: model !== primary ? primary : null, diagnostics: diagnostics() }
      } catch (error) {
        last = error
        attempts.push({ model, attempt: attempt + 1, status: error.providerStatus ?? null, code: error.code, ms: error.durationMs ?? null, message: error.providerMessage || error.message })
        log({ label, model, configuredModel: primary, status: error.providerStatus ?? null, code: error.code, durationMs: error.durationMs ?? null, attempt: attempt + 1, reason: error.providerReason || null, providerMessage: error.providerMessage || error.message })
        if (error.code === 'QUOTA' && error.retryMs) cooldownUntil.set(model, Date.now() + (error.daily ? 3_600_000 : error.retryMs))
        if (error.code === 'CANCELLED') { error.diagnostics = diagnostics(); throw error }
        if (!error.retryable || attempt === maxAttempts - 1) break
        const waitMs = backoff(attempt, error.retryMs)
        if (Date.now() + waitMs > budgetEnd - 5000) break
        onProgress?.({ model, attempt: attempt + 1, phase: 'retry-wait', waitMs, code: error.code })
        await sleep(waitMs)
      }
    }
    if (last && last.fallback === false) break
  }
  const error = last || httpError(504, 'Gemini ne répond pas dans le délai imparti', 'PROVIDER_TIMEOUT')
  error.diagnostics = diagnostics()
  throw error
}
