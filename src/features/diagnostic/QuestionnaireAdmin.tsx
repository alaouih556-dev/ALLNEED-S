import { useEffect, useState } from 'react'
import { Link, useNavigate } from '@tanstack/react-router'
import { ArrowLeft, Copy, Save } from 'lucide-react'
import { PageHeader } from '@/components/layouts'
import { Alert, Badge, Button, Card, Field, Input, Modal, Textarea } from '@/components/ui'
import { LoadingRows, Panel } from '@/components/admin-kit'
import { useUnsavedWarning } from '@/features/journey/ClientFile'
import { dayShort, errorText } from '@/features/journey/core'
import { apiRequest } from '@/lib/accompagnement'
import { useApiResource } from '@/lib/useApiResource'
import { cn } from '@/lib/utils'
import { addPhrases } from '@/i18n'
import { KIND_LABEL, type Kind } from './types'

interface Version { id: string; version: number; status: 'active' | 'archived' | 'draft'; sessions: number; questions: number; createdAt: string | null; createdByName: string; note: string }
interface SectorRow { sector: string; label: string; activeVersion: number; versions: Version[] }
interface Variant { question?: string; options?: string[]; advanced?: string }
interface Item { key: string; domain: number; kind: Kind; title: string; question: string; options: string[]; advanced: string; impact?: string; action?: string; help?: string; services?: string[]; variants?: Record<string, Variant> }
interface Service { code: string; poleId: string; name: string }
interface Full extends Version { sector: string; label: string; legacy: boolean; editable: boolean; domains: { id: number; title: string }[]; items: Item[]; services?: Service[]; translations?: Record<string, string>; problems?: string[] }

const STATUS = { active: { label: 'Active', tone: 'success' }, archived: { label: 'Conservée', tone: 'neutral' }, draft: { label: 'Brouillon', tone: 'warning' } } as const
const call = <T,>(path: string, method: 'POST' | 'PUT', body: unknown = {}) => apiRequest<T>(`/api/questionnaires${path}`, { method, headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })

/** Les neuf secteurs, leur version active et toutes les versions conservées. */
export function QuestionnaireList() {
  const { data, error, loading } = useApiResource<{ sectors: SectorRow[]; editable: boolean }>('/api/questionnaires')
  return (
    <>
      <PageHeader eyebrow="Clients" title="Questionnaires" description="Le Diagnostic 360° de chaque secteur. Une modification crée une nouvelle version : les diagnostics déjà commencés gardent la leur." />
      {error ? <Alert tone="danger">{error}</Alert> : null}
      {data && !data.editable ? <Alert tone="warning" title="Modification indisponible" className="mb-5">La base de données attend sa mise à jour « diagnostic-questionnaires ». Vous pouvez consulter les questionnaires en attendant.</Alert> : null}
      {loading && !data ? <LoadingRows count={6} /> : null}
      <div className="grid items-start gap-4 lg:grid-cols-2">
        {data?.sectors.map((s) => (
          <Panel key={s.sector} title={s.label}>
            <ul className="divide-y divide-ink-100">
              {s.versions.map((v) => (
                <li key={v.id}><Link to={'/admin/questionnaires/$id' as never} params={{ id: v.id } as never} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-5 py-3 text-sm hover:bg-ink-50/60">
                  <span className="font-semibold text-ink-950">{`Version ${v.version}`}</span><Badge tone={STATUS[v.status].tone}>{STATUS[v.status].label}</Badge>
                  <span className="ml-auto text-ink-600">{`${v.questions} questions`}</span><span className="text-ink-600">{v.sessions === 1 ? '1 diagnostic' : `${v.sessions} diagnostics`}</span>
                </Link></li>
              ))}
            </ul>
          </Panel>
        ))}
      </div>
    </>
  )
}

export function QuestionnaireEditor({ id }: { id: string }) {
  const { data, error, setData } = useApiResource<Full>(`/api/questionnaires/${encodeURIComponent(id)}`)
  useEffect(() => { addPhrases(Object.fromEntries(Object.entries(data?.translations ?? {}).filter(([, en]) => en))) }, [data?.translations])
  if (error && !data) return <Alert tone="danger">{error}</Alert>
  if (!data) return <LoadingRows count={6} />
  return <Editor data={data} setData={setData} />
}

function Editor({ data, setData }: { data: Full; setData: (v: Full) => void }) {
  const navigate = useNavigate()
  const [items, setItems] = useState(data.items), [note, setNote] = useState(data.note ?? ''), [english, setEnglish] = useState(data.translations ?? {})
  const [open, setOpen] = useState(data.items[0]?.key), [dirty, setDirty] = useState(false), [busy, setBusy] = useState(''), [failure, setFailure] = useState(''), [ask, setAsk] = useState<'' | 'activate' | 'discard'>('')
  useUnsavedWarning(dirty)
  const locked = !data.editable, item = items.find((q) => q.key === open) ?? items[0]
  const act = async (name: string, fn: () => Promise<void>) => { setBusy(name); setFailure(''); try { await fn() } catch (cause) { setFailure(errorText(cause)) } finally { setBusy(''); setAsk('') } }
  const patch = (value: Partial<Item>) => { setItems((c) => c.map((q) => (q.key === item.key ? { ...q, ...value } : q))); setDirty(true) }
  const translate = (fr: string, en: string) => { if (!fr) return; setEnglish((c) => ({ ...c, [fr]: en })); setDirty(true) }
  const push = async () => { const next = await call<Full>(`/${data.id}`, 'PUT', { note, items: items.map(({ key, title, question, options, advanced, impact, action, help, services, variants }) => ({ key, title, question, options, advanced, impact, action, help, services, variants })), translations: english }); setData(next); setItems(next.items); setEnglish(next.translations ?? {}); setDirty(false) }
  const go = (to: string) => void navigate({ to: '/admin/questionnaires/$id' as never, params: { id: to } as never })

  return (
    <div className="space-y-5">
      <Link to={'/admin/questionnaires' as never} className="inline-flex items-center gap-1.5 text-sm font-semibold text-ink-600 hover:text-ink-900"><ArrowLeft size={15} />Questionnaires</Link>
      <PageHeader eyebrow="Questionnaire" title={data.label} description={`Version ${data.version}`} />
      <div className="flex flex-wrap items-center gap-2">
        <Badge tone={STATUS[data.status].tone}>{STATUS[data.status].label}</Badge>
        <span className="text-sm text-ink-600">{data.createdAt ? `Créée le ${dayShort(data.createdAt)}` : 'Version fournie avec la plateforme'}</span>
        <span className="ml-auto" />
        {data.editable ? <>
          <Button size="sm" variant="ghost" disabled={Boolean(busy)} onClick={() => setAsk('discard')}>Supprimer le brouillon</Button>
          <Button size="sm" variant="outline" disabled={!dirty || Boolean(busy)} onClick={() => void act('save', push)}><Save size={14} />{busy === 'save' ? 'Enregistrement…' : dirty ? 'Enregistrer' : 'Enregistré'}</Button>
          <Button size="sm" disabled={Boolean(busy)} onClick={() => setAsk('activate')}>Activer cette version</Button>
        </> : !data.legacy ? <>
          {data.status === 'archived' ? <Button size="sm" variant="outline" disabled={Boolean(busy)} onClick={() => setAsk('activate')}>Réactiver</Button> : null}
          <Button size="sm" disabled={Boolean(busy)} onClick={() => void act('copy', async () => go((await call<Full>('', 'POST', { from: data.id })).id))}><Copy size={14} />Créer une nouvelle version</Button>
        </> : null}
      </div>
      {failure ? <Alert tone="danger">{failure}</Alert> : null}
      {data.legacy ? <Alert tone="info">Ce questionnaire est conservé pour lire les anciens diagnostics. Il ne peut plus être activé.</Alert> : null}
      {data.problems?.length ? <Alert tone="warning" title="À corriger avant l’activation"><ul className="list-disc pl-4">{data.problems.slice(0, 8).map((p) => <li key={p}>{p}</li>)}</ul></Alert> : null}
      {data.editable ? <Card className="p-5"><Field label="Ce qui change dans cette version"><Input maxLength={400} value={note} onChange={(e) => { setNote(e.target.value); setDirty(true) }} /></Field></Card> : null}

      <div className="grid items-start gap-5 lg:grid-cols-[17rem_1fr]">
        <Panel className="lg:sticky lg:top-24"><nav aria-label="Questions" className="max-h-72 overflow-y-auto p-3 lg:max-h-[calc(100vh-9rem)]">{data.domains.map((d) => (
          <div key={d.id} className="mb-3 last:mb-0"><p className="px-2 pb-1 text-xs font-bold text-ink-900">{d.title}</p>
            {items.filter((q) => q.domain === d.id).map((q) => <button key={q.key} type="button" aria-current={q.key === item.key || undefined} onClick={() => setOpen(q.key)} className={cn('block w-full rounded-lg px-2 py-1.5 text-left text-sm leading-snug', q.key === item.key ? 'bg-brand-50 font-semibold text-brand-900' : 'text-ink-700 hover:bg-ink-50')}>{q.title}</button>)}
          </div>
        ))}</nav></Panel>
        <ItemEditor key={item.key} item={item} domain={data.domains.find((d) => d.id === item.domain)?.title ?? ''} services={data.services ?? []} english={english} locked={locked} legacy={data.legacy} patch={patch} translate={translate} />
      </div>

      <Modal open={ask === 'activate'} onClose={() => setAsk('')} title="Activer cette version ?" description="Les prochains diagnostics de ce secteur l’utiliseront. Ceux qui sont commencés ou terminés gardent leur version.">
        <div className="flex justify-end gap-2"><Button variant="ghost" onClick={() => setAsk('')}>Annuler</Button><Button disabled={Boolean(busy)} onClick={() => void act('activate', async () => { if (dirty) await push(); const next = await call<Full>(`/${data.id}/activate`, 'POST'); setData(next) })}>{busy ? 'Activation…' : 'Activer'}</Button></div>
      </Modal>
      <Modal open={ask === 'discard'} onClose={() => setAsk('')} title="Supprimer ce brouillon ?" description="Vos modifications seront perdues. La version active ne change pas.">
        <div className="flex justify-end gap-2"><Button variant="ghost" onClick={() => setAsk('')}>Annuler</Button><Button disabled={Boolean(busy)} onClick={() => void act('discard', async () => { await call(`/${data.id}/discard`, 'POST'); setDirty(false); await navigate({ to: '/admin/questionnaires' as never }) })}>{busy ? 'Suppression…' : 'Supprimer'}</Button></div>
      </Modal>
    </div>
  )
}

function ItemEditor({ item, domain, services, english, locked, legacy, patch, translate }: { item: Item; domain: string; services: Service[]; english: Record<string, string>; locked: boolean; legacy: boolean; patch: (v: Partial<Item>) => void; translate: (fr: string, en: string) => void }) {
  // Chaque texte français garde sa traduction à côté ; un texte modifié demande une nouvelle traduction.
  const pair = (label: string, fr: string, onChange: (v: string) => void, max: number, rows = 2) => (
    <div className={cn('grid gap-3', !legacy && 'md:grid-cols-2')}>
      <Field label={label}><Textarea data-no-translate rows={rows} maxLength={max} disabled={locked} value={fr} onChange={(e) => onChange(e.target.value)} /></Field>
      {!legacy ? <Field label="Anglais" error={!locked && fr && !english[fr] ? 'Traduction manquante' : undefined}><Textarea data-no-translate rows={rows} maxLength={800} disabled={locked} value={english[fr] ?? ''} onChange={(e) => translate(fr, e.target.value)} /></Field> : null}
    </div>
  )
  return (
    <Panel title={item.title} description={domain} action={<Badge tone="neutral">{KIND_LABEL[item.kind]}</Badge>}>
      <div className="space-y-5 p-5">
        {pair('Titre du constat', item.title, (title) => patch({ title }), 120, 1)}
        {pair('Question au client', item.question, (question) => patch({ question }), 400)}
        <div className="space-y-3">
          <h3 className="text-sm font-bold text-ink-950">Réponses proposées, de 1 à 5</h3>
          {item.options.map((o, i) => <div key={i}>{pair(`Réponse ${i + 1}`, o, (v) => patch({ options: item.options.map((x, n) => (n === i ? v : x)) }), 300)}</div>)}
        </div>
        {pair('Question du commercial', item.advanced, (advanced) => patch({ advanced }), 800, 3)}
        {!legacy ? <>
          {pair('Aide affichée au client', item.help ?? '', (help) => patch({ help }), 400)}
          {pair('Impact', item.impact ?? '', (impact) => patch({ impact }), 300)}
          {pair('Action recommandée', item.action ?? '', (action) => patch({ action }), 300)}
          <fieldset disabled={locked}><legend className="text-sm font-bold text-ink-950">Services recommandés</legend>
            <div className="mt-2 flex flex-wrap gap-2">{services.filter((s) => !locked || item.services?.includes(s.code)).map((s) => { const on = item.services?.includes(s.code) ?? false; return <button key={s.code} type="button" aria-pressed={on} onClick={() => patch({ services: on ? item.services!.filter((c) => c !== s.code) : [...(item.services ?? []), s.code].slice(0, 4) })} className={cn('rounded-lg border px-3 py-1.5 text-left text-sm', on ? 'border-[var(--an-accent,#075fd5)] bg-brand-50 font-semibold text-brand-900' : 'border-ink-200 text-ink-700 hover:border-ink-300')}>{s.name}</button> })}</div>
          </fieldset>
          {Object.entries(item.variants ?? {}).map(([activity, v]) => {
            const change = (value: Partial<Variant>) => patch({ variants: { ...item.variants, [activity]: { ...v, ...value } } })
            return <div key={activity} className="space-y-3 border-t border-ink-100 pt-5"><h3 className="text-sm font-bold text-ink-950"><span>Formulation propre à l’activité</span>{' '}<span data-no-translate>{activity}</span></h3>
              {v.question ? pair('Question au client', v.question, (question) => change({ question }), 400) : null}
              {v.options?.map((o, i) => <div key={i}>{pair(`Réponse ${i + 1}`, o, (x) => change({ options: v.options!.map((y, n) => (n === i ? x : y)) }), 300)}</div>)}
              {v.advanced ? pair('Question du commercial', v.advanced, (advanced) => change({ advanced }), 800, 3) : null}</div>
          })}
        </> : null}
      </div>
    </Panel>
  )
}
