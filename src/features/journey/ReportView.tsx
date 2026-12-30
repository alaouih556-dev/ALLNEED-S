import type { ReactNode } from 'react'
import { AlertTriangle, BadgeCheck, ListChecks, ShieldAlert, TrendingUp, Wrench } from 'lucide-react'
import { Badge, Card, Progress } from '@/components/ui'
import { ReportV2View } from '@/features/diagnostic/ReportV2View'
import { isReportV2, type AnyReport, type Report, type ReportItem, type ReportPriority } from './core'

const IMPORTANCE: Record<ReportPriority['importance'], { label: string; tone: 'danger' | 'warning' | 'neutral' }> = {
  haute: { label: 'Priorité haute', tone: 'danger' }, moyenne: { label: 'Priorité moyenne', tone: 'warning' }, faible: { label: 'Priorité faible', tone: 'neutral' },
}
const barTone = (index: number) => (index >= 60 ? 'emerald' : index >= 40 ? 'amber' : 'red') as 'emerald' | 'amber' | 'red'

/** Rapport de diagnostic : même contenu, lu en base, pour le client et pour son équipe. */
export function ReportView({ report }: { report: AnyReport }) {
  return isReportV2(report) ? <ReportV2View report={report} /> : <EarlierReport report={report} />
}

/** Rapport issu du questionnaire de 40 questions : affiché tel qu'il a été validé. */
function EarlierReport({ report }: { report: Report }) {
  return (
    <div className="space-y-6">
      <Card className="p-5 sm:p-7">
        <h2 className="font-display text-xl font-bold text-ink-950">Résultats du diagnostic</h2>
        <div className="mt-5 grid gap-6 lg:grid-cols-[13rem_1fr]">
          <div className="rounded-2xl border border-ink-100 bg-ink-50/60 p-5 text-center">
            <p className="text-xs font-semibold text-ink-500">Indice global</p>
            <p className="mt-2 font-display text-4xl font-bold text-ink-950">{report.overall.index === null ? '—' : `${report.overall.index} %`}</p>
            <p className="mt-1 text-sm font-semibold text-ink-700">{report.overall.level}</p>
            <p className="mt-2 text-xs text-ink-500">{`${report.overall.answered} questions notées sur ${report.overall.total}`}</p>
          </div>
          <div className="min-w-0">
            <p className="whitespace-pre-line text-sm leading-relaxed text-ink-700">{report.overall.summary}</p>
            <ul className="mt-5 space-y-4">
              {report.categories.map((c) => (
                <li key={c.id}>
                  <div className="mb-1.5 flex flex-wrap items-baseline justify-between gap-x-3 text-sm">
                    <span className="font-semibold text-ink-900">{c.title}</span>
                    <span className="tabular-nums text-ink-600">{c.index === null ? c.level : `${c.index} % · ${c.level}`}</span>
                  </div>
                  <Progress value={c.index ?? 0} tone={barTone(c.index ?? 0)} />
                </li>
              ))}
            </ul>
          </div>
        </div>
      </Card>

      <Card className="p-5 sm:p-7">
        <div className="grid gap-5 md:grid-cols-2">
          <ItemBlock title="Points forts" items={report.strengths} icon={<BadgeCheck className="h-4 w-4" />} tone="emerald" />
          <ItemBlock title="Points faibles" items={report.weaknesses} icon={<AlertTriangle className="h-4 w-4" />} tone="amber" />
          <ItemBlock title="Risques" items={report.risks} icon={<ShieldAlert className="h-4 w-4" />} tone="amber" />
          <ItemBlock title="Opportunités" items={report.opportunities} icon={<TrendingUp className="h-4 w-4" />} tone="sky" />
          {report.improvements.length ? <div className="md:col-span-2"><ItemBlock title="Points à améliorer" items={report.improvements} icon={<Wrench className="h-4 w-4" />} tone="brand" /></div> : null}
        </div>
      </Card>

      <Card className="p-5 sm:p-7">
        <h2 className="flex items-center gap-2 font-display text-xl font-bold text-ink-950"><ListChecks className="h-5 w-5 text-brand-700" />Vos priorités</h2>
        <ol className="mt-4 space-y-3">
          {report.priorities.map((p, i) => (
            <li key={`${i}-${p.title}`} className="rounded-xl border border-ink-100 p-4 sm:p-5">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                <span className="font-display text-xl font-bold leading-none text-brand-700">{i + 1}</span>
                <h3 className="min-w-0 flex-1 font-semibold text-ink-950">{p.title}</h3>
                <Badge tone={IMPORTANCE[p.importance].tone}>{IMPORTANCE[p.importance].label}</Badge>
              </div>
              <p className="mt-2 text-sm leading-relaxed text-ink-700">{p.description}</p>
              <dl className="mt-3 grid gap-3 text-sm sm:grid-cols-2">
                <div><dt className="font-semibold text-ink-900">Impact attendu</dt><dd className="mt-0.5 leading-relaxed text-ink-600">{p.impact}</dd></div>
                <div><dt className="font-semibold text-ink-900">Action recommandée</dt><dd className="mt-0.5 leading-relaxed text-ink-600">{p.action}</dd></div>
              </dl>
            </li>
          ))}
        </ol>
      </Card>

      <Card className="p-5 sm:p-7">
        <h2 className="flex items-center gap-2 font-display text-xl font-bold text-ink-950"><TrendingUp className="h-5 w-5 text-brand-700" />Recommandations</h2>
        <ul className="mt-4 divide-y divide-ink-100">
          {report.recommendations.map((r, i) => (
            <li key={`${i}-${r.title}`} className="py-3 first:pt-0 last:pb-0">
              <h3 className="font-semibold text-ink-950">{r.title}</h3>
              <p className="mt-1 text-sm leading-relaxed text-ink-700">{r.text}</p>
            </li>
          ))}
        </ul>
      </Card>
    </div>
  )
}

const BLOCK = {
  emerald: 'border-emerald-100 bg-emerald-50/40 text-emerald-950', brand: 'border-brand-100 bg-brand-50/50 text-brand-950',
  amber: 'border-amber-100 bg-amber-50/40 text-amber-950', sky: 'border-sky-100 bg-sky-50/40 text-sky-950',
}
function ItemBlock({ title, items, icon, tone }: { title: string; items: ReportItem[]; icon: ReactNode; tone: keyof typeof BLOCK }) {
  return (
    <section className={`h-full rounded-2xl border p-5 ${BLOCK[tone]}`}>
      <h3 className="flex items-center gap-2 text-sm font-bold">{icon}{title}</h3>
      <ul className="mt-3 space-y-3">
        {items.map((item, i) => (
          <li key={`${i}-${item.title}`} className="text-sm leading-relaxed"><strong className="block font-semibold">{item.title}</strong><span className="opacity-85">{item.text}</span></li>
        ))}
        {items.length === 0 ? <li className="text-sm opacity-70">Rien à signaler.</li> : null}
      </ul>
    </section>
  )
}
