import { useState } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { CalendarCheck2, Coins, Percent, Target, Trophy, XCircle } from 'lucide-react'
import { PageHeader } from '@/components/layouts'
import { Alert, Stat } from '@/components/ui'
import { LoadingRows, Panel, Segmented } from '@/components/admin-kit'
import { money, monthLabel, useFieldQuery, type FieldStats } from '@/features/commercial/core'

export const Route = createFileRoute('/commercial/performance')({ component: MyPerformance })

/** Performance personnelle : tous les chiffres viennent de /api/crm/field/stats (rendez-vous et clients réels du commercial). */
function MyPerformance() {
  const { data: s, error, loading } = useFieldQuery<FieldStats>('/stats')
  return (
    <div className="space-y-5">
      <PageHeader eyebrow="Commercial" title="Ma performance" description="Vos rencontres, vos deals et le revenu des abonnements de vos clients, calculés à partir de vos rendez-vous réels." />
      {error ? <Alert tone="danger">{error}</Alert> : null}
      {!s ? (loading ? <LoadingRows count={4} /> : null) : (
        <>
          <div className="cm-kpis">
            <Stat label="Rendez-vous confiés" value={s.totalAssigned} tone="info" icon={<CalendarCheck2 size={16} />} />
            <Stat label="Rencontres réalisées" value={s.completedMeetings} tone="violet" icon={<CalendarCheck2 size={16} />} />
            <Stat label="Deals gagnés" value={s.dealsWon} tone="success" icon={<Trophy size={16} />} />
            <Stat label="Deals perdus" value={s.dealsLost} tone="danger" icon={<XCircle size={16} />} />
            <Stat label="Taux de conversion" value={s.conversionRate === null ? '—' : `${s.conversionRate} %`} tone="brand" icon={<Percent size={16} />} hint="Gagnés / (gagnés + perdus)" />
            <Stat label="Revenu mensuel récurrent" value={money(s.recurringRevenue, s.currency)} tone="success" icon={<Coins size={16} />} hint="Abonnements actifs de vos clients" />
            <Stat label="Revenu généré" value={money(s.revenueGenerated, s.currency)} tone="success" icon={<Coins size={16} />} hint="Mois d’abonnement écoulés" />
          </div>

          <Panel title="Objectif du mois" description={s.target ? `Fixé par l’administration : ${s.target} deal(s) gagné(s).` : 'Aucun objectif n’a été fixé par l’administration.'}>
            <div className="flex flex-wrap items-center gap-4 p-5">
              <Target size={20} className="text-ink-500" />
              {s.target ? (
                <>
                  <div className="min-w-[200px] flex-1"><div className="cm-progress" role="progressbar" aria-valuenow={s.targetProgress ?? 0} aria-valuemin={0} aria-valuemax={100}><i style={{ width: `${Math.min(100, s.targetProgress ?? 0)}%` }} /><span>{s.targetProgress}%</span></div></div>
                  <p className="text-sm text-ink-700"><b className="text-ink-950">{s.wonThisMonth}</b> sur {s.target} ce mois-ci</p>
                </>
              ) : <p className="text-sm text-ink-600">{s.wonThisMonth} deal(s) gagné(s) ce mois-ci.</p>}
            </div>
          </Panel>

          <div className="grid gap-5 xl:grid-cols-2">
            <ChartPanel title="Deals gagnés par mois" series={s.series.map((x) => ({ month: x.month, value: x.won }))} format={(v) => String(v)} unit="deal(s)" />
            <ChartPanel title="Rencontres réalisées par mois" series={s.series.map((x) => ({ month: x.month, value: x.meetings }))} format={(v) => String(v)} unit="rencontre(s)" />
            <ChartPanel title="Taux de conversion par mois" series={s.series.map((x) => ({ month: x.month, value: x.conversionRate }))} format={(v) => `${v} %`} max={100} />
            <ChartPanel title="Revenu des abonnements par mois" series={s.series.map((x) => ({ month: x.month, value: x.revenue }))} format={(v) => money(v, s.currency)} />
          </div>
        </>
      )}
    </div>
  )
}

type Point = { month: string; value: number | null }

function ChartPanel({ title, series, format, unit, max }: { title: string; series: Point[]; format: (v: number) => string; unit?: string; max?: number }) {
  const [view, setView] = useState<'chart' | 'table'>('chart')
  const empty = series.every((p) => !p.value)
  return (
    <Panel title={title} description="6 derniers mois" action={<Segmented value={view} onChange={setView} options={[{ value: 'chart', label: 'Graphique' }, { value: 'table', label: 'Tableau' }]} />}>
      {view === 'table' ? (
        <table className="cm-table">
          <thead><tr><th>Mois</th><th className="text-right">Valeur</th></tr></thead>
          <tbody>{series.map((p) => <tr key={p.month}><td className="capitalize">{monthLabel(p.month)}</td><td className="text-right tabular-nums">{p.value === null ? '—' : format(p.value)}</td></tr>)}</tbody>
        </table>
      ) : empty ? <p className="px-5 py-10 text-center text-sm text-ink-500">Pas encore de données sur cette période.</p> : <BarChart series={series} format={format} unit={unit} max={max} />}
    </Panel>
  )
}

/** Barres fines, un seul axe, une seule série : la légende est le titre du panneau. */
function BarChart({ series, format, unit, max }: { series: Point[]; format: (v: number) => string; unit?: string; max?: number }) {
  const [hover, setHover] = useState<number | null>(null)
  const W = 560, H = 220, L = 8, R = 8, T = 22, B = 28
  const top = max ?? Math.max(1, ...series.map((p) => p.value ?? 0))
  const step = (W - L - R) / series.length
  const bw = Math.min(28, step * 0.42)
  const y = (v: number) => T + (H - T - B) * (1 - v / top)
  return (
    <div className="cm-chart">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={series.map((p) => `${monthLabel(p.month)} : ${p.value === null ? 'aucune donnée' : format(p.value)}`).join(', ')}>
        {[0, 0.5, 1].map((f) => <line key={f} x1={L} x2={W - R} y1={y(top * f)} y2={y(top * f)} className="cm-grid" />)}
        {series.map((p, i) => {
          const cx = L + step * i + step / 2
          const v = p.value ?? 0
          const h = Math.max(v > 0 ? 4 : 0, H - B - y(v))
          return (
            <g key={p.month} onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)} onFocus={() => setHover(i)} onBlur={() => setHover(null)} tabIndex={0}>
              <rect x={L + step * i} y={T} width={step} height={H - T - B} fill="transparent" />
              {h > 0 ? <path className={`cm-bar${hover === i ? ' is-hover' : ''}`} d={`M${cx - bw / 2},${H - B} V${H - B - h + 4} q0,-4 4,-4 h${bw - 8} q4,0 4,4 V${H - B} Z`} /> : null}
              <text x={cx} y={H - 9} textAnchor="middle" className="cm-axis">{monthLabel(p.month)}</text>
              {hover === i ? <text x={cx} y={Math.max(14, H - B - h - 7)} textAnchor="middle" className="cm-value">{p.value === null ? '—' : `${format(p.value)}${unit ? ` ${unit}` : ''}`}</text> : null}
            </g>
          )
        })}
        <line x1={L} x2={W - R} y1={H - B} y2={H - B} className="cm-baseline" />
      </svg>
    </div>
  )
}
