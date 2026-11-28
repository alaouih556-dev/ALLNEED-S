import { useEffect, useState } from 'react'
import { Check, Copy, Mail, Monitor, Plus, RefreshCcw, Save, Smartphone, Trash2 } from 'lucide-react'
import { Alert, Button, Field, Input, Select, Textarea } from '@/components/ui'
import { EmptyBox, Panel } from '@/components/admin-kit'
import { cn } from '@/lib/utils'
import { api, copyText, errorMessage, formatDate, postJson, type Newsletter, type NewsletterContent } from './api'
import { Chips, ErrorLine, GenerateButton, ModuleHeader, ProviderNotice, useAction, useDraft, useProviderReady, useStudio } from './kit'

/* ---------- 6. Newsletter IA ---------- */
export function NewsletterModule() {
  const { config, profile, reloadProfile } = useStudio()
  const [form, setForm] = useDraft('newsletter.form', { type: 'announcement', tone: 'professional', subject: '', objective: '', audience: '', offer: '', instructions: '', ctaLabel: '', ctaUrl: '' })
  const [list, setList] = useState<Newsletter[]>([])
  const [selectedId, setSelectedId] = useDraft('newsletter.selected', '')
  const [error, setError] = useState('')
  const create = useAction()
  const ready = useProviderReady(['gemini'])
  const set = <K extends keyof typeof form>(key: K, value: (typeof form)[K]) => setForm((prev) => ({ ...prev, [key]: value }))
  useEffect(() => { api<Newsletter[]>(`/api/studio/profiles/${profile.id}/newsletters`).then((rows) => { setList(rows); if (!selectedId && rows[0]) setSelectedId(rows[0].id) }).catch((cause) => setError(errorMessage(cause))) }, [profile.id]) // eslint-disable-line react-hooks/exhaustive-deps
  const current = list.find((item) => item.id === selectedId) || null
  const upsert = (item: Newsletter) => { setList((rows) => [item, ...rows.filter((row) => row.id !== item.id)]); setSelectedId(item.id) }
  const run = () => create.run(async (submissionKey) => { upsert(await postJson<Newsletter>(`/api/studio/profiles/${profile.id}/newsletters`, { submissionKey, ...form })); void reloadProfile() })
  const tones = Object.fromEntries(Object.entries(config.options.tones).map(([key, label]) => [key, label.charAt(0).toUpperCase() + label.slice(1)]))
  const types = Object.fromEntries(Object.entries(config.options.newsletterTypes).map(([key, label]) => [key, label.charAt(0).toUpperCase() + label.slice(1)]))

  return (
    <div className="space-y-5">
      <ModuleHeader icon={<Mail size={20} />} title="Newsletter IA" description="Objet, texte d’aperçu et e-mail HTML responsive aux couleurs de votre marque. Aucun envoi automatique." provider="Gemini" />
      <ProviderNotice needs={['gemini']} />
      <Panel>
        <div className="space-y-4 p-5">
          <Field label="Type"><Chips value={form.type} options={Object.keys(types)} labels={types} onChange={(value) => set('type', value)} /></Field>
          <Field label="Ton"><Chips value={form.tone} options={Object.keys(tones)} labels={tones} onChange={(value) => set('tone', value)} /></Field>
          <div className="st-form-grid">
            <Field label="Sujet"><Input maxLength={200} value={form.subject} onChange={(event) => set('subject', event.target.value)} /></Field>
            <Field label="Objectif de la campagne"><Input maxLength={500} value={form.objective} onChange={(event) => set('objective', event.target.value)} /></Field>
            <Field label="Public cible"><Input maxLength={500} value={form.audience} onChange={(event) => set('audience', event.target.value)} /></Field>
            <Field label="Offre promotionnelle" hint="Laissez vide si aucune : l’IA n’en invente pas."><Input maxLength={800} value={form.offer} onChange={(event) => set('offer', event.target.value)} /></Field>
            <Field label="Texte du bouton"><Input maxLength={60} value={form.ctaLabel} onChange={(event) => set('ctaLabel', event.target.value)} placeholder="Prendre rendez-vous" /></Field>
            <Field label="Lien du bouton"><Input maxLength={500} value={form.ctaUrl} onChange={(event) => set('ctaUrl', event.target.value)} placeholder="https://" /></Field>
            <Field label="Consignes" className="st-span"><Textarea rows={2} maxLength={1500} value={form.instructions} onChange={(event) => set('instructions', event.target.value)} /></Field>
          </div>
          <div className="flex flex-wrap items-center gap-3"><GenerateButton busy={create.busy} disabled={!ready} onClick={() => void run()}>Générer la newsletter</GenerateButton><ErrorLine error={create.error} /></div>
        </div>
      </Panel>
      {error ? <Alert tone="danger">{error}</Alert> : null}
      {list.length ? (
        <div className="st-site-switch">
          <Select value={selectedId} onChange={(event) => setSelectedId(event.target.value)} aria-label="Newsletter affichée">
            {list.map((item) => <option key={item.id} value={item.id}>{item.content.subject} · v{item.version} · {formatDate(item.updatedAt)}</option>)}
          </Select>
        </div>
      ) : <Panel><EmptyBox icon={<Mail size={20} />} title="Aucune newsletter" text="Vos newsletters générées sont enregistrées ici." /></Panel>}
      {current ? <NewsletterEditor key={`${current.id}-${current.version}`} newsletter={current} onChange={upsert} onRemove={() => { setList((rows) => rows.filter((row) => row.id !== current.id)); setSelectedId('') }} ready={ready} /> : null}
    </div>
  )
}

function NewsletterEditor({ newsletter, onChange, onRemove, ready }: { newsletter: Newsletter; onChange: (item: Newsletter) => void; onRemove: () => void; ready: boolean }) {
  const [content, setContent] = useState<NewsletterContent>(newsletter.content)
  const [device, setDevice] = useState<'desktop' | 'mobile'>('desktop')
  const [copied, setCopied] = useState(false)
  const action = useAction()
  const dirty = JSON.stringify(content) !== JSON.stringify(newsletter.content)
  const set = <K extends keyof NewsletterContent>(key: K, value: NewsletterContent[K]) => setContent((prev) => ({ ...prev, [key]: value }))
  const save = () => action.run(async () => onChange(await postJson<Newsletter>(`/api/studio/newsletters/${newsletter.id}`, { content }, 'PATCH')))
  const regenerate = () => action.run(async () => onChange(await postJson<Newsletter>(`/api/studio/newsletters/${newsletter.id}/regenerate`, {})))
  const remove = () => action.run(async () => { await postJson(`/api/studio/newsletters/${newsletter.id}`, { archived: true }, 'PATCH'); onRemove() })
  const copyHtml = () => action.run(async () => { const html = await (await fetch(newsletter.previewUrl, { credentials: 'include' })).text(); setCopied(await copyText(html)); setTimeout(() => setCopied(false), 1500) })

  return (
    <div className="st-news">
      <Panel title="Contenu" description={`Version ${newsletter.version}`} action={<div className="flex gap-1.5"><Button size="sm" variant="ghost" disabled={!ready || action.busy} onClick={() => void regenerate()}><RefreshCcw size={13} />Régénérer</Button><Button size="sm" variant="ghost" onClick={() => void remove()} aria-label="Supprimer"><Trash2 size={13} className="text-red-600" /></Button></div>}>
        <div className="space-y-3 p-5">
          <Field label="Objet de l’e-mail"><Input maxLength={150} value={content.subject} onChange={(event) => set('subject', event.target.value)} /></Field>
          <Field label="Texte d’aperçu"><Input maxLength={200} value={content.previewText} onChange={(event) => set('previewText', event.target.value)} /></Field>
          <Field label="Titre"><Input maxLength={150} value={content.heading} onChange={(event) => set('heading', event.target.value)} /></Field>
          <Field label="Introduction"><Textarea rows={3} maxLength={2000} value={content.intro} onChange={(event) => set('intro', event.target.value)} /></Field>
          {content.sections.map((section, index) => (
            <div key={index} className="st-news-section">
              <Input maxLength={150} aria-label={`Titre de la section ${index + 1}`} value={section.title} onChange={(event) => set('sections', content.sections.map((row, i) => (i === index ? { ...row, title: event.target.value } : row)))} />
              <Textarea rows={3} maxLength={2000} aria-label={`Texte de la section ${index + 1}`} value={section.body} onChange={(event) => set('sections', content.sections.map((row, i) => (i === index ? { ...row, body: event.target.value } : row)))} />
              <Button size="sm" variant="ghost" onClick={() => set('sections', content.sections.filter((_, i) => i !== index))}><Trash2 size={13} />Retirer</Button>
            </div>
          ))}
          {content.sections.length < 4 ? <Button size="sm" variant="ghost" onClick={() => set('sections', [...content.sections, { title: 'Nouvelle section', body: '' }])}><Plus size={13} />Ajouter une section</Button> : null}
          <div className="st-form-grid">
            <Field label="Bouton"><Input maxLength={60} value={content.ctaLabel} onChange={(event) => set('ctaLabel', event.target.value)} /></Field>
            <Field label="Lien du bouton"><Input maxLength={500} value={content.ctaUrl} onChange={(event) => set('ctaUrl', event.target.value)} placeholder="https://" /></Field>
          </div>
          <Field label="Conclusion"><Textarea rows={2} maxLength={800} value={content.closing} onChange={(event) => set('closing', event.target.value)} /></Field>
          {dirty ? <Button onClick={() => void save()} disabled={action.busy}><Save size={14} />Enregistrer la version</Button> : null}
          <ErrorLine error={action.error} />
        </div>
      </Panel>
      <Panel title="Aperçu" action={<div className="st-seg"><button type="button" className={cn(device === 'desktop' && 'is-on')} onClick={() => setDevice('desktop')}><Monitor size={13} /><span>Ordinateur</span></button><button type="button" className={cn(device === 'mobile' && 'is-on')} onClick={() => setDevice('mobile')}><Smartphone size={13} /><span>Mobile</span></button></div>}>
        <div className="space-y-3 p-5">
          {dirty ? <Alert tone="info">Enregistrez la version pour mettre l’aperçu à jour.</Alert> : null}
          <div className="st-preview-stage is-mail"><iframe src={newsletter.previewUrl} title="Aperçu de la newsletter" sandbox="allow-popups allow-popups-to-escape-sandbox" referrerPolicy="no-referrer" style={{ width: device === 'mobile' ? 390 : '100%' }} /></div>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="outline" onClick={() => void copyHtml()}>{copied ? <Check size={13} /> : <Copy size={13} />}Copier le HTML</Button>
            <a href={newsletter.downloadUrl} download><Button size="sm" variant="outline">Télécharger le HTML</Button></a>
          </div>
          <p className="text-xs text-ink-500">Le logo est intégré au fichier téléchargé. Certaines messageries bloquent les images intégrées : pour un envoi en masse, hébergez le logo sur votre outil d’e-mailing.</p>
        </div>
      </Panel>
    </div>
  )
}
