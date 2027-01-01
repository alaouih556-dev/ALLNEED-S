import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { AlertTriangle, Box, Download, ImagePlus, Images, Loader2, Maximize2, Megaphone, Minimize2, Orbit, RefreshCcw, Sparkles, Trash2, Wand2, X } from 'lucide-react'
import { createPortal } from 'react-dom'
import { Alert, Badge, Button, Field, Input, Select, Textarea } from '@/components/ui'
import { EmptyBox, LoadingRows, Panel } from '@/components/admin-kit'
import { apiRequest } from '@/lib/accompagnement'
import { cn } from '@/lib/utils'
import { formatDateTime, GENERATION_STATUS, newKey, postJson, uploadImage, type StudioAsset, type StudioGeneration, type StudioInput, type StudioPayload, type StudioWorkflow } from '@/features/projects/api'
import { ModuleHeader, useStudio } from './kit'

const FLOW_ICONS: Record<string, typeof Wand2> = { 'photo-image': Wand2, 'product-ads': Megaphone, 'photo-3d-ad': Box, 'photo-3d-360': Orbit }
const ACTIVE = new Set(['submitting', 'running'])
type Upload = { id: string; name: string; url: string }
type PromptPresetKey = 'view-360' | 'effect-3d'

const PROMPT_PRESETS: Record<PromptPresetKey, { label: string; description: string; prompt: string }> = {
  'view-360': {
    label: 'Vue à 360°',
    description: 'Pour voir le produit ou le lieu sous tous les angles.',
    prompt: "Transformation en vue 360° fluide autour du sujet principal, rotation complète et régulière à 360 degrés, éclairage studio doux et homogène, fond épuré professionnel, conservation fidèle des détails, textures et proportions d'origine.",
  },
  'effect-3d': {
    label: 'Effet 3D',
    description: 'Donne du relief et une impression de volume 3D.',
    prompt: "Conversion de la photo en rendu 3D photoréaliste en perspective isométrique, profondeur de champ naturelle, ombres douces réalistes, matériaux et textures haute définition, éclairage studio équilibré.",
  },
}

const DEFAULT_PROMPT_PRESET: Record<string, PromptPresetKey> = {
  'photo-image': 'effect-3d',
  'product-ads': 'effect-3d',
  'photo-3d-ad': 'effect-3d',
  'photo-3d-360': 'view-360',
}

const isPromptInput = (input: StudioInput) => (input.type === 'text' || input.multiline) && /prompt|consigne|instruction/i.test(`${input.id} ${input.label}`)

/* ---------- 8. 3D & 360° : workflows Magnific privés, conservés tels quels ---------- */
export function ModelsModule() {
  const { profile } = useStudio()
  const [data, setData] = useState<StudioPayload | null>(null)
  const [history, setHistory] = useState<StudioGeneration[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [selected, setSelected] = useState<string | null>(null)

  const load = useCallback(async () => {
    setError('')
    try {
      const [payload, generations] = await Promise.all([apiRequest<StudioPayload>('/api/studio/workflows'), apiRequest<StudioGeneration[]>('/api/studio/generations')])
      setData(payload)
      setHistory(generations)
      setSelected((current) => current ?? payload.workflows.find((flow) => flow.state === 'available')?.key ?? payload.workflows[0]?.key ?? null)
    } catch (cause) {
      setError((cause as Error).message)
    } finally {
      setLoading(false)
    }
  }, [])
  useEffect(() => { void load() }, [load])

  const activeIds = history.filter((item) => ACTIVE.has(item.status) || item.assets.some((asset) => asset.temporary && asset.available)).map((item) => item.id).join(',')
  useEffect(() => {
    if (!activeIds) return
    const timer = window.setInterval(async () => {
      for (const id of activeIds.split(',')) {
        const fresh = await apiRequest<StudioGeneration>(`/api/studio/generations/${id}`).catch(() => null)
        if (fresh) setHistory((rows) => rows.map((row) => (row.id === id ? fresh : row)))
      }
    }, 4000)
    return () => window.clearInterval(timer)
  }, [activeIds])

  const workflow = data?.workflows.find((flow) => flow.key === selected) ?? null
  const upsert = (generation: StudioGeneration) => setHistory((rows) => [generation, ...rows.filter((row) => row.id !== generation.id)])

  return (
    <div>
      <ModuleHeader icon={<Orbit size={20} />} title="3D & 360°" description="Vos workflows Magnific : photo vers image, visuels publicitaires, modèle 3D et présentation 360°. Chaque workflow est vérifié auprès de Magnific avant d’être proposé." provider="Magnific" />
      <Alert tone="info" className="mb-5">Ces workflows privés sont exécutés uniquement si votre compte Magnific les expose à l’API. Les rendus 3D sont livrés sous forme d’images ou de vidéos : aucune image fixe n’est présentée comme un modèle 3D interactif.</Alert>
      {error ? <Alert tone="danger" className="mb-5">{error}</Alert> : null}
      {loading ? <Panel><LoadingRows count={4} /></Panel> : null}
      {data && !data.configured ? (
        <Alert tone="warning" className="mb-5" title="Studio IA pas encore connecté">Les workflows sont prêts, mais aucune génération ne peut être lancée tant que l’accès à l’API Magnific n’est pas activé par l’administration.</Alert>
      ) : null}
      {data ? (
        <>
          <div className="pj-flow-grid">
            {data.workflows.map((flow) => {
              const Icon = FLOW_ICONS[flow.key] ?? Sparkles
              return (
                <button key={flow.key} type="button" className={cn('pj-flow-card', selected === flow.key && 'is-on')} aria-pressed={selected === flow.key} onClick={() => setSelected(flow.key)}>
                  <span className="pj-flow-icon"><Icon size={19} /></span>
                  <strong>{flow.name}</strong>
                  <small>{flow.description}</small>
                  <small>ID : {flow.flowId}</small>
                  {flow.state !== 'available' ? <em>{flow.state === 'not_configured' ? 'Non connecté' : 'Indisponible'}</em> : flow.cost != null ? <em className="is-ok">{flow.cost} crédits</em> : null}
                </button>
              )
            })}
          </div>
          <div className="pj-studio-layout">
            {workflow ? <RunForm key={workflow.key} workflow={workflow} organizations={data.organizations} defaultOrgId={profile.orgId || ''} canImport={data.canImport} onCreated={upsert} /> : null}
            <Panel title="Historique" description="Vos générations et leurs résultats." action={<Button size="sm" variant="ghost" onClick={() => void load()}><RefreshCcw size={14} />Actualiser</Button>}>
              {history.length ? <div className="pj-gen-list">{history.map((item) => <GenerationCard key={item.id} generation={item} />)}</div> : <EmptyBox icon={<Images size={20} />} title="Aucune génération" text="Vos créations apparaîtront ici." />}
            </Panel>
          </div>
          {data.canImport ? <ImportPanel generations={history.filter((item) => item.reviewStatus === 'pending')} orgs={data.organizations} onChange={load} /> : null}
        </>
      ) : null}
    </div>
  )
}

function RunForm({ workflow, organizations, defaultOrgId, canImport, onCreated }: { workflow: StudioWorkflow; organizations: StudioPayload['organizations']; defaultOrgId: string; canImport: boolean; onCreated: (item: StudioGeneration) => void }) {
  const promptInput = workflow.inputs.find(isPromptInput)
  const [values, setValues] = useState<Record<string, string>>(() => Object.fromEntries(workflow.inputs.filter((input) => input.type !== 'creation' && input.defaultValue != null).map((input) => [input.id, String(input.defaultValue)])))
  const [promptPreset, setPromptPreset] = useState<PromptPresetKey>(() => DEFAULT_PROMPT_PRESET[workflow.key] ?? 'effect-3d')
  const [promptDetails, setPromptDetails] = useState('')
  const [uploads, setUploads] = useState<Record<string, Upload>>({})
  const [orgId, setOrgId] = useState(organizations.some((org) => org.id === defaultOrgId) ? defaultOrgId : '')
  const [busy, setBusy] = useState(false)
  const [uploading, setUploading] = useState<string | null>(null)
  const [error, setError] = useState('')
  // Conservée si le réseau échoue : renvoyer le formulaire ne relance pas une seconde génération.
  const submissionKey = useRef(newKey())
  const available = workflow.state === 'available'
  const presetPrompt = PROMPT_PRESETS[promptPreset].prompt
  const promptPrefix = presetPrompt ? `${presetPrompt} Détails supplémentaires : ` : ''
  const maxPromptDetails = Math.max(0, 4000 - promptPrefix.length)
  const combinedPrompt = presetPrompt
    ? promptDetails.trim() ? `${promptPrefix}${promptDetails.trim()}` : presetPrompt
    : promptDetails.trim()
  const missing = useMemo(() => workflow.inputs.some((input) => {
    if (!input.required) return false
    if (input.id === promptInput?.id) return !combinedPrompt.trim()
    if (input.defaultValue != null) return false
    return input.type === 'creation' ? !uploads[input.id] : !values[input.id]?.trim()
  }), [workflow, promptInput, combinedPrompt, uploads, values])

  const choosePromptPreset = (key: PromptPresetKey) => {
    setPromptPreset(key)
    const preset = PROMPT_PRESETS[key].prompt
    const prefixLength = preset ? `${preset} Détails supplémentaires : `.length : 0
    setPromptDetails((current) => current.slice(0, Math.max(0, 4000 - prefixLength)))
  }

  const addFile = async (input: StudioInput, file?: File) => {
    if (!file) return
    setError('')
    setUploading(input.id)
    try {
      if (workflow.key === 'photo-3d-360' && file.type.startsWith('image/')) {
        const bitmap = await createImageBitmap(file)
        const ratio = bitmap.width / bitmap.height
        bitmap.close()
        if (Math.abs(ratio - 2) > 0.02) throw new Error('Pour une vue 360°, l’image doit être équirectangulaire au ratio 2:1.')
      }
      const uploaded = await uploadImage<Upload>('/api/studio/uploads', file)
      setUploads((current) => ({ ...current, [input.id]: uploaded }))
    } catch (cause) { setError((cause as Error).message) } finally { setUploading(null) }
  }
  const removeFile = async (input: StudioInput) => {
    const file = uploads[input.id]
    setUploads(({ [input.id]: _removed, ...rest }) => rest)
    if (file) await apiRequest(file.url, { method: 'DELETE' }).catch(() => undefined)
  }

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (busy || !available || missing) return
    setBusy(true)
    setError('')
    try {
      const inputs = Object.fromEntries(workflow.inputs.flatMap((input) => {
        const value = input.type === 'creation' ? uploads[input.id]?.id : input.id === promptInput?.id ? combinedPrompt : values[input.id]
        return value ? [[input.id, value]] : []
      }))
      const generation = await postJson<StudioGeneration>('/api/studio/generations', { submissionKey: submissionKey.current, workflowKey: workflow.key, orgId: orgId || undefined, inputs })
      onCreated(generation)
      submissionKey.current = newKey()
      setUploads({})
    } catch (cause) {
      setError((cause as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Panel title={workflow.name} description={workflow.description} className="pj-run-panel">
      <form onSubmit={submit} className="space-y-4 p-5">
        {!available ? <Alert tone="warning">{workflow.state === 'not_configured' ? 'Ce workflow sera disponible dès que l’API Magnific sera connectée.' : workflow.reason || 'Ce workflow est momentanément indisponible.'}</Alert> : null}
        {workflow.state === 'unavailable' && canImport ? <a className="text-sm font-semibold text-brand-700 underline" href="#studio-import-generation">Importer une génération existante</a> : null}
        {workflow.inputs.map((input) => input.type === 'creation' ? (
          <div key={input.id}>
            <p className="mb-1.5 text-xs font-semibold text-ink-700">{input.label}{input.required ? <span className="text-red-500"> *</span> : null}</p>
            {uploads[input.id] ? (
              <div className="pj-upload-preview">
                <img src={uploads[input.id].url} alt={uploads[input.id].name} />
                <span>{uploads[input.id].name}</span>
                <button type="button" aria-label="Retirer l’image" onClick={() => void removeFile(input)}><Trash2 size={15} /></button>
              </div>
            ) : (
              <label className={cn('pj-drop', !available && 'is-off')}>
                {uploading === input.id ? <Loader2 size={20} className="animate-spin" /> : <ImagePlus size={20} />}
                <span>{uploading === input.id ? 'Envoi de l’image…' : 'Choisir une image'}</span>
                <small>JPG, PNG ou WebP · 4 Mo maximum</small>
                <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" disabled={!available || Boolean(uploading)} onChange={(event) => { void addFile(input, event.target.files?.[0]); event.target.value = '' }} />
              </label>
            )}
          </div>
        ) : input.id === promptInput?.id ? (
          <div key={input.id} className="space-y-4">
            <section className="min-w-0 space-y-2" aria-labelledby={`${input.id}-preset-title`}>
              <h3 id={`${input.id}-preset-title`} className="text-sm font-semibold text-ink-800">Choisissez le style de rendu</h3>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {(Object.entries(PROMPT_PRESETS) as Array<[PromptPresetKey, typeof PROMPT_PRESETS[PromptPresetKey]]>).map(([key, preset]) => (
                  <button
                    key={key}
                    type="button"
                    aria-pressed={promptPreset === key}
                    onClick={() => choosePromptPreset(key)}
                    className={cn(
                      'w-full rounded-xl border p-3 text-left text-xs font-semibold leading-snug transition',
                      promptPreset === key ? 'border-brand-500 bg-brand-50 ring-1 ring-brand-200' : 'border-ink-200 bg-white hover:border-brand-300 hover:bg-ink-50',
                    )}
                  >
                    <span className="block text-ink-900">{preset.label}</span>
                  </button>
                ))}
              </div>
              <p className="text-xs text-ink-500">{PROMPT_PRESETS[promptPreset].description}</p>
            </section>
            <Field
              label="Ajouter un détail (facultatif)"
            >
              <Textarea
                rows={3}
                maxLength={maxPromptDetails}
                value={promptDetails}
                onChange={(event) => setPromptDetails(event.target.value.slice(0, maxPromptDetails))}
                placeholder="Ex. : fond blanc, lumière douce, style moderne..."
              />
            </Field>
          </div>
        ) : (
          <Field key={input.id} label={input.label} required={input.required}>
            {input.type === 'select' && input.options.length ? (
              <Select value={values[input.id] ?? ''} onChange={(event) => setValues((v) => ({ ...v, [input.id]: event.target.value }))}>
                <option value="">Choisir…</option>
                {input.options.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
              </Select>
            ) : input.type === 'number' ? (
              <Input type="number" value={values[input.id] ?? ''} onChange={(event) => setValues((v) => ({ ...v, [input.id]: event.target.value }))} />
            ) : input.multiline || input.type === 'text' ? (
              <Textarea rows={3} maxLength={4000} value={values[input.id] ?? ''} onChange={(event) => setValues((v) => ({ ...v, [input.id]: event.target.value }))} />
            ) : (
              <Input maxLength={300} value={values[input.id] ?? ''} onChange={(event) => setValues((v) => ({ ...v, [input.id]: event.target.value }))} />
            )}
          </Field>
        ))}
        {organizations.length ? (
          <Field label="Pour le client" hint="Facultatif. Le résultat sera visible par les personnes autorisées sur ce client.">
            <Select value={orgId} onChange={(event) => setOrgId(event.target.value)}>
              <option value="">Usage interne</option>
              {organizations.map((org) => <option key={org.id} value={org.id}>{org.name}</option>)}
            </Select>
          </Field>
        ) : null}
        {error ? <Alert tone="danger">{error}</Alert> : null}
        <Button type="submit" fullWidth disabled={!available || missing || busy || Boolean(uploading)}>
          {busy ? <Loader2 size={16} className="animate-spin" /> : <Sparkles size={16} />}
          {busy ? 'Lancement…' : 'Générer'}
        </Button>
      </form>
    </Panel>
  )
}

function AssetView({ asset, isPanorama, onPreview }: { asset: StudioAsset; isPanorama?: boolean; onPreview: (asset: StudioAsset, trigger: HTMLButtonElement) => void }) {
  if (!asset.available) return <div className="pj-asset-expired">Fichier expiré</div>
  if (isPanorama && asset.width && asset.height && Math.abs(asset.width / asset.height - 2) > 0.02) return <div className="pj-asset-expired">Aperçu masqué : le rendu n’est pas au ratio équirectangulaire 2:1. <a href={asset.downloadUrl} download>Télécharger</a></div>
  return (
    <figure className="pj-asset">
      {asset.type === 'image' && isPanorama ? <PanoramaViewer asset={asset} /> : asset.type === 'image' ? (
        <button type="button" className="group relative block w-full cursor-zoom-in text-left" aria-label="Agrandir l’image" onClick={(event) => onPreview(asset, event.currentTarget)}>
          <img src={asset.url} alt="Rendu généré (image fixe)" loading="lazy" />
          <span aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-0 flex items-center justify-center gap-1.5 bg-ink-950/70 px-2 py-2 text-xs font-semibold text-white">
            <Maximize2 size={14} />Agrandir l’image
          </span>
        </button>
      ) : asset.type === 'video' ? <video src={asset.url} controls playsInline loop preload="metadata" aria-label="Rendu vidéo (rotation 360° si le workflow la produit)" /> : <audio src={asset.url} controls />}
      <figcaption className="pj-asset-type">{asset.type === 'image' ? 'Image' : asset.type === 'video' ? 'Vidéo' : 'Audio'}</figcaption>
      <a href={asset.downloadUrl} download aria-label="Télécharger" className="pj-asset-dl"><Download size={15} /></a>
    </figure>
  )
}

function PanoramaViewer({ asset }: { asset: StudioAsset }) {
  const [x, setX] = useState(0); const [zoom, setZoom] = useState(1); const [drag, setDrag] = useState<number | null>(null); const [gyro, setGyro] = useState(false); const ref = useRef<HTMLDivElement | null>(null)
  useEffect(() => { if (!gyro) return; const onOrientation = (event: DeviceOrientationEvent) => setX(Math.round((event.alpha || 0) * 2)); window.addEventListener('deviceorientation', onOrientation); return () => window.removeEventListener('deviceorientation', onOrientation) }, [gyro])
  const fullscreen = () => { if (ref.current?.requestFullscreen) void ref.current.requestFullscreen() }
  return <div ref={ref} className="relative overflow-hidden rounded-xl bg-black" onPointerDown={(event) => { setDrag(event.clientX); event.currentTarget.setPointerCapture(event.pointerId) }} onPointerMove={(event) => { if (drag !== null) { setX((current) => current + (drag - event.clientX)); setDrag(event.clientX) } }} onPointerUp={() => setDrag(null)} onWheel={(event) => { event.preventDefault(); setZoom((current) => Math.min(3, Math.max(1, current - event.deltaY / 1000))) }}>
    <img src={asset.url} alt="Vue panoramique 360 degrés" className="block h-56 w-full object-cover" style={{ transform: `translateX(${(-x % 100) / 4}%) scale(${zoom})`, transformOrigin: 'center' }} onError={(event) => { event.currentTarget.alt = 'Aperçu 360 indisponible ; utilisez le téléchargement.' }} />
    <div className="absolute bottom-2 left-2 right-2 flex flex-wrap gap-1.5"><Button size="sm" variant="outline" onClick={() => setZoom((current) => Math.min(3, current + .25))}>Zoom +</Button><Button size="sm" variant="outline" onClick={() => setZoom((current) => Math.max(1, current - .25))}>Zoom −</Button><Button size="sm" variant="outline" onClick={fullscreen}>Plein écran</Button><Button size="sm" variant="outline" onClick={() => setGyro((current) => !current)}>{gyro ? 'Gyroscope actif' : 'Activer gyroscope'}</Button></div>
  </div>
}

function GenerationCard({ generation }: { generation: StudioGeneration }) {
  const status = GENERATION_STATUS[generation.status] ?? { label: generation.status, tone: 'neutral' as const }
  const active = ACTIVE.has(generation.status)
  const [previewAsset, setPreviewAsset] = useState<StudioAsset | null>(null)
  const [isExpanded, setIsExpanded] = useState(false)
  const previewTriggerRef = useRef<HTMLButtonElement | null>(null)
  const previewCloseRef = useRef<HTMLButtonElement | null>(null)
  const openPreview = useCallback((asset: StudioAsset, trigger: HTMLButtonElement) => {
    previewTriggerRef.current = trigger
    setIsExpanded(false)
    setPreviewAsset(asset)
  }, [])
  const closePreview = useCallback(() => {
    setIsExpanded(false)
    setPreviewAsset(null)
    previewTriggerRef.current?.focus()
  }, [])

  useEffect(() => {
    if (!previewAsset) return
    const previousOverflow = document.body.style.overflow
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') closePreview()
    }
    document.body.style.overflow = 'hidden'
    window.addEventListener('keydown', onKeyDown)
    previewCloseRef.current?.focus()
    return () => {
      document.body.style.overflow = previousOverflow
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [previewAsset, closePreview])

  return (
    <article className="pj-gen-card">
      <header>
        <div className="min-w-0">
          <strong>{generation.workflowName}</strong>
          <small>{formatDateTime(generation.createdAt)}{generation.organizationName ? ` · ${generation.organizationName}` : ''}{generation.ownerName ? ` · ${generation.ownerName}` : ''}</small>
        </div>
        <Badge tone={status.tone}>{active ? <Loader2 size={11} className="mr-1 animate-spin" /> : null}{status.label}</Badge>
      </header>
      {generation.prompt ? <p className="pj-gen-prompt">{generation.prompt}</p> : null}
      {generation.error ? <p className="pj-gen-error"><AlertTriangle size={13} />{generation.error}</p> : null}
      {generation.assets.length ? <div className="pj-asset-grid">{generation.assets.map((asset) => <AssetView key={asset.id} asset={asset} isPanorama={generation.workflowKey === 'photo-3d-360'} onPreview={openPreview} />)}</div> : null}
      {generation.assets.some((asset) => asset.temporary && asset.available) ? <p className="pj-gen-note">Copie sécurisée en cours. Téléchargez ce fichier si elle n’aboutit pas : le lien expire après 12 heures.</p> : null}
      {previewAsset && typeof document !== 'undefined' ? createPortal(
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4" onClick={closePreview}>
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Aperçu de l’image"
            className="flex max-h-[95vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex shrink-0 items-center justify-end gap-2 border-b border-ink-100 p-3">
              <a href={previewAsset.downloadUrl} download aria-label="Télécharger" title="Télécharger" className="inline-flex h-9 items-center justify-center gap-2 rounded-lg bg-brand-700 px-3 text-sm font-semibold text-white transition hover:bg-brand-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-400 focus-visible:ring-offset-2">
                <Download size={17} /><span>Télécharger</span>
              </a>
              <button ref={previewCloseRef} type="button" onClick={closePreview} aria-label="Fermer" title="Fermer" className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-ink-600 transition hover:bg-ink-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-400">
                <X size={19} />
              </button>
            </div>
            <div className="relative flex max-h-[calc(95vh-4rem)] min-h-0 w-full items-center justify-center overflow-auto p-4">
              <img
                src={previewAsset.url}
                alt="Rendu généré (image fixe)"
                className={cn(
                  'h-auto w-auto rounded-lg object-contain transition-all duration-300',
                  isExpanded ? 'max-h-[85vh] max-w-[90vw]' : 'max-h-[60vh] max-w-full',
                )}
              />
              <button
                type="button"
                onClick={() => setIsExpanded((expanded) => !expanded)}
                aria-label={isExpanded ? 'Réduire' : 'Agrandir'}
                title={isExpanded ? 'Réduire' : 'Agrandir'}
                className="absolute right-3 top-3 inline-flex h-9 w-9 items-center justify-center rounded-full bg-white/90 text-ink-800 shadow-md transition hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-400"
              >
                {isExpanded ? <Minimize2 size={18} /> : <Maximize2 size={18} />}
              </button>
            </div>
          </div>
        </div>,
        document.body,
      ) : null}
    </article>
  )
}

function ImportPanel({ generations, orgs, onChange }: { generations: StudioGeneration[]; orgs: StudioPayload['organizations']; onChange: () => Promise<void> }) {
  const [runId, setRunId] = useState('')
  const [error, setError] = useState('')
  const [picks, setPicks] = useState<Record<string, { orgId: string; ownerId: string }>>({})

  const importRun = async (event: FormEvent) => {
    event.preventDefault()
    setError('')
    try { await postJson('/api/studio/imports', { runId: runId.trim() }); setRunId(''); await onChange() } catch (cause) { setError((cause as Error).message) }
  }
  const assign = async (id: string) => {
    setError('')
    try { await postJson(`/api/studio/imports/${id}`, picks[id], 'PATCH'); await onChange() } catch (cause) { setError((cause as Error).message) }
  }

  return (
    <div id="studio-import-generation">
    <Panel title="Importer une génération" description="Magnific ne fournit pas de liste des exécutions : l’import se fait par identifiant. Rien n’est visible par un client avant votre affectation." className="mt-5">
      <div className="space-y-4 p-5">
        <form onSubmit={importRun} className="flex flex-col gap-2 sm:flex-row">
          <Input value={runId} onChange={(event) => setRunId(event.target.value)} placeholder="Identifiant d’exécution" />
          <Button type="submit" variant="outline" disabled={!runId.trim()}>Importer</Button>
        </form>
        {error ? <Alert tone="danger">{error}</Alert> : null}
        {generations.map((item) => {
          const pick = picks[item.id] ?? { orgId: '', ownerId: '' }
          const users = orgs.find((org) => org.id === pick.orgId)?.users ?? []
          return (
            <div key={item.id} className="pj-import-row">
              <div className="min-w-0"><strong>{item.workflowName}</strong><small>{item.assets.length} fichier(s) · à affecter</small></div>
              <Select value={pick.orgId} onChange={(event) => setPicks((all) => ({ ...all, [item.id]: { orgId: event.target.value, ownerId: '' } }))}>
                <option value="">Entreprise…</option>
                {orgs.map((org) => <option key={org.id} value={org.id}>{org.name}</option>)}
              </Select>
              <Select value={pick.ownerId} disabled={!pick.orgId} onChange={(event) => setPicks((all) => ({ ...all, [item.id]: { ...pick, ownerId: event.target.value } }))}>
                <option value="">Utilisateur…</option>
                {users.map((user) => <option key={user.id} value={user.id}>{user.name}</option>)}
              </Select>
              <Button size="sm" disabled={!pick.orgId || !pick.ownerId} onClick={() => void assign(item.id)}>Valider</Button>
            </div>
          )
        })}
      </div>
    </Panel>
    </div>
  )
}
