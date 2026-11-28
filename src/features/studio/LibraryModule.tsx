import { useCallback, useEffect, useMemo, useState } from 'react'
import { Archive, Download, ExternalLink, FileText, Globe, Library, Mail, Pencil, Search } from 'lucide-react'
import { Alert, Badge, Button, Input } from '@/components/ui'
import { EmptyBox, LoadingRows, Panel } from '@/components/admin-kit'
import { cn } from '@/lib/utils'
import { api, errorMessage, formatDate, postJson, TYPE_LABEL, type Creation, type ModuleKey } from './api'
import { Chips, useStudio } from './kit'

const STATUS: Record<string, [string, 'success' | 'danger' | 'info' | 'neutral' | 'warning']> = { completed: ['Terminée', 'success'], completed_with_errors: ['Avec erreurs', 'warning'], failed: ['Échec', 'danger'], running: ['En cours', 'info'], submitting: ['Envoi', 'info'], interrupted: ['Interrompue', 'warning'], delivered: ['Livré', 'success'] }
const FILTERS = ['all', ...Object.keys(TYPE_LABEL)]

/* ---------- 10. Mes créations ---------- */
export function LibraryModule() {
  const { profile, go } = useStudio()
  const [items, setItems] = useState<Creation[] | null>(null)
  const [type, setType] = useState('all')
  const [query, setQuery] = useState('')
  const [scope, setScope] = useState<'profile' | 'all'>('profile')
  const [error, setError] = useState('')
  const load = useCallback(() => {
    setItems(null)
    const params = new URLSearchParams()
    if (scope === 'profile') params.set('profileId', profile.id)
    api<Creation[]>(`/api/studio/creations?${params}`).then(setItems).catch((cause) => setError(errorMessage(cause)))
  }, [profile.id, scope])
  useEffect(load, [load])
  const visible = useMemo(() => (items || []).filter((item) => (type === 'all' || item.type === type) && (!query || `${item.title} ${item.company} ${item.summary}`.toLowerCase().includes(query.toLowerCase()))), [items, type, query])
  const counts = useMemo(() => Object.fromEntries(FILTERS.map((key) => [key, key === 'all' ? items?.length || 0 : (items || []).filter((item) => item.type === key).length])), [items])

  const archive = async (item: Creation) => {
    if (!window.confirm(`Archiver « ${item.title} » ? Elle disparaîtra de la bibliothèque.`)) return
    try { await postJson('/api/studio/creations/archive', item.ref); setItems((rows) => (rows || []).filter((row) => row.ref.id !== item.ref.id)) } catch (cause) { setError(errorMessage(cause)) }
  }

  return (
    <div className="space-y-5">
      <header className="st-module-head"><span className="st-module-icon"><Library size={20} /></span><div className="min-w-0 flex-1"><h2>Mes créations</h2><p>Toutes vos créations du Studio, y compris les générations 3D/360° et les sites professionnels livrés.</p></div></header>
      <Panel>
        <div className="space-y-3 p-5">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <div className="st-search"><Search size={15} /><Input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Rechercher une création…" aria-label="Rechercher" /></div>
            <div className="st-seg" role="group" aria-label="Périmètre">
              <button type="button" className={cn(scope === 'profile' && 'is-on')} onClick={() => setScope('profile')}><span>{profile.companyName}</span></button>
              <button type="button" className={cn(scope === 'all' && 'is-on')} onClick={() => setScope('all')}><span>Toutes mes entreprises</span></button>
            </div>
          </div>
          <Chips value={type} options={FILTERS} labels={{ all: `Toutes (${counts.all})`, ...Object.fromEntries(Object.entries(TYPE_LABEL).map(([key, label]) => [key, `${label} (${counts[key] || 0})`])) }} onChange={setType} />
        </div>
      </Panel>
      {error ? <Alert tone="danger">{error}</Alert> : null}
      {items === null ? <Panel><LoadingRows count={4} /></Panel> : visible.length ? (
        <div className="st-library">
          {visible.map((item) => {
            const [label, tone] = STATUS[item.status] || [item.status, 'neutral']
            const editable = item.profileId === profile.id || item.module === 'models' || item.module === 'pro'
            return (
              <article key={`${item.ref.kind}-${item.ref.id}`} className="st-creation">
                <div className="st-creation-media">
                  {item.previewUrl && !item.isDocument ? (item.mediaType === 'video' ? <video src={item.previewUrl} muted playsInline preload="metadata" /> : <img src={item.previewUrl} alt="" loading="lazy" />)
                    : <span>{item.type === 'site' ? <Globe size={26} /> : item.type === 'newsletter' ? <Mail size={26} /> : <FileText size={26} />}</span>}
                  <Badge tone="brand" className="st-creation-type">{TYPE_LABEL[item.type] || item.type}</Badge>
                </div>
                <div className="st-creation-body">
                  <b title={item.title}>{item.title}</b>
                  <small>{item.company} · {formatDate(item.createdAt)}</small>
                  {item.summary ? <p>{item.summary}</p> : null}
                  <div className="st-creation-meta"><Badge tone={tone}>{label}</Badge><span>{item.provider}</span><span>v{item.version}</span></div>
                  <div className="st-creation-actions">
                    {item.previewUrl ? <a href={item.previewUrl} target="_blank" rel="noopener noreferrer"><Button size="sm" variant="ghost"><ExternalLink size={13} />Ouvrir</Button></a> : null}
                    {item.externalUrl ? <a href={item.externalUrl} target="_blank" rel="noopener noreferrer"><Button size="sm" variant="ghost"><ExternalLink size={13} />Voir le site</Button></a> : null}
                    {item.downloadUrl ? <a href={item.downloadUrl} download><Button size="sm" variant="ghost" aria-label="Télécharger"><Download size={13} /></Button></a> : null}
                    {editable ? <Button size="sm" variant="ghost" onClick={() => go(item.module as ModuleKey)}><Pencil size={13} />{item.module === 'pro' ? 'Suivre' : 'Modifier'}</Button> : null}
                    {item.ref.kind !== 'request' ? <Button size="sm" variant="ghost" onClick={() => void archive(item)} aria-label="Archiver"><Archive size={13} /></Button> : null}
                  </div>
                </div>
              </article>
            )
          })}
        </div>
      ) : <Panel><EmptyBox icon={<Library size={20} />} title="Aucune création" text={query || type !== 'all' ? 'Aucun résultat pour ces filtres.' : 'Vos créations apparaîtront ici dès votre première génération.'} /></Panel>}
    </div>
  )
}
