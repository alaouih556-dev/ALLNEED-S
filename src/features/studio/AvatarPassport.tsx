import { useEffect, useMemo, useState } from 'react'
import { Check, Copy, Download, Loader2, Pencil, Save } from 'lucide-react'
import { Alert, Button, Field, Input, Select, Textarea } from '@/components/ui'
import { Panel } from '@/components/admin-kit'
import { api, copyText, downloadFileUrl, postJson, type AvatarPassport } from './api'
import { errorMessage } from './api'
import { useStudio } from './kit'

const slots = [['faceUrl', 'Face'], ['threeQuarterUrl', '3/4'], ['profileUrl', 'Profil'], ['fullBodyUrl', 'Corps entier'], ['environmentUrl', 'Environnement'], ['passportSheetUrl', 'Planche passeport']] as const
const referenceViews = [['faceUrl', 'FACE'], ['threeQuarterUrl', '3/4'], ['profileUrl', 'PROFIL']] as const
const identityFields = [['name', 'Nom'], ['role', 'Rôle'], ['sector', 'Secteur'], ['apparentAge', 'Âge apparent'], ['nationality', 'Nationalité'], ['height', 'Taille'], ['silhouette', 'Silhouette'], ['skinTone', 'Teint'], ['hair', 'Cheveux'], ['eyes', 'Yeux'], ['brows', 'Sourcils'], ['nose', 'Nez'], ['makeup', 'Maquillage'], ['style', 'Style'], ['outfit', 'Tenue'], ['accessories', 'Accessoires']] as const
const completionFields = [['apparentAge', 'Âge apparent'], ['nationality', 'Nationalité'], ['height', 'Taille'], ['silhouette', 'Silhouette'], ['eyes', 'Yeux'], ['brows', 'Sourcils'], ['nose', 'Nez'], ['makeup', 'Maquillage']] as const

const colorCodes = (value: string) => value.match(/#[0-9a-f]{6}\b/gi) || []
const cleanFileName = (value: string) => value.replace(/[\\/:*?"<>|]+/g, '-').replace(/\s+/g, ' ').trim() || 'avatar'
const referenceUrl = (payload: AvatarPassport['payload'], key: keyof AvatarPassport['payload']['references']) => {
  const value = payload.references[key]
  if (typeof value === 'string' && value) return value
  return key === 'faceUrl' ? payload.references.passportSheetUrl || '' : ''
}
const primaryReference = (payload: AvatarPassport['payload']) => payload.references.faceUrl || payload.references.passportSheetUrl || ''

function loadImage(source: string) {
  return new Promise<HTMLImageElement | null>((resolve) => {
    if (!source) return resolve(null)
    const image = new Image()
    if (!source.startsWith('data:')) image.crossOrigin = 'anonymous'
    image.onload = () => resolve(image)
    image.onerror = () => resolve(null)
    image.src = source
  })
}

function drawWrapped(ctx: CanvasRenderingContext2D, value: string, x: number, y: number, width: number, lineHeight: number, maxLines: number) {
  const words = value.split(/\s+/).filter(Boolean)
  let line = ''; let count = 0
  for (const word of words) {
    const next = line ? `${line} ${word}` : word
    if (ctx.measureText(next).width > width && line) {
      ctx.fillText(line, x, y + count * lineHeight); count += 1; line = word
      if (count >= maxLines - 1) break
    } else line = next
  }
  if (line && count < maxLines) ctx.fillText(count === maxLines - 1 && words.length ? `${line}…` : line, x, y + count * lineHeight)
}

function drawCover(ctx: CanvasRenderingContext2D, image: HTMLImageElement | null, x: number, y: number, width: number, height: number, label: string) {
  ctx.fillStyle = '#eef2ff'; ctx.fillRect(x, y, width, height)
  if (!image) { ctx.fillStyle = '#475569'; ctx.font = 'bold 17px Arial'; ctx.textAlign = 'center'; ctx.fillText(label, x + width / 2, y + height / 2); ctx.textAlign = 'left'; return }
  const scale = Math.max(width / image.naturalWidth, height / image.naturalHeight)
  const w = image.naturalWidth * scale; const h = image.naturalHeight * scale
  ctx.drawImage(image, x + (width - w) / 2, y + (height - h) / 2, w, h)
}

async function renderPassportPng(passport: AvatarPassport) {
  const canvas = document.createElement('canvas'); canvas.width = 1400; canvas.height = 2100
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Le rendu PNG n’est pas disponible dans ce navigateur.')
  const payload = passport.payload; const identity = payload.identity
  const face = primaryReference(payload); const imageUrls = [face, referenceUrl(payload, 'threeQuarterUrl'), referenceUrl(payload, 'profileUrl'), referenceUrl(payload, 'fullBodyUrl'), referenceUrl(payload, 'environmentUrl'), ...Object.values(payload.references.expressions || {}).slice(0, 3)].filter(Boolean)
  const images = await Promise.all(imageUrls.map(loadImage)); const imageAt = (url: string) => url ? images[imageUrls.indexOf(url)] || null : null
  ctx.fillStyle = '#f9f8f6'; ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.fillStyle = '#ffffff'; ctx.roundRect(40, 40, 1320, 2020, 28); ctx.fill()
  ctx.fillStyle = '#1e2a78'; ctx.roundRect(40, 40, 1320, 180, 28); ctx.fill()
  ctx.fillStyle = '#ffffff'; ctx.font = 'bold 38px Arial'; ctx.fillText('AVATAR IA · PASSEPORT D’IDENTITÉ', 80, 105)
  ctx.font = '20px Arial'; ctx.fillText(`${identity.name || 'Avatar sans nom'} · ${passport.payload.status === 'validated' ? 'VALIDÉ' : 'BROUILLON'} · v${passport.payload.version}`, 80, 145)
  drawCover(ctx, imageAt(face), 80, 270, 390, 390, 'PORTRAIT DE RÉFÉRENCE')
  ctx.fillStyle = '#1e2a78'; ctx.font = 'bold 30px Arial'; ctx.fillText(identity.name || 'Avatar IA', 530, 300)
  ctx.fillStyle = '#334155'; ctx.font = '20px Arial'; ctx.fillText(`${identity.role || 'Rôle à préciser'} · ${identity.sector || 'Secteur à préciser'}`, 530, 338)
  identityFields.forEach(([key, label], index) => { const x = index % 2 ? 950 : 530; const y = 400 + Math.floor(index / 2) * 62; ctx.fillStyle = '#64748b'; ctx.font = 'bold 15px Arial'; ctx.fillText(label.toUpperCase(), x, y); ctx.fillStyle = '#111827'; ctx.font = '17px Arial'; drawWrapped(ctx, identity[key] || '—', x, y + 25, 330, 20, 2) })
  ctx.fillStyle = '#1e2a78'; ctx.font = 'bold 25px Arial'; ctx.fillText('RÉFÉRENCES DISPONIBLES', 80, 790)
  const available = referenceViews.filter(([key]) => Boolean(referenceUrl(payload, key)))
  if (available.length) available.forEach(([key, label], index) => { drawCover(ctx, imageAt(referenceUrl(payload, key)), 80 + index * 260, 825, 230, 180, label); ctx.fillStyle = '#334155'; ctx.font = 'bold 13px Arial'; ctx.fillText(label, 80 + index * 260, 1030) })
  else { ctx.fillStyle = '#eef2ff'; ctx.fillRect(80, 825, 740, 180); ctx.fillStyle = '#334155'; ctx.font = 'bold 19px Arial'; ctx.fillText('Vues supplémentaires non générées', 110, 920) }
  ctx.fillStyle = '#1e2a78'; ctx.font = 'bold 25px Arial'; ctx.fillText('PALETTE & PERSONNALITÉ', 80, 1110)
  const palette = colorCodes(identity.colorPalette || '')
  ;(palette.length ? palette : ['#1e2a78', '#e2d8cc', '#f9f8f6']).slice(0, 6).forEach((color, index) => { ctx.fillStyle = color; ctx.beginPath(); ctx.arc(105 + index * 75, 1180, 25, 0, Math.PI * 2); ctx.fill(); ctx.strokeStyle = '#cbd5e1'; ctx.stroke(); ctx.fillStyle = '#475569'; ctx.font = '12px monospace'; ctx.fillText(color.toUpperCase(), 75 + index * 75, 1230) })
  ctx.fillStyle = '#111827'; ctx.font = '18px Arial'; drawWrapped(ctx, identity.personality || '—', 80, 1280, 590, 28, 4)
  ctx.fillStyle = '#1e2a78'; ctx.font = 'bold 25px Arial'; ctx.fillText('VUES SUPPLÉMENTAIRES', 790, 1110); ctx.fillStyle = '#475569'; ctx.font = '17px Arial'; ctx.fillText([payload.references.fullBodyUrl && 'Corps entier', payload.references.environmentUrl && 'Environnement', Object.keys(payload.references.expressions || {}).length && 'Expressions'].filter(Boolean).join(' · ') || 'Non générées', 790, 1160)
  ctx.fillStyle = '#1e2a78'; ctx.font = 'bold 25px Arial'; ctx.fillText('PROMPT MAÎTRE UNIVERSEL VERROUILLÉ', 80, 1440); ctx.fillStyle = '#eef2ff'; ctx.roundRect(80, 1470, 1240, 250, 18); ctx.fill(); ctx.fillStyle = '#111827'; ctx.font = '16px Arial'; drawWrapped(ctx, payload.masterPrompt || 'Prompt non renseigné', 105, 1510, 1190, 25, 8)
  ctx.fillStyle = '#1e2a78'; ctx.font = 'bold 25px Arial'; ctx.fillText('RÈGLES NÉGATIVES & CONSIGNES CLÉS', 80, 1800); ctx.fillStyle = '#334155'; ctx.font = '17px Arial'; drawWrapped(ctx, payload.negativeRules.join(' · ') || 'Aucune règle négative', 80, 1840, 1240, 25, 5)
  return await new Promise<Blob>((resolve, reject) => canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error('Impossible de générer la planche PNG.')), 'image/png'))
}

function ReferenceTile({ label, url }: { label: string; url: string }) {
  return <div className="rounded-lg border border-ink-200 bg-ink-50 px-3 py-2"><p className="text-[10px] font-bold uppercase tracking-wider text-ink-500">{label}</p>{url ? <p className="mt-1 text-xs font-semibold text-emerald-700">Vue disponible</p> : <p className="mt-1 text-xs text-ink-500">Vue non générée</p>}</div>
}

export function AvatarPassport({ enabled = false, avatarId = '', onCreate }: { enabled?: boolean; avatarId?: string; onCreate?: () => void }) {
  const { profile } = useStudio()
  const [passports, setPassports] = useState<AvatarPassport[]>([])
  const [selected, setSelected] = useState<AvatarPassport | null>(null)
  const [error, setError] = useState('')
  const [copied, setCopied] = useState(false)
  const [editing, setEditing] = useState(false)
  const [completionOpen, setCompletionOpen] = useState(false)
  const [exporting, setExporting] = useState(false)
  const assets = profile.assets.filter((asset) => ['reference', 'company-photo', 'product-photo', 'photo', 'avatar'].includes(asset.kind))

  useEffect(() => {
    if (!enabled || !profile.orgId) return
    api<AvatarPassport[]>(`/api/studio/avatars?organization_id=${encodeURIComponent(profile.orgId)}`).then((rows) => {
      const match = avatarId ? rows.find((row) => row.payload.avatarId === avatarId) || null : null
      setPassports(rows); setSelected(match); setEditing(false); setCompletionOpen(Boolean(match))
      if (avatarId && !match) {
        const message = `Aucun passeport actif n’est lié à l’avatar ${avatarId}.`
        setError(message)
        console.warn(`[Studio IA] ${message}`)
      } else setError('')
    }).catch((cause) => setError(errorMessage(cause)))
  }, [avatarId, enabled, profile.orgId])

  const update = async (patch: Partial<AvatarPassport['payload']>, major = false) => {
    if (!selected) return
    try { const row = await postJson<AvatarPassport>(`/api/studio/avatars/${selected.id}`, { payload: patch, major }, 'PATCH'); setSelected(row); setPassports((rows) => rows.map((item) => item.id === row.id ? row : item)) } catch (cause) { setError(errorMessage(cause)); throw cause }
  }
  const create = async () => {
    if (onCreate && avatarId) { onCreate(); return }
    if (!profile.orgId) { setError('Ce profil doit être rattaché à une organisation.'); return }
    try { const row = await postJson<AvatarPassport>('/api/studio/avatars', { organization_id: profile.orgId, payload: { avatarId, identity: { name: profile.companyName, role: '', sector: profile.sector || '' }, masterPrompt: '', negativeRules: [], references: {}, status: 'draft', version: 1 } }); setPassports((current) => [row, ...current]); setSelected(row); setEditing(true) } catch (cause) { setError(errorMessage(cause)) }
  }
  const payload = selected?.payload
  const palette = useMemo(() => colorCodes(payload?.identity.colorPalette || ''), [payload?.identity.colorPalette])
  const downloadPassport = async () => { if (!selected || !payload) return; setExporting(true); setError(''); try { const blob = await renderPassportPng(selected); const url = URL.createObjectURL(blob); Object.assign(document.createElement('a'), { href: url, download: `passeport-avatar-${cleanFileName(payload.identity.name || selected.id)}.png` }).click(); setTimeout(() => URL.revokeObjectURL(url), 1000) } catch (cause) { setError(errorMessage(cause)) } finally { setExporting(false) } }
  const downloadAvatar = async () => { const source = payload ? primaryReference(payload) : ''; if (!source) { setError('Aucun avatar généré n’est disponible pour le téléchargement.'); return }; try { await downloadFileUrl(source, `avatar-${cleanFileName(payload?.identity.name || 'studio')}.png`) } catch (cause) { setError(errorMessage(cause)) } }
  if (!enabled) return <Panel title="Passeport d’identité Avatar IA" description="Le passeport est créé après la génération et la validation d’un avatar."><div className="p-5 text-sm text-ink-500">Aucun passeport finalisé n’est affiché avant la génération. Remplissez le formulaire, générez l’avatar, puis validez-le pour créer automatiquement le passeport.</div></Panel>
  return <Panel title="Passeport d’identité Avatar IA" description="Fiche résumé avec édition repliée, références disponibles et prompt maître verrouillé.">
    <div className="space-y-5 p-5">
      {error ? <Alert tone="danger">{error}</Alert> : null}
      <div className="flex flex-wrap items-center gap-2">
        <Select aria-label="Passeport" value={selected?.id || ''} onChange={(event) => { setSelected(passports.find((row) => row.id === event.target.value) || null); setEditing(false) }}><option value="">Sélectionner un passeport…</option>{passports.map((row) => <option key={row.id} value={row.id}>{row.payload.identity.name || 'Sans nom'} · {row.payload.status === 'validated' ? 'Validé' : 'Brouillon'} · v{row.payload.version}</option>)}</Select>
        <Button type="button" size="sm" variant="outline" onClick={(event) => { event.preventDefault(); event.stopPropagation(); setEditing((value) => !value); window.setTimeout(() => document.getElementById('avatar-passport-editor')?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 50) }} disabled={!selected}><Pencil size={14} />{editing ? 'Fermer l’édition' : 'Modifier le passeport'}</Button>
        <Button type="button" size="sm" variant="outline" onClick={() => void downloadPassport()} disabled={!selected || exporting}>{exporting ? <Loader2 size={14} className="animate-spin" /> : <Download size={14} />}Télécharger le passeport (PNG)</Button>
        <Button type="button" size="sm" variant="outline" onClick={() => void downloadAvatar()} disabled={!selected}><Download size={14} />Télécharger l’avatar</Button>
        <Button type="button" size="sm" onClick={() => void create()}>{selected ? 'Nouveau passeport' : 'Créer le passeport pour cet avatar'}</Button>
      </div>
      {selected && payload && !completionOpen ? <Button type="button" size="sm" variant="outline" onClick={() => setCompletionOpen(true)}>Compléter les infos</Button> : null}
      {!selected ? <div className="rounded-xl border border-dashed border-ink-300 bg-ink-50 p-4 text-sm text-ink-600">Aucun passeport n’est encore associé à cet avatar. Créez-le depuis le bouton ci-dessus ou validez l’avatar depuis la carte de création.</div> : null}
      {selected && payload ? <>
        <section className="overflow-hidden rounded-2xl border border-ink-200 bg-white shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-4 bg-[#1E2A78] p-5 text-white"><div><p className="text-[10px] font-bold uppercase tracking-[.22em] text-blue-100">Avatar IA · Character Identity Master Sheet</p><h3 className="mt-1 text-2xl font-bold">{payload.identity.name || 'Avatar sans nom'}</h3><p className="text-sm text-blue-100">{payload.identity.role || 'Rôle à préciser'} · {payload.identity.sector || 'Secteur à préciser'}</p></div><span className="rounded-full bg-emerald-400 px-3 py-1 text-xs font-bold text-emerald-950">{payload.status === 'validated' ? 'Validé' : 'Brouillon'} · v{payload.version}</span></div>
          <div className="grid gap-5 p-5 lg:grid-cols-[240px_minmax(0,1fr)]"><div className="space-y-3"><div className="flex aspect-square items-center justify-center overflow-hidden rounded-2xl border border-ink-200 bg-ink-50">{primaryReference(payload) ? <img src={primaryReference(payload)} alt="Portrait de référence" className="max-h-full max-w-full object-contain" /> : <span className="text-center text-xs text-ink-400">Portrait généré indisponible</span>}</div><p className="text-center text-xs font-semibold text-ink-500">Portrait de référence</p></div><div className="grid gap-3 sm:grid-cols-2">{identityFields.map(([key, label]) => <div key={key} className="rounded-lg bg-ink-50 px-3 py-2"><p className="text-[10px] font-bold uppercase tracking-wider text-ink-400">{label}</p><p className="mt-1 break-words text-sm text-ink-800">{payload.identity[key] || '—'}</p></div>)}</div></div>
          <div className="border-t border-ink-100 p-5"><h4 className="mb-3 text-sm font-bold text-ink-900">Références disponibles</h4><div className="flex flex-wrap gap-2">{referenceViews.map(([key, label]) => <ReferenceTile key={key} label={label} url={referenceUrl(payload, key)} />)}{!referenceViews.some(([key]) => referenceUrl(payload, key)) ? <ReferenceTile label="Vues supplémentaires non générées" url="" /> : null}</div></div>
          <div className="grid gap-5 border-t border-ink-100 p-5 lg:grid-cols-2"><div><h4 className="mb-3 text-sm font-bold text-ink-900">Palette couleurs</h4><div className="flex flex-wrap gap-3">{(palette.length ? palette : ['#1E2A78']).map((color) => <div key={color} className="text-center"><span className="block h-10 w-10 rounded-full border border-black/10" style={{ backgroundColor: color }} /><span className="mt-1 block text-[10px] font-mono text-ink-500">{color.toUpperCase()}</span></div>)}</div><h4 className="mb-2 mt-5 text-sm font-bold text-ink-900">Personnalité & consignes clés</h4><p className="whitespace-pre-wrap text-sm text-ink-700">{payload.identity.personality || '—'}</p></div><div className="space-y-2"><ReferenceTile label="Corps entier" url={referenceUrl(payload, 'fullBodyUrl')} /><ReferenceTile label="Environnement" url={referenceUrl(payload, 'environmentUrl')} /><ReferenceTile label="Expressions" url={Object.values(payload.references.expressions || {})[0] || ''} /></div></div>
          <div className="border-t border-ink-100 p-5"><h4 className="mb-2 text-sm font-bold text-ink-900">Prompt maître universel verrouillé</h4><pre className="max-h-48 overflow-auto whitespace-pre-wrap rounded-xl bg-[#1E2A78] p-4 text-xs leading-5 text-white">{payload.masterPrompt || 'Prompt non renseigné'}</pre><h4 className="mb-2 mt-4 text-sm font-bold text-ink-900">Règles négatives</h4><ul className="list-disc space-y-1 pl-5 text-sm text-ink-700">{payload.negativeRules.map((rule) => <li key={rule}>{rule}</li>)}</ul></div>
        </section>
        {completionOpen ? <section className="rounded-2xl border border-brand-200 bg-brand-50/40 p-4"><div className="mb-3 flex items-center justify-between gap-3"><div><h3 className="text-sm font-bold text-ink-900">Compléter les infos manquantes</h3><p className="text-xs text-ink-500">Uniquement les champs absents de la création initiale.</p></div><span className="text-[10px] font-bold uppercase tracking-wider text-brand-700">Optionnel</span></div><div className="grid gap-3 sm:grid-cols-2">{completionFields.filter(([key]) => !payload.identity[key]).map(([key, label]) => <Field key={key} label={label}><Input value={payload.identity[key] || ''} onChange={(event) => setSelected({ ...selected, payload: { ...payload, identity: { ...payload.identity, [key]: event.target.value } } })} /></Field>)}</div><div className="mt-3 flex gap-2"><Button type="button" size="sm" onClick={() => void update({ identity: payload.identity }).then(() => setCompletionOpen(false))}><Save size={14} />Enregistrer</Button><Button type="button" size="sm" variant="ghost" onClick={() => setCompletionOpen(false)}>Fermer / Masquer</Button></div></section> : null}
        {editing ? <section id="avatar-passport-editor" className="space-y-4 rounded-2xl border border-brand-200 bg-brand-50/30 p-4"><h3 className="text-sm font-bold text-ink-900">Modifier le passeport</h3><div className="grid gap-3 sm:grid-cols-2">{identityFields.map(([key, label]) => <Field key={key} label={label}><Input value={payload.identity[key] || ''} onChange={(event) => setSelected({ ...selected, payload: { ...payload, identity: { ...payload.identity, [key]: event.target.value } } })} onBlur={() => void update({ identity: payload.identity })} maxLength={240} /></Field>)}</div><Field label="Images / références"><div className="grid gap-3 sm:grid-cols-2">{slots.map(([key, label]) => <label key={key} className="text-xs font-semibold">{label}<Select value={payload.references[key] || ''} onChange={(event) => void update({ references: { ...payload.references, [key]: event.target.value } })}><option value="">Aucune</option>{assets.map((asset) => <option key={asset.id} value={asset.url}>{asset.name}</option>)}</Select></label>)}</div></Field><Field label="Prompt maître verrouillé"><Textarea rows={5} value={payload.masterPrompt} readOnly /></Field><Field label="Règles négatives (une par ligne)"><Textarea rows={3} value={payload.negativeRules.join('\n')} onChange={(event) => setSelected({ ...selected, payload: { ...payload, negativeRules: event.target.value.split('\n').filter(Boolean) } })} onBlur={() => void update({ negativeRules: payload.negativeRules })} /></Field><div className="flex flex-wrap gap-2"><Button type="button" size="sm" onClick={() => void update({ status: 'validated' }, true)} disabled={payload.status === 'validated'}><Check size={14} />Valider le passeport</Button><Button type="button" size="sm" variant="outline" onClick={() => void copyText(payload.masterPrompt).then(setCopied)}><Copy size={14} />{copied ? 'Copié' : 'Copier le Prompt Maître'}</Button><Button type="button" size="sm" variant="ghost" onClick={() => void update({ identity: payload.identity })}><Save size={14} />Enregistrer</Button></div></section> : null}
      </> : null}
    </div>
  </Panel>
}
