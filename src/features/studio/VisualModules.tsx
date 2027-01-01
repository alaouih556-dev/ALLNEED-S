import { useEffect, useState } from 'react'
import { AlertTriangle, Check, Copy, Download, ImageIcon, Loader2, Megaphone, RefreshCcw, Save, Trash2 } from 'lucide-react'
import { Alert, Badge, Button, Checkbox, Field, Input, Select, Textarea } from '@/components/ui'
import { EmptyBox, Panel } from '@/components/admin-kit'
import { cn } from '@/lib/utils'
import { api, copyText, downloadResized, errorMessage, formatDate, PHOTO_MODE_LABEL, postJson, type Asset, type Generation, type SocialPost } from './api'
import { Chips, ErrorLine, GenerateButton, ModuleHeader, ProviderNotice, useAction, useDraft, useProviderReady, useStudio } from './kit'
import { FilesPanel } from './ProfileModule'

/* ---------- 4. Réseaux sociaux IA ---------- */
export function SocialModule() {
  const { config, profile, reloadProfile } = useStudio()
  const formats = config.options.socialFormats
  const [form, setForm] = useDraft('social.form', { format: 'instagram-square', objective: '', message: '', product: '', tone: 'professional', prompt: '', withImage: true, referenceAssetId: '' })
  const [posts, setPosts] = useState<SocialPost[] | null>(null)
  const [error, setError] = useState('')
  const generate = useAction()
  const textReady = useProviderReady(['gemini'])
  const imageReady = useProviderReady(['magnific'])
  const photos = profile.assets.filter((asset) => ['company-photo', 'product-photo', 'photo', 'brand'].includes(asset.kind))
  useEffect(() => { api<SocialPost[]>(`/api/studio/profiles/${profile.id}/social`).then(setPosts).catch((cause) => setError(errorMessage(cause))) }, [profile.id])
  const set = <K extends keyof typeof form>(key: K, value: (typeof form)[K]) => setForm((current) => ({ ...current, [key]: value }))

  const run = () => generate.run(async (submissionKey) => {
    const post = await postJson<SocialPost>(`/api/studio/profiles/${profile.id}/social`, { submissionKey, ...form, withImage: form.withImage && !form.referenceAssetId, referenceAssetIds: form.referenceAssetId ? [form.referenceAssetId] : [] })
    setPosts((rows) => [post, ...(rows || [])])
    void reloadProfile()
  })
  const replace = (post: SocialPost) => setPosts((rows) => (rows || []).map((row) => (row.id === post.id ? post : row)))

  return (
    <div className="space-y-5">
      <ModuleHeader icon={<Megaphone size={20} />} title="Réseaux sociaux IA" description="Légendes, appels à l’action, hashtags et visuels aux formats de chaque plateforme. Aucune publication automatique." provider="Gemini + Magnific" />
      <ProviderNotice needs={form.withImage && !form.referenceAssetId ? ['gemini', 'magnific'] : ['gemini']} />
      <Panel>
        <div className="st-form-grid p-5">
          <Field label="Plateforme et format">
            <Select value={form.format} onChange={(event) => set('format', event.target.value)}>
              {Object.entries(formats).map(([key, spec]) => <option key={key} value={key}>{spec.platform} · {spec.label}</option>)}
            </Select>
          </Field>
          <Field label="Objectif"><Input maxLength={300} value={form.objective} onChange={(event) => set('objective', event.target.value)} placeholder="Notoriété, promotion, recrutement…" /></Field>
          <Field label="Message promotionnel" className="st-span"><Textarea rows={2} maxLength={1000} value={form.message} onChange={(event) => set('message', event.target.value)} /></Field>
          <Field label="Produit ou service"><Input maxLength={300} value={form.product} onChange={(event) => set('product', event.target.value)} /></Field>
          <Field label="Ton"><Chips value={form.tone} options={Object.keys(config.options.tones)} labels={Object.fromEntries(Object.entries(config.options.tones).map(([key, label]) => [key, label.charAt(0).toUpperCase() + label.slice(1)]))} onChange={(value) => set('tone', value)} /></Field>
          <Field label="Consigne personnalisée" className="st-span"><Textarea rows={2} maxLength={1500} value={form.prompt} onChange={(event) => set('prompt', event.target.value)} /></Field>
          <Field label="Image" className="st-span">
            <div className="space-y-2">
              <Checkbox checked={form.withImage && !form.referenceAssetId} onChange={(event) => { const checked = event.target.checked; setForm((current) => ({ ...current, withImage: checked, referenceAssetId: checked ? '' : current.referenceAssetId })) }} label="Générer un visuel publicitaire (Magnific)" />
              {photos.length ? (
                <Select value={form.referenceAssetId} onChange={(event) => setForm((current) => ({ ...current, referenceAssetId: event.target.value, withImage: !event.target.value && current.withImage }))} aria-label="Utiliser une de mes images">
                  <option value="">… ou utiliser une de mes images</option>
                  {photos.map((asset) => <option key={asset.id} value={asset.id}>{asset.name}</option>)}
                </Select>
              ) : null}
            </div>
          </Field>
        </div>
        <div className="flex flex-wrap items-center gap-3 px-5 pb-5">
          <GenerateButton busy={generate.busy} disabled={!textReady || (form.withImage && !form.referenceAssetId && !imageReady)} onClick={() => void run()}>Générer la publication</GenerateButton>
          <ErrorLine error={generate.error} />
        </div>
      </Panel>
      {error ? <Alert tone="danger">{error}</Alert> : null}
      <Panel title="Historique des publications">
        {posts?.length ? <div className="st-post-list p-5">{posts.map((post) => <PostCard key={post.id} post={post} onChange={replace} onRemove={() => setPosts((rows) => (rows || []).filter((row) => row.id !== post.id))} imageReady={imageReady} textReady={textReady} />)}</div> : <EmptyBox icon={<Megaphone size={20} />} title="Aucune publication" text="Vos publications générées apparaîtront ici." />}
      </Panel>
    </div>
  )
}

function PostCard({ post, onChange, onRemove, imageReady, textReady }: { post: SocialPost; onChange: (post: SocialPost) => void; onRemove: () => void; imageReady: boolean; textReady: boolean }) {
  const [caption, setCaption] = useState(post.caption)
  const [cta, setCta] = useState(post.callToAction)
  const [tags, setTags] = useState(post.hashtags.join(' '))
  const [copied, setCopied] = useState(false)
  const action = useAction()
  useEffect(() => { setCaption(post.caption); setCta(post.callToAction); setTags(post.hashtags.join(' ')) }, [post.version, post.caption, post.callToAction, post.hashtags])
  const dirty = caption !== post.caption || cta !== post.callToAction || tags !== post.hashtags.join(' ')
  const save = () => action.run(async () => onChange(await postJson<SocialPost>(`/api/studio/social/${post.id}`, { caption, callToAction: cta, hashtags: tags.split(/\s+/).filter(Boolean) }, 'PATCH')))
  const regenerate = (part: 'text' | 'image') => action.run(async () => onChange(await postJson<SocialPost>(`/api/studio/social/${post.id}/regenerate`, { part })))
  const remove = () => action.run(async () => { await postJson(`/api/studio/social/${post.id}`, { archived: true }, 'PATCH'); onRemove() })
  const full = `${caption}\n\n${cta}\n\n${tags}`.trim()
  const spec = post.formatSpec
  return (
    <article className="st-post">
      <div className="st-post-media" style={{ aspectRatio: `${spec.width} / ${spec.height}` }}>{post.image ? <img src={post.image.url} alt="Visuel de la publication" /> : <span><ImageIcon size={18} />Sans visuel</span>}</div>
      <div className="st-post-body">
        <header><Badge tone="brand">{spec.platform}</Badge><small>{spec.label} · v{post.version} · {formatDate(post.updatedAt)}</small></header>
        {post.error ? <p className="st-error"><AlertTriangle size={13} />{post.error}</p> : null}
        <Textarea rows={5} maxLength={2200} value={caption} onChange={(event) => setCaption(event.target.value)} aria-label="Légende" />
        <Input maxLength={200} value={cta} onChange={(event) => setCta(event.target.value)} aria-label="Appel à l’action" placeholder="Appel à l’action" />
        <Input value={tags} onChange={(event) => setTags(event.target.value)} aria-label="Hashtags" placeholder="#hashtags" />
        <div className="flex flex-wrap gap-1.5">
          {dirty ? <Button size="sm" onClick={() => void save()} disabled={action.busy}><Save size={13} />Enregistrer</Button> : null}
          <Button size="sm" variant="ghost" onClick={() => void copyText(full).then((ok) => { setCopied(ok); setTimeout(() => setCopied(false), 1400) })}>{copied ? <Check size={13} /> : <Copy size={13} />}Copier</Button>
          <Button size="sm" variant="ghost" disabled={!textReady || action.busy} onClick={() => void regenerate('text')}><RefreshCcw size={13} />Texte</Button>
          <Button size="sm" variant="ghost" disabled={!imageReady || action.busy} onClick={() => void regenerate('image')}><RefreshCcw size={13} />Visuel</Button>
          {post.image ? <a href={post.image.downloadUrl} download><Button size="sm" variant="ghost"><Download size={13} />Original</Button></a> : null}
          {post.image ? <Button size="sm" variant="ghost" onClick={() => void downloadResized(post.image!.url, spec.width, spec.height, `${spec.platform}-${spec.width}x${spec.height}.png`).catch(() => undefined)}><Download size={13} />{spec.width}×{spec.height}</Button> : null}
          <Button size="sm" variant="ghost" onClick={() => void remove()} aria-label="Supprimer"><Trash2 size={13} className="text-red-600" /></Button>
        </div>
        {action.busy ? <small className="inline-flex items-center gap-1 text-xs text-ink-500"><Loader2 size={12} className="animate-spin" />Traitement…</small> : null}
        <ErrorLine error={action.error} />
      </div>
    </article>
  )
}

/* ---------- 7. Photo IA ---------- */
export function PhotoModule() {
  const { config, profile, setProfile, reloadProfile } = useStudio()
  const [form, setForm] = useDraft('photo.form', { mode: 'studio', category: '', style: '', prompt: '', sourceAssetId: '' })
  const [history, setHistory] = useState<Generation[]>([])
  const generate = useAction()
  const ready = useProviderReady(['magnific'])
  const sources = profile.assets.filter((asset) => ['product-photo', 'company-photo'].includes(asset.kind))
  const set = <K extends keyof typeof form>(key: K, value: (typeof form)[K]) => setForm((current) => ({ ...current, [key]: value }))
  useEffect(() => { api<Generation[]>(`/api/studio/profiles/${profile.id}/generations?type=photo`).then(setHistory).catch(() => undefined) }, [profile.id])
  const running = history.filter((item) => item.status === 'running').map((item) => item.id).join(',')
  useEffect(() => {
    if (!running) return
    const timer = window.setInterval(async () => {
      for (const id of running.split(',')) {
        const fresh = await api<Generation>(`/api/studio/jobs/${id}`).catch(() => null)
        if (fresh) setHistory((rows) => rows.map((row) => (row.id === id ? fresh : row)))
      }
    }, 4000)
    return () => window.clearInterval(timer)
  }, [running])
  const needsSource = form.mode === 'remove-background'
  const run = () => generate.run(async (submissionKey) => {
    const result = await postJson<Generation>(`/api/studio/profiles/${profile.id}/photos`, { submissionKey, ...form, sourceAssetId: form.sourceAssetId || undefined })
    setHistory((rows) => [result, ...rows])
    void reloadProfile()
  })
  const assetById = (id: unknown) => profile.assets.find((asset) => asset.id === id) || null

  return (
    <div className="space-y-5">
      <ModuleHeader icon={<ImageIcon size={20} />} title="Photo IA" description="Photos produit professionnelles : fond blanc, studio, lifestyle, publicité, détourage. L’identité du produit est préservée autant que possible." provider="Magnific" />
      <ProviderNotice needs={['magnific']} />
      <FilesPanel profile={profile} onChange={setProfile} kinds={['product-photo']} />
      <Panel title="Nouvelle photo">
        <div className="space-y-4 p-5">
          <Alert tone={config.storage.available ? 'success' : 'info'} title={config.storage.available ? 'Retouche et détourage disponibles' : 'Retouche et détourage indisponibles'}>
            {config.storage.available ? 'Le stockage privé est prêt pour les photos source.' : `${config.storage.message} La génération texte → image Magnific reste disponible sans photo source.`}
          </Alert>
          <Field label="Rendu souhaité"><Chips value={form.mode} options={config.options.photoModes} labels={PHOTO_MODE_LABEL} onChange={(value) => set('mode', value)} /></Field>
          <Field label="Photo source" hint={config.storage.available ? 'Avec une photo, le produit est conservé et seul le décor change.' : 'Indisponible tant que le stockage privé n’est pas prêt. Sans photo source, l’image est créée à partir de votre description.'}>
            <div className="st-source-pick">
              <button type="button" className={cn(!form.sourceAssetId && 'is-on')} onClick={() => set('sourceAssetId', '')}>Sans photo</button>
              {sources.map((asset) => <button key={asset.id} type="button" className={cn(form.sourceAssetId === asset.id && 'is-on')} onClick={() => set('sourceAssetId', asset.id)} aria-label={`Utiliser ${asset.name}`}><img src={asset.url} alt="" /></button>)}
            </div>
          </Field>
          <div className="st-form-grid">
            <Field label="Catégorie de produit"><Input maxLength={120} value={form.category} onChange={(event) => set('category', event.target.value)} placeholder="Cosmétique, alimentaire, mode…" /></Field>
            <Field label="Style visuel"><Input maxLength={200} value={form.style} onChange={(event) => set('style', event.target.value)} placeholder="Minimaliste, chaleureux, luxe…" /></Field>
            <Field label="Consigne personnalisée" className="st-span"><Textarea rows={2} maxLength={1500} value={form.prompt} onChange={(event) => set('prompt', event.target.value)} /></Field>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <GenerateButton busy={generate.busy} disabled={!ready || (Boolean(form.sourceAssetId) && !config.storage.available) || (needsSource && !form.sourceAssetId) || (form.mode === 'custom' && !form.prompt.trim())} onClick={() => void run()}>Générer la photo</GenerateButton>
            {needsSource && !form.sourceAssetId ? <small className="text-xs text-ink-500">Choisissez la photo à détourer.</small> : null}
          </div>
          <ErrorLine error={generate.error} />
        </div>
      </Panel>
      <Panel title="Historique">
        {history.length ? (
          <div className="st-photo-list p-5">
            {history.map((item) => {
              const source = assetById(item.input.sourceAssetId)
              return (
                <article key={item.id} className="st-photo">
                  <header><b>{PHOTO_MODE_LABEL[String(item.input.mode)] || 'Photo'}</b><Badge tone={item.status === 'completed' ? 'success' : item.status === 'failed' ? 'danger' : 'info'}>{item.status === 'running' ? <Loader2 size={11} className="mr-1 animate-spin" /> : null}{item.status === 'completed' ? 'Terminée' : item.status === 'failed' ? 'Échec' : 'En cours'}</Badge><small>{formatDate(item.createdAt)}</small></header>
                  {item.error ? <p className="st-error"><AlertTriangle size={13} />{item.error}</p> : null}
                  {item.assets[0] ? (source ? <BeforeAfter before={source} after={item.assets[0]} /> : <img className="st-photo-img" src={item.assets[0].url} alt="Photo générée" />) : null}
                  {item.assets[0] ? <a href={item.assets[0].downloadUrl} download><Button size="sm" variant="outline"><Download size={13} />Télécharger</Button></a> : null}
                </article>
              )
            })}
          </div>
        ) : <EmptyBox icon={<ImageIcon size={20} />} title="Aucune photo générée" />}
      </Panel>
    </div>
  )
}

function BeforeAfter({ before, after }: { before: Asset; after: Asset }) {
  const [split, setSplit] = useState(50)
  return (
    <div className="st-compare" aria-label="Comparaison avant / après">
      <img src={after.url} alt="Après" />
      <div style={{ width: `${split}%` }}><img src={before.url} alt="Avant" /></div>
      <span className="st-compare-tag is-left">Avant</span><span className="st-compare-tag is-right">Après</span>
      <input type="range" min={0} max={100} value={split} onChange={(event) => setSplit(Number(event.target.value))} aria-label="Curseur avant / après" />
    </div>
  )
}
