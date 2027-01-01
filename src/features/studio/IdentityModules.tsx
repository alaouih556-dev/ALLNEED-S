import { useEffect, useState } from 'react'
import { Check, Copy, Download, FileText, Palette, PenTool, RefreshCcw, Save, Star } from 'lucide-react'
import { Alert, Button, Field, Input, Select, Textarea } from '@/components/ui'
import { EmptyBox, Panel } from '@/components/admin-kit'
import { cn } from '@/lib/utils'
import { api, copyText, downloadText, LOGO_STYLE_LABEL, postJson, type Generation, type Palette as PaletteT, type Profile } from './api'
import { Chips, DocumentPreview, ErrorLine, GenerateButton, ModuleHeader, ProviderNotice, useAction, useDraft, useProviderReady, useStudio } from './kit'
import { FilesPanel, Thumb } from './ProfileModule'

/* ---------- 1. Descriptions IA ---------- */
export function DescriptionsModule() {
  const { config, profile, setProfile } = useStudio()
  const fields = config.options.descriptionFields
  const [values, setValues] = useDraft<Record<string, string>>('descriptions.values', { ...profile.descriptions })
  const [instructions, setInstructions] = useDraft('descriptions.instructions', '')
  const [copied, setCopied] = useState('')
  const [saved, setSaved] = useState(false)
  const [exportFormat, setExportFormat] = useState<'pdf' | 'md' | 'docx'>('pdf')
  const generate = useAction()
  const save = useAction()
  const ready = useProviderReady(['gemini'])
  const filled = fields.some((field) => values[field.key])

  const run = () => generate.run(async (submissionKey) => {
    const result = await postJson<Generation>(`/api/studio/profiles/${profile.id}/descriptions/generate`, { submissionKey, instructions })
    if (result.output) setValues(result.output as Record<string, string>)
    setSaved(false)
  })
  const persist = () => save.run(async () => { setProfile(await postJson<Profile>(`/api/studio/profiles/${profile.id}/descriptions`, values, 'PUT')); setSaved(true) })
  const exportAll = (format: 'pdf' | 'md' | 'docx') => {
    setExportFormat(format)
    if (format === 'md') return downloadText(`${profile.companyName}-descriptions.md`, fields.filter((field) => values[field.key]).map((field) => `## ${field.label}\n\n${values[field.key]}`).join('\n\n'), 'text/markdown')
    const link = document.createElement('a')
    link.href = `/api/studio/profiles/${profile.id}/descriptions/export.${format}`
    link.download = `${profile.companyName}-descriptions.${format}`
    link.style.display = 'none'
    document.body.appendChild(link)
    link.click()
    link.remove()
  }
  const copy = async (key: string, value: string) => { if (await copyText(value)) { setCopied(key); setTimeout(() => setCopied(''), 1500) } }

  return (
    <div className="space-y-5">
      <ModuleHeader icon={<FileText size={20} />} title="Descriptions IA" description="Présentation, mission, valeurs, slogan, textes SEO et réseaux sociaux, à partir de votre profil. Les autres modules réutilisent le contenu enregistré." provider="Gemini" />
      <ProviderNotice needs={['gemini']} />
      <Panel>
        <div className="flex flex-col gap-3 p-5 sm:flex-row sm:items-end">
          <Field label="Consignes facultatives" className="flex-1"><Input maxLength={1500} value={instructions} onChange={(event) => setInstructions(event.target.value)} placeholder="Ex. insister sur l’accueil des familles" /></Field>
          <GenerateButton busy={generate.busy} disabled={!ready} onClick={() => void run()}>{filled ? 'Régénérer' : 'Générer'}</GenerateButton>
        </div>
        <div className="px-5 pb-4"><ErrorLine error={generate.error} /><p className="text-xs text-ink-500">L’IA n’invente ni chiffres, ni certifications, ni avis clients : relisez et complétez avant d’enregistrer.</p></div>
      </Panel>
      {filled ? (
        <Panel title="Contenus" description="Modifiez librement chaque texte avant de l’enregistrer." action={<div className="flex items-center gap-2"><Select aria-label="Format d’export des descriptions" value={exportFormat} onChange={(event) => setExportFormat(event.target.value as 'pdf' | 'md' | 'docx')}><option value="pdf">PDF</option><option value="md">MD</option><option value="docx">DOCX</option></Select><Button size="sm" variant="ghost" onClick={() => exportAll(exportFormat)}><Download size={14} />Télécharger</Button><Button size="sm" variant="outline" onClick={() => void persist()} disabled={save.busy}>{saved ? <Check size={14} /> : <Save size={14} />}{saved ? 'Enregistré' : 'Enregistrer'}</Button></div>}>
          <div className="st-text-grid p-5">
            {fields.map((field) => (
              <Field key={field.key} label={field.label} className={field.max > 900 ? 'st-span' : undefined}>
                <div className="st-copyfield">
                  <Textarea aria-label={field.label} rows={field.max > 900 ? 5 : field.max > 300 ? 3 : 2} maxLength={field.max} value={values[field.key] || ''} onChange={(event) => { setValues((current) => ({ ...current, [field.key]: event.target.value })); setSaved(false) }} />
                  <button type="button" aria-label={`Copier ${field.label}`} onClick={() => void copy(field.key, values[field.key] || '')}>{copied === field.key ? <Check size={13} /> : <Copy size={13} />}</button>
                </div>
              </Field>
            ))}
          </div>
          <div className="px-5 pb-5"><ErrorLine error={save.error} /></div>
        </Panel>
      ) : <Panel><EmptyBox icon={<FileText size={20} />} title="Aucune description pour le moment" text="Générez une première version à partir de votre profil d’entreprise." /></Panel>}
    </div>
  )
}

/* ---------- 2. Logo IA ---------- */
export function LogoModule() {
  const { config, profile, setProfile, reloadProfile } = useStudio()
  const [style, setStyle] = useDraft('logo.style', 'modern')
  const [customStyle, setCustomStyle] = useDraft('logo.custom', '')
  const [instructions, setInstructions] = useDraft('logo.instructions', '')
  const generate = useAction()
  const choose = useAction()
  const [slot, setSlot] = useState<number | null>(null)
  const ready = useProviderReady(['magnific'])
  const proposals = [0, 1, 2].map((index) => profile.logoProposals[index] || null)
  const uploaded = profile.assets.filter((asset) => asset.kind === 'logo-upload')
  const derivatives = profile.logo ? profile.assets.filter((asset) => asset.kind === 'logo-derivative' && asset.generationId === profile.logo?.id) : []

  const run = (index: number | null) => { setSlot(index); return generate.run(async (submissionKey) => { await postJson<Generation>(`/api/studio/profiles/${profile.id}/logos/generate`, { submissionKey, style, customStyle, instructions, index }); await reloadProfile() }) }
  const select = (assetId: string) => choose.run(async () => setProfile(await postJson<Profile>(`/api/studio/profiles/${profile.id}/logo`, { assetId }, 'PUT')))

  return (
    <div className="space-y-5">
      <ModuleHeader icon={<PenTool size={20} />} title="Logo IA" description="Trois propositions distinctes. Le logo choisi devient le logo officiel, réutilisé par tous les modules." provider="Magnific" />
      <ProviderNotice needs={['magnific']} />
      <Panel>
        <div className="space-y-4 p-5">
          <Field label="Style"><Chips value={style} options={config.options.logoStyles.concat('custom')} labels={LOGO_STYLE_LABEL} onChange={setStyle} /></Field>
          {style === 'custom' ? <Field label="Décrivez le style souhaité" required><Input maxLength={300} value={customStyle} onChange={(event) => setCustomStyle(event.target.value)} /></Field> : null}
          <Field label="Consignes facultatives"><Input maxLength={800} value={instructions} onChange={(event) => setInstructions(event.target.value)} placeholder="Ex. une feuille stylisée, couleurs vert et or" /></Field>
          <div className="flex flex-wrap items-center gap-3">
            <GenerateButton busy={generate.busy && slot === null} disabled={!ready || generate.busy || (style === 'custom' && !customStyle.trim())} onClick={() => void run(null)}>{proposals.some(Boolean) ? 'Régénérer les 3 propositions' : 'Générer 3 propositions'}</GenerateButton>
            <small className="text-xs text-ink-500">Étape 1 : trois propositions plates. Étape 2 : sélection, puis dérivations SVG locales automatiques.</small>
          </div>
          <ErrorLine error={generate.error || choose.error} />
        </div>
      </Panel>
      <div className="st-logo-grid">
        {proposals.map((asset, index) => (
          <article key={index} className={cn('st-logo-card', asset && profile.logo?.id === asset.id && 'is-chosen')}>
            <div className="st-logo-canvas">{asset ? <a href={asset.url} target="_blank" rel="noopener noreferrer" aria-label={`Agrandir la proposition ${index + 1}`}><img src={asset.url} alt={`Proposition ${index + 1}`} /></a> : <span>Proposition {index + 1}</span>}</div>
            <footer>
              <b>Proposition {index + 1}</b>
              {asset ? (
                <div className="flex flex-wrap gap-1.5">
                  <Button size="sm" variant={profile.logo?.id === asset.id ? 'primary' : 'outline'} onClick={() => void select(asset.id)}>{profile.logo?.id === asset.id ? <Check size={13} /> : <Star size={13} />}{profile.logo?.id === asset.id ? 'Logo officiel' : 'Choisir'}</Button>
                  <Button size="sm" variant="ghost" disabled={!ready || generate.busy} onClick={() => void run(index)} aria-label={`Régénérer la proposition ${index + 1}`}><RefreshCcw size={13} className={cn(generate.busy && slot === index && 'animate-spin')} /></Button>
                  <a href={asset.downloadUrl} download aria-label="Télécharger"><Button size="sm" variant="ghost"><Download size={13} /></Button></a>
                </div>
              ) : null}
            </footer>
          </article>
        ))}
      </div>
      {profile.logo ? <Panel title="Déclinaisons locales" description="Monochrome, inversée, transparente et SVG 1024 px générées après sélection."><div className="grid gap-4 p-5 sm:grid-cols-2 lg:grid-cols-4">{derivatives.map((asset) => { const transparent = asset.name.includes('-transparent.'); return <article key={asset.id} className="overflow-hidden rounded-lg border border-ink-100 bg-white"><div className="flex aspect-square items-center justify-center p-3" style={transparent ? { backgroundColor: '#ffffff', backgroundImage: 'linear-gradient(45deg, #e5e7eb 25%, transparent 25%), linear-gradient(-45deg, #e5e7eb 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #e5e7eb 75%), linear-gradient(-45deg, transparent 75%, #e5e7eb 75%)', backgroundPosition: '0 0, 0 8px, 8px -8px, -8px 0px', backgroundSize: '16px 16px' } : { backgroundColor: '#f8fafc' }}><img src={asset.url} alt={asset.name} className="max-h-full max-w-full object-contain" /></div><div className="flex items-center justify-between gap-2 p-3"><span className="truncate text-xs font-medium" title={asset.name}>{asset.name}</span><a href={asset.downloadUrl} download><Button size="sm" variant="outline" aria-label={`Télécharger ${asset.name}`}><Download size={13} /></Button></a></div></article> })}{!derivatives.length ? <p className="text-sm text-ink-500">Génération des déclinaisons locales en cours…</p> : null}</div></Panel> : null}
      <FilesPanel profile={profile} onChange={setProfile} kinds={['logo-upload']} />
      {uploaded.length ? (
        <Panel title="Utiliser un logo importé">
          <div className="st-thumbs p-5">{uploaded.map((asset) => <Thumb key={asset.id} asset={asset} label={profile.logo?.id === asset.id ? 'Logo officiel' : undefined}><button type="button" className="st-thumb-pick" onClick={() => void select(asset.id)}>Choisir</button></Thumb>)}</div>
        </Panel>
      ) : null}
    </div>
  )
}

/* ---------- 3. Pack identité IA ---------- */
const PALETTE_KEYS: Array<[keyof PaletteT, string]> = [['primary', 'Principale'], ['secondary', 'Secondaire'], ['accent', 'Accent'], ['background', 'Fond'], ['text', 'Texte']]
const DOCUMENTS = [['card-front', 'Carte de visite (recto)'], ['card-back', 'Carte de visite (verso)'], ['letterhead', 'Papier à en-tête'], ['presentation', 'Présentation de marque']] as const
const VISUALS = [['profile-image', 'Photo de profil réseaux sociaux'], ['cover', 'Couverture réseaux sociaux'], ['promo', 'Visuel promotionnel']] as const

function useFonts(fonts: string[]) {
  useEffect(() => {
    const families = [...new Set(fonts.filter(Boolean))]
    if (!families.length) return
    const link = document.createElement('link')
    link.rel = 'stylesheet'
    link.href = `https://fonts.googleapis.com/css2?${families.map((name) => `family=${encodeURIComponent(name).replace(/%20/g, '+')}:wght@400;700`).join('&')}&display=swap`
    document.head.appendChild(link)
    return () => link.remove()
  }, [fonts.join('|')]) // eslint-disable-line react-hooks/exhaustive-deps
}

export function BrandModule() {
  const { config, profile, setProfile } = useStudio()
  const initial = profile.brand ? { palette: profile.brand.palette, typography: profile.brand.typography, rationale: profile.brand.rationale, tone: profile.brand.tone } : null
  const [draft, setDraft] = useDraft<typeof initial>('brand.draft', initial)
  const [instructions, setInstructions] = useDraft('brand.instructions', '')
  const [document, setDocument] = useState<(typeof DOCUMENTS)[number][0]>('card-front')
  const [visuals, setVisuals] = useState<Generation[]>([])
  const [copied, setCopied] = useState('')
  const [saved, setSaved] = useState(false)
  const generate = useAction()
  const save = useAction()
  const visual = useAction()
  const [visualKind, setVisualKind] = useState('')
  const textReady = useProviderReady(['gemini'])
  const imageReady = useProviderReady(['magnific'])
  useFonts([draft?.typography.heading || '', draft?.typography.body || ''])
  useEffect(() => { api<Generation[]>(`/api/studio/profiles/${profile.id}/generations?type=brand-visual`).then(setVisuals).catch(() => undefined) }, [profile.id])

  const run = () => generate.run(async (submissionKey) => {
    const result = await postJson<Generation>(`/api/studio/profiles/${profile.id}/brand/generate`, { submissionKey, instructions })
    if (result.output) setDraft(result.output as NonNullable<typeof initial>)
    setSaved(false)
  })
  const persist = () => save.run(async () => { setProfile(await postJson<Profile>(`/api/studio/profiles/${profile.id}/brand`, draft, 'PUT')); setSaved(true) })
  const makeVisual = (kind: string) => { setVisualKind(kind); return visual.run(async (submissionKey) => { const result = await postJson<Generation>(`/api/studio/profiles/${profile.id}/brand/visuals`, { submissionKey, kind }); setVisuals((rows) => [result, ...rows]) }) }
  const setColor = (key: keyof PaletteT, value: string) => { if (!draft) return; setDraft({ ...draft, palette: { ...draft.palette, [key]: value } }); setSaved(false) }
  const copy = async (value: string) => { if (await copyText(value)) { setCopied(value); setTimeout(() => setCopied(''), 1400) } }
  const savedBrand = profile.brand
  const exportPack = `/api/studio/profiles/${profile.id}/brand/export.pdf`

  return (
    <div className="space-y-5">
      {savedBrand ? <Panel title="Export unifié" description="Charte graphique, cartes recto/verso, papier à en-tête et présentation regroupés dans un PDF multi-pages."><div className="p-5"><a href={exportPack} download><Button variant="outline"><Download size={14} />Télécharger le Pack identité PDF</Button></a></div></Panel> : null}
      <ModuleHeader icon={<Palette size={20} />} title="Pack identité IA" description="Palette, typographie et supports de marque cohérents avec votre logo. L’identité enregistrée s’applique au mini-site, à la newsletter et aux visuels." provider="Gemini + Magnific" />
      <ProviderNotice needs={['gemini']} />
      {!profile.logo ? <Alert tone="info">Astuce : choisissez d’abord un logo officiel dans « Logo IA », il apparaîtra sur tous les supports.</Alert> : null}
      <Panel>
        <div className="flex flex-col gap-3 p-5 sm:flex-row sm:items-end">
          <Field label="Consignes facultatives" className="flex-1"><Input maxLength={1500} value={instructions} onChange={(event) => setInstructions(event.target.value)} placeholder="Ex. garder le bleu du logo, ambiance premium" /></Field>
          <GenerateButton busy={generate.busy} disabled={!textReady} onClick={() => void run()}>{draft ? 'Nouvelle proposition' : 'Proposer une identité'}</GenerateButton>
        </div>
        <div className="px-5 pb-4"><ErrorLine error={generate.error} /></div>
      </Panel>
      {draft ? (
        <Panel title="Couleurs et typographie" description={draft.rationale || undefined} action={<Button size="sm" variant="outline" onClick={() => void persist()} disabled={save.busy}>{saved ? <Check size={14} /> : <Save size={14} />}{saved ? 'Identité enregistrée' : 'Enregistrer l’identité'}</Button>}>
          <div className="space-y-6 p-5">
            <div className="st-palette">
              {PALETTE_KEYS.map(([key, label]) => (
                <div key={key} className="st-swatch">
                  <label style={{ background: draft.palette[key] }}><input type="color" value={draft.palette[key]} onChange={(event) => setColor(key, event.target.value)} aria-label={`Couleur ${label}`} /></label>
                  <b>{label}</b>
                  <button type="button" onClick={() => void copy(draft.palette[key])}>{copied === draft.palette[key] ? <Check size={12} /> : <Copy size={12} />}{draft.palette[key].toUpperCase()}</button>
                </div>
              ))}
            </div>
            <div className="st-form-grid">
              <Field label="Police des titres"><Select value={draft.typography.heading} onChange={(event) => { setDraft({ ...draft, typography: { ...draft.typography, heading: event.target.value } }); setSaved(false) }}>{config.options.fonts.map((font) => <option key={font}>{font}</option>)}</Select></Field>
              <Field label="Police des textes"><Select value={draft.typography.body} onChange={(event) => { setDraft({ ...draft, typography: { ...draft.typography, body: event.target.value } }); setSaved(false) }}>{config.options.fonts.map((font) => <option key={font}>{font}</option>)}</Select></Field>
              <Field label="Hiérarchie typographique" className="st-span"><Textarea rows={2} maxLength={800} value={draft.typography.hierarchy} onChange={(event) => { setDraft({ ...draft, typography: { ...draft.typography, hierarchy: event.target.value } }); setSaved(false) }} /></Field>
            </div>
            <div className="st-type-preview" style={{ background: draft.palette.background, color: draft.palette.text }}>
              <p style={{ fontFamily: `'${draft.typography.heading}'`, color: draft.palette.primary }}>{profile.companyName}</p>
              <span style={{ fontFamily: `'${draft.typography.body}'` }}>{profile.descriptions.slogan || profile.descriptions.shortDescription || 'Aperçu de votre texte courant, lisible et cohérent avec votre marque.'}</span>
              <i style={{ background: draft.palette.accent }} />
            </div>
            <p className="text-xs text-ink-500">Polices Google Fonts sous licence libre (SIL Open Font License), utilisables commercialement.</p>
            <ErrorLine error={save.error} />
          </div>
        </Panel>
      ) : null}
      {savedBrand ? (
        <>
          <Panel title="Supports de marque" description="Générés à partir de l’identité enregistrée. Imprimez-les ou enregistrez-les en PDF depuis l’aperçu.">
            <div className="space-y-3 p-5">
              <Chips value={document} options={DOCUMENTS.map(([key]) => key)} labels={Object.fromEntries(DOCUMENTS)} onChange={setDocument} />
              <DocumentPreview key={`${document}-${savedBrand.version}-${profile.logo?.id}`} url={`/api/studio/profiles/${profile.id}/brand/documents/${document}`} downloadUrl={`/api/studio/profiles/${profile.id}/brand/documents/${document}?download=1`} title={DOCUMENTS.find(([key]) => key === document)?.[1] || ''} devices={false} height={document === 'presentation' ? 620 : document === 'letterhead' ? 720 : 360} />
            </div>
          </Panel>
          <Panel title="Visuels de marque" description="Images générées aux couleurs de la marque, à régénérer une par une.">
            <div className="p-5">
              <ProviderNotice needs={['magnific']} />
              <div className="st-visual-grid">
                {VISUALS.map(([kind, label]) => {
                  const latest = visuals.find((item) => item.input?.kind === kind && item.assets.length)
                  return (
                    <article key={kind} className="st-visual">
                      <div className={cn('st-visual-img', kind === 'cover' && 'is-wide')}>{latest ? <img src={latest.assets[0].url} alt={label} /> : <span>{label}</span>}</div>
                      <footer>
                        <b>{label}</b>
                        <div className="flex gap-1.5">
                          <GenerateButton variant="outline" busy={visual.busy && visualKind === kind} disabled={!imageReady || visual.busy} onClick={() => void makeVisual(kind)}>{latest ? 'Régénérer' : 'Générer'}</GenerateButton>
                          {latest ? <a href={latest.assets[0].downloadUrl} download><Button size="sm" variant="ghost" aria-label="Télécharger"><Download size={14} /></Button></a> : null}
                        </div>
                      </footer>
                    </article>
                  )
                })}
              </div>
              <ErrorLine error={visual.error} />
            </div>
          </Panel>
        </>
      ) : null}
    </div>
  )
}
