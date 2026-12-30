import { useRef, useState } from 'react'
import { Eye, Pencil, RotateCcw, Save, Trash2 } from 'lucide-react'
import { Alert, Button, Checkbox, Field, Input, Modal, Select, Textarea } from '@/components/ui'
import { Panel } from '@/components/admin-kit'
import { useFileAction, useUnsavedWarning, type FileProps } from '@/features/journey/ClientFile'
import { ReportV2View } from './ReportV2View'
import { PRIORITY, type Priority, type Recommendation, type ReportV2 } from './types'

const payload = (r: ReportV2) => ({ summary: r.overall.summary, conclusion: r.conclusion, recommendations: r.recommendations.map(({ key, title, description, benefit, priority, top }) => ({ key, title, description, benefit, priority, top })) })

/** Relecture du rapport par le commercial : les textes et les priorités se corrigent, les notes et les constats viennent du diagnostic. */
export function ReportV2Editor({ file, onChange }: FileProps) {
  const [report, setReport] = useState(() => structuredClone(file.report as ReportV2))
  const revision = useRef(0), sent = useRef(0)
  // Le serveur recalcule la conclusion proposée : on reprend sa version après l'enregistrement, sauf si la saisie a continué.
  const action = useFileAction({ file, onChange: (next) => { if (next.report && sent.current === revision.current) setReport(structuredClone(next.report as ReportV2)); onChange(next) } })
  const [preview, setPreview] = useState(false), [confirm, setConfirm] = useState(false), [dirty, setDirty] = useState(false)
  useUnsavedWarning(dirty)
  const busy = Boolean(action.busy)
  const patch = (value: Partial<ReportV2>) => { revision.current++; setReport((r) => ({ ...r, ...value })); setDirty(true) }
  const edit = (key: string, value: Partial<Recommendation>) => patch({ recommendations: report.recommendations.map((r) => (r.key === key ? { ...r, ...value } : r)) })
  const save = async () => { sent.current = revision.current; if (await action.run('save', 'report', 'PUT', payload(report)) && sent.current === revision.current) setDirty(false) }
  const validate = async () => { if (await action.run('validate', 'report/validate', 'POST', payload(report))) setDirty(false); setConfirm(false) }
  const domain = (id: number) => report.domains.find((d) => d.id === id)?.title ?? '', removed = report.removed ?? []
  return (
    <div className="space-y-5">
      <Alert tone="warning" title="Rapport à relire">Les notes et la matrice SWOT viennent de votre diagnostic approfondi. Relisez les textes et les priorités : après validation, le client voit le rapport et il ne se modifie plus.</Alert>
      {action.error ? <Alert tone="danger">{action.error}</Alert> : null}
      <div className="flex flex-wrap items-center gap-2">
        <Button size="sm" variant="outline" onClick={() => setPreview((v) => !v)}>{preview ? <Pencil size={14} /> : <Eye size={14} />}{preview ? 'Modifier' : 'Voir comme le client'}</Button>
        <Button size="sm" variant="outline" disabled={!dirty || busy} onClick={() => void save()}><Save size={14} />{action.busy === 'save' ? 'Enregistrement…' : dirty ? 'Enregistrer' : 'Enregistré'}</Button>
        <Button size="sm" className="ml-auto" disabled={busy} onClick={() => setConfirm(true)}>Valider le rapport</Button>
      </div>
      {preview ? <ReportV2View report={report} /> : <>
        <Panel title="Synthèse"><div className="p-5"><Field label="Texte de synthèse"><Textarea rows={7} maxLength={6000} value={report.overall.summary} onChange={(e) => patch({ overall: { ...report.overall, summary: e.target.value } })} /></Field></div></Panel>
        <Panel title="Recommandations" description="Chaque recommandation répond à un constat du diagnostic. Cochez celles qui forment les priorités du client.">
          <ul className="divide-y divide-ink-100">
            {report.recommendations.map((r) => (
              <li key={r.key} className="space-y-4 p-5">
                <div className="rounded-xl bg-ink-50 px-4 py-3 text-sm"><p className="font-semibold text-ink-900"><span>{domain(r.domain)}</span>{' · '}<span>{r.finding}</span></p><p className="mt-1 text-ink-700">{r.problem}</p></div>
                <div className="flex flex-wrap items-end gap-3">
                  <Field className="min-w-[14rem] flex-1" label="Recommandation"><Input maxLength={300} value={r.title} onChange={(e) => edit(r.key, { title: e.target.value })} /></Field>
                  <Field label="Priorité"><Select value={r.priority} onChange={(e) => edit(r.key, { priority: e.target.value as Priority })}>{(Object.keys(PRIORITY) as Priority[]).map((p) => <option key={p} value={p}>{PRIORITY[p].label}</option>)}</Select></Field>
                  <Button size="sm" variant="ghost" aria-label={`Retirer ${r.title}`} title="Retirer" onClick={() => patch({ recommendations: report.recommendations.filter((x) => x.key !== r.key), removed: [...removed, r] })}><Trash2 size={15} /></Button>
                </div>
                <div className="grid gap-4 lg:grid-cols-2">
                  <Field label="Description"><Textarea rows={3} maxLength={3000} value={r.description} onChange={(e) => edit(r.key, { description: e.target.value })} /></Field>
                  <Field label="Ce que cela apporte"><Textarea rows={3} maxLength={600} value={r.benefit} onChange={(e) => edit(r.key, { benefit: e.target.value })} /></Field>
                </div>
                <Checkbox label="Afficher dans « Vos priorités »" checked={r.top} onChange={(e) => edit(r.key, { top: e.target.checked })} />
              </li>
            ))}
            {!report.recommendations.length ? <li className="p-5 text-sm text-ink-500">Aucune recommandation.</li> : null}
          </ul>
        </Panel>
        {removed.length ? <Panel title="Recommandations retirées" description="Elles n’apparaissent pas dans le rapport du client."><ul className="divide-y divide-ink-100">{removed.map((r) => <li key={r.key} className="flex items-center gap-3 px-5 py-3 text-sm"><span className="min-w-0 flex-1 text-ink-700">{r.title}</span><Button size="sm" variant="ghost" onClick={() => patch({ recommendations: [...report.recommendations, r], removed: removed.filter((x) => x.key !== r.key) })}><RotateCcw size={14} />Remettre</Button></li>)}</ul></Panel> : null}
        <Panel title="Conclusion"><div className="p-5"><Field label="Texte de conclusion"><Textarea rows={5} maxLength={6000} value={report.conclusion} onChange={(e) => patch({ conclusion: e.target.value })} /></Field></div></Panel>
      </>}
      <Modal open={confirm} onClose={() => setConfirm(false)} title="Valider le rapport" description="Le client est prévenu, son rapport et les offres s’ouvrent. Cette étape est définitive.">
        <div className="flex justify-end gap-2"><Button variant="ghost" onClick={() => setConfirm(false)}>Relire encore</Button><Button disabled={busy} onClick={() => void validate()}>{action.busy === 'validate' ? 'Validation…' : 'Valider et partager'}</Button></div>
      </Modal>
    </div>
  )
}
