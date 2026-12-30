import { useState, type ReactNode } from 'react'
import { AlertTriangle, BadgeCheck, ChevronDown, Clock3, Eye, ShieldAlert, TrendingUp, Wrench } from 'lucide-react'
import { Badge, Card, Progress } from '@/components/ui'
import { longDate } from '@/lib/format'
import { cn } from '@/lib/utils'
import { RADAR_FINAL, Radar } from './Radar'
import { FINDING, PRIORITY, percent, type Finding, type FindingType, type Priority, type Recommendation, type ReportV2 } from './types'

const QUADRANTS: { type: FindingType; icon: ReactNode; box: string; ink: string; note: string }[] = [
  { type: 'strength', icon: <BadgeCheck size={17} />, box: 'border-emerald-200 bg-emerald-50/50', ink: 'text-emerald-800', note: 'Ce qui fonctionne et doit durer' },
  { type: 'weakness', icon: <AlertTriangle size={17} />, box: 'border-red-200 bg-red-50/40', ink: 'text-red-800', note: 'Ce qui freine l’entreprise de l’intérieur' },
  { type: 'opportunity', icon: <TrendingUp size={17} />, box: 'border-sky-200 bg-sky-50/50', ink: 'text-sky-800', note: 'Ce que le marché rend possible' },
  { type: 'threat', icon: <ShieldAlert size={17} />, box: 'border-amber-200 bg-amber-50/50', ink: 'text-amber-900', note: 'Ce qui peut fragiliser l’entreprise de l’extérieur' },
]
const BENEFIT: Partial<Record<FindingType, string>> = { threat: 'Ce que cela protège', opportunity: 'Ce que cela peut apporter' }
const band = (pct: number | null) => (pct === null ? 'ink' : pct >= 62.5 ? 'emerald' : pct >= 37.5 ? 'amber' : 'red') as 'ink' | 'emerald' | 'amber' | 'red'

/** Une phrase par nœud : chaque phrase se traduit seule. */
export function Sentences({ text, className }: { text: string; className?: string }) {
  return <div className={cn('space-y-3', className)}>{text.split('\n').filter((p) => p.trim()).map((p, i) => <p key={i}>{p.split(/(?<=[.!?])\s+(?=[\p{Lu}«])/u).map((s, n) => <span key={n}>{s}{' '}</span>)}</p>)}</div>
}
const H = ({ children, id }: { children: ReactNode; id?: string }) => <h2 id={id} className="font-display text-lg font-bold text-ink-950 sm:text-xl">{children}</h2>
const Names = ({ items }: { items: { name: string }[] }) => <ul className="space-y-1">{items.map((x) => <li key={x.name}>{x.name}</li>)}</ul>

/** Rapport de diagnostic : mêmes données pour le client, son équipe et le PDF. */
export function ReportV2View({ report }: { report: ReportV2 }) {
  const { overall, info, domains, findings, recommendations } = report
  const of = (type: FindingType) => findings.filter((f) => f.type === type), title = (id: number) => domains.find((d) => d.id === id)?.title ?? ''
  const top = recommendations.filter((r) => r.top)
  const services = [...new Map(recommendations.flatMap((r) => r.departments).map((d) => [d.id, d.name])).entries()].map(([id, name]) => ({
    id, name, services: [...new Set(recommendations.flatMap((r) => r.services.filter((s) => s.poleId === id).map((s) => s.name)))], missions: [...new Set(recommendations.filter((r) => r.departments.some((d) => d.id === id)).flatMap((r) => r.missions.map((m) => m.title)))],
  }))
  return (
    <div className="space-y-6">
      <Card className="p-5 sm:p-7">
        <H>Synthèse globale</H>
        <dl className="mt-4 grid gap-x-6 gap-y-3 border-b border-ink-100 pb-5 text-sm sm:grid-cols-2 lg:grid-cols-3">
          {([['Entreprise', info.company, true], ['Client', info.client, true], ['Secteur', info.sector], ['Date du diagnostic', info.date ? longDate(info.date) : ''], ['Commercial', info.commercial, true], ['Questionnaire', `Version ${report.questionnaireVersion}`]] as [string, string, boolean?][]).filter(([, v]) => v).map(([k, v, raw]) => <div key={k}><dt className="text-ink-500">{k}</dt><dd className="mt-0.5 font-semibold text-ink-900" data-no-translate={raw || undefined}>{v}</dd></div>)}
        </dl>
        <div className="mt-6 grid gap-8 lg:grid-cols-[1fr_19rem]">
          <div className="min-w-0">
            <div className="flex flex-wrap items-end gap-x-4 gap-y-1"><p className="font-display text-5xl font-bold tabular-nums tracking-tight text-ink-950">{percent(overall.maturity)}</p><p className="pb-1 text-sm leading-snug text-ink-600"><span className="block font-semibold text-ink-900">{overall.maturity.level}</span><span>Maturité interne</span></p></div>
            <Progress className="mt-4" value={overall.maturity.pct ?? 0} tone={band(overall.maturity.pct)} />
            <dl className="mt-5 grid gap-4 sm:grid-cols-2">
              {([['Potentiel des opportunités', overall.opportunity], ['Gravité des menaces', overall.threat]] as const).map(([k, m]) => <div key={k} className="rounded-xl bg-ink-50 px-4 py-3"><dt className="text-sm text-ink-600">{k}</dt><dd className="mt-1 flex items-baseline gap-2"><span className="font-display text-xl font-bold tabular-nums text-ink-950">{percent(m)}</span><span className="text-sm text-ink-600">{m.level}</span></dd></div>)}
            </dl>
            <p className="mt-2 text-xs text-ink-500">Ces trois mesures se lisent séparément : une forte opportunité ou une forte menace ne change pas la maturité interne.</p>
            {!overall.complete ? <p className="mt-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900"><strong>{`Évaluation partielle : ${overall.answered} questions notées sur ${overall.total}.`}</strong> <span>Sans information suffisante :</span> {overall.unknown.map((u, i) => <span key={u.key}>{i ? ', ' : ''}<span>{u.title}</span></span>)}.</p> : null}
            <Sentences className="mt-5 max-w-prose text-sm leading-relaxed text-ink-700" text={overall.summary} />
          </div>
          <Radar series={[{ label: 'Maturité interne', domains, color: RADAR_FINAL }]} />
        </div>
      </Card>

      <section aria-label="Résultats par domaine" className="space-y-4">
        <H>Résultats par domaine</H>
        <div className="grid gap-4 md:grid-cols-2">
          {domains.map((d) => {
            const named = (type: FindingType) => findings.filter((f) => f.domain === d.id && f.type === type), actions = recommendations.filter((r) => r.domain === d.id).slice(0, 3)
            return (
              <Card key={d.id} className="flex flex-col p-5">
                <div className="flex items-start justify-between gap-3"><h3 className="font-semibold leading-snug text-ink-950">{d.title}</h3><p className="font-display text-2xl font-bold tabular-nums leading-none text-ink-950">{percent(d.maturity)}</p></div>
                <Progress className="mt-3" value={d.maturity.pct ?? 0} tone={band(d.maturity.pct)} />
                <p className="mt-1.5 text-xs text-ink-600">{d.maturity.level}</p>
                <dl className="mt-4 space-y-2 text-sm">
                  {(['strength', 'weakness', 'improvement'] as const).filter((t) => named(t).length).map((t) => <div key={t} className="grid grid-cols-[8.5rem_1fr] gap-2"><dt className="text-ink-500">{FINDING[t].plural}</dt><dd className="text-ink-900"><Names items={named(t).map((f) => ({ name: f.title }))} /></dd></div>)}
                  {([['Opportunité', d.opportunity], ['Menace', d.threat]] as const).map(([k, m]) => <div key={k} className="grid grid-cols-[8.5rem_1fr] gap-2"><dt className="text-ink-500">{k}</dt><dd className="text-ink-900"><span className="font-semibold tabular-nums">{percent(m)}</span>{' '}<span className="text-ink-600">{m.level}</span></dd></div>)}
                </dl>
                {actions.length ? <div className="mt-4 border-t border-ink-100 pt-3 text-sm"><p className="font-semibold text-ink-900">Actions recommandées</p><ul className="mt-1.5 space-y-1 text-ink-700">{actions.map((r) => <li key={r.key}>{r.title}</li>)}</ul></div> : null}
              </Card>
            )
          })}
        </div>
      </section>

      <section aria-label="Analyse SWOT" className="space-y-4">
        <H>Analyse SWOT</H>
        <div className="grid gap-4 lg:grid-cols-2">
          {QUADRANTS.map((q) => (
            <section key={q.type} className={cn('rounded-2xl border p-4 sm:p-5', q.box)}>
              <h3 className={cn('flex items-center gap-2 font-bold', q.ink)}>{q.icon}<span>{FINDING[q.type].plural}</span></h3>
              <p className="mt-0.5 text-sm text-ink-600">{q.note}</p>
              <FindingList items={of(q.type)} domain={title} empty="Aucun constat sur ce point." />
            </section>
          ))}
        </div>
        {([['improvement', <Wrench key="w" size={17} />, 'Des bases existent : quelques réglages suffisent pour en faire des forces.'], ['watch', <Eye key="e" size={17} />, 'Opportunités et menaces modérées, à revoir régulièrement.']] as const).filter(([t]) => of(t).length).map(([t, icon, note]) => (
          <Card key={t} className="p-4 sm:p-5"><h3 className="flex items-center gap-2 font-bold text-ink-900">{icon}<span>{FINDING[t].plural}</span></h3><p className="mt-0.5 text-sm text-ink-600">{note}</p><FindingList items={of(t)} domain={title} empty="" /></Card>
        ))}
      </section>

      {top.length ? (
        <Card className="p-5 sm:p-7">
          <H>Vos priorités</H>
          <ol className="mt-4 divide-y divide-ink-100">
            {top.map((r, i) => (
              <li key={r.key} className="grid grid-cols-[2rem_1fr] gap-x-3 py-4 first:pt-0 last:pb-0">
                <span className="font-display text-2xl font-bold leading-7 text-brand-700">{i + 1}</span>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-start justify-between gap-2"><h3 className="min-w-0 flex-1 font-semibold leading-snug text-ink-950">{r.title}</h3><PriorityBadge value={r.priority} /></div>
                  <p className="mt-1.5 text-sm text-ink-700"><span className="text-ink-500">{BENEFIT[r.type] ?? 'Ce que cela améliore'}</span>{' '}<span>{r.benefit}</span></p>
                  <p className="mt-1 text-sm text-ink-600"><span>{title(r.domain)}</span></p>
                  {r.focus ? <p className="mt-1 text-sm font-semibold text-brand-800">Priorité exprimée par le client</p> : null}
                </div>
              </li>
            ))}
          </ol>
        </Card>
      ) : null}

      {recommendations.length ? <Recommendations items={recommendations} domain={title} /> : null}

      {services.length ? (
        <Card className="p-5 sm:p-7">
          <H>Services et accompagnements recommandés</H>
          <ul className="mt-4 grid gap-x-8 gap-y-5 md:grid-cols-2">
            {services.map((s) => (
              <li key={s.id} className="border-l-2 border-brand-200 pl-4 text-sm"><h3 className="font-semibold text-ink-950">{s.name}</h3><div className="mt-1.5 leading-relaxed text-ink-700"><Names items={s.services.map((name) => ({ name }))} /></div>
                {s.missions.length ? <p className="mt-2 text-ink-600"><span className="text-ink-500">Mission proposée :</span>{' '}{s.missions.map((m, i) => <span key={m}>{i ? ', ' : ''}<span>{m}</span></span>)}</p> : null}</li>
            ))}
          </ul>
          {report.offers.length ? <div className="mt-6 border-t border-ink-100 pt-5">
            <h3 className="font-semibold text-ink-950">Offres qui répondent à ces besoins</h3>
            <ul className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{report.offers.map((o) => <li key={o.code} className="rounded-xl border border-ink-200 p-4 text-sm"><p className="font-semibold text-ink-950">{o.name}</p>{o.summary ? <p className="mt-1 text-ink-600">{o.summary}</p> : null}<p className="mt-2 font-semibold text-brand-800">{`${o.covers} des ${o.needed} pôles recommandés`}</p></li>)}</ul>
            <p className="mt-3 text-sm text-ink-600">Rien n’est activé ni facturé sans votre accord.</p>
          </div> : null}
        </Card>
      ) : null}

      <Card className="p-5 sm:p-7"><H>Conclusion</H><Sentences className="mt-3 max-w-prose text-sm leading-relaxed text-ink-700" text={report.conclusion} /></Card>
    </div>
  )
}

const PriorityBadge = ({ value }: { value: Priority }) => <Badge tone={PRIORITY[value].tone}>{`Priorité ${PRIORITY[value].label.toLowerCase()}`}</Badge>
const Row = ({ label, children }: { label: string; children: ReactNode }) => <div className="grid gap-0.5 sm:grid-cols-[9rem_1fr] sm:gap-3"><dt className="text-ink-500">{label}</dt><dd className="min-w-0 text-ink-800">{children}</dd></div>

function FindingList({ items, domain, empty }: { items: Finding[]; domain: (id: number) => string; empty: string }) {
  if (!items.length) return <p className="mt-3 text-sm text-ink-600">{empty}</p>
  return (
    <ul className="mt-3 divide-y divide-ink-200/70">
      {items.map((f) => (
        <li key={f.key}>
          <details className="dg-row group py-2.5">
            <summary className="flex cursor-pointer list-none items-start gap-2 rounded [&::-webkit-details-marker]:hidden">
              <span className="min-w-0 flex-1"><span className="block text-sm font-semibold text-ink-950">{f.title}</span><span className="mt-0.5 block text-sm leading-relaxed text-ink-700">{f.evidence}</span></span>
              <ChevronDown size={16} className="mt-0.5 shrink-0 text-ink-500 transition group-open:rotate-180" />
            </summary>
            <dl className="mt-3 space-y-2 text-sm">
              <Row label={f.type === 'strength' || f.type === 'improvement' ? 'Niveau' : 'Importance'}>{f.level}</Row><Row label="Domaine">{domain(f.domain)}</Row><Row label="Impact">{f.impact}</Row>
              <Row label={f.type === 'strength' ? 'Pour maintenir' : 'Action recommandée'}>{f.action}</Row>
              {f.type !== 'strength' && f.departments.length ? <Row label="Pôle"><Names items={f.departments} /></Row> : null}
            </dl>
          </details>
        </li>
      ))}
    </ul>
  )
}

function Recommendations({ items, domain }: { items: Recommendation[]; domain: (id: number) => string }) {
  const [filter, setFilter] = useState<Priority | 'all'>('all')
  const present = (Object.keys(PRIORITY) as Priority[]).filter((p) => items.some((r) => r.priority === p)), shown = filter === 'all' ? items : items.filter((r) => r.priority === filter)
  return (
    <Card className="p-5 sm:p-7">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <H>Recommandations</H>
        {present.length > 1 ? <div className="an-seg max-w-full overflow-x-auto" role="group" aria-label="Filtrer par priorité">{(['all', ...present] as const).map((p) => <button key={p} type="button" aria-pressed={filter === p} className={cn('flex shrink-0 items-center gap-1.5', filter === p && 'is-on')} onClick={() => setFilter(p)}><span>{p === 'all' ? 'Toutes' : PRIORITY[p].label}</span><span className="an-seg-count">{p === 'all' ? items.length : items.filter((r) => r.priority === p).length}</span></button>)}</div> : null}
      </div>
      <ul className="mt-4 divide-y divide-ink-100 border-t border-ink-100">
        {shown.map((r) => (
          <li key={r.key}>
            <details className="dg-row group py-3.5">
              <summary className="flex cursor-pointer list-none items-start gap-3 rounded [&::-webkit-details-marker]:hidden">
                <span className="min-w-0 flex-1"><span className="block font-semibold leading-snug text-ink-950">{r.title}</span><span className="mt-1 block text-sm text-ink-600"><span>{r.finding}</span></span></span>
                <PriorityBadge value={r.priority} /><ChevronDown size={17} className="mt-0.5 shrink-0 text-ink-500 transition group-open:rotate-180" />
              </summary>
              <dl className="mt-3 space-y-2.5 text-sm leading-relaxed">
                <Row label="Constat">{r.problem}</Row>
                {r.description ? <Row label="Description"><Sentences text={r.description} /></Row> : null}
                <Row label={BENEFIT[r.type] ?? 'Ce que cela améliore'}>{r.benefit}</Row><Row label="Domaine">{domain(r.domain)}</Row>
                {r.departments.length ? <Row label="Pôle"><Names items={r.departments} /></Row> : null}
                {r.services.length ? <Row label="Service"><Names items={r.services} /></Row> : null}
                {r.missions.length ? <Row label="Mission proposée"><Names items={r.missions.map((m) => ({ name: m.title }))} /></Row> : null}
                {r.durationDays ? <Row label="Délai estimé"><span className="inline-flex items-center gap-1.5"><Clock3 size={14} /><span>{`${r.durationDays} jours`}</span></span></Row> : null}
              </dl>
            </details>
          </li>
        ))}
      </ul>
    </Card>
  )
}
