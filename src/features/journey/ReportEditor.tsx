import { useState } from 'react'
import { Eye, Pencil, Plus, Save, Trash2 } from 'lucide-react'
import { Alert, Button, Field, Input, Modal, Select, Textarea } from '@/components/ui'
import { Panel } from '@/components/admin-kit'
import { useFileAction, useUnsavedWarning, type FileProps } from './ClientFile'
import { ReportView } from './ReportView'
import type { Report, ReportItem, ReportPriority } from './core'

type ListKey = 'strengths' | 'weaknesses' | 'improvements' | 'risks' | 'opportunities' | 'recommendations'
const LISTS: [ListKey, string][] = [['strengths', 'Points forts'], ['weaknesses', 'Points faibles'], ['improvements', 'Points à améliorer'], ['risks', 'Risques'], ['opportunities', 'Opportunités']]
const payload = (r: Report) => ({ summary: r.overall.summary, strengths: r.strengths, weaknesses: r.weaknesses, improvements: r.improvements, risks: r.risks, opportunities: r.opportunities, priorities: r.priorities, recommendations: r.recommendations })

/** Relecture du rapport par le commercial. Les scores viennent des réponses et ne se modifient pas. */
export function ReportEditor({ file, onChange }: FileProps) {
  const action = useFileAction({ file, onChange })
  const [report, setReport] = useState<Report>(() => structuredClone(file.report as Report))
  const [preview, setPreview] = useState(false), [confirm, setConfirm] = useState(false), [dirty, setDirty] = useState(false)
  useUnsavedWarning(dirty)
  const patch = (value: Partial<Report>) => { setReport((r) => ({ ...r, ...value })); setDirty(true) }
  const save = async () => { if (await action.run('save', 'report', 'PUT', payload(report))) setDirty(false) }
  const validate = async () => { if (await action.run('validate', 'report/validate', 'POST', payload(report))) setDirty(false); setConfirm(false) }
  const priority = (i: number, value: Partial<ReportPriority>) => patch({ priorities: report.priorities.map((p, n) => (n === i ? { ...p, ...value } : p)) })
  return (
    <div className="space-y-5">
      <Alert tone="warning" title="Rapport à relire">Il est calculé à partir des réponses du client et de votre diagnostic approfondi. Corrigez ce qui doit l’être : après validation, il devient visible par le client et ne se modifie plus.</Alert>
      {action.error ? <Alert tone="danger">{action.error}</Alert> : null}
      <div className="flex flex-wrap items-center gap-2">
        <Button size="sm" variant="outline" onClick={() => setPreview((v) => !v)}>{preview ? <Pencil size={14} /> : <Eye size={14} />}{preview ? 'Modifier' : 'Voir comme le client'}</Button>
        <Button size="sm" variant="outline" disabled={!dirty || Boolean(action.busy)} onClick={() => void save()}><Save size={14} />{action.busy === 'save' ? 'Enregistrement…' : dirty ? 'Enregistrer' : 'Enregistré'}</Button>
        <Button size="sm" className="ml-auto" disabled={Boolean(action.busy)} onClick={() => setConfirm(true)}>Valider le rapport</Button>
      </div>
      {preview ? <ReportView report={report} /> : <>
        <Panel title="Synthèse"><div className="p-5"><Field label="Texte de synthèse"><Textarea rows={6} maxLength={6000} value={report.overall.summary} onChange={(e) => patch({ overall: { ...report.overall, summary: e.target.value } })} /></Field></div></Panel>
        <Panel title="Priorités" action={<AddButton onClick={() => patch({ priorities: [...report.priorities, { title: '', description: '', importance: 'moyenne', impact: '', action: '' }] })} full={report.priorities.length >= 12} />}>
          <ul className="divide-y divide-ink-100">
            {report.priorities.map((p, i) => (
              <li key={i} className="space-y-4 p-5">
                <div className="flex flex-wrap items-end gap-3">
                  <div className="min-w-[14rem] flex-1"><Field label={`Priorité ${i + 1}`}><Input maxLength={200} value={p.title} onChange={(e) => priority(i, { title: e.target.value })} /></Field></div>
                  <Field label="Importance"><Select value={p.importance} onChange={(e) => priority(i, { importance: e.target.value as ReportPriority['importance'] })}><option value="haute">Haute</option><option value="moyenne">Moyenne</option><option value="faible">Faible</option></Select></Field>
                  <RemoveButton label={p.title} onClick={() => patch({ priorities: report.priorities.filter((_, n) => n !== i) })} />
                </div>
                <Field label="Description"><Textarea rows={3} maxLength={3000} value={p.description} onChange={(e) => priority(i, { description: e.target.value })} /></Field>
                <div className="grid gap-4 lg:grid-cols-2">
                  <Field label="Impact attendu"><Textarea rows={2} maxLength={2000} value={p.impact} onChange={(e) => priority(i, { impact: e.target.value })} /></Field>
                  <Field label="Action recommandée"><Textarea rows={2} maxLength={2000} value={p.action} onChange={(e) => priority(i, { action: e.target.value })} /></Field>
                </div>
              </li>
            ))}
            {!report.priorities.length ? <li className="p-5 text-sm text-ink-500">Ajoutez au moins une priorité.</li> : null}
          </ul>
        </Panel>
        <ItemsEditor title="Recommandations" items={report.recommendations} onChange={(recommendations) => patch({ recommendations })} />
        {LISTS.map(([key, title]) => <ItemsEditor key={key} title={title} items={report[key]} onChange={(items) => patch({ [key]: items })} />)}
      </>}
      <Modal open={confirm} onClose={() => setConfirm(false)} title="Valider le rapport" description="Le client est prévenu, son rapport et les offres s’ouvrent. Cette étape est définitive.">
        <div className="flex justify-end gap-2"><Button variant="ghost" onClick={() => setConfirm(false)}>Relire encore</Button><Button disabled={Boolean(action.busy)} onClick={() => void validate()}>{action.busy === 'validate' ? 'Validation…' : 'Valider et partager'}</Button></div>
      </Modal>
    </div>
  )
}

function ItemsEditor({ title, items, onChange }: { title: string; items: ReportItem[]; onChange: (items: ReportItem[]) => void }) {
  const set = (i: number, value: Partial<ReportItem>) => onChange(items.map((x, n) => (n === i ? { ...x, ...value } : x)))
  return (
    <Panel title={title} action={<AddButton onClick={() => onChange([...items, { title: '', text: '' }])} full={items.length >= 12} />}>
      <ul className="divide-y divide-ink-100">
        {items.map((x, i) => (
          <li key={i} className="grid items-start gap-3 p-5 lg:grid-cols-[1fr_2fr_auto]">
            <Input aria-label="Titre" maxLength={200} value={x.title} onChange={(e) => set(i, { title: e.target.value })} />
            <Textarea aria-label="Texte" rows={3} maxLength={3000} value={x.text} onChange={(e) => set(i, { text: e.target.value })} />
            <RemoveButton label={x.title} onClick={() => onChange(items.filter((_, n) => n !== i))} />
          </li>
        ))}
        {!items.length ? <li className="p-5 text-sm text-ink-500">Rien à signaler.</li> : null}
      </ul>
    </Panel>
  )
}
const AddButton = ({ onClick, full }: { onClick: () => void; full: boolean }) => <Button size="sm" variant="ghost" disabled={full} onClick={onClick}><Plus size={14} />Ajouter</Button>
const RemoveButton = ({ label, onClick }: { label: string; onClick: () => void }) => <Button size="sm" variant="ghost" aria-label={`Retirer ${label}`} title="Retirer" onClick={onClick}><Trash2 size={15} /></Button>
