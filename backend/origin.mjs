/**
 * Même origine : le site et l'API sont servis par le même hôte (Vercel : allneeds.ma, devlop.allneeds.ma…),
 * donc une page de ce domaine est légitime sans être listée. Une page d'un autre site garde une origine
 * différente de l'hôte appelé et reste refusée.
 * `trustForwarded` : derrière Vercel, l'hôte et le protocole publics arrivent dans x-forwarded-* (posés par Vercel).
 * Hors Vercel, ces en-têtes sont ignorés : un client pourrait les écrire lui-même.
 */
const first = (value) => String(value || '').split(',')[0].trim()

export function requestOrigin(req, trustForwarded) {
  const host = (trustForwarded && first(req.headers['x-forwarded-host'])) || first(req.headers.host)
  const proto = (trustForwarded && first(req.headers['x-forwarded-proto'])) || (req.socket?.encrypted ? 'https' : 'http')
  return host ? `${proto}://${host}`.toLowerCase() : ''
}

export const isSameOrigin = (origin, req, trustForwarded) => Boolean(origin) && String(origin).toLowerCase() === requestOrigin(req, trustForwarded)
