import type { ReactNode } from 'react'
import { Panel } from '@/components/admin-kit'
import { TableWrap, Td, Th, Tr } from '@/components/ui'
import { Bar } from './bits'
import { percent, type ExpertStats, type GlobalStats, type Ref, type Stats, hours } from './core'

/** Chiffres lus sur les missions enregistrées. « – » : pas encore de données. */
export function Figures({ rows }: { rows: [string, ReactNode, boolean?][] }) {
  return <Panel><dl className="grid grid-cols-2 gap-px overflow-hidden bg-ink-100 sm:grid-cols-3 xl:grid-cols-6">{rows.map(([label, value, alert]) => <div key={label} className="bg-white px-5 py-4"><dd className={`font-display text-2xl font-bold tabular-nums ${alert ? 'text-red-700' : 'text-ink-950'}`}>{value}</dd><dt className="mt-0.5 text-xs text-ink-600">{label}</dt></div>)}</dl></Panel>
}
export function StatsPanel({ stats: s, detail }: { stats: Stats; detail?: boolean }) {
  return <Figures rows={detail
    ? [['Missions terminées', s.completed], ['Taux d’achèvement', percent(s.completionRate)], ['Livrées à temps', percent(s.onTimeRate)], ['Durée moyenne', s.averageDays === null ? '–' : `${s.averageDays} j`], ['Avec corrections internes', percent(s.internalCorrectionRate)], ['Avec corrections client', percent(s.clientCorrectionRate)], ['Satisfaction', s.satisfaction === null ? '–' : `${s.satisfaction} / 5`], ['Avis reçus', s.satisfactionCount], ['En retard', s.overdue, s.overdue > 0], ['Bloquées', s.blocked, s.blocked > 0], ['Tâches à valider', s.tasksToReview], ['Tâches en retard', s.tasksOverdue, s.tasksOverdue > 0]]
    : [['Missions en cours', s.active], ['À lancer', s.pending], ['Chez le client', s.awaitingClient], ['En contrôle interne', s.awaitingReview], ['En retard', s.overdue, s.overdue > 0], ['Bloquées', s.blocked, s.blocked > 0]]} />
}
export function GlobalPanel({ stats: s }: { stats: GlobalStats }) {
  const max = Math.max(1, ...s.byPole.map((p) => p.count))
  return (
    <div className="space-y-5">
      <Figures rows={[['Demandes à étudier', s.requests], ['Devis sans réponse', s.quotesWaiting], ['Acomptes attendus', s.depositsWaiting], ['À lancer', s.pending], ['À publier', s.awaitingPublication], ['En retard', s.overdue, s.overdue > 0]]} />
      <div className="grid gap-5 xl:grid-cols-2">
        <Panel title="Missions ouvertes par pôle"><ul className="space-y-3 p-5">{s.byPole.map((p) => <li key={p.id} className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)_2rem] items-center gap-3 text-sm"><span className="truncate text-ink-800">{p.name}</span><span className="h-2 rounded bg-ink-100"><span className="block h-2 rounded bg-brand-600" style={{ width: `${(p.count / max) * 100}%` }} /></span><b className="text-right tabular-nums">{p.count}</b></li>)}</ul></Panel>
        <Panel title="Suivi global"><dl className="grid grid-cols-2 gap-x-6 gap-y-3 p-5 text-sm">{([['Incluses dans les offres', s.included], ['Personnalisées', s.custom], ['Offres actives', s.activeOffers], ['Avancement des offres', percent(s.offerCompletion)], ['Devis envoyés', s.quotesSent], ['Devis acceptés', s.quotesAccepted], ['Livrées à temps', percent(s.onTimeRate)], ['Satisfaction', s.satisfaction === null ? '–' : `${s.satisfaction} / 5`]] as [string, ReactNode][]).map(([k, v]) => <div key={k} className="flex justify-between gap-3 border-b border-ink-100 pb-2"><dt className="text-ink-600">{k}</dt><dd className="font-semibold tabular-nums text-ink-950">{v}</dd></div>)}</dl></Panel>
      </div>
    </div>
  )
}
export function PerformanceTable({ rows }: { rows: (ExpertStats & Ref)[] }) {
  if (!rows.length) return null
  return (
    <Panel title="Par expert"><TableWrap><table className="w-full text-sm"><thead><tr>{['Expert', 'Missions', 'Tâches validées', 'À temps', 'À valider', 'Corrections', 'Heures estimées', 'Heures passées', 'Charge'].map((h) => <Th key={h}>{h}</Th>)}</tr></thead>
      <tbody>{rows.map((r) => <Tr key={r.id}><Td><b data-no-translate>{r.name}</b></Td><Td>{r.missions}</Td><Td>{`${r.completed} / ${r.tasks}`}</Td><Td>{percent(r.onTimeRate)}</Td><Td>{r.awaiting}</Td><Td>{r.corrections}</Td><Td>{r.estimatedHours ? hours(r.estimatedHours) : '–'}</Td><Td>{r.actualHours ? hours(r.actualHours) : '–'}</Td><Td><Bar value={r.workload} className="w-36" /></Td></Tr>)}</tbody></table></TableWrap></Panel>
  )
}
