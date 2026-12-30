import { useState } from 'react'
import { cn } from '@/lib/utils'
import type { DomainScore } from './types'

export interface RadarSeries { label: string; domains: DomainScore[]; color: string; dashed?: boolean }
export const RADAR_FINAL = '#075FD5', RADAR_SELF = '#C2650A'
const C = 130, R = 92
const at = (i: number, ratio: number) => { const a = -Math.PI / 2 + (i * Math.PI) / 2; return [C + Math.cos(a) * R * ratio, C + Math.sin(a) * R * ratio] as const }

/** Maturité des quatre domaines. Un domaine sans note reste vide : il n'est jamais dessiné à zéro. */
export function Radar({ series, className }: { series: RadarSeries[]; className?: string }) {
  const [on, setOn] = useState<number | null>(null)
  const axes = series[0].domains, value = (s: RadarSeries, i: number) => s.domains[i]?.maturity.pct ?? null
  return (
    <figure className={cn('min-w-0', className)}>
      <div className="relative mx-auto w-full max-w-[17rem]">
        <svg viewBox="0 0 260 260" className="block w-full" role="img" aria-label={`Maturité par domaine : ${axes.map((d, i) => `${d.title}, ${series.map((s) => (value(s, i) === null ? 'sans note' : `${value(s, i)} %`)).join(' puis ')}`).join(' ; ')}`}>
          {[0.25, 0.5, 0.75, 1].map((r) => <polygon key={r} points={axes.map((_, i) => at(i, r).join(',')).join(' ')} className="fill-none stroke-ink-200" strokeWidth={1} />)}
          {axes.map((d, i) => { const [x, y] = at(i, 1); return <line key={d.id} x1={C} y1={C} x2={x} y2={y} className="stroke-ink-200" strokeWidth={1} /> })}
          {series.map((s) => {
            const points = axes.map((_, i) => ({ i, v: value(s, i) })).filter((p) => p.v !== null)
            return (
              <g key={s.label}>
                {points.length > 1 ? <polygon points={points.map((p) => at(p.i, p.v! / 100).join(',')).join(' ')} fill={s.color} fillOpacity={s.dashed ? 0 : 0.12} stroke={s.color} strokeWidth={2} strokeLinejoin="round" strokeDasharray={s.dashed ? '5 4' : undefined} /> : null}
                {points.map((p) => { const [x, y] = at(p.i, p.v! / 100); return <circle key={p.i} cx={x} cy={y} r={on === p.i ? 6 : 4.5} fill={s.color} className="stroke-white" strokeWidth={2} /> })}
              </g>
            )
          })}
          {axes.map((d, i) => { const [x, y] = at(i, 1.17); return <text key={d.id} x={x} y={y + 4.5} textAnchor="middle" className={cn('text-[13px]', on === i ? 'fill-ink-950 font-bold' : 'fill-ink-600 font-semibold')}>{i + 1}</text> })}
        </svg>
      </div>
      <ul className="mt-2 space-y-0.5 text-sm">
        {axes.map((d, i) => (
          <li key={d.id} onMouseEnter={() => setOn(i)} onMouseLeave={() => setOn(null)} className={cn('flex items-baseline gap-2.5 rounded-lg px-2 py-1.5', on === i && 'bg-ink-50')}>
            <span className="w-3 shrink-0 font-semibold tabular-nums text-ink-500">{i + 1}</span><span className="min-w-0 flex-1 text-ink-800">{d.title}</span>
            {series.map((s) => <span key={s.label} className="flex shrink-0 items-center gap-1.5 font-semibold tabular-nums text-ink-950">{series.length > 1 ? <span aria-hidden className="h-2 w-2 rounded-full" style={{ background: s.color }} /> : null}{value(s, i) === null ? '—' : `${value(s, i)} %`}</span>)}
          </li>
        ))}
      </ul>
      {series.length > 1 ? <figcaption className="mt-2 flex flex-wrap gap-x-5 gap-y-1 px-2 text-xs text-ink-600">{series.map((s) => <span key={s.label} className="flex items-center gap-1.5"><span aria-hidden className="h-0 w-4 border-t-2" style={{ borderColor: s.color, borderStyle: s.dashed ? 'dashed' : 'solid' }} /><span>{s.label}</span></span>)}</figcaption> : null}
    </figure>
  )
}
