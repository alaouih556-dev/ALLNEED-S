import { useState } from 'react'
import { Download, FileText, Plus, X } from 'lucide-react'
import { Panel } from '@/components/admin-kit'
import { Badge, Button, Field, Input, Modal, Select, Textarea } from '@/components/ui'
import { PAYMENT_METHOD, dayShort, localDay, mad, newKey } from '@/features/journey/core'
import { Bullets, DateField, Facts, FileLine, LinesField, Problem, Prose, ReasonModal, UploadButton } from './bits'
import { Lightbox, canPreview } from './media'
import { FINANCE_STATUS, QUOTE_STATUS, quotePdfUrl, type Act, type FileRef, type Finance, type MissionFile, type PaymentRow, type Quote } from './core'

/** Devis lisible par le client et par la direction. */
export function QuoteView({ q }: { q: Quote }) {
  return (
    <div className="space-y-6 p-5">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div><p className="text-sm text-ink-500" data-no-translate>{`${q.reference} · v${q.version}`}</p><h3 className="font-display text-2xl font-bold text-ink-950" data-no-translate>{q.title}</h3></div>
        <div className="flex flex-wrap items-center gap-2"><Badge tone={QUOTE_STATUS[q.status]?.tone}>{QUOTE_STATUS[q.status]?.label ?? q.status}</Badge><a href={quotePdfUrl(q.id)} target="_blank" rel="noopener noreferrer"><Button size="sm" variant="outline"><FileText size={14} />Voir le PDF</Button></a><a href={quotePdfUrl(q.id, true)}><Button size="sm" variant="outline"><Download size={14} />Télécharger</Button></a></div>
      </header>
      <div className="grid gap-5 lg:grid-cols-2"><Prose title="Description" children={q.description} /><Prose title="Périmètre" children={q.scope} /><Bullets title="Services" items={q.services} /><Bullets title="Livrables" items={q.deliverables} /></div>
      <div className="overflow-x-auto"><table className="w-full min-w-[480px] text-sm"><thead><tr className="border-b border-ink-200 text-left text-xs text-ink-500"><th className="px-3 py-2 font-semibold">Prestation</th><th className="px-3 py-2 text-right font-semibold">Quantité</th><th className="px-3 py-2 text-right font-semibold">Prix unitaire</th><th className="px-3 py-2 text-right font-semibold">Montant</th></tr></thead>
        <tbody>{q.items.map((i, n) => <tr key={n} className="border-b border-ink-100"><td className="px-3 py-2.5 text-ink-900" data-no-translate>{i.label}</td><td className="px-3 py-2.5 text-right tabular-nums">{i.quantity}</td><td className="px-3 py-2.5 text-right tabular-nums">{mad(i.unitPrice)}</td><td className="px-3 py-2.5 text-right tabular-nums">{mad(Math.round(i.quantity * i.unitPrice * 100) / 100)}</td></tr>)}</tbody>
      </table></div>
      <dl className="ml-auto max-w-xs space-y-1.5 text-sm">{([['Sous-total', q.subtotal, true], ['Remise', -q.discount, q.discount > 0], [`Taxe (${q.taxRate} %)`, q.taxAmount, q.taxRate > 0]] as [string, number, boolean][]).filter(([, , show]) => show).map(([k, v]) => <div key={k} className="flex justify-between"><dt className="text-ink-600">{k}</dt><dd className="tabular-nums">{mad(v)}</dd></div>)}<div className="flex justify-between border-t border-ink-200 pt-2 font-display text-lg font-bold text-ink-950"><dt>Total</dt><dd className="tabular-nums">{mad(q.total)}</dd></div>{q.depositAmount !== null ? <div className="flex justify-between"><dt className="text-ink-600">{q.depositType === 'percent' ? `Acompte (${q.depositValue} %)` : 'Acompte'}</dt><dd className="font-semibold tabular-nums">{mad(q.depositAmount)}</dd></div> : null}</dl>
      <Facts rows={[['Durée estimée', q.durationDays ? `${q.durationDays} jours` : null], ['Livraison prévue', q.deliveryDate ? dayShort(q.deliveryDate) : null], ['Valable jusqu’au', q.validUntil ? dayShort(q.validUntil) : null], ['Accepté le', q.acceptedAt ? `${dayShort(q.acceptedAt)}, ${q.acceptedByName ?? ''}` : null]]} />
      <Prose title="Conditions de paiement" children={q.paymentConditions} /><Prose title="Conditions" children={q.terms} />
      {q.answer ? <Prose title="Message du client" children={q.answer} /> : null}
    </div>
  )
}
export function QuoteHistory({ quotes }: { quotes: Quote[] }) {
  const [open, setOpen] = useState<Quote | null>(null)
  return quotes.length ? <><Panel title="Versions précédentes"><ul className="divide-y divide-ink-100">{quotes.map((q) => <li key={q.id} className="flex flex-wrap items-center gap-3 px-5 py-3 text-sm"><b data-no-translate>{`${q.reference} · v${q.version}`}</b><Badge tone={QUOTE_STATUS[q.status]?.tone}>{QUOTE_STATUS[q.status]?.label ?? q.status}</Badge><span className="tabular-nums">{mad(q.total)}</span><Button className="ml-auto" size="sm" variant="ghost" onClick={() => setOpen(q)}>Consulter</Button></li>)}</ul></Panel>{open ? <Modal open size="lg" onClose={() => setOpen(null)} title="Devis"><QuoteView q={open} /></Modal> : null}</> : null
}

/** Rédaction du devis. Le total affiché est une aide : le serveur recalcule tout. */
export function QuoteEditor({ m, act, busy, error, revise, onClose }: { m: MissionFile; act: Act; busy: boolean; error: string; revise: boolean; onClose: () => void }) {
  const q = m.quotes?.[0]
  const [f, setF] = useState({ title: q?.title ?? m.title, description: q?.description ?? m.description, scope: q?.scope ?? '', services: q?.services ?? [], deliverables: q?.deliverables ?? m.expectedDeliverables, discount: String(q?.discount ?? 0), taxRate: String(q?.taxRate ?? 0), depositType: q?.depositType ?? 'percent', depositValue: q?.depositValue == null ? '' : String(q.depositValue), durationDays: q?.durationDays ? String(q.durationDays) : '', deliveryDate: q?.deliveryDate ?? '', validUntil: q?.validUntil ?? '', paymentConditions: q?.paymentConditions ?? '', terms: q?.terms ?? '' })
  const [items, setItems] = useState(q?.items.length ? q.items.map((i) => ({ label: i.label, quantity: String(i.quantity), unitPrice: String(i.unitPrice) })) : [{ label: '', quantity: '1', unitPrice: '' }])
  const set = (patch: Partial<typeof f>) => setF((v) => ({ ...v, ...patch })), item = (i: number, patch: Partial<(typeof items)[number]>) => setItems((all) => all.map((x, n) => (n === i ? { ...x, ...patch } : x)))
  const net = items.reduce((n, i) => n + Number(i.quantity || 0) * Number(i.unitPrice || 0), 0) - Number(f.discount || 0), total = Math.round(net * (1 + Number(f.taxRate || 0) / 100) * 100) / 100, deposit = f.depositType === 'percent' ? Math.round(total * Number(f.depositValue || 0)) / 100 : Number(f.depositValue || 0)
  return (
    <Modal open size="lg" onClose={onClose} title={revise ? 'Nouvelle version du devis' : 'Préparer le devis'} description={revise ? 'La version actuelle est conservée. Le client devra accepter la nouvelle.' : undefined}>
      <form className="space-y-4" onSubmit={async (e) => { e.preventDefault(); if (await act('quote', { ...f, items: items.filter((i) => i.label.trim()), validUntil: f.validUntil || null, deliveryDate: f.deliveryDate || null, durationDays: f.durationDays || null, revise })) onClose() }}>
        <Field label="Titre" required><Input required value={f.title} onChange={(e) => set({ title: e.target.value })} /></Field>
        <Field label="Description"><Textarea rows={2} value={f.description} onChange={(e) => set({ description: e.target.value })} /></Field>
        <Field label="Périmètre" required hint="Ce qui est compris, et ce qui ne l’est pas."><Textarea required rows={3} value={f.scope} onChange={(e) => set({ scope: e.target.value })} /></Field>
        <div className="grid gap-4 sm:grid-cols-2"><LinesField label="Services" value={f.services} onChange={(services) => set({ services })} /><LinesField label="Livrables" value={f.deliverables} onChange={(deliverables) => set({ deliverables })} /></div>
        <fieldset className="space-y-2"><legend className="mb-1 text-xs font-semibold text-ink-700">Lignes du devis</legend>
          {items.map((i, n) => <div key={n} className="grid grid-cols-[1fr_1fr_auto] gap-2 sm:grid-cols-[1fr_6rem_9rem_auto]"><Input className="col-span-3 sm:col-span-1" aria-label="Prestation" placeholder="Prestation" value={i.label} onChange={(e) => item(n, { label: e.target.value })} /><Input aria-label="Quantité" type="number" min={0.01} step="any" value={i.quantity} onChange={(e) => item(n, { quantity: e.target.value })} /><Input aria-label="Prix unitaire en MAD" placeholder="Prix MAD" type="number" min={0} step="any" required={Boolean(i.label)} value={i.unitPrice} onChange={(e) => item(n, { unitPrice: e.target.value })} /><Button type="button" variant="ghost" size="sm" aria-label="Retirer la ligne" disabled={items.length === 1} onClick={() => setItems((all) => all.filter((_, x) => x !== n))}><X size={15} /></Button></div>)}
          <Button type="button" size="sm" variant="outline" onClick={() => setItems((all) => [...all, { label: '', quantity: '1', unitPrice: '' }])}><Plus size={14} />Ajouter une ligne</Button>
        </fieldset>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4"><Field label="Remise en MAD"><Input type="number" min={0} step="any" value={f.discount} onChange={(e) => set({ discount: e.target.value })} /></Field><Field label="Taxe en %"><Input type="number" min={0} max={100} step="any" value={f.taxRate} onChange={(e) => set({ taxRate: e.target.value })} /></Field><Field label="Type d’acompte"><Select value={f.depositType} onChange={(e) => set({ depositType: e.target.value as 'percent' | 'amount' })}><option value="percent">Pourcentage</option><option value="amount">Montant fixe</option></Select></Field><Field label="Acompte" required hint="0 si aucun acompte."><Input required type="number" min={0} step="any" value={f.depositValue} onChange={(e) => set({ depositValue: e.target.value })} /></Field></div>
        <p className="rounded-xl bg-ink-50 px-4 py-3 text-sm">Total : <b className="tabular-nums">{mad(Math.max(0, total))}</b>{f.depositValue !== '' ? <span className="ml-4">Acompte : <b className="tabular-nums">{mad(deposit)}</b></span> : null}</p>
        <div className="grid gap-4 sm:grid-cols-3"><Field label="Durée en jours"><Input type="number" min={1} value={f.durationDays} onChange={(e) => set({ durationDays: e.target.value })} /></Field><DateField label="Livraison prévue" value={f.deliveryDate} onChange={(deliveryDate) => set({ deliveryDate })} min={localDay()} /><DateField label="Valable jusqu’au" value={f.validUntil} onChange={(validUntil) => set({ validUntil })} min={localDay()} /></div>
        <Field label="Conditions de paiement" hint="Comment payer : coordonnées, modes acceptés, échéances."><Textarea rows={2} value={f.paymentConditions} onChange={(e) => set({ paymentConditions: e.target.value })} /></Field><Field label="Conditions"><Textarea rows={2} value={f.terms} onChange={(e) => set({ terms: e.target.value })} /></Field>
        <Problem text={error} />
        <div className="flex justify-end gap-2"><Button type="button" variant="ghost" onClick={onClose}>Annuler</Button><Button type="submit" disabled={busy}>Enregistrer le brouillon</Button></div>
      </form>
    </Modal>
  )
}

export function FinancePanel({ finance: f, payments, manage, act, busy, missionId }: { finance: Finance; payments: PaymentRow[]; manage?: boolean; act: Act; busy: boolean; missionId: string }) {
  const [open, setOpen] = useState(false), [reject, setReject] = useState<PaymentRow | null>(null), [view, setView] = useState<FileRef | null>(null), status = FINANCE_STATUS[f.status]
  return (
    <Panel title="Paiement" action={<Badge tone={status.tone}>{status.label}</Badge>}>
      <div className="space-y-5 p-5">
        <dl className="grid grid-cols-2 gap-4 sm:grid-cols-4">{([['Total', f.total], ['Acompte', f.deposit], ['Payé', f.paid], ['Reste à payer', f.remaining]] as const).map(([k, v]) => <div key={k}><dt className="text-xs text-ink-500">{k}</dt><dd className="font-display text-xl font-bold tabular-nums text-ink-950">{mad(v)}</dd></div>)}</dl>
        {!manage && f.instructions ? <Prose title="Comment payer" children={f.instructions} /> : null}
        {!manage && f.status !== 'solde' ? <p className="text-sm text-ink-600">Votre Account Manager confirme chaque paiement reçu. Le montant s’affiche ici ensuite.</p> : null}
        {payments.length ? <ul className="divide-y divide-ink-100 border-t border-ink-100">{payments.map((p) => <li key={p.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3 text-sm"><b className="tabular-nums">{mad(p.amount)}</b><span className="text-ink-600">{`${PAYMENT_METHOD[p.method as keyof typeof PAYMENT_METHOD] ?? p.method}, ${dayShort(p.paidAt)}`}</span>{p.reference ? <span className="text-ink-500" data-no-translate>{p.reference}</span> : null}<Badge tone={p.status === 'confirme' ? 'success' : p.status === 'rejete' ? 'danger' : 'warning'}>{p.status === 'confirme' ? 'Confirmé' : p.status === 'rejete' ? 'Rejeté' : 'À confirmer'}</Badge>{p.recordedByName ? <span className="text-xs text-ink-500" data-no-translate>{[...new Set([p.recordedByName, p.confirmedByName])].filter(Boolean).join(', ')}</span> : null}{p.evidence ? <Button size="sm" variant="ghost" onClick={() => (canPreview(p.evidence) ? setView(p.evidence!) : window.open(`/api/delivery/files/${p.evidence!.id}?download=1`))}>Justificatif</Button> : null}{p.rejectReason ? <span className="basis-full text-xs text-ink-600" data-no-translate>{p.rejectReason}</span> : null}{manage && p.status === 'enregistre' ? <span className="ml-auto flex gap-2"><Button size="sm" variant="ghost" disabled={busy} onClick={() => setReject(p)}>Rejeter</Button><Button size="sm" disabled={busy} onClick={() => void act(`payments/${p.id}/confirm`)}>Confirmer la réception</Button></span> : null}</li>)}</ul> : null}
        {manage && f.remaining - f.pending > 0 ? <Button variant="outline" onClick={() => setOpen(true)}><Plus size={15} />Enregistrer un paiement</Button> : null}
      </div>
      {open ? <PaymentForm finance={f} act={act} busy={busy} missionId={missionId} onClose={() => setOpen(false)} /> : null}
      {reject ? <ReasonModal title="Rejeter ce paiement" label="Motif" submit="Rejeter" danger onClose={() => setReject(null)} onSubmit={(note) => act(`payments/${reject.id}/reject`, { note })} /> : null}
      {view ? <Lightbox items={[view]} index={0} onClose={() => setView(null)} /> : null}
    </Panel>
  )
}
function PaymentForm({ finance, act, busy, missionId, onClose }: { finance: Finance; act: Act; busy: boolean; missionId: string; onClose: () => void }) {
  const due = Math.max(0, Math.round((finance.depositReached ? finance.remaining - finance.pending : Math.max(0, finance.deposit - finance.paid - finance.pending) || finance.remaining - finance.pending) * 100) / 100)
  const [key] = useState(newKey), [f, setF] = useState({ amount: String(due), method: 'virement', paidAt: localDay(), reference: '', note: '' }), [file, setFile] = useState<FileRef | null>(null), set = (patch: Partial<typeof f>) => setF((v) => ({ ...v, ...patch })), [error, setError] = useState(false)
  return (
    <Modal open onClose={onClose} title="Enregistrer un paiement" description="Il sera compté après confirmation de la réception.">
      <form className="space-y-4" onSubmit={async (e) => { e.preventDefault(); const ok = await act('payments', { ...f, key, evidenceFileId: file?.id }); setError(!ok); if (ok) onClose() }}>
        <div className="grid gap-4 sm:grid-cols-2"><Field label="Montant en MAD" required><Input required type="number" min={0.01} step="any" value={f.amount} onChange={(e) => set({ amount: e.target.value })} /></Field><Field label="Mode de paiement"><Select value={f.method} onChange={(e) => set({ method: e.target.value })}>{Object.entries(PAYMENT_METHOD).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select></Field><Field label="Date du paiement" required><Input required type="date" max={localDay()} value={f.paidAt} onChange={(e) => set({ paidAt: e.target.value })} /></Field><Field label="Référence"><Input value={f.reference} onChange={(e) => set({ reference: e.target.value })} /></Field></div>
        <Field label="Note interne"><Input value={f.note} onChange={(e) => set({ note: e.target.value })} /></Field>
        {file ? <FileLine f={file} /> : <UploadButton missionId={missionId} purpose="evidence" label="Joindre un justificatif" accept="image/*,.pdf" onFiles={([x]) => setFile(x)} />}
        {error ? <Problem text="Le paiement n’a pas été enregistré. Vérifiez le montant et la date." /> : null}
        <div className="flex justify-end gap-2"><Button type="button" variant="ghost" onClick={onClose}>Annuler</Button><Button type="submit" disabled={busy}>Enregistrer</Button></div>
      </form>
    </Modal>
  )
}
