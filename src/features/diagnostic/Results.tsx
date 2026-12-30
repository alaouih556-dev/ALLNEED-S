import { useEffect, useState } from 'react'
import { ArrowRight } from 'lucide-react'
import { Alert, Badge, Button } from '@/components/ui'
import { LoadingRows, Panel } from '@/components/admin-kit'
import { InitialAnswers } from '@/features/journey/ClientFile'
import { dateTime, dayShort, type ClientFile, type DiagnosticFile, type DiagnosticSession } from '@/features/journey/core'
import { ReportView } from '@/features/journey/ReportView'
import { addPhrases } from '@/i18n'
import { useApiResource } from '@/lib/useApiResource'
import { cn } from '@/lib/utils'
import { RADAR_FINAL, RADAR_SELF, Radar } from './Radar'
import { percent, type Measure, type Results as ResultsData } from './types'

/** Auto-évaluation du client, évaluation du commercial et résultat retenu, avec ce qui a changé et pourquoi. */
export function Results({ file }: { file: ClientFile }) {
  return (
    <div className="space-y-5">
      <Comparison file={file} />
      {file.history.length ? <Sessions fileId={file.id} rows={file.history} /> : null}
    </div>
  )
}

function Comparison({ file }: { file: DiagnosticFile }) {
  const { results, advanced } = file
  if (!results) return <Alert tone="info">Ce diagnostic utilise l’ancien questionnaire de 40 questions : il ne se compare pas au nouveau calcul.</Alert>
  const { self, final, stage } = results
  const changes = advanced?.changes ?? [], titleOf = (id: string) => file.questions.find((q) => q.id === id)
  return (
    <>
      <Panel title="Comparaison des évaluations" description={stage === 'validated' ? 'La note retenue est celle du diagnostic approfondi validé.' : stage === 'draft' ? 'Le diagnostic approfondi est en cours : ces résultats peuvent encore changer.' : 'Le commercial n’a pas encore approfondi ce diagnostic.'}
        action={<Badge tone={stage === 'validated' ? 'success' : stage === 'draft' ? 'warning' : 'neutral'}>{stage === 'validated' ? 'Validée' : stage === 'draft' ? 'En cours' : 'À faire'}</Badge>}>
        <div className="grid gap-6 p-5 xl:grid-cols-[1fr_19rem]">
          <ScoreTable self={self} final={final} stage={stage} />
          <Radar series={final ? [{ label: 'Diagnostic approfondi', domains: final.domains, color: RADAR_FINAL }, { label: 'Auto-évaluation du client', domains: self.domains, color: RADAR_SELF, dashed: true }] : [{ label: 'Auto-évaluation du client', domains: self.domains, color: RADAR_SELF }]} />
        </div>
      </Panel>
      {final ? (
        <Panel title="Notes modifiées pendant l’entretien">
          <ul className="divide-y divide-ink-100">
            {changes.map((c, i) => {
              const q = titleOf(c.question)
              return (
                <li key={i} className="px-5 py-4 text-sm">
                  <p className="font-semibold text-ink-950">{q?.title}</p>
                  <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-ink-700"><span>{levelText(q?.options, c.from)}</span><ArrowRight size={14} className="shrink-0 text-ink-400" aria-label="devient" /><span className="font-semibold text-ink-900">{levelText(q?.options, c.to)}</span></p>
                  {c.justification ? <p className="mt-1.5 text-ink-600" data-no-translate>{`« ${c.justification} »`}</p> : null}
                  <p className="mt-1 text-xs text-ink-500"><span data-no-translate>{c.byName}</span>{', '}<span>{dateTime(c.at)}</span></p>
                </li>
              )
            })}
            {!changes.length ? <li className="p-5 text-sm text-ink-500">Aucune note modifiée : le commercial a confirmé les réponses du client.</li> : null}
          </ul>
        </Panel>
      ) : null}
    </>
  )
}
const levelText = (options: string[] | undefined, score: number) => (score ? options?.[score - 1] ?? `${score}/5` : 'Je ne sais pas')

function ScoreTable({ self, final, stage }: ResultsData) {
  const rows: { label: string; group?: boolean; a: Measure; b?: Measure }[] = [
    { label: 'Maturité interne', group: true, a: self.maturity, b: final?.maturity },
    ...self.domains.map((d, i) => ({ label: d.title, a: d.maturity, b: final?.domains[i].maturity })),
    { label: 'Potentiel des opportunités', group: true, a: self.opportunity, b: final?.opportunity },
    { label: 'Gravité des menaces', group: true, a: self.threat, b: final?.threat },
  ]
  return (
    <div className="min-w-0 overflow-x-auto">
      <table className="w-full text-left text-sm">
        <thead><tr className="border-b border-ink-200 align-bottom text-xs text-ink-500"><th className="py-2 pl-3 pr-2 sm:pl-4 font-semibold">Mesure</th><th className="px-1 py-2 sm:px-2 text-right font-semibold"><span className="sm:hidden">Client</span><span className="hidden sm:inline">Auto-évaluation du client</span></th><th className="px-1 py-2 sm:px-2 text-right font-semibold"><span className="sm:hidden">Commercial</span><span className="hidden sm:inline">Évaluation du commercial</span></th><th className="py-2 pl-2 pr-4 text-right font-semibold"><span className="sm:hidden">Validé</span><span className="hidden sm:inline">Résultat validé</span></th></tr></thead>
        <tbody className="divide-y divide-ink-100">
          {rows.map((r) => {
            const moved = r.b && r.a.pct !== null && r.b.pct !== null ? r.b.pct - r.a.pct : 0
            return (
              <tr key={r.label} className={r.group ? 'font-semibold text-ink-950' : 'text-ink-700'}>
                <th scope="row" className={cn('py-2.5 pr-2', r.group ? 'pl-3 font-semibold sm:pl-4' : 'pl-4 font-normal sm:pl-7')}>{r.label}</th>
                <td className="px-1 py-2.5 sm:px-2 text-right tabular-nums">{percent(r.a)}</td>
                <td className="whitespace-nowrap px-1 py-2.5 sm:px-2 text-right tabular-nums">{r.b ? percent(r.b) : '—'}{moved ? <span className="block text-xs font-normal text-ink-500 sm:ml-1.5 sm:inline">{`${moved > 0 ? '+' : '−'}${Math.abs(moved)}`}</span> : null}</td>
                <td className="py-2.5 pl-2 pr-4 text-right tabular-nums">{stage === 'validated' ? percent(r.b) : '—'}</td>
              </tr>
            )
          })}
        </tbody>
      </table>
      <p className="mt-3 text-xs text-ink-500">{`Questions notées : ${self.answered} sur ${self.total} par le client${final ? `, ${final.answered} sur ${final.total} après l’entretien` : ''}.`}</p>
    </div>
  )
}

function Sessions({ fileId, rows }: { fileId: string; rows: DiagnosticSession[] }) {
  const [open, setOpen] = useState('')
  return (
    <Panel title="Historique des diagnostics" description="Chaque diagnostic garde son questionnaire, ses réponses et son rapport.">
      <ul className="divide-y divide-ink-100">
        {rows.map((d) => (
          <li key={d.id}>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 px-5 py-3 text-sm">
              <span className="font-semibold text-ink-950">{d.sector}</span><span className="text-ink-600">{`Version ${d.version}`}</span>
              <span className="min-w-0 flex-1 text-ink-600">{d.validatedAt ? `Rapport validé le ${dayShort(d.validatedAt)}` : d.submittedAt ? `Envoyé le ${dayShort(d.submittedAt)}` : ''}</span>
              {d.current ? <Badge tone="brand">Actuel</Badge> : <Button size="sm" variant="ghost" aria-expanded={open === d.id} onClick={() => setOpen(open === d.id ? '' : d.id)}>{open === d.id ? 'Fermer' : 'Consulter'}</Button>}
            </div>
            {open === d.id ? <div className="border-t border-ink-100 bg-ink-50/50 p-4 sm:p-5"><PastDiagnostic path={`/api/journey/clients/${encodeURIComponent(fileId)}/diagnostics/${encodeURIComponent(d.id)}`} /></div> : null}
          </li>
        ))}
      </ul>
    </Panel>
  )
}
function PastDiagnostic({ path }: { path: string }) {
  const { data, error } = useApiResource<DiagnosticFile>(path)
  useEffect(() => { addPhrases(data?.i18n) }, [data])
  if (error) return <Alert tone="danger">{error}</Alert>
  if (!data) return <LoadingRows count={3} />
  return <div className="space-y-5">{data.results ? <Comparison file={data} /> : null}{data.report ? <ReportView report={data.report} /> : null}<InitialAnswers file={data} /></div>
}
