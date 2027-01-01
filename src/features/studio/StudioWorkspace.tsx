import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useSearch } from '@tanstack/react-router'
import { Box, Building2, Check, FileText, Globe, Image as ImageIcon, Library, Mail, Megaphone, Palette, PenTool, Plus, Settings2, ShieldCheck, Sparkles, UserRound } from 'lucide-react'
import { PageHeader } from '@/components/layouts'
import { Alert, Button, Select } from '@/components/ui'
import { LoadingRows, Panel } from '@/components/admin-kit'
import { cn } from '@/lib/utils'
import { api, errorMessage, type ModuleKey, type Profile, type ProfileSummary, type StudioConfig } from './api'
import { StudioProvider } from './kit'
import { ProfileModule } from './ProfileModule'
import { BrandModule, DescriptionsModule, LogoModule } from './IdentityModules'
import { PhotoModule, SocialModule } from './VisualModules'
import { MiniSiteModule } from './MiniSiteModule'
import { NewsletterModule } from './NewsletterModule'
import { ModelsModule } from './ModelsModule'
import { ProSiteModule } from './ProSiteModule'
import { AvatarModule } from './AvatarModule'
import { LibraryModule } from './LibraryModule'
import { postJson } from './api'

export const MODULES: Array<{ key: ModuleKey; label: string; hint: string; icon: typeof Sparkles; done?: keyof Profile['completion'] }> = [
  { key: 'profile', label: 'Profil d’entreprise', hint: 'La base de toutes les créations', icon: Building2, done: 'profile' },
  { key: 'descriptions', label: 'Descriptions IA', hint: 'Textes, mission, slogan', icon: FileText, done: 'descriptions' },
  { key: 'logo', label: 'Logo IA', hint: 'Trois propositions', icon: PenTool, done: 'logo' },
  { key: 'brand', label: 'Pack identité IA', hint: 'Couleurs, polices, supports', icon: Palette, done: 'brand' },
  { key: 'social', label: 'Réseaux sociaux IA', hint: 'Légendes et visuels', icon: Megaphone, done: 'social' },
  { key: 'site', label: 'Mini-site IA', hint: 'Site vitrine interactif', icon: Globe, done: 'site' },
  { key: 'newsletter', label: 'Newsletter IA', hint: 'E-mail responsive', icon: Mail, done: 'newsletter' },
  { key: 'photo', label: 'Photo IA', hint: 'Photos produit', icon: ImageIcon, done: 'photo' },
  { key: 'models', label: '3D & 360°', hint: 'Workflows Magnific', icon: Box, done: 'models' },
  { key: 'pro', label: 'Site Web professionnel', hint: 'Réalisé par notre équipe', icon: ShieldCheck, done: 'pro' },
  { key: 'avatar', label: 'Avatar IA', hint: "Création d'avatar & vidéo", icon: UserRound, done: 'avatar' },
  { key: 'library', label: 'Mes créations', hint: 'Toute la bibliothèque', icon: Library, done: 'library' },
]
const LAST_PROFILE = 'an-studio-profile'

export function StudioWorkspace() {
  const search = useSearch({ strict: false }) as { m?: string; p?: string }
  const navigate = useNavigate()
  const [config, setConfig] = useState<StudioConfig | null>(null)
  const [profiles, setProfiles] = useState<ProfileSummary[] | null>(null)
  const [profile, setProfile] = useState<Profile | null>(null)
  const [creating, setCreating] = useState(false)
  const [error, setError] = useState('')
  const drafts = useRef<Record<string, unknown>>({})
  const [draftsReady, setDraftsReady] = useState('')
  const saveTimer = useRef<number>(0)
  const module = (MODULES.some((item) => item.key === search.m) ? search.m : 'profile') as ModuleKey
  const go = useCallback((next: ModuleKey) => { void navigate({ to: '/studio-ia', search: (prev: Record<string, unknown>) => ({ ...prev, m: next }) as never, replace: true }) }, [navigate])

  const loadProfiles = useCallback(async () => {
    const list = await api<ProfileSummary[]>('/api/studio/profiles')
    setProfiles(list)
    return list
  }, [])
  useEffect(() => {
    Promise.all([api<StudioConfig>('/api/studio/config'), loadProfiles()]).then(([cfg, list]) => {
      setConfig(cfg)
      let stored = ''
      try { stored = localStorage.getItem(LAST_PROFILE) || '' } catch { /* stockage indisponible */ }
      const wanted = search.p || stored
      const first = list.find((item) => item.id === wanted) || list[0]
      if (first) void openProfile(first.id)
      else setCreating(true)
    }).catch((cause) => setError(errorMessage(cause)))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const openProfile = async (id: string) => {
    setError('')
    try {
      const [next, workspace] = await Promise.all([api<Profile>(`/api/studio/profiles/${id}`), api<{ drafts: Record<string, unknown> }>(`/api/studio/profiles/${id}/workspace`)])
      drafts.current = workspace.drafts || {}
      setDraftsReady(id)
      setProfile(next)
      setCreating(false)
      try { localStorage.setItem(LAST_PROFILE, id) } catch { /* stockage indisponible */ }
    } catch (cause) { setError(errorMessage(cause)) }
  }
  const reloadProfile = useCallback(async () => {
    if (!profile) return
    setProfile(await api<Profile>(`/api/studio/profiles/${profile.id}`))
    void loadProfiles()
  }, [profile, loadProfiles])
  const saveDrafts = useCallback(() => {
    if (!profile) return
    window.clearTimeout(saveTimer.current)
    const id = profile.id
    saveTimer.current = window.setTimeout(() => { void postJson(`/api/studio/profiles/${id}/workspace`, { module, drafts: drafts.current }, 'PUT').catch(() => undefined) }, 1200)
  }, [profile, module])

  const state = useMemo(() => (config && profile ? { config, profile, setProfile, reloadProfile, go, drafts, saveDrafts } : null), [config, profile, reloadProfile, go, saveDrafts])
  const done = profile ? MODULES.filter((item) => item.done && profile.completion[item.done]).length : 0
  const total = MODULES.filter((item) => item.done).length

  if (error && !config) return <div><StudioHeader /><Alert tone="danger">{error}</Alert></div>
  if (!config || !profiles) return <div><StudioHeader /><Panel><LoadingRows count={5} /></Panel></div>

  return (
    <div className="st-root">
      <StudioHeader />
      {error ? <Alert tone="danger" className="mb-4">{error}</Alert> : null}
      <div className="st-topbar">
        <div className="st-company">
          <span className="st-company-logo">{profile?.logo ? <img src={profile.logo.url} alt="" /> : <Building2 size={18} />}</span>
          <div className="min-w-0">
            <small>Profil d’entreprise</small>
            {profiles.length ? (
              <Select aria-label="Choisir un profil d’entreprise" value={creating ? '' : profile?.id || ''} onChange={(event) => (event.target.value ? void openProfile(event.target.value) : setCreating(true))}>
                {creating ? <option value="">Nouveau profil…</option> : null}
                {profiles.map((item) => <option key={item.id} value={item.id}>{item.companyName}{item.isProspect ? ' · prospect' : item.organizationName && item.organizationName !== item.companyName ? ` · ${item.organizationName}` : ''}</option>)}
              </Select>
            ) : <strong>Aucun profil</strong>}
          </div>
          <Button size="sm" variant="outline" onClick={() => setCreating(true)}><Plus size={14} />Nouveau</Button>
        </div>
        {profile && !creating ? (
          <div className="st-progress" aria-label={`${done} étapes sur ${total} complétées`}>
            <span>{done}/{total}</span>
            <div><i style={{ width: `${(done / total) * 100}%` }} /></div>
            <small>parcours complété</small>
          </div>
        ) : null}
        <div className="st-providers">
          <ProviderPill name="Gemini" state={config.gemini} enabled={config.enabled} />
          <ProviderPill name="Magnific" state={config.magnific} enabled={config.enabled} />
        </div>
      </div>

      {creating || !profile || !state || draftsReady !== profile.id ? (
        creating || !profile ? <ProfileModule key="new" config={config} onCreated={async (created) => { await loadProfiles(); await openProfile(created.id); go('descriptions') }} onCancel={profiles.length ? () => setCreating(false) : undefined} /> : <Panel><LoadingRows count={4} /></Panel>
      ) : (
        <StudioProvider value={state}>
          <div className="st-layout">
            <nav className="st-nav" aria-label="Modules du Studio IA">
              {MODULES.map((item, index) => {
                const complete = item.done ? profile.completion[item.done] : false
                return (
                  <button key={item.key} type="button" className={cn('st-nav-item', module === item.key && 'is-on', complete && 'is-done')} aria-current={module === item.key ? 'page' : undefined} onClick={() => go(item.key)}>
                    <span className="st-nav-icon">{complete ? <Check size={14} /> : <item.icon size={15} />}</span>
                    <span className="min-w-0"><b>{index > 0 && index < 11 ? `${index}. ` : ''}{item.label}</b><small>{item.hint}</small></span>
                  </button>
                )
              })}
            </nav>
            <section className="st-main" key={`${profile.id}-${module}`}>
              {module === 'profile' ? <ProfileModule config={config} profile={profile} onSaved={setProfile} /> : null}
              {module === 'descriptions' ? <DescriptionsModule /> : null}
              {module === 'logo' ? <LogoModule /> : null}
              {module === 'brand' ? <BrandModule /> : null}
              {module === 'social' ? <SocialModule /> : null}
              {module === 'site' ? <MiniSiteModule /> : null}
              {module === 'newsletter' ? <NewsletterModule /> : null}
              {module === 'photo' ? <PhotoModule /> : null}
              {module === 'models' ? <ModelsModule /> : null}
              {module === 'pro' ? <ProSiteModule /> : null}
              {module === 'avatar' ? <AvatarModule /> : null}
              {module === 'library' ? <LibraryModule /> : null}
            </section>
          </div>
        </StudioProvider>
      )}
      {config.isAdmin ? <AdminControls config={config} onChange={setConfig} /> : null}
    </div>
  )
}

const StudioHeader = () => <PageHeader eyebrow="Studio IA" title="Créez votre identité digitale" description="Un seul profil d’entreprise pour générer descriptions, logo, identité, publications, mini-site, newsletter et visuels. Tout est enregistré dans votre espace." />

function ProviderPill({ name, state, enabled }: { name: string; state: { configured: boolean; enabled: boolean }; enabled: boolean }) {
  const ok = enabled && state.configured && state.enabled
  return <span className={cn('st-pill', ok ? 'is-ok' : 'is-off')} title={ok ? `${name} connecté` : state.configured ? `${name} désactivé` : `${name} non configuré`}><i />{name}{ok ? '' : state.configured ? ' · suspendu' : ' · non configuré'}</span>
}

function AdminControls({ config, onChange }: { config: StudioConfig; onChange: (config: StudioConfig) => void }) {
  const [activity, setActivity] = useState<{ last7Days: Record<string, number>; recent: Array<{ id: string; type: string; provider: string; status: string; error: string | null; errorCode: string | null; model: string | null; diagnostics: { configuredModel: string; totalMs: number; attempts: Array<{ model: string; status: number | null; code: string; ms: number | null; message?: string }> } | null; user: string | null; company: string; createdAt: string }> } | null>(null)
  const [error, setError] = useState('')
  useEffect(() => { api<NonNullable<typeof activity>>('/api/studio/admin/activity').then(setActivity).catch((cause) => setError(errorMessage(cause))) }, [])
  const toggle = async (key: 'enabled' | 'geminiEnabled' | 'magnificEnabled', value: boolean) => {
    try {
      const next = await postJson<Pick<StudioConfig, 'enabled' | 'gemini' | 'magnific'>>('/api/studio/admin/settings', { [key]: value }, 'PATCH')
      onChange({ ...config, ...next })
    } catch (cause) { setError(errorMessage(cause)) }
  }
  const stats = activity?.last7Days
  return (
    <Panel className="mt-6" title={<span className="inline-flex items-center gap-2"><Settings2 size={16} />Administration du Studio IA</span>} description="Activez ou suspendez la génération sans redéploiement. Aucun quota applicatif n’est appliqué.">
      <div className="space-y-4 p-5">
        {error ? <Alert tone="danger">{error}</Alert> : null}
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant={config.enabled ? 'outline' : 'primary'} onClick={() => void toggle('enabled', !config.enabled)}>{config.enabled ? 'Suspendre toute génération' : 'Réactiver la génération'}</Button>
          <Button size="sm" variant="outline" onClick={() => void toggle('geminiEnabled', !config.gemini.enabled)}>{config.gemini.enabled ? 'Suspendre Gemini' : 'Réactiver Gemini'}</Button>
          <Button size="sm" variant="outline" onClick={() => void toggle('magnificEnabled', !config.magnific.enabled)}>{config.magnific.enabled ? 'Suspendre Magnific' : 'Réactiver Magnific'}</Button>
        </div>
        <p className="text-xs text-ink-500">Modèle Gemini : <b>{config.gemini.model}</b>{config.gemini.configured ? '' : ' (clé absente)'} · Magnific : {config.magnific.configured ? 'clé présente' : 'clé absente'}. Sur le niveau gratuit, Google peut utiliser les contenus envoyés pour améliorer ses produits : n’y saisissez aucune donnée sensible.</p>
        {stats ? (
          <div className="st-admin-stats">
            {[['Générations (7 j)', stats.total], ['Réussies', stats.completed], ['Échecs', stats.failed], ['Gemini', stats.gemini], ['Magnific', stats.magnific], ['Versions de sites', stats.sites]].map(([label, value]) => <div key={label as string}><b>{value}</b><span>{label}</span></div>)}
          </div>
        ) : null}
        {activity?.recent.length ? (
          <ul className="st-activity">
            {activity.recent.slice(0, 12).map((item) => <li key={item.id}><span className={cn('st-dot', item.status === 'failed' ? 'is-bad' : item.status === 'running' ? 'is-run' : 'is-ok')} /><b>{item.type}</b><span>{item.company}</span><span>{item.user}</span><span>{item.provider}</span><small>{new Date(item.createdAt).toLocaleString('fr-FR')}</small>{item.error ? <em>{item.error}</em> : null}{item.diagnostics ? <small className="st-diag" title={item.diagnostics.attempts.map((a) => `${a.model} · HTTP ${a.status ?? '—'} · ${a.code} · ${a.ms ?? '—'} ms${a.message ? ` · ${a.message}` : ''}`).join('\n')}>{item.model || item.diagnostics.configuredModel} · {item.diagnostics.attempts.map((a) => `${a.status ?? a.code}`).join(' → ')} · {(item.diagnostics.totalMs / 1000).toFixed(1)} s{item.errorCode ? ` · ${item.errorCode}` : ''}</small> : null}</li>)}
          </ul>
        ) : null}
      </div>
    </Panel>
  )
}
