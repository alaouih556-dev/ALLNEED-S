import { apiRequest } from '@/lib/accompagnement'
import { newKey, postJson, uploadImage } from '@/features/projects/api'

export { newKey, postJson, uploadImage }
export const api = apiRequest

export type ModuleKey = 'profile' | 'descriptions' | 'logo' | 'brand' | 'social' | 'site' | 'newsletter' | 'photo' | 'models' | 'pro' | 'avatar' | 'library'

export type Asset = { id: string; kind: string; source: 'upload' | 'generated'; name: string; mime: string; size: number; width: number | null; height: number | null; provider: string | null; generationId?: string | null; createdAt: string; url: string; downloadUrl: string }
export type Palette = { primary: string; secondary: string; accent: string; background: string; text: string }
export type Brand = { palette: Palette; typography: { heading: string; body: string; hierarchy: string }; rationale: string; tone: string; version: number; updatedAt: string }
export type Descriptions = Record<string, string>
export type Profile = {
  id: string; orgId: string | null; organizationName: string | null; isProspect: boolean; prospectName?: string; ownerName: string | null
  companyName: string; sector?: string; description?: string; products?: string; services?: string; audience?: string; objectives?: string
  contactName?: string; phone?: string; email?: string; address?: string; city?: string; country?: string; websiteUrl?: string; socialLinks: string[]
  language: 'fr' | 'en' | 'ar'; visualStyle?: string; instructions?: string; testimonials: Array<{ text: string; author: string }>
  descriptions: Descriptions; logo: Asset | null; logoProposals: Array<Asset | null>; brand: Brand | null; assets: Asset[]; canAttach: boolean
  completion: Record<'profile' | 'descriptions' | 'logo' | 'brand' | 'social' | 'site' | 'newsletter' | 'photo' | 'models' | 'pro' | 'avatar' | 'library', boolean>
  updatedAt: string
}
export type ProfileSummary = { id: string; companyName: string; sector?: string; orgId: string | null; organizationName: string | null; isProspect: boolean; prospectName: string; ownerName: string | null; updatedAt: string; logoUrl: string | null }
export type ProviderState = { configured: boolean; enabled: boolean }
export type SocialFormat = { platform: string; label: string; size: string; width: number; height: number }
export type StudioConfig = {
  enabled: boolean; gemini: ProviderState & { model: string }; magnific: ProviderState; isAdmin: boolean; isClient: boolean; storageRemote: boolean; storage: { available: boolean; configured: boolean; bucket: string; message: string }
  organizations: Array<{ id: string; name: string }>
  options: { logoStyles: string[]; socialFormats: Record<string, SocialFormat>; photoModes: string[]; siteStyles: string[]; siteSections: string[]; newsletterTypes: Record<string, string>; tones: Record<string, string>; fonts: string[]; descriptionFields: Array<{ key: string; label: string; max: number }> }
}
export type Generation = { id: string; type: string; status: 'running' | 'completed' | 'failed'; provider: string; model: string | null; input: Record<string, unknown>; output: Record<string, any> | null; assets: Asset[]; error: string | null; createdAt: string; completedAt: string | null }
export type SocialPost = { id: string; platform: string; format: string; formatSpec: SocialFormat; input: Record<string, unknown>; caption: string; callToAction: string; hashtags: string[]; image: Asset | null; status: string; error: string | null; version: number; createdAt: string; updatedAt: string }
export type SiteVersion = { version: number; mode: string; style: string; layout: string; createdAt: string; createdBy: string | null; previewUrl: string }
export type MiniSite = { id: string; profileId: string; name: string; style: string; sections: string[]; instructions: string; currentVersion: number; versionsCount: number; createdAt: string; updatedAt: string; previewUrl: string; downloadUrl: string; layout: string | null; versions?: SiteVersion[]; content?: Record<string, any> | null }
export type SiteJobStage = 'queued' | 'content' | 'images' | 'render' | 'done'
export type SiteJob = Generation & { stage: SiteJobStage | null; stageLabel: string | null; progress: number | null; detail: string; stages: Array<{ stage: SiteJobStage; detail: string; at: string }>; websiteId: string | null; mode: string | null; errorCode: string | null; updatedAt: string; fallbackFrom: string | null }
export type NewsletterContent = { subject: string; previewText: string; heading: string; intro: string; sections: Array<{ title: string; body: string }>; ctaLabel: string; ctaUrl: string; closing: string }
export type Newsletter = { id: string; input: Record<string, string>; content: NewsletterContent; version: number; createdAt: string; updatedAt: string; previewUrl: string; downloadUrl: string }
export type Creation = { ref: { kind: string; id: string }; type: string; title: string; company: string; profileId: string | null; createdAt: string; status: string; provider: string; version: number; previewUrl: string | null; downloadUrl: string | null; externalUrl?: string | null; module: string; summary: string; isDocument?: boolean; mediaType?: string }
export type AvatarPassport = { id: string; organization_id: string; organizationId: string; payload: { avatarId?: string; identity: Record<string, string>; masterPrompt: string; negativeRules: string[]; references: { faceUrl: string; threeQuarterUrl: string; profileUrl: string; fullBodyUrl: string; environmentUrl: string; passportSheetUrl: string; expressions: Record<string, string> }; status: 'draft' | 'validated'; version: number }; created_at: string; updated_at: string }

export const LOGO_STYLE_LABEL: Record<string, string> = { modern: 'Moderne', luxury: 'Luxe', minimalist: 'Minimaliste', corporate: 'Corporate', creative: 'Créatif', elegant: 'Élégant', custom: 'Personnalisé' }
export const SITE_STYLE_LABEL: Record<string, string> = { auto: 'Automatique', premium: 'Premium & élégant', bold: 'Audacieux & moderne', dark: 'Sombre & raffiné', minimal: 'Épuré & minimal', warm: 'Chaleureux & convivial', corporate: 'Corporate & rassurant', custom: 'Personnalisé' }
export const SITE_SECTION_LABEL: Record<string, string> = { presentation: 'Présentation', valeur: 'Proposition de valeur', services: 'Services', produits: 'Produits', galerie: 'Galerie', avantages: 'Avantages', faq: 'FAQ', contact: 'Contact', whatsapp: 'Bouton WhatsApp', social: 'Réseaux sociaux' }
export const PHOTO_MODE_LABEL: Record<string, string> = { studio: 'Photo produit professionnelle', white: 'Fond blanc pur', gradient: 'Fond dégradé doux', luxury: 'Studio luxe', lifestyle: 'Lifestyle', advertising: 'Composition publicitaire', background: 'Remplacement d’arrière-plan', enhance: 'Amélioration d’image', 'remove-background': 'Détourage', custom: 'Consigne personnalisée' }
export const TYPE_LABEL: Record<string, string> = { description: 'Descriptions', logo: 'Logos', brand: 'Identité de marque', social: 'Réseaux sociaux', site: 'Mini-sites', newsletter: 'Newsletters', photo: 'Photos produit', avatar: 'Avatars IA', model3d: 'Modèles 3D', panorama: 'Contenus 360°', professional: 'Sites professionnels' }

export const formatDate = (value?: string | null) => (value ? new Date(value).toLocaleString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—')
export const errorMessage = (cause: unknown) => (cause instanceof Error ? cause.message : 'Une erreur est survenue.')

/** Copie dans le presse-papiers, avec repli si l'API n'est pas disponible. */
export async function copyText(value: string) {
  try { await navigator.clipboard.writeText(value); return true } catch {
    const area = document.createElement('textarea')
    area.value = value
    document.body.appendChild(area)
    area.select()
    const ok = document.execCommand('copy')
    area.remove()
    return ok
  }
}
export function downloadText(name: string, content: string, type = 'text/plain') {
  const url = URL.createObjectURL(new Blob([content], { type: `${type};charset=utf-8` }))
  const link = Object.assign(document.createElement('a'), { href: url, download: name })
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
/** Recadre une image au format exact d'une plateforme (ex. 1200 × 627), dans le navigateur. */
/** Télécharge une ressource Studio sans envoyer les cookies vers une URL externe. */
export async function downloadFileUrl(source: string, name: string) {
  if (!source) throw new Error('Fichier indisponible.')
  const cleanName = name.replace(/[\\/:*?"<>|]+/g, '-').replace(/\s+/g, ' ').trim() || 'avatar'
  if (source.startsWith('data:')) {
    Object.assign(document.createElement('a'), { href: source, download: cleanName }).click()
    return
  }
  const target = new URL(source, window.location.href)
  const sameOrigin = target.origin === window.location.origin
  try {
    const response = await fetch(target.href, sameOrigin ? { credentials: 'include' } : {})
    if (!response.ok) throw new Error(`Téléchargement impossible (${response.status}).`)
    const blob = await response.blob()
    const url = URL.createObjectURL(blob)
    Object.assign(document.createElement('a'), { href: url, download: cleanName }).click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  } catch (cause) {
    if (!sameOrigin) {
      Object.assign(document.createElement('a'), { href: target.href, download: cleanName, rel: 'noopener' }).click()
      return
    }
    throw cause
  }
}
export async function downloadResized(src: string, width: number, height: number, name: string) {
  const blob = await (await fetch(src, { credentials: 'include' })).blob()
  const bitmap = await createImageBitmap(blob)
  const canvas = Object.assign(document.createElement('canvas'), { width, height })
  const scale = Math.max(width / bitmap.width, height / bitmap.height)
  const w = bitmap.width * scale, h = bitmap.height * scale
  canvas.getContext('2d')?.drawImage(bitmap, (width - w) / 2, (height - h) / 2, w, h)
  const out = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'))
  if (!out) throw new Error('Image illisible.')
  const url = URL.createObjectURL(out)
  Object.assign(document.createElement('a'), { href: url, download: name }).click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
