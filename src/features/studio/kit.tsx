import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { AlertTriangle, Download, ExternalLink, Loader2, Maximize2, Minimize2, Monitor, Smartphone, Sparkles, Tablet } from 'lucide-react'
import { Alert, Button } from '@/components/ui'
import { cn } from '@/lib/utils'
import { api, errorMessage, newKey, postJson, type ModuleKey, type Profile, type StudioConfig } from './api'

/* ---------- Espace de travail partagé entre les modules ---------- */
type StudioState = {
  config: StudioConfig
  profile: Profile
  setProfile: (profile: Profile) => void
  reloadProfile: () => Promise<void>
  go: (module: ModuleKey) => void
  drafts: React.MutableRefObject<Record<string, unknown>>
  saveDrafts: () => void
}
const StudioContext = createContext<StudioState | null>(null)
export const StudioProvider = StudioContext.Provider
export function useStudio() {
  const value = useContext(StudioContext)
  if (!value) throw new Error('Studio hors contexte')
  return value
}

/** Brouillon d'un module : conservé en changeant de module et enregistré côté serveur pour ce profil. */
export function useDraft<T>(key: string, initial: T): [T, (next: T | ((current: T) => T)) => void] {
  const { drafts, saveDrafts } = useStudio()
  const [value, setValue] = useState<T>(() => (key in drafts.current ? (drafts.current[key] as T) : initial))
  const update = useCallback((next: T | ((current: T) => T)) => {
    setValue((current) => {
      const resolved = typeof next === 'function' ? (next as (current: T) => T)(current) : next
      drafts.current[key] = resolved
      saveDrafts()
      return resolved
    })
  }, [drafts, key, saveDrafts])
  return [value, update]
}

/** Lance une action serveur avec une clé d'idempotence : un double clic ne relance jamais deux générations. */
export function useAction() {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const key = useRef(newKey())
  const run = useCallback(async <T,>(work: (submissionKey: string) => Promise<T>): Promise<T | null> => {
    if (busy) return null
    setBusy(true)
    setError('')
    try {
      const result = await work(key.current)
      key.current = newKey()
      return result
    } catch (cause) {
      setError(errorMessage(cause))
      key.current = newKey()
      return null
    } finally {
      setBusy(false)
    }
  }, [busy])
  return { busy, error, setError, run }
}

export const post = postJson
export const get = api

/* ---------- Disponibilité des fournisseurs ---------- */
export function ProviderNotice({ needs }: { needs: Array<'gemini' | 'magnific'> }) {
  const { config } = useStudio()
  if (!config.enabled) return <Alert tone="warning" className="mb-4" title="Génération désactivée">La génération IA est momentanément désactivée par l’administration.</Alert>
  const missing = needs.filter((name) => !config[name].configured)
  const off = needs.filter((name) => config[name].configured && !config[name].enabled)
  if (missing.length) return <Alert tone="warning" className="mb-4" title="Service IA non configuré">Le service IA n’est pas encore configuré. Veuillez contacter votre administrateur.</Alert>
  if (off.length) return <Alert tone="warning" className="mb-4" title="Service suspendu">{off.includes('gemini') ? 'La génération de texte' : 'La génération d’images'} est momentanément désactivée par l’administration.</Alert>
  return null
}
export function useProviderReady(needs: Array<'gemini' | 'magnific'>) {
  const { config } = useStudio()
  return config.enabled && needs.every((name) => config[name].configured && config[name].enabled)
}

export function ModuleHeader({ icon, title, description, provider, children }: { icon: ReactNode; title: string; description: string; provider?: string; children?: ReactNode }) {
  return (
    <header className="st-module-head">
      <span className="st-module-icon">{icon}</span>
      <div className="min-w-0 flex-1">
        <h2>{title}</h2>
        <p>{description}</p>
      </div>
      {provider ? <span className="st-provider">{provider}</span> : null}
      {children}
    </header>
  )
}

export function GenerateButton({ busy, disabled, onClick, children, variant = 'primary' }: { busy: boolean; disabled?: boolean; onClick: () => void; children: ReactNode; variant?: 'primary' | 'outline' | 'ghost' }) {
  return (
    <Button variant={variant} disabled={busy || disabled} onClick={onClick}>
      {busy ? <Loader2 size={15} className="animate-spin" /> : <Sparkles size={15} />}
      {busy ? 'Génération en cours…' : children}
    </Button>
  )
}

export const ErrorLine = ({ error }: { error: string }) => (error ? <p className="st-error" role="alert"><AlertTriangle size={14} />{error}</p> : null)

/* ---------- Aperçu isolé d'un document généré (site, newsletter, documents de marque) ---------- */
const DEVICES = { desktop: { label: 'Ordinateur', width: '100%', icon: Monitor }, tablet: { label: 'Tablette', width: '820px', icon: Tablet }, mobile: { label: 'Mobile', width: '390px', icon: Smartphone } } as const
export function DocumentPreview({ url, title, downloadUrl, height = 640, devices = true }: { url: string; title: string; downloadUrl?: string; height?: number; devices?: boolean }) {
  const [device, setDevice] = useState<keyof typeof DEVICES>('desktop')
  const [full, setFull] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const exit = () => setFull(Boolean(document.fullscreenElement))
    document.addEventListener('fullscreenchange', exit)
    return () => document.removeEventListener('fullscreenchange', exit)
  }, [])
  const toggleFull = async () => {
    if (document.fullscreenElement) await document.exitFullscreen().catch(() => undefined)
    else await box.current?.requestFullscreen().catch(() => setFull((value) => !value))
  }
  return (
    <div ref={box} className={cn('st-preview', full && 'is-full')}>
      <div className="st-preview-bar">
        {devices ? (
          <div className="st-seg" role="group" aria-label="Taille d’aperçu">
            {Object.entries(DEVICES).map(([key, item]) => (
              <button key={key} type="button" className={cn(device === key && 'is-on')} aria-pressed={device === key} onClick={() => setDevice(key as keyof typeof DEVICES)}><item.icon size={14} /><span>{item.label}</span></button>
            ))}
          </div>
        ) : <span className="text-xs font-semibold text-ink-600">{title}</span>}
        <div className="ml-auto flex flex-wrap gap-1.5">
          <Button size="sm" variant="ghost" onClick={() => void toggleFull()} aria-label={full ? 'Quitter le plein écran' : 'Plein écran'}>{full ? <Minimize2 size={14} /> : <Maximize2 size={14} />}<span className="hidden sm:inline">{full ? 'Réduire' : 'Plein écran'}</span></Button>
          <a href={url} target="_blank" rel="noopener noreferrer"><Button size="sm" variant="ghost"><ExternalLink size={14} /><span className="hidden sm:inline">Nouvel onglet</span></Button></a>
          {downloadUrl ? <a href={downloadUrl} download><Button size="sm" variant="outline"><Download size={14} />HTML</Button></a> : null}
        </div>
      </div>
      <div className="st-preview-stage" style={{ height: full ? undefined : height }}>
        {/* Sans allow-scripts ni allow-same-origin : le document n'accède ni aux cookies, ni au stockage, ni à la page parente. */}
        <iframe key={url} src={url} title={title} sandbox="allow-popups allow-popups-to-escape-sandbox" referrerPolicy="no-referrer" loading="lazy" style={{ width: devices ? DEVICES[device].width : '100%' }} />
      </div>
    </div>
  )
}

export function Chips<T extends string>({ value, options, onChange, labels, multiple = false }: { value: T | T[]; options: readonly T[]; onChange: (value: any) => void; labels: Record<string, string>; multiple?: boolean }) {
  const selected = new Set(Array.isArray(value) ? value : [value])
  return (
    <div className="st-chips">
      {options.map((option) => (
        <button key={option} type="button" className={cn(selected.has(option) && 'is-on')} aria-pressed={selected.has(option)} onClick={() => {
          if (!multiple) return onChange(option)
          const next = new Set(selected)
          if (next.has(option)) next.delete(option); else next.add(option)
          onChange(options.filter((item) => next.has(item)))
        }}>{labels[option] ?? option}</button>
      ))}
    </div>
  )
}
