import { useState, type ReactNode } from 'react'
import { ArrowDown, ArrowUp, Link2, Plus, Trash2, X } from 'lucide-react'
import { Panel } from '@/components/admin-kit'
import { Alert, Badge, Button, Field, Input, Modal, Select, Textarea } from '@/components/ui'
import { Problem, UploadButton } from './bits'
import { PROPOSAL_STATUS, call, fileUrl, type Act, type Block, type BlockType, type Deliverable, type FileRef, type MissionFile, type Proposal, type Result } from './core'
import { DeliverableGrid, ProposalView } from './media'
import { errorText } from '@/features/journey/core'

const BLOCKS: [BlockType, string][] = [['text', 'Texte'], ['image', 'Image'], ['gallery', 'Galerie'], ['video', 'Vidéo'], ['document', 'Document'], ['link', 'Lien'], ['file', 'Fichier à télécharger'], ['comparison', 'Avant et après'], ['results', 'Résultats clés']]
const FIELDS: ['title' | 'summary' | 'approach' | 'objectives' | 'results' | 'explanation' | 'difference', string, string, number][] = [['title', 'Titre', '', 0], ['summary', 'Résumé', 'Ce que le client lit en premier.', 2], ['approach', 'Approche', 'Le chemin choisi, différent dans l’autre proposition.', 4], ['objectives', 'Objectifs couverts', '', 3], ['results', 'Résultats attendus', '', 3], ['explanation', 'Explications', 'Pourquoi ces choix.', 4], ['difference', 'Ce qui la distingue', 'Facultatif.', 2]]
const blank = { title: '', summary: '', approach: '', objectives: '', results: '', explanation: '', difference: '' }
const uid = () => `blk-${Math.random().toString(36).slice(2, 12)}`

/** Construction d'une proposition par les experts : textes, blocs visuels et livrables. */
export function ProposalEditor({ m, slot, act, busy, error, reload }: { m: MissionFile; slot: 'A' | 'B'; act: Act; busy: boolean; error: string; reload: () => Promise<void> }) {
  const p = m.proposals.filter((x) => x.slot === slot).at(-1), editable = !p || ['brouillon', 'corrections', 'corrections_client'].includes(p.status)
  // Une nouvelle version enregistrée recharge le formulaire ; une saisie en cours n'est jamais écrasée.
  if (!editable && p) return <Panel title={`Proposition ${slot}`} action={<Badge tone={PROPOSAL_STATUS[p.status]?.tone}>{PROPOSAL_STATUS[p.status]?.label}</Badge>}><div className="p-6"><ProposalView p={p} /></div></Panel>
  return <Editor key={`${slot}-${p?.status === 'brouillon' ? p.id : 'nouveau'}`} m={m} slot={slot} p={p} act={act} busy={busy} error={error} reload={reload} />
}
function Editor({ m, slot, p, act, busy, error, reload }: { m: MissionFile; slot: 'A' | 'B'; p?: Proposal; act: Act; busy: boolean; error: string; reload: () => Promise<void> }) {
  const [f, setF] = useState(() => (p ? Object.fromEntries(Object.keys(blank).map((k) => [k, p[k as keyof typeof blank]])) as typeof blank : blank)), [results, setResults] = useState<Result[]>(p?.keyResults ?? []), [cover, setCover] = useState<FileRef | null>(p?.cover ?? null), [blocks, setBlocks] = useState<Block[]>(p?.blocks ?? [])
  const [dirty, setDirty] = useState(false), [preview, setPreview] = useState(false), [add, setAdd] = useState<{ old?: Deliverable } | null>(null), [saved, setSaved] = useState(false)
  const touch = () => { setDirty(true); setSaved(false) }
  const setBlock = (id: string, patch: Partial<Block>) => { setBlocks((all) => all.map((b) => (b.id === id ? { ...b, ...patch } : b))); touch() }
  const move = (i: number, d: number) => { setBlocks((all) => { const next = [...all]; [next[i], next[i + d]] = [next[i + d], next[i]]; return next }); touch() }
  const body = (extra = {}) => ({ ...f, keyResults: results.filter((r) => r.label.trim() && r.value.trim()), coverFileId: cover?.id ?? null, blocks: blocks.map(({ id, type, title, text, url, link, fileId, fileIds, beforeFileId, afterFileId, imageFileId, items }) => ({ id, type, title, text, url: url || link?.url, fileId, fileIds, beforeFileId, afterFileId, imageFileId, items })), baseUpdatedAt: p?.status === 'brouillon' ? p.updatedAt : undefined, ...extra })
  const save = async (extra = {}) => { const ok = await act(`proposals/${slot}`, body(extra), 'PUT'); if (ok) { setDirty(false); setSaved(true) } return ok }
  const order = async (i: number, d: number) => { const ids = p!.deliverables.map((x) => x.id); [ids[i], ids[i + d]] = [ids[i + d], ids[i]]; await save({ deliverableOrder: ids }) }
  const draft: Proposal = { ...(p ?? { id: 'apercu', slot, version: 1, deliverables: [], publishedAt: null, selected: false, status: 'brouillon' }), ...f, keyResults: results, cover, blocks }
  const corrections = p?.reviews?.filter((r) => r.decision === 'corrections') ?? []
  return (
    <div className="space-y-5">
      {corrections.length && p?.status !== 'brouillon' ? <Alert tone="warning" title="Corrections demandées"><p className="whitespace-pre-line" data-no-translate>{corrections.at(-1)!.comment}</p><p className="mt-1 text-xs">Enregistrez pour ouvrir une nouvelle version. L’ancienne reste dans l’historique.</p></Alert> : null}
      <Panel title={`Proposition ${slot}`} description={p ? `Version ${p.status === 'brouillon' ? p.version : p.version + 1}` : 'Version 1'} action={<span className="flex flex-wrap items-center gap-2">{dirty ? <span className="text-xs font-semibold text-amber-700">Modifications non enregistrées</span> : saved ? <span className="text-xs font-semibold text-emerald-700">Enregistré</span> : null}<Button size="sm" variant="outline" onClick={() => setPreview(true)}>Aperçu client</Button><Button size="sm" disabled={busy || !dirty} onClick={() => void save()}>Enregistrer</Button></span>}>
        <div className="space-y-5 p-5">
          <Problem text={error} />
          <div className="grid gap-4 lg:grid-cols-2">{FIELDS.map(([key, label, hint, rows]) => <Field key={key} label={label} hint={hint || undefined} className={['title', 'summary', 'approach', 'explanation'].includes(key) ? 'lg:col-span-2' : undefined}>{rows ? <Textarea rows={rows} value={f[key]} onChange={(e) => { setF((v) => ({ ...v, [key]: e.target.value })); touch() }} /> : <Input value={f[key]} onChange={(e) => { setF((v) => ({ ...v, [key]: e.target.value })); touch() }} />}</Field>)}</div>
          <div><p className="mb-1.5 text-xs font-semibold text-ink-700">Image de couverture</p><span className="flex items-center gap-3">{cover ? <><img src={fileUrl(cover, 'thumb')} alt="" className="h-20 w-32 rounded-lg object-cover" /><Button size="sm" variant="ghost" onClick={() => { setCover(null); touch() }}>Retirer</Button></> : <UploadButton missionId={m.id} purpose="work" accept="image/*" label="Choisir une image" onFiles={([x]) => { setCover(x); touch() }} />}</span></div>
          <Results items={results} onChange={(r) => { setResults(r); touch() }} />
        </div>
      </Panel>
      <Panel title="Contenu visuel" description="Les blocs s’affichent dans cet ordre.">
        <ol className="divide-y divide-ink-100">{blocks.map((b, i) => (
          <li key={b.id} className="space-y-3 p-5">
            <div className="flex items-center gap-1"><b className="flex-1 text-sm text-ink-950">{BLOCKS.find(([t]) => t === b.type)?.[1]}</b><Button size="sm" variant="ghost" aria-label="Monter" disabled={i === 0} onClick={() => move(i, -1)}><ArrowUp size={14} /></Button><Button size="sm" variant="ghost" aria-label="Descendre" disabled={i === blocks.length - 1} onClick={() => move(i, 1)}><ArrowDown size={14} /></Button><Button size="sm" variant="ghost" aria-label="Retirer le bloc" onClick={() => { setBlocks((all) => all.filter((x) => x.id !== b.id)); touch() }}><Trash2 size={14} /></Button></div>
            <BlockForm b={b} missionId={m.id} set={(patch) => setBlock(b.id, patch)} />
          </li>
        ))}</ol>
        <div className="flex flex-wrap gap-2 border-t border-ink-100 p-5">{BLOCKS.map(([type, label]) => <Button key={type} size="sm" variant="outline" onClick={() => { setBlocks((all) => [...all, { id: uid(), type, title: '', text: '', items: type === 'results' ? [{ label: '', value: '' }] : undefined }]); touch() }}><Plus size={13} />{label}</Button>)}</div>
      </Panel>
      <Panel title="Livrables" description="Au moins un livrable par proposition." action={<Button size="sm" disabled={busy} onClick={async () => { if (!dirty || await save()) setAdd({}) }}><Plus size={14} />Ajouter un livrable</Button>}>
        <div className="p-5">{p?.deliverables.length ? <DeliverableGrid items={p.deliverables} action={(d) => { const i = p.deliverables.findIndex((x) => x.id === d.id); return <><Button size="sm" variant="ghost" onClick={async () => { if (!dirty || await save()) setAdd({ old: d }) }}>Remplacer</Button><Button size="sm" variant="ghost" aria-label="Avancer" disabled={busy || i === 0} onClick={() => void order(i, -1)}><ArrowUp size={14} /></Button><Button size="sm" variant="ghost" disabled={busy} onClick={async () => { if (!dirty || await save()) void act(`deliverables/${d.id}`, {}, 'DELETE') }}>Retirer</Button></> }} /> : <p className="text-sm text-ink-600">Ajoutez un fichier ou un lien : site, maquette, document, vidéo…</p>}</div>
      </Panel>
      {add ? <DeliverableForm m={m} slot={slot} old={add.old} onClose={() => setAdd(null)} onDone={reload} /> : null}
      {preview ? <Modal open size="lg" onClose={() => setPreview(false)} title="Aperçu client"><ProposalView p={draft} /></Modal> : null}
    </div>
  )
}
function Results({ items, onChange }: { items: Result[]; onChange: (r: Result[]) => void }) {
  return <fieldset className="space-y-2"><legend className="mb-1 text-xs font-semibold text-ink-700">Résultats clés</legend>{items.map((r, i) => <div key={i} className="grid grid-cols-[1fr_10rem_auto] gap-2"><Input aria-label="Indicateur" placeholder="Indicateur" value={r.label} onChange={(e) => onChange(items.map((x, n) => (n === i ? { ...x, label: e.target.value } : x)))} /><Input aria-label="Valeur" placeholder="Valeur" value={r.value} onChange={(e) => onChange(items.map((x, n) => (n === i ? { ...x, value: e.target.value } : x)))} /><Button type="button" size="sm" variant="ghost" aria-label="Retirer" onClick={() => onChange(items.filter((_, n) => n !== i))}><X size={14} /></Button></div>)}<Button type="button" size="sm" variant="outline" onClick={() => onChange([...items, { label: '', value: '' }])}><Plus size={13} />Ajouter un résultat</Button></fieldset>
}
function BlockForm({ b, missionId, set }: { b: Block; missionId: string; set: (patch: Partial<Block>) => void }) {
  const image = (label: string, file: FileRef | null | undefined, onFile: (f: FileRef) => void) => <span className="inline-flex items-center gap-3">{file ? <img src={fileUrl(file, 'thumb')} alt="" className="h-16 w-24 rounded-lg object-cover" /> : null}<UploadButton missionId={missionId} purpose="work" accept="image/*" label={file ? 'Changer' : label} onFiles={([x]) => onFile(x)} /></span>
  let media: ReactNode = null
  if (b.type === 'image') media = image('Choisir une image', b.file, (file) => set({ file, fileId: file.id }))
  if (b.type === 'gallery') media = <div className="flex flex-wrap items-center gap-2">{(b.files ?? []).map((f) => <span key={f.id} className="relative"><img src={fileUrl(f, 'thumb')} alt="" className="h-16 w-24 rounded-lg object-cover" /><button type="button" aria-label="Retirer l’image" className="absolute right-1 top-1 rounded bg-black/70 p-1 text-white" onClick={() => { const files = b.files!.filter((x) => x.id !== f.id); set({ files, fileIds: files.map((x) => x.id) }) }}><X size={11} /></button></span>)}<UploadButton missionId={missionId} purpose="work" accept="image/*" multiple label="Ajouter des images" onFiles={(more) => { const files = [...(b.files ?? []), ...more]; set({ files, fileIds: files.map((x) => x.id) }) }} /></div>
  if (b.type === 'video') media = <div className="grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end"><Field label="Lien de la vidéo" hint="YouTube, Vimeo ou Loom se lisent dans la page."><Input type="url" placeholder="https://" value={b.url ?? b.link?.url ?? ''} onChange={(e) => set({ url: e.target.value, link: null, file: null, fileId: undefined })} /></Field>{b.file ? <span className="text-xs" data-no-translate>{b.file.name}</span> : <UploadButton missionId={missionId} purpose="work" accept="video/*" label="Ou envoyer un fichier" onFiles={([file]) => set({ file, fileId: file.id, url: undefined, link: null })} />}</div>
  if (b.type === 'document' || b.type === 'file') media = <span className="flex items-center gap-3">{b.file ? <b className="text-sm" data-no-translate>{b.file.name}</b> : null}<UploadButton missionId={missionId} purpose="work" label={b.file ? 'Changer' : 'Choisir un fichier'} onFiles={([file]) => set({ file, fileId: file.id })} /></span>
  if (b.type === 'link') media = <div className="space-y-3"><Field label="Adresse"><Input type="url" placeholder="https://" value={b.url ?? b.link?.url ?? ''} onChange={(e) => set({ url: e.target.value, link: null })} /></Field>{image('Ajouter une image d’aperçu', b.image, (x) => set({ image: x, imageFileId: x.id }))}</div>
  if (b.type === 'comparison') media = <div className="flex flex-wrap gap-5">{image('Image avant', b.before, (x) => set({ before: x, beforeFileId: x.id }))}{image('Image après', b.after, (x) => set({ after: x, afterFileId: x.id }))}</div>
  if (b.type === 'results') media = <Results items={b.items ?? []} onChange={(items) => set({ items })} />
  return <>{media}<Field label="Titre du bloc"><Input value={b.title} onChange={(e) => set({ title: e.target.value })} /></Field><Field label={b.type === 'text' ? 'Texte' : 'Légende'}><Textarea rows={b.type === 'text' ? 5 : 2} value={b.text} onChange={(e) => set({ text: e.target.value })} /></Field></>
}

/** Un livrable est un fichier ou un lien. Remplacer crée une nouvelle version. */
export function DeliverableForm({ m, slot, old, onClose, onDone }: { m: MissionFile; slot: 'A' | 'B' | 'FINAL'; old?: Deliverable; onClose: () => void; onDone: () => Promise<void> }) {
  const [f, setF] = useState({ title: old?.title ?? '', description: old?.description ?? '', url: '', taskId: '' }), [file, setFile] = useState<FileRef | null>(null), [busy, setBusy] = useState(false), [error, setError] = useState(''), set = (patch: Partial<typeof f>) => setF((v) => ({ ...v, ...patch }))
  async function submit() {
    setBusy(true); setError('')
    try { await call(`/missions/${m.id}/deliverables`, 'POST', { slot, title: f.title, description: f.description, ...(file ? { fileId: file.id } : { url: f.url }), taskId: f.taskId || undefined, replaces: old?.id }); await onDone(); onClose() } catch (cause) { setError(errorText(cause)) } finally { setBusy(false) }
  }
  return (
    <Modal open onClose={onClose} title={old ? `Remplacer « ${old.title} »` : 'Ajouter un livrable'} description={old ? `La version ${old.version} reste dans l’historique.` : undefined}>
      <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); void submit() }}>
        <Field label="Titre" required><Input required list="attendus" value={f.title} onChange={(e) => set({ title: e.target.value })} /><datalist id="attendus">{m.expectedDeliverables.map((d) => <option key={d} value={d} />)}</datalist></Field>
        <Field label="Description"><Textarea rows={2} value={f.description} onChange={(e) => set({ description: e.target.value })} /></Field>
        {file ? <p className="flex items-center gap-3 rounded-xl border border-ink-100 p-3 text-sm"><b className="min-w-0 flex-1 truncate" data-no-translate>{file.name}</b><Button type="button" size="sm" variant="ghost" onClick={() => setFile(null)}>Retirer</Button></p> : <div className="grid gap-3 sm:grid-cols-[auto_1fr] sm:items-end"><UploadButton size="md" missionId={m.id} purpose="work" label="Choisir un fichier" onFiles={([x]) => { setFile(x); if (!f.title) set({ title: x.name.replace(/\.[^.]+$/, '') }) }} /><Field label="Ou coller un lien"><span className="relative block"><Link2 size={15} className="absolute left-3 top-3 text-ink-400" /><Input className="pl-9" type="url" placeholder="https://" value={f.url} onChange={(e) => set({ url: e.target.value })} /></span></Field></div>}
        {m.taskRows.length ? <Field label="Tâche liée"><Select value={f.taskId} onChange={(e) => set({ taskId: e.target.value })}><option value="">Aucune</option>{m.taskRows.map((t) => <option key={t.id} value={t.id}>{t.title}</option>)}</Select></Field> : null}
        <Problem text={error} />
        <div className="flex justify-end gap-2"><Button type="button" variant="ghost" onClick={onClose}>Annuler</Button><Button type="submit" disabled={busy || (!file && !f.url)}>{old ? 'Ajouter la nouvelle version' : 'Ajouter'}</Button></div>
      </form>
    </Modal>
  )
}
