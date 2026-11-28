import { useState, type ReactNode } from 'react'
import { Building2, ImagePlus, Link2, Loader2, Plus, Save, Trash2, X } from 'lucide-react'
import { Alert, Button, Field, Input, Select, Textarea } from '@/components/ui'
import { Panel } from '@/components/admin-kit'
import { api, errorMessage, postJson, uploadImage, type Asset, type Profile, type StudioConfig } from './api'
import { ModuleHeader } from './kit'

const lines = (value: string) => value.split(/[\n,]+/).map((item) => item.trim()).filter(Boolean)
const FILE_GROUPS = [['logo-upload', 'Logo existant', 'Il devient le logo officiel si aucun n’est choisi.'], ['company-photo', 'Photos de l’entreprise', 'Locaux, équipe, ambiance.'], ['product-photo', 'Photos produits', 'Utilisées par le mini-site et la Photo IA.']] as const

function toForm(profile?: Profile) {
  return {
    companyName: profile?.companyName || '', sector: profile?.sector || '', description: profile?.description || '', products: profile?.products || '', services: profile?.services || '',
    audience: profile?.audience || '', objectives: profile?.objectives || '', contactName: profile?.contactName || '', phone: profile?.phone || '', email: profile?.email || '',
    address: profile?.address || '', city: profile?.city || '', country: profile?.country || 'Maroc', websiteUrl: profile?.websiteUrl || '', socialLinks: (profile?.socialLinks || []).join('\n'),
    language: profile?.language || 'fr', visualStyle: profile?.visualStyle || '', instructions: profile?.instructions || '', prospectName: profile?.prospectName || '',
    testimonials: profile?.testimonials || [],
  }
}

export function ProfileModule({ config, profile, onCreated, onCancel, onSaved }: { config: StudioConfig; profile?: Profile; onCreated?: (profile: Profile) => Promise<void>; onCancel?: () => void; onSaved?: (profile: Profile) => void }) {
  const [form, setForm] = useState(() => toForm(profile))
  const [orgId, setOrgId] = useState(config.organizations.length === 1 && !config.isClient ? config.organizations[0].id : '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const set = <K extends keyof ReturnType<typeof toForm>>(key: K, value: ReturnType<typeof toForm>[K]) => { setForm((current) => ({ ...current, [key]: value })); setNotice('') }

  const save = async () => {
    if (!form.companyName.trim()) { setError('Indiquez le nom de l’entreprise.'); return }
    if (form.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email)) { setError('Adresse e-mail invalide.'); return }
    setBusy(true)
    setError('')
    try {
      const body = { ...form, socialLinks: lines(form.socialLinks), testimonials: form.testimonials.filter((item) => item.text.trim() && item.author.trim()) }
      if (profile) { const next = await postJson<Profile>(`/api/studio/profiles/${profile.id}`, body, 'PATCH'); onSaved?.(next); setNotice('Profil enregistré. Tous les modules utilisent ces informations.') }
      else await onCreated?.(await postJson<Profile>('/api/studio/profiles', { ...body, orgId: orgId || undefined }))
    } catch (cause) { setError(errorMessage(cause)) } finally { setBusy(false) }
  }

  return (
    <div className="space-y-5">
      <ModuleHeader icon={<Building2 size={20} />} title={profile ? 'Profil d’entreprise' : 'Nouveau profil d’entreprise'} description="Renseignez ces informations une seule fois : chaque module du Studio les réutilise automatiquement." />
      {!profile && !config.isClient ? (
        <Panel title="Pour qui travaillez-vous ?">
          <div className="p-5">
            <Field label="Compte client" hint={config.organizations.length ? 'Sans compte client, l’espace reste un brouillon prospect privé, rattachable plus tard.' : 'Vous créez un espace prospect privé, rattachable plus tard à un compte client.'}>
              <Select value={orgId} onChange={(event) => setOrgId(event.target.value)}>
                <option value="">Prospect sans compte client</option>
                {config.organizations.map((org) => <option key={org.id} value={org.id}>{org.name}</option>)}
              </Select>
            </Field>
            {!orgId ? <Field label="Nom du prospect ou du contact" className="mt-3"><Input maxLength={180} value={form.prospectName} onChange={(event) => set('prospectName', event.target.value)} /></Field> : null}
          </div>
        </Panel>
      ) : null}
      {profile?.isProspect ? <AttachPanel profile={profile} config={config} onAttached={(next) => onSaved?.(next)} /> : null}
      <Panel title="Activité">
        <div className="st-form-grid p-5">
          <Field label="Nom de l’entreprise" required><Input maxLength={180} value={form.companyName} onChange={(event) => set('companyName', event.target.value)} /></Field>
          <Field label="Secteur d’activité"><Input maxLength={160} value={form.sector} onChange={(event) => set('sector', event.target.value)} placeholder="Ex. clinique dentaire, restaurant, cosmétique" /></Field>
          <Field label="Description de l’activité" className="st-span"><Textarea rows={3} maxLength={4000} value={form.description} onChange={(event) => set('description', event.target.value)} /></Field>
          <Field label="Services"><Textarea rows={3} maxLength={4000} value={form.services} onChange={(event) => set('services', event.target.value)} placeholder="Un service par ligne" /></Field>
          <Field label="Produits"><Textarea rows={3} maxLength={4000} value={form.products} onChange={(event) => set('products', event.target.value)} placeholder="Un produit par ligne" /></Field>
          <Field label="Public cible"><Textarea rows={2} maxLength={2000} value={form.audience} onChange={(event) => set('audience', event.target.value)} /></Field>
          <Field label="Objectifs"><Textarea rows={2} maxLength={2000} value={form.objectives} onChange={(event) => set('objectives', event.target.value)} /></Field>
        </div>
      </Panel>
      <Panel title="Coordonnées" description="Affichées sur le mini-site et les supports. Elles ne sont jamais envoyées aux services IA.">
        <div className="st-form-grid p-5">
          <Field label="Personne à contacter"><Input maxLength={160} value={form.contactName} onChange={(event) => set('contactName', event.target.value)} /></Field>
          <Field label="Téléphone / WhatsApp"><Input type="tel" maxLength={40} value={form.phone} onChange={(event) => set('phone', event.target.value)} /></Field>
          <Field label="E-mail"><Input type="email" maxLength={200} value={form.email} onChange={(event) => set('email', event.target.value)} /></Field>
          <Field label="Adresse"><Input maxLength={300} value={form.address} onChange={(event) => set('address', event.target.value)} /></Field>
          <Field label="Ville"><Input maxLength={120} value={form.city} onChange={(event) => set('city', event.target.value)} /></Field>
          <Field label="Pays"><Input maxLength={120} value={form.country} onChange={(event) => set('country', event.target.value)} /></Field>
          <Field label="Site web"><Input maxLength={500} placeholder="https://" value={form.websiteUrl} onChange={(event) => set('websiteUrl', event.target.value)} /></Field>
          <Field label="Réseaux sociaux" hint="Un lien par ligne."><Textarea rows={2} value={form.socialLinks} onChange={(event) => set('socialLinks', event.target.value)} /></Field>
        </div>
      </Panel>
      <Panel title="Préférences">
        <div className="st-form-grid p-5">
          <Field label="Langue de communication">
            <Select value={form.language} onChange={(event) => set('language', event.target.value as 'fr')}><option value="fr">Français</option><option value="en">Anglais</option><option value="ar">Arabe</option></Select>
          </Field>
          <Field label="Style visuel préféré"><Input maxLength={600} value={form.visualStyle} onChange={(event) => set('visualStyle', event.target.value)} placeholder="Ex. moderne et lumineux, tons bleus" /></Field>
          <Field label="Consignes complémentaires" className="st-span"><Textarea rows={2} maxLength={3000} value={form.instructions} onChange={(event) => set('instructions', event.target.value)} /></Field>
        </div>
        <div className="border-t border-ink-100 p-5">
          <p className="mb-2 text-sm font-semibold text-ink-900">Témoignages authentiques</p>
          <p className="mb-3 text-xs text-ink-500">Seuls ces témoignages réels peuvent apparaître sur le mini-site. L’IA n’en invente jamais.</p>
          <div className="space-y-2">
            {form.testimonials.map((item, index) => (
              <div key={index} className="st-testimonial">
                <Textarea rows={2} maxLength={600} aria-label="Témoignage" value={item.text} onChange={(event) => set('testimonials', form.testimonials.map((row, i) => (i === index ? { ...row, text: event.target.value } : row)))} />
                <Input maxLength={120} aria-label="Auteur" placeholder="Auteur" value={item.author} onChange={(event) => set('testimonials', form.testimonials.map((row, i) => (i === index ? { ...row, author: event.target.value } : row)))} />
                <Button size="sm" variant="ghost" aria-label="Retirer" onClick={() => set('testimonials', form.testimonials.filter((_, i) => i !== index))}><X size={14} /></Button>
              </div>
            ))}
          </div>
          {form.testimonials.length < 10 ? <Button size="sm" variant="ghost" className="mt-2" onClick={() => set('testimonials', [...form.testimonials, { text: '', author: '' }])}><Plus size={14} />Ajouter un témoignage</Button> : null}
        </div>
      </Panel>
      {profile ? <FilesPanel profile={profile} onChange={onSaved} /> : <Alert tone="info">Après l’enregistrement, vous pourrez ajouter votre logo et vos photos.</Alert>}
      {error ? <Alert tone="danger">{error}</Alert> : null}
      {notice ? <Alert tone="success">{notice}</Alert> : null}
      <div className="st-actions">
        {onCancel ? <Button variant="ghost" onClick={onCancel}>Annuler</Button> : null}
        <Button onClick={() => void save()} disabled={busy}>{busy ? <Loader2 size={15} className="animate-spin" /> : <Save size={15} />}{profile ? 'Enregistrer le profil' : 'Créer le profil et continuer'}</Button>
      </div>
    </div>
  )
}

function AttachPanel({ profile, config, onAttached }: { profile: Profile; config: StudioConfig; onAttached: (profile: Profile) => void }) {
  const [orgId, setOrgId] = useState('')
  const [error, setError] = useState('')
  if (!profile.canAttach || !config.organizations.length) return <Alert tone="info" title="Espace prospect">Cet espace est privé. Lorsque le prospect deviendra client, un Account Manager ou l’administration pourra rattacher ces créations à son compte, sans duplication.</Alert>
  const attach = async () => {
    setError('')
    try { onAttached(await postJson<Profile>(`/api/studio/profiles/${profile.id}/attach`, { orgId })) } catch (cause) { setError(errorMessage(cause)) }
  }
  return (
    <Panel title="Espace prospect" description="Rattachez ce profil et toutes ses créations au compte client, sans duplication.">
      <div className="flex flex-col gap-2 p-5 sm:flex-row">
        <Select value={orgId} onChange={(event) => setOrgId(event.target.value)} aria-label="Compte client">
          <option value="">Choisir le compte client…</option>
          {config.organizations.map((org) => <option key={org.id} value={org.id}>{org.name}</option>)}
        </Select>
        <Button variant="outline" disabled={!orgId} onClick={() => void attach()}><Link2 size={14} />Rattacher</Button>
      </div>
      {error ? <Alert tone="danger" className="mx-5 mb-5">{error}</Alert> : null}
    </Panel>
  )
}

export function FilesPanel({ profile, onChange, kinds = FILE_GROUPS.map(([kind]) => kind) }: { profile: Profile; onChange?: (profile: Profile) => void; kinds?: string[] }) {
  const [uploading, setUploading] = useState('')
  const [error, setError] = useState('')
  const refresh = async () => onChange?.(await api<Profile>(`/api/studio/profiles/${profile.id}`))
  const add = async (kind: string, files: FileList | null) => {
    if (!files?.length) return
    setError('')
    setUploading(kind)
    try {
      for (const file of Array.from(files).slice(0, 10)) await uploadImage<Asset>(`/api/studio/profiles/${profile.id}/files?kind=${kind}`, file)
      await refresh()
    } catch (cause) { setError(errorMessage(cause)) } finally { setUploading('') }
  }
  const remove = async (asset: Asset) => {
    setError('')
    try { await api(`/api/studio/files/${asset.id}`, { method: 'DELETE' }); await refresh() } catch (cause) { setError(errorMessage(cause)) }
  }
  return (
    <Panel title="Logo et photos" description="JPG, PNG ou WebP · 4 Mo maximum par image. Les fichiers restent privés.">
      <div className="space-y-5 p-5">
        {FILE_GROUPS.filter(([kind]) => kinds.includes(kind)).map(([kind, title, hint]) => {
          const assets = profile.assets.filter((asset) => asset.kind === kind)
          return (
            <section key={kind}>
              <p className="text-sm font-semibold text-ink-900">{title}</p>
              <p className="mb-2 text-xs text-ink-500">{hint}</p>
              <div className="st-thumbs">
                {assets.map((asset) => <Thumb key={asset.id} asset={asset} label={profile.logo?.id === asset.id ? 'Logo officiel' : undefined} onRemove={() => void remove(asset)} />)}
                <label className="st-drop">
                  {uploading === kind ? <Loader2 size={18} className="animate-spin" /> : <ImagePlus size={18} />}
                  <span>{uploading === kind ? 'Envoi…' : 'Ajouter'}</span>
                  <input type="file" accept="image/jpeg,image/png,image/webp" multiple={kind !== 'logo-upload'} className="sr-only" disabled={Boolean(uploading)} onChange={(event) => { void add(kind, event.target.files); event.target.value = '' }} />
                </label>
              </div>
            </section>
          )
        })}
        {error ? <Alert tone="danger">{error}</Alert> : null}
      </div>
    </Panel>
  )
}

export function Thumb({ asset, label, onRemove, children }: { asset: Asset; label?: string; onRemove?: () => void; children?: ReactNode }) {
  return (
    <figure className="st-thumb">
      <img src={asset.url} alt={asset.name} loading="lazy" />
      {label ? <figcaption>{label}</figcaption> : null}
      {onRemove ? <button type="button" aria-label={`Retirer ${asset.name}`} onClick={onRemove}><Trash2 size={13} /></button> : null}
      {children}
    </figure>
  )
}
