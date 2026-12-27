import { createPortal } from 'react-dom'
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { ArrowLeft, ArrowRight, Check, Download, ExternalLink, Maximize2, Play, X, ZoomIn, ZoomOut } from 'lucide-react'
import { Badge, Button, modalRoot } from '@/components/ui'
import { dayShort } from '@/features/journey/core'
import { cn } from '@/lib/utils'
import { KIND_ICON, KIND_LABEL } from './bits'
import { fileSize, fileUrl, type Block, type Deliverable, type FileRef, type LinkRef, type Proposal } from './core'

/* Présentation des livrables façon portfolio. Tout le contenu vient du serveur, qui contrôle l'accès à chaque fichier. */

function Thumb({ file, className }: { file: FileRef; className?: string }) {
  const Icon = KIND_ICON[file.kind]
  const src = file.thumb ? fileUrl(file, 'thumb') : file.kind === 'image' ? fileUrl(file) : null
  return src ? <img src={src} alt={file.name} loading="lazy" className={cn('h-full w-full object-cover', className)} /> : <span className={cn('grid h-full w-full place-items-center bg-ink-50 text-ink-400', className)}><Icon size={34} strokeWidth={1.5} /></span>
}

/** Visionneuse : images, vidéos et PDF en grand, clavier et zoom compris. */
export function Lightbox({ items, index, onClose }: { items: FileRef[]; index: number; onClose: () => void }) {
  const [i, setI] = useState(index), [zoom, setZoom] = useState(1), box = useRef<HTMLDivElement>(null)
  const file = items[i], go = useCallback((d: number) => { setZoom(1); setI((n) => (n + d + items.length) % items.length) }, [items.length])
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null; box.current?.focus()
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); onClose() } if (e.key === 'ArrowRight') go(1); if (e.key === 'ArrowLeft') go(-1) }
    window.addEventListener('keydown', key, true); const overflow = document.body.style.overflow; document.body.style.overflow = 'hidden'
    return () => { window.removeEventListener('keydown', key, true); document.body.style.overflow = overflow; before?.focus() }
  }, [go, onClose])
  const tool = 'grid h-10 w-10 place-items-center rounded-lg text-white hover:bg-white/15'
  return createPortal(
    <div ref={box} tabIndex={-1} role="dialog" aria-modal="true" aria-label={file.name} className="an-modal fixed inset-0 z-[80] flex flex-col bg-black outline-none">
      <header className="flex items-center gap-1 px-3 py-2 text-white">
        <p className="min-w-0 flex-1 truncate px-2 text-sm font-semibold" data-no-translate>{file.name}</p>
        {items.length > 1 ? <span className="px-2 text-xs tabular-nums">{`${i + 1} / ${items.length}`}</span> : null}
        {file.kind === 'image' ? <><button type="button" className={tool} aria-label="Réduire" onClick={() => setZoom((z) => Math.max(1, z - .5))}><ZoomOut size={18} /></button><button type="button" className={tool} aria-label="Agrandir" onClick={() => setZoom((z) => Math.min(4, z + .5))}><ZoomIn size={18} /></button></> : null}
        <button type="button" className={tool} aria-label="Plein écran" onClick={() => void (document.fullscreenElement ? document.exitFullscreen() : box.current?.requestFullscreen?.())}><Maximize2 size={17} /></button>
        <a className={tool} aria-label="Télécharger" href={fileUrl(file, 'download')}><Download size={18} /></a>
        <button type="button" className={tool} aria-label="Fermer" onClick={onClose}><X size={20} /></button>
      </header>
      <div className="relative min-h-0 flex-1">
        <div className="grid h-full place-items-center overflow-auto p-3">
          {file.kind === 'image' ? <img key={file.id} src={fileUrl(file)} alt={file.name} onDoubleClick={() => setZoom((z) => (z > 1 ? 1 : 2))} style={zoom > 1 ? { width: `${zoom * 90}vw`, maxWidth: 'none' } : { maxWidth: '100%', maxHeight: 'calc(100vh - 80px)' }} className="object-contain" />
            : file.kind === 'video' ? <video key={file.id} src={fileUrl(file)} controls autoPlay className="max-h-full max-w-full" /> : <iframe key={file.id} title={file.name} src={fileUrl(file)} className="h-full w-full max-w-5xl bg-white" />}
        </div>
        {items.length > 1 ? <><button type="button" aria-label="Précédent" onClick={() => go(-1)} className="absolute left-3 top-1/2 grid h-11 w-11 -translate-y-1/2 place-items-center rounded-full bg-black/60 text-white"><ArrowLeft size={20} /></button><button type="button" aria-label="Suivant" onClick={() => go(1)} className="absolute right-3 top-1/2 grid h-11 w-11 -translate-y-1/2 place-items-center rounded-full bg-black/60 text-white"><ArrowRight size={20} /></button></> : null}
      </div>
    </div>,
    modalRoot(),
  )
}
export const canPreview = (f?: FileRef | null) => Boolean(f && ['image', 'video', 'pdf'].includes(f.kind))

function BeforeAfter({ before, after }: { before: FileRef; after: FileRef }) {
  const [at, setAt] = useState(50)
  return (
    <div>
      <div className="relative overflow-hidden rounded-xl bg-ink-50">
        <img src={fileUrl(after)} alt="Après" className="block w-full" />
        <img src={fileUrl(before)} alt="Avant" className="absolute inset-0 h-full w-full object-cover" style={{ clipPath: `inset(0 ${100 - at}% 0 0)` }} />
        <span className="pointer-events-none absolute inset-y-0 w-0.5 bg-white shadow" style={{ left: `${at}%` }} />
        <span className="absolute left-3 top-3 rounded-md bg-black/70 px-2 py-1 text-xs font-semibold text-white">Avant</span><span className="absolute right-3 top-3 rounded-md bg-black/70 px-2 py-1 text-xs font-semibold text-white">Après</span>
      </div>
      <input type="range" min={0} max={100} value={at} onChange={(e) => setAt(Number(e.target.value))} aria-label="Comparer avant et après" className="mt-3 w-full accent-brand-700" />
    </div>
  )
}
/** Lien extérieur. L'intégration n'existe que pour les services reconnus par le serveur, et se charge sur demande. */
function LinkCard({ link, title, text, image, video }: { link: LinkRef; title?: string; text?: string; image?: FileRef | null; video?: boolean }) {
  const [open, setOpen] = useState(false)
  return (
    <div className="overflow-hidden rounded-xl border border-ink-100">
      {open && link.embed ? <iframe title={title || link.domain} src={link.embed} loading="lazy" sandbox="allow-scripts allow-same-origin allow-popups allow-presentation" allow="fullscreen; encrypted-media; picture-in-picture" referrerPolicy="strict-origin-when-cross-origin" className="aspect-video w-full bg-black" />
        : image ? <div className="aspect-video"><Thumb file={image} /></div> : null}
      <div className="flex flex-wrap items-center gap-3 p-4">
        <div className="min-w-0 flex-1"><p className="truncate font-semibold text-ink-950" data-no-translate>{title || link.domain}</p>{text ? <p className="mt-0.5 text-sm text-ink-600" data-no-translate>{text}</p> : null}<p className="mt-0.5 truncate text-xs text-ink-500" data-no-translate>{link.domain}</p></div>
        {link.embed && !open ? <Button size="sm" variant="outline" onClick={() => setOpen(true)}>{video ? <><Play size={14} />Lire la vidéo</> : 'Afficher l’aperçu'}</Button> : null}
        <a href={link.url} target="_blank" rel="noopener noreferrer"><Button size="sm" variant="secondary"><ExternalLink size={14} />Ouvrir</Button></a>
      </div>
    </div>
  )
}
function FileCard({ file, title, text, onOpen }: { file: FileRef; title?: string; text?: string; onOpen: () => void }) {
  const preview = canPreview(file)
  return (
    <div className="flex flex-wrap items-center gap-4 rounded-xl border border-ink-100 p-4">
      <span className="h-16 w-16 shrink-0 overflow-hidden rounded-lg"><Thumb file={file} /></span>
      <div className="min-w-0 flex-1"><p className="truncate font-semibold text-ink-950" data-no-translate>{title || file.name}</p>{text ? <p className="text-sm text-ink-600" data-no-translate>{text}</p> : null}<p className="mt-0.5 text-xs text-ink-500">{[KIND_LABEL[file.kind], file.ext.toUpperCase(), fileSize(file.size), dayShort(file.createdAt)].join(' · ')}</p></div>
      <span className="flex gap-2">{preview ? <Button size="sm" variant="outline" onClick={onOpen}>Voir</Button> : null}<a href={fileUrl(file, 'download')}><Button size="sm" variant="secondary"><Download size={14} />Télécharger</Button></a></span>
    </div>
  )
}
function BlockView({ b, open }: { b: Block; open: (files: FileRef[], at?: number) => void }) {
  const head = b.title && !['link', 'document', 'file'].includes(b.type) ? <h4 className="mb-2 font-display text-lg font-bold text-ink-950" data-no-translate>{b.title}</h4> : null
  const text = b.text && !['link', 'document', 'file'].includes(b.type) ? <p className="mt-3 max-w-prose whitespace-pre-line text-[0.95rem] leading-relaxed text-ink-700" data-no-translate>{b.text}</p> : null
  let body: ReactNode = null
  if (b.type === 'image' && b.file) body = <button type="button" onClick={() => open([b.file!])} className="block w-full overflow-hidden rounded-xl bg-ink-50" aria-label="Voir en grand"><img src={fileUrl(b.file)} alt={b.title || b.file.name} loading="lazy" className="mx-auto max-h-[70vh] object-contain" /></button>
  if (b.type === 'gallery' && b.files) body = <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">{b.files.map((f, i) => <button key={f.id} type="button" onClick={() => open(b.files!, i)} className={cn('overflow-hidden rounded-lg', i === 0 && b.files!.length > 2 ? 'col-span-2 aspect-video sm:row-span-2 sm:aspect-auto' : 'aspect-square')} aria-label={`Voir ${f.name}`}><Thumb file={f} /></button>)}</div>
  if (b.type === 'video') body = b.link ? <LinkCard link={b.link} title={b.title} video /> : b.file ? <video src={fileUrl(b.file)} poster={b.file.thumb ? fileUrl(b.file, 'thumb') : undefined} controls preload="metadata" className="w-full rounded-xl bg-black" /> : null
  if ((b.type === 'document' || b.type === 'file') && b.file) body = <FileCard file={b.file} title={b.title} text={b.text} onOpen={() => open([b.file!])} />
  if (b.type === 'link' && b.link) body = <LinkCard link={b.link} title={b.title} text={b.text} image={b.image} />
  if (b.type === 'comparison' && b.before && b.after) body = <BeforeAfter before={b.before} after={b.after} />
  if (b.type === 'results' && b.items) body = <ResultList items={b.items} />
  return <section>{b.type === 'video' && b.link ? null : head}{body}{text}</section>
}
export function ResultList({ items }: { items: { label: string; value: string }[] }) {
  return items.length ? <dl className="grid grid-cols-2 gap-x-6 gap-y-4 border-y border-ink-100 py-4 sm:grid-cols-3" data-no-translate>{items.map((r, i) => <div key={i}><dd className="font-display text-xl font-bold text-ink-950">{r.value}</dd><dt className="text-xs text-ink-500">{r.label}</dt></div>)}</dl> : null
}

/** Livrables en grille : l'aperçu ouvre la visionneuse, les liens et les autres formats gardent une carte lisible. */
export function DeliverableGrid({ items, meta, action }: { items: (Deliverable & { missionTitle?: string })[]; meta?: (d: Deliverable) => ReactNode; action?: (d: Deliverable) => ReactNode }) {
  const [at, setAt] = useState<number | null>(null), files = items.filter((d) => canPreview(d.file)).map((d) => d.file!)
  return (
    <>
      <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {items.map((d) => {
          const preview = canPreview(d.file), show = () => setAt(files.findIndex((f) => f.id === d.file!.id)), Icon = KIND_ICON.link
          return (
            <li key={d.id} className="flex flex-col overflow-hidden rounded-xl border border-ink-100 bg-white">
              {d.file ? <button type="button" disabled={!preview} onClick={show} aria-label={`Ouvrir ${d.title}`} className="relative block aspect-[4/3] overflow-hidden"><Thumb file={d.file} />{d.file.kind === 'video' ? <span className="absolute inset-0 grid place-items-center"><span className="grid h-12 w-12 place-items-center rounded-full bg-black/65 text-white"><Play size={20} /></span></span> : null}</button>
                : <a href={d.link?.url} target="_blank" rel="noopener noreferrer" className="grid aspect-[4/3] place-items-center bg-ink-50 text-ink-500"><span className="text-center"><Icon size={30} className="mx-auto" /><span className="mt-2 block px-4 text-sm font-semibold" data-no-translate>{d.link?.domain}</span></span></a>}
              <div className="flex flex-1 flex-col p-4">
                <p className="font-semibold text-ink-950" data-no-translate>{d.title}</p>
                {d.missionTitle ? <p className="text-xs text-ink-500" data-no-translate>{d.missionTitle}</p> : null}
                {d.description ? <p className="mt-1 text-sm text-ink-600" data-no-translate>{d.description}</p> : null}
                <p className="mt-2 text-xs text-ink-500">{[d.file ? KIND_LABEL[d.file.kind] : 'Lien', d.file ? fileSize(d.file.size) : null, `v${d.version}`].filter(Boolean).join(' · ')}</p>
                <div className="mt-2 flex flex-wrap gap-1.5">{d.approved ? <Badge tone="success">Validé</Badge> : null}{meta?.(d)}</div>
                <div className="mt-auto flex flex-wrap gap-2 pt-3">{d.file ? <a href={fileUrl(d.file, 'download')}><Button size="sm" variant="secondary"><Download size={14} />Télécharger</Button></a> : d.link ? <a href={d.link.url} target="_blank" rel="noopener noreferrer"><Button size="sm" variant="secondary"><ExternalLink size={14} />Ouvrir</Button></a> : null}{action?.(d)}</div>
              </div>
            </li>
          )
        })}
      </ul>
      {at !== null ? <Lightbox items={files} index={at} onClose={() => setAt(null)} /> : null}
    </>
  )
}

/** Une proposition complète, lue comme une étude de cas. */
export function ProposalView({ p, footer, itemAction }: { p: Proposal; footer?: ReactNode; itemAction?: (d: Deliverable) => ReactNode }) {
  const [box, setBox] = useState<{ files: FileRef[]; at: number } | null>(null), open = (files: FileRef[], at = 0) => setBox({ files, at })
  const texts: [string, string][] = [['L’approche', p.approach], ['Objectifs couverts', p.objectives], ['Résultats attendus', p.results], ['Explications', p.explanation], ['Ce qui la distingue', p.difference]]
  return (
    <article className="space-y-8">
      {p.cover ? <button type="button" onClick={() => open([p.cover!])} className="block w-full overflow-hidden rounded-2xl bg-ink-50" aria-label="Voir la couverture en grand"><img src={fileUrl(p.cover)} alt="" className="max-h-[28rem] w-full object-cover" /></button> : null}
      <header>
        <div className="flex flex-wrap items-center gap-2"><Badge tone="brand">{`Proposition ${p.slot}`}</Badge><Badge>{`Version ${p.version}`}</Badge>{p.selected ? <Badge tone="success">Votre choix</Badge> : null}</div>
        <h3 className="mt-3 font-display text-3xl font-bold text-ink-950" data-no-translate>{p.title || 'Sans titre'}</h3>
        <p className="mt-2 max-w-prose text-lg leading-relaxed text-ink-700" data-no-translate>{p.summary}</p>
      </header>
      <ResultList items={p.keyResults} />
      <div className="grid gap-6 lg:grid-cols-2">{texts.filter(([, v]) => v).map(([label, v]) => <section key={label}><h4 className="font-semibold text-ink-950">{label}</h4><p className="mt-1 max-w-prose whitespace-pre-line text-[0.95rem] leading-relaxed text-ink-700" data-no-translate>{v}</p></section>)}</div>
      {p.blocks.map((b) => <BlockView key={b.id} b={b} open={open} />)}
      {p.deliverables.length ? <section><h4 className="mb-3 font-display text-xl font-bold text-ink-950">Livrables de cette proposition</h4><DeliverableGrid items={p.deliverables} action={itemAction} /></section> : null}
      {footer}
      {box ? <Lightbox items={box.files} index={box.at} onClose={() => setBox(null)} /> : null}
    </article>
  )
}
/** Les deux propositions côte à côte, ligne par ligne. */
export function CompareTable({ a, b }: { a: Proposal; b: Proposal }) {
  const rows: [string, (p: Proposal) => ReactNode][] = [['Résumé', (p) => p.summary], ['Approche', (p) => p.approach], ['Objectifs couverts', (p) => p.objectives], ['Résultats attendus', (p) => p.results], ['Différence', (p) => p.difference || '–'], ['Résultats clés', (p) => p.keyResults.map((r) => `${r.label} : ${r.value}`).join('\n') || '–'], ['Livrables', (p) => p.deliverables.map((d) => d.title).join('\n')]]
  return (
    <div className="overflow-x-auto rounded-xl border border-ink-100"><table className="w-full min-w-[640px] table-fixed text-left text-sm">
      <thead><tr className="border-b border-ink-100 align-top"><th className="w-36 p-4 text-xs font-semibold text-ink-500">À comparer</th>{[a, b].map((p) => <th key={p.id} className="p-4"><span className="text-xs text-ink-500">{`Proposition ${p.slot}`}</span><span className="mt-0.5 block font-display text-lg font-bold text-ink-950" data-no-translate>{p.title}</span>{p.selected ? <span className="mt-1 inline-flex items-center gap-1 text-xs text-emerald-700"><Check size={13} />Votre choix</span> : null}</th>)}</tr></thead>
      <tbody>{a.cover || b.cover ? <tr className="border-b border-ink-100 align-top"><th className="p-4 text-xs font-semibold text-ink-500">Aperçu</th>{[a, b].map((p) => <td key={p.id} className="p-4">{p.cover ? <img src={fileUrl(p.cover, 'thumb')} alt="" className="aspect-video w-full rounded-lg object-cover" /> : null}</td>)}</tr> : null}{rows.filter(([, get]) => [a, b].some((p) => { const v = get(p); return v && v !== '–' })).map(([label, get]) => <tr key={label} className="border-b border-ink-100 align-top last:border-0"><th className="p-4 text-xs font-semibold text-ink-500">{label}</th>{[a, b].map((p) => <td key={p.id} className="whitespace-pre-line p-4 leading-relaxed text-ink-800" data-no-translate>{get(p)}</td>)}</tr>)}</tbody>
    </table></div>
  )
}
