/*
 * Google Gemini (texte) côté serveur uniquement. La clé ne quitte jamais ce module.
 * API : POST {base}/v1beta/models/{model}:generateContent, en-tête x-goog-api-key.
 * Sortie JSON structurée : generationConfig.responseMimeType = application/json + responseJsonSchema.
 * Aucun basculement automatique vers une offre payante : un quota épuisé renvoie une erreur claire.
 */
const TIMEOUT_MS = 60_000
/** Modèle stable avec niveau gratuit, recommandé par Google pour les nouveaux projets (documentation consultée le 28/11/2026). */
export const DEFAULT_GEMINI_MODEL = 'gemini-3.5-flash-lite'

const httpError = (status, message, code) => Object.assign(new Error(message), { status, code })

export function geminiConfig() {
  const key = (process.env.GEMINI_API_KEY || '').trim()
  const model = (process.env.GEMINI_MODEL || '').trim() || DEFAULT_GEMINI_MODEL
  return { configured: Boolean(key), model: /^[a-z0-9][a-z0-9.\-]{1,80}$/i.test(model) ? model : DEFAULT_GEMINI_MODEL }
}

function providerError(status, body) {
  const reason = String(body?.error?.status || '')
  if (status === 429 || reason === 'RESOURCE_EXHAUSTED') return httpError(429, 'quota Gemini atteint (niveau gratuit) : réessayez plus tard', 'QUOTA')
  if (status === 400 && /API key/i.test(String(body?.error?.message || ''))) return httpError(503, 'clé Gemini refusée : vérifiez GEMINI_API_KEY', 'PROVIDER_AUTH')
  if (status === 401 || status === 403) return httpError(503, 'accès Gemini refusé : vérifiez la clé et le projet Google', 'PROVIDER_AUTH')
  if (status === 404) return httpError(503, 'modèle Gemini introuvable : vérifiez GEMINI_MODEL', 'PROVIDER_MODEL')
  if (status === 400) return httpError(502, 'Gemini a refusé la requête', 'PROVIDER_REJECTED')
  return httpError(503, 'service Gemini indisponible, réessayez dans un instant', 'PROVIDER_DOWN')
}

/**
 * Génère un objet JSON conforme au schéma. Une seule nouvelle tentative, uniquement sur erreur serveur passagère.
 * Ne renvoie jamais de contenu inventé en cas d'échec : l'appelant reçoit une erreur.
 */
export async function geminiJson({ system, prompt, schema, maxOutputTokens = 4096 }) {
  const key = (process.env.GEMINI_API_KEY || '').trim()
  if (!key) throw httpError(503, 'Le service IA n’est pas encore configuré. Veuillez contacter votre administrateur.', 'NOT_CONFIGURED')
  const { model } = geminiConfig()
  const base = (process.env.GEMINI_API_BASE || 'https://generativelanguage.googleapis.com').replace(/\/$/, '')
  const body = JSON.stringify({
    systemInstruction: { parts: [{ text: system }] },
    contents: [{ role: 'user', parts: [{ text: prompt }] }],
    generationConfig: { responseMimeType: 'application/json', responseJsonSchema: schema, maxOutputTokens },
  })
  let last
  for (let attempt = 0; attempt < 2; attempt++) {
    let response
    try {
      response = await fetch(`${base}/v1beta/models/${encodeURIComponent(model)}:generateContent`, { method: 'POST', headers: { 'x-goog-api-key': key, 'content-type': 'application/json' }, body, signal: AbortSignal.timeout(TIMEOUT_MS) })
    } catch (error) {
      last = httpError(504, error.name === 'TimeoutError' ? 'Gemini ne répond pas (délai dépassé)' : 'service Gemini injoignable', 'PROVIDER_DOWN')
      continue
    }
    const data = await response.json().catch(() => null)
    if (!response.ok) {
      last = providerError(response.status, data)
      if (response.status >= 500 && attempt === 0) { await new Promise((done) => setTimeout(done, 1500)); continue }
      throw last
    }
    if (data?.promptFeedback?.blockReason) throw httpError(422, 'Gemini a bloqué cette demande : reformulez les informations', 'BLOCKED')
    const candidate = data?.candidates?.[0]
    const text = (candidate?.content?.parts || []).map((part) => (typeof part?.text === 'string' && !part.thought ? part.text : '')).join('')
    if (!text) throw httpError(502, candidate?.finishReason === 'SAFETY' ? 'Gemini a bloqué le résultat pour raison de sécurité' : 'Gemini n’a renvoyé aucun contenu', 'EMPTY')
    try {
      return { value: JSON.parse(text.replace(/^```(?:json)?\s*|\s*```$/g, '')), model, finishReason: candidate?.finishReason || null }
    } catch {
      throw httpError(502, candidate?.finishReason === 'MAX_TOKENS' ? 'réponse Gemini tronquée : réessayez' : 'réponse Gemini illisible', 'INVALID_OUTPUT')
    }
  }
  throw last
}
