/*
 * Magnific (images) côté serveur, d'après la documentation officielle docs.magnific.com (consultée le 28/11/2026) :
 *  - POST /v1/ai/text-to-image : synchrone, réponse { data: [{ base64, has_nsfw }], meta }.
 *  - POST /v1/ai/text-to-image/flux-kontext-pro : asynchrone avec image de référence (URL), suivi par GET …/{task-id}.
 *  - POST /v1/ai/beta/remove-background : synchrone, formulaire image_url, liens valables 5 minutes.
 * Aucune nouvelle tentative automatique : chaque appel peut consommer des crédits.
 */
import { lookup } from 'node:dns/promises'
import { sniffImage } from './storage.mjs'
import { isPrivateIp, safeDeliveryUrl } from './websites.mjs'

const TIMEOUT_MS = 90_000
const MAX_BYTES = 30 * 1024 * 1024
/** Formats acceptés par /v1/ai/text-to-image (champ image.size). */
export const MAGNIFIC_SIZES = ['square_1_1', 'classic_4_3', 'traditional_3_4', 'widescreen_16_9', 'social_story_9_16', 'standard_3_2', 'portrait_2_3', 'horizontal_2_1', 'vertical_1_2', 'social_5_4', 'social_post_4_5']
/** Formats acceptés par Flux Kontext Pro (champ aspect_ratio). */
const KONTEXT_RATIOS = ['square_1_1', 'classic_4_3', 'traditional_3_4', 'widescreen_16_9', 'social_story_9_16', 'standard_3_2']

const httpError = (status, message, code) => Object.assign(new Error(message), { status, code })
export const magnificConfigured = () => Boolean((process.env.MAGNIFIC_API_KEY || '').trim())
const base = () => (process.env.MAGNIFIC_API_BASE || 'https://api.magnific.com').replace(/\/$/, '')

function refusal(status) {
  if (status === 401 || status === 403) return httpError(503, 'accès à l’API Magnific refusé : vérifiez la clé et le plan', 'PROVIDER_AUTH')
  if (status === 402) return httpError(402, 'crédits Magnific insuffisants', 'CREDITS')
  if (status === 400 || status === 422) return httpError(422, 'Magnific a refusé ces paramètres', 'PROVIDER_REJECTED')
  if (status === 429) return httpError(429, 'limite de requêtes Magnific atteinte, réessayez dans un instant', 'QUOTA')
  return httpError(503, 'service Magnific indisponible', 'PROVIDER_DOWN')
}

async function call(path, init = {}) {
  const key = (process.env.MAGNIFIC_API_KEY || '').trim()
  if (!key) throw httpError(503, 'Le service IA n’est pas encore configuré. Veuillez contacter votre administrateur.', 'NOT_CONFIGURED')
  let response
  try {
    response = await fetch(`${base()}${path}`, { ...init, headers: { 'x-magnific-api-key': key, accept: 'application/json', ...(init.headers || {}) }, signal: AbortSignal.timeout(TIMEOUT_MS) })
  } catch (error) {
    throw httpError(504, error.name === 'TimeoutError' ? 'Magnific ne répond pas (délai dépassé) : vérifiez vos crédits avant de relancer' : 'service Magnific injoignable', 'PROVIDER_DOWN')
  }
  const data = await response.json().catch(() => null)
  if (!response.ok) throw refusal(response.status)
  return data
}

/** Image générée à partir d'un texte. Couleurs de marque transmises via styling.colors. */
export async function textToImage({ prompt, negativePrompt, size = 'square_1_1', count = 1, colors = [] }) {
  const body = {
    prompt: String(prompt).slice(0, 3500),
    num_images: Math.min(4, Math.max(1, count)),
    image: { size: MAGNIFIC_SIZES.includes(size) ? size : 'square_1_1' },
    filter_nsfw: true,
  }
  if (negativePrompt) body.negative_prompt = String(negativePrompt).slice(0, 1500)
  const palette = colors.filter((color) => /^#[0-9a-f]{6}$/i.test(color)).slice(0, 5)
  if (palette.length) body.styling = { colors: palette.map((color) => ({ color: color.toLowerCase(), weight: 0.5 })) }
  const data = await call('/v1/ai/text-to-image', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })
  const images = (Array.isArray(data?.data) ? data.data : []).filter((item) => typeof item?.base64 === 'string' && !item.has_nsfw).map((item) => Buffer.from(item.base64, 'base64')).filter((buffer) => sniffImage(buffer))
  if (!images.length) throw httpError(502, 'Magnific n’a renvoyé aucune image exploitable', 'EMPTY')
  return images.map((buffer) => ({ buffer, ...sniffImage(buffer), width: data?.meta?.image?.width ?? null, height: data?.meta?.image?.height ?? null }))
}

/** Retouche d'une image de référence (URL https publique, par exemple un lien signé du stockage privé). */
export async function startImageEdit({ prompt, imageUrl, ratio = 'square_1_1' }) {
  const data = await call('/v1/ai/text-to-image/flux-kontext-pro', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ prompt: String(prompt).slice(0, 3500), input_image: imageUrl, aspect_ratio: KONTEXT_RATIOS.includes(ratio) ? ratio : 'square_1_1' }) })
  const taskId = data?.data?.task_id
  if (typeof taskId !== 'string' || !/^[A-Za-z0-9_-]{4,120}$/.test(taskId)) throw httpError(502, 'réponse Magnific incomplète : vérifiez vos crédits avant de relancer', 'INVALID_OUTPUT')
  return { taskId, status: String(data.data.status || 'CREATED') }
}

export async function imageEditStatus(taskId) {
  const data = await call(`/v1/ai/text-to-image/flux-kontext-pro/${encodeURIComponent(taskId)}`)
  const status = String(data?.data?.status || '').toUpperCase()
  const urls = (Array.isArray(data?.data?.generated) ? data.data.generated : []).filter((item) => typeof item === 'string')
  return { status, urls }
}

/** Détourage : renvoie l'URL temporaire (5 minutes) de l'image en haute résolution. */
export async function removeBackground(imageUrl) {
  const data = await call('/v1/ai/beta/remove-background', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ image_url: imageUrl }).toString() })
  const url = data?.high_resolution || data?.url
  if (typeof url !== 'string') throw httpError(502, 'Magnific n’a renvoyé aucune image exploitable', 'EMPTY')
  return url
}

/** Copie une sortie distante : https public uniquement, aucune adresse interne, taille limitée, type vérifié. */
export async function downloadImage(link) {
  let target = safeDeliveryUrl(link)
  for (let hop = 0; hop < 4; hop++) {
    const addresses = await lookup(new URL(target).hostname.replace(/^\[|\]$/g, ''), { all: true })
    if (!addresses.length || addresses.some((item) => isPrivateIp(item.address))) throw httpError(400, 'adresse de sortie non autorisée')
    const response = await fetch(target, { redirect: 'manual', signal: AbortSignal.timeout(30_000) })
    if (response.status >= 300 && response.status < 400 && response.headers.get('location')) { target = safeDeliveryUrl(new URL(response.headers.get('location'), target).href); continue }
    if (!response.ok) throw httpError(502, 'sortie Magnific indisponible')
    const buffer = Buffer.from(await response.arrayBuffer())
    if (buffer.length > MAX_BYTES) throw httpError(502, 'sortie trop volumineuse')
    const type = sniffImage(buffer)
    if (!type) throw httpError(502, 'format de sortie non pris en charge')
    return { buffer, ...type }
  }
  throw httpError(502, 'trop de redirections')
}
