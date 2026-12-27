import { createHash } from 'node:crypto'
import { sniffImage } from '../storage.mjs'

const fail = (message, code = 400) => { throw Object.assign(new Error(message), { status: code }) }
const starts = (buffer, bytes, at = 0) => bytes.every((b, i) => buffer[at + i] === b)
const ZIP = { docx: ['word', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'], xlsx: ['sheet', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'], pptx: ['slides', 'application/vnd.openxmlformats-officedocument.presentationml.presentation'], odt: ['word', 'application/vnd.oasis.opendocument.text'], zip: ['archive', 'application/zip'], sketch: ['design', 'application/zip'], fig: ['design', 'application/octet-stream'] }
const OLE = { doc: ['word', 'application/msword'], xls: ['sheet', 'application/vnd.ms-excel'], ppt: ['slides', 'application/vnd.ms-powerpoint'] }
const TEXT = { txt: 'text/plain', csv: 'text/csv', md: 'text/plain' }

/** Un SVG peut contenir du code : tout ce qui est actif ou externe est refusé (il n'est jamais affiché qu'en image). */
function safeSvg(buffer) {
  const text = buffer.toString('utf8')
  if (!/<svg[\s>]/i.test(text.slice(0, 2000))) return false
  if (/<script|<foreignObject|<iframe|<embed|<object|<!ENTITY|\son\w+\s*=|javascript:|(?:href|src)\s*=\s*["']\s*(?!#|data:image\/(?:png|jpe?g|webp|gif))/i.test(text)) fail('ce SVG contient du code ou des liens externes : exportez-le sans script')
  return true
}

/** Type réel, lu dans le contenu ; l'extension doit correspondre. Refuse tout ce qui n'est pas dans la liste. */
export function identifyFile(buffer, name) {
  const ext = (/\.([a-z0-9]{1,8})$/i.exec(name)?.[1] || '').toLowerCase()
  const image = sniffImage(buffer)
  if (image) return { kind: 'image', mime: image.mime, ext: image.ext }
  if (starts(buffer, [0x47, 0x49, 0x46, 0x38])) return { kind: 'image', mime: 'image/gif', ext: 'gif' }
  if (ext === 'svg' && safeSvg(buffer)) return { kind: 'image', mime: 'image/svg+xml', ext: 'svg' }
  if (buffer.subarray(4, 8).toString('latin1') === 'ftyp') { const mov = buffer.subarray(8, 10).toString('latin1') === 'qt'; return { kind: 'video', mime: mov ? 'video/quicktime' : 'video/mp4', ext: mov ? 'mov' : 'mp4' } }
  if (starts(buffer, [0x1a, 0x45, 0xdf, 0xa3])) return { kind: 'video', mime: 'video/webm', ext: 'webm' }
  if (starts(buffer, [0x25, 0x50, 0x44, 0x46])) return ext === 'ai' ? { kind: 'design', mime: 'application/pdf', ext } : { kind: 'pdf', mime: 'application/pdf', ext: 'pdf' }
  if (starts(buffer, [0x50, 0x4b, 3, 4]) && ZIP[ext]) return { kind: ZIP[ext][0], mime: ZIP[ext][1], ext }
  if (starts(buffer, [0xd0, 0xcf, 0x11, 0xe0]) && OLE[ext]) return { kind: OLE[ext][0], mime: OLE[ext][1], ext }
  if (starts(buffer, [0x38, 0x42, 0x50, 0x53]) && ext === 'psd') return { kind: 'design', mime: 'image/vnd.adobe.photoshop', ext }
  if (TEXT[ext] && !buffer.subarray(0, 4096).includes(0)) return { kind: 'text', mime: TEXT[ext], ext }
  return fail('format de fichier non autorisé, ou contenu différent de son extension')
}
export const hashOf = (buffer) => createHash('sha256').update(buffer).digest('hex')

/** Lien externe : http(s) public uniquement, sans identifiants. */
export function safeUrl(value) {
  let url
  try { url = new URL(String(value || '').trim()) } catch { fail('lien invalide : commencez par https://') }
  const host = url.hostname.toLowerCase()
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password || !host.includes('.') || /(^|\.)(localhost|local|internal)$/.test(host) || /^[\d.]+$|^\[/.test(host) || url.href.length > 2000) fail('ce lien n’est pas autorisé : utilisez une adresse web publique')
  return url.href
}
/** Intégration dans la page : seulement pour des services connus qui l'acceptent. Sinon le lien s'ouvre dans un nouvel onglet. */
export function embedOf(href) {
  if (!href) return null
  const url = new URL(href), host = url.hostname.replace(/^www\./, '')
  const id = host === 'youtu.be' ? url.pathname.slice(1) : host === 'youtube.com' ? url.searchParams.get('v') || /^\/(?:embed|shorts)\/([\w-]+)/.exec(url.pathname)?.[1] : null
  if (id && /^[\w-]{6,20}$/.test(id)) return `https://www.youtube-nocookie.com/embed/${id}`
  const vimeo = host === 'vimeo.com' ? /^\/(\d+)/.exec(url.pathname)?.[1] : null
  if (vimeo) return `https://player.vimeo.com/video/${vimeo}`
  if (host === 'figma.com' && /^\/(file|design|proto|board|slides)\//.test(url.pathname)) return `https://www.figma.com/embed?embed_host=allneeds&url=${encodeURIComponent(href)}`
  const loom = host === 'loom.com' ? /^\/share\/([a-f0-9]+)/.exec(url.pathname)?.[1] : null
  return loom ? `https://www.loom.com/embed/${loom}` : null
}
