import { useCallback, useEffect, useRef, useState } from 'react'
import { Check, Copy, Globe, History, ImageIcon, LayoutTemplate, Loader2, RefreshCcw, Wand2, XCircle } from 'lucide-react'
import { Alert, Badge, Button, Checkbox, Field, Input, Select, Textarea } from '@/components/ui'
import { EmptyBox, LoadingRows, Panel } from '@/components/admin-kit'
import { cn } from '@/lib/utils'
import { api, errorMessage, formatDate, postJson, SITE_SECTION_LABEL, SITE_STYLE_LABEL, type MiniSite, type SiteJob, type SiteJobStage } from './api'
import { Chips, DocumentPreview, ErrorLine, GenerateButton, ModuleHeader, ProviderNotice, useAction, useDraft, useProviderReady, useStudio } from './kit'

const STAGES: Array<[SiteJobStage, string]> = [['queued', 'Démarrage'], ['content', 'Contenu (Gemini)'], ['images', 'Photos'], ['render', 'Aperçu'], ['done', 'Prêt']]

/** Suivi réel d'une génération en arrière-plan : étape, détail du fournisseur, durée écoulée. */
function JobProgress({ job }: { job: SiteJob }) {
  const [now, setNow] = useState(Date.now())
  useEffect(() => { if (job.status !== 'running') return; const timer = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(timer) }, [job.status])
  const end = job.status === 'running' ? now : Date.parse(job.completedAt || job.updatedAt)
  const seconds = Math.max(0, Math.round((end - Date.parse(job.createdAt)) / 1000))
  const reached = new Set(job.stages.map((item) => item.stage))
  const currentIndex = STAGES.findIndex(([key]) => key === job.stage)
  return (
    <div className={cn('st-job', job.status === 'failed' && 'is-failed', job.status === 'completed' && 'is-done')} role="status" aria-live="polite">
      <div className="st-job-head">
        {job.status === 'running' ? <Loader2 size={16} className="animate-spin" /> : job.status === 'failed' ? <XCircle size={16} /> : <Check size={16} />}
        <b>{job.status === 'failed' ? 'Génération échouée' : job.status === 'completed' ? 'Aperçu prêt' : job.stageLabel || 'Génération en cours'}</b>
        <span className="st-job-time">{seconds} s</span>
      </div>
      <div className="st-job-bar" aria-hidden="true"><i style={{ width: `${job.status === 'failed' ? 100 : job.progress ?? 0}%` }} /></div>
      <ol className="st-job-steps">
        {STAGES.map(([key, label], index) => <li key={key} className={cn(reached.has(key) && 'is-reached', index === currentIndex && job.status === 'running' && 'is-current')}>{label}</li>)}
      </ol>
      {job.status === 'failed' ? <p className="st-job-detail text-red-700">{job.error}</p> : job.detail ? <p className="st-job-detail">{job.detail}</p> : null}
      {job.status === 'running' ? <p className="st-job-note">Vous pouvez quitter cette page : la génération continue et l’aperçu vous attendra ici.</p> : null}
    </div>
  )
}

const MODE_LABEL: Record<string, string> = { create: 'Création', design: 'Nouveau design', images: 'Nouvelles images', all: 'Régénération complète', duplicate: 'Copie' }

/* ---------- 5. AI Mini Website ---------- */
export function MiniSiteModule() {
  const { config, profile, reloadProfile } = useStudio()
  const [sites, setSites] = useState<MiniSite[] | null>(null)
  const [current, setCurrent] = useState<MiniSite | null>(null)
  const [selectedId, setSelectedId] = useDraft('site.selected', '')
  const [form, setForm] = useDraft('site.form', { style: 'auto', sections: config.options.siteSections, instructions: '', generateImages: false, name: '' })
  const [error, setError] = useState('')
  const create = useAction()
  const regen = useAction()
  const textReady = useProviderReady(['gemini'])
  const imageReady = useProviderReady(['magnific'])
  const set = <K extends keyof typeof form>(key: K, value: (typeof form)[K]) => setForm((prev) => ({ ...prev, [key]: value }))
  const [job, setJob] = useState<SiteJob | null>(null)
  const jobRunning = job?.status === 'running'
  const finished = useRef<string | null>(null)

  useEffect(() => { api<MiniSite[]>(`/api/studio/profiles/${profile.id}/sites`).then((list) => { setSites(list); if (!selectedId && list[0]) setSelectedId(list[0].id) }).catch((cause) => setError(errorMessage(cause))) }, [profile.id]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (selectedId) api<MiniSite>(`/api/studio/sites/${selectedId}`).then(setCurrent).catch(() => setCurrent(null)); else setCurrent(null) }, [selectedId])

  const upsert = useCallback((site: MiniSite) => { setCurrent(site); setSites((rows) => [site, ...(rows || []).filter((row) => row.id !== site.id)]); setSelectedId(site.id) }, [setSelectedId])

  // Reprise : une génération lancée avant de quitter la page est retrouvée et suivie.
  useEffect(() => { api<SiteJob[]>(`/api/studio/profiles/${profile.id}/jobs`).then((list) => { const active = list.find((item) => item.status === 'running'); if (active) setJob(active) }).catch(() => undefined) }, [profile.id])
  // Suivi par interrogation tant que la tâche tourne côté serveur.
  useEffect(() => {
    if (!job || job.status !== 'running') return
    let stop = false
    const timer = setTimeout(async () => {
      try { const next = await api<SiteJob>(`/api/studio/jobs/${job.id}`); if (!stop) setJob(next) } catch { if (!stop) setJob({ ...job }) }
    }, 2000)
    return () => { stop = true; clearTimeout(timer) }
  }, [job])
  useEffect(() => {
    if (!job || job.status !== 'completed' || !job.websiteId || finished.current === job.id) return
    finished.current = job.id
    api<MiniSite>(`/api/studio/sites/${job.websiteId}`).then((site) => { upsert(site); void reloadProfile() }).catch((cause) => setError(errorMessage(cause)))
  }, [job, upsert, reloadProfile])

  const run = () => create.run(async (submissionKey) => { const { job: started } = await postJson<{ job: SiteJob }>(`/api/studio/profiles/${profile.id}/sites`, { submissionKey, ...form }); setJob(started) })
  const regenerate = (next: 'design' | 'images' | 'all') => { return regen.run(async (submissionKey) => { const { job: started } = await postJson<{ job: SiteJob }>(`/api/studio/sites/${current!.id}/regenerate`, { submissionKey, mode: next, style: form.style, generateImages: form.generateImages }); setJob(started) }) }
  const duplicate = () => regen.run(async () => upsert(await postJson<MiniSite>(`/api/studio/sites/${current!.id}/duplicate`, {})))
  const showVersion = (version: number) => regen.run(async () => upsert(await postJson<MiniSite>(`/api/studio/sites/${current!.id}`, { version }, 'PATCH')))
  const missing = [!profile.descriptions.shortDescription && 'descriptions', !profile.logo && 'logo', !profile.brand && 'identité de marque', !profile.assets.some((asset) => ['company-photo', 'product-photo', 'photo'].includes(asset.kind)) && 'photos'].filter(Boolean)

  return (
    <div className="space-y-5">
      <ModuleHeader icon={<Globe size={20} />} title="AI Mini Website" description="Un vrai site vitrine HTML/CSS, responsive, avec navigation interne, généré à partir de votre profil, logo, couleurs et photos." provider="Gemini + Magnific" />
      <ProviderNotice needs={['gemini']} />
      {missing.length ? <Alert tone="info">Pour un résultat plus fidèle, complétez aussi : {missing.join(', ')}. Le site se génère quand même avec les informations disponibles.</Alert> : null}
      <Panel title={current ? 'Réglages' : 'Créer un mini-site'}>
        <div className="space-y-4 p-5">
          <Field label="Style"><Chips value={form.style} options={config.options.siteStyles} labels={SITE_STYLE_LABEL} onChange={(value) => set('style', value)} /></Field>
          <Field label="Sections"><Chips multiple value={form.sections} options={config.options.siteSections} labels={SITE_SECTION_LABEL} onChange={(value) => set('sections', value)} /></Field>
          <div className="st-form-grid">
            <Field label="Nom du site"><Input maxLength={120} value={form.name} onChange={(event) => set('name', event.target.value)} placeholder={`Site ${profile.companyName}`} /></Field>
            <Field label="Images"><Checkbox checked={form.generateImages} onChange={(event) => set('generateImages', event.target.checked)} label="Générer des photos d’illustration (Magnific)" /></Field>
            <Field label={form.style === 'custom' ? 'Décrivez le design souhaité' : 'Consignes complémentaires'} className="st-span"><Textarea rows={2} maxLength={2000} value={form.instructions} onChange={(event) => set('instructions', event.target.value)} /></Field>
          </div>
          <p className="text-xs text-ink-500">Sans génération d’images, le site réutilise vos photos importées et créées. Les témoignages n’apparaissent que si vous en avez saisi de réels dans le profil. Aucun formulaire de contact factice : les visiteurs vous joignent par téléphone, e-mail ou WhatsApp.</p>
          <div className="flex flex-wrap items-center gap-2">
            <GenerateButton busy={create.busy || (jobRunning && job?.mode === 'create')} disabled={jobRunning || !textReady || !form.sections.length || (form.generateImages && !imageReady)} onClick={() => void run()}>{current ? 'Créer un nouveau site' : 'Générer le mini-site'}</GenerateButton>
            <ErrorLine error={create.error} />
          </div>
          {job && (job.mode === 'create' || !current) ? <JobProgress job={job} /> : null}
        </div>
      </Panel>
      {error ? <Alert tone="danger">{error}</Alert> : null}
      {sites === null ? <Panel><LoadingRows count={3} /></Panel> : null}
      {sites?.length ? (
        <div className="st-site-switch">
          <Select value={selectedId} onChange={(event) => setSelectedId(event.target.value)} aria-label="Mini-site affiché">
            {sites.map((site) => <option key={site.id} value={site.id}>{site.name} · v{site.currentVersion}</option>)}
          </Select>
        </div>
      ) : sites ? <Panel><EmptyBox icon={<Globe size={20} />} title="Aucun mini-site" text="Générez votre premier site vitrine en un clic." /></Panel> : null}
      {current ? (
        <>
          <Panel title={current.name} description={`Version ${current.currentVersion} sur ${current.versionsCount} · ${SITE_STYLE_LABEL[current.style] || current.style}${current.layout ? ` · gabarit ${current.layout}` : ''}`} action={<Button size="sm" variant="ghost" onClick={() => void duplicate()} disabled={regen.busy || jobRunning}><Copy size={14} />Dupliquer</Button>}>
            <div className="space-y-3 p-5">
              <div className="st-regen">
                <Button variant="outline" disabled={regen.busy || jobRunning} onClick={() => void regenerate('design')}><LayoutTemplate size={15} className={cn(jobRunning && job?.mode === 'design' && 'animate-pulse')} />Nouveau design</Button>
                <Button variant="outline" disabled={regen.busy || jobRunning || !imageReady} onClick={() => void regenerate('images')} title={imageReady ? undefined : 'Magnific non disponible'}><ImageIcon size={15} className={cn(jobRunning && job?.mode === 'images' && 'animate-pulse')} />Nouvelles images</Button>
                <Button variant="outline" disabled={regen.busy || jobRunning || !textReady} onClick={() => void regenerate('all')}><Wand2 size={15} className={cn(jobRunning && job?.mode === 'all' && 'animate-pulse')} />Tout régénérer</Button>
                {regen.busy ? <span className="inline-flex items-center gap-1.5 text-xs text-ink-500"><RefreshCcw size={13} className="animate-spin" />Nouvelle version en préparation…</span> : null}
              </div>
              <ErrorLine error={regen.error} />
              {job && job.mode !== 'create' && job.websiteId === current.id ? <JobProgress job={job} /> : null}
              <DocumentPreview key={`${current.id}-${current.currentVersion}`} url={`${current.previewUrl}?v=${current.currentVersion}`} downloadUrl={`${current.downloadUrl}&v=${current.currentVersion}`} title={`Aperçu de ${current.name}`} height={720} />
              <p className="text-xs text-ink-500">Aperçu privé et isolé : ce n’est pas un site publié. Pour une mise en ligne, demandez un « Site Web Professionnel ».</p>
            </div>
          </Panel>
          {current.versions?.length ? (
            <Panel title={<span className="inline-flex items-center gap-2"><History size={15} />Historique des versions</span>}>
              <ul className="st-versions">
                {current.versions.map((version) => (
                  <li key={version.version} className={cn(version.version === current.currentVersion && 'is-on')}>
                    <b>v{version.version}</b>
                    <span>{MODE_LABEL[version.mode] || version.mode}</span>
                    <small>{SITE_STYLE_LABEL[version.style] || version.style} · {version.layout} · {formatDate(version.createdAt)}{version.createdBy ? ` · ${version.createdBy}` : ''}</small>
                    {version.version === current.currentVersion ? <Badge tone="success">Affichée</Badge> : <Button size="sm" variant="ghost" onClick={() => void showVersion(version.version)}>Afficher</Button>}
                    <a href={version.previewUrl} target="_blank" rel="noopener noreferrer" className="text-xs font-semibold text-brand-700">Ouvrir</a>
                  </li>
                ))}
              </ul>
            </Panel>
          ) : null}
        </>
      ) : null}
    </div>
  )
}
