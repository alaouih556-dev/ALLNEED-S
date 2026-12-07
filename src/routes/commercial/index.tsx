import { useMemo } from 'react'
import { Link, createFileRoute } from '@tanstack/react-router'
import { BellRing, CalendarCheck2, CalendarClock, CalendarDays, CheckCircle2, Coins, Eye, Phone, Trophy, XCircle } from 'lucide-react'
import { PageHeader } from '@/components/layouts'
import { Alert, Badge, Button, Stat } from '@/components/ui'
import { EmptyBox, LoadingRows, Panel } from '@/components/admin-kit'
import { MODE_LABEL, STAGE_TONE, isPlanned, longDate, money, telHref, useField, useFieldQuery, type FieldStats } from '@/features/commercial/core'

export const Route = createFileRoute('/commercial/')({ component: CommercialDashboard })

/** Tableau de bord du commercial : chiffres réels du compte connecté, prochains rendez-vous, relances. */
function CommercialDashboard() {
  const { me } = useField()
  const stats = useFieldQuery<FieldStats>('/stats')
  const today = me!.today
  const upcoming = useMemo(() => me!.appointments.filter((a) => isPlanned(a) && a.date >= today && !a.awaitingReport).slice(0, 6), [me, today])
  const followUps = useMemo(() => me!.appointments.filter((a) => a.salesStage === 'follow_up').sort((a, b) => String(a.followUpAt).localeCompare(String(b.followUpAt))).slice(0, 5), [me])
  const s = stats.data
  const inProgress = me!.appointments.find((a) => a.meetingStartedAt && a.salesStage === 'scheduled')
  const toReport = useMemo(() => me!.appointments.filter((a) => a.awaitingReport && a.id !== inProgress?.id), [me, inProgress])

  return (
    <div className="space-y-5">
      <PageHeader eyebrow="Commercial" title={`Bonjour ${me!.user.name.split(' ')[0] || ''}`.trim()} description="Vos rendez-vous confiés par l’équipe CRM, vos relances et vos résultats du mois." actions={<Link to={'/commercial/rendez-vous' as never}><Button variant="outline"><CalendarDays size={15} />Mes rendez-vous</Button></Link>} />

      {stats.error ? <Alert tone="danger">{stats.error}</Alert> : null}
      {inProgress ? (
        <Alert tone="info" title={`Rendez-vous en cours : ${inProgress.company || 'prospect'} (${inProgress.start} – ${inProgress.end})`}>
          Terminez-le en rédigeant le compte rendu et en indiquant le résultat : vous ne pourrez pas en démarrer un autre avant.
          <div className="mt-2"><Link to={'/commercial/rendez-vous/$id' as never} params={{ id: inProgress.id } as never}><Button size="sm">Terminer le rendez-vous</Button></Link></div>
        </Alert>
      ) : null}
      {toReport.length ? (
        <Panel title={`Comptes rendus à rédiger (${toReport.length})`} description="Rendez-vous passés sans résultat : indiquez ce que vous avez fait avec chaque client.">
          <ul className="divide-y divide-ink-100">
            {toReport.map((a) => (
              <li key={a.id}>
                <Link to={'/commercial/rendez-vous/$id' as never} params={{ id: a.id } as never} className="flex items-center gap-3 px-5 py-3 hover:bg-ink-50">
                  <span className="min-w-0 flex-1"><span className="block truncate font-semibold text-ink-900">{a.company || 'Prospect'}</span><span className="text-xs capitalize text-ink-500">{longDate(a.date)} · {a.start} – {a.end}</span></span>
                  <Badge tone="warning">Compte rendu à rédiger</Badge>
                </Link>
              </li>
            ))}
          </ul>
        </Panel>
      ) : null}
      {!s && stats.loading ? <LoadingRows count={2} /> : s ? (
        <div className="cm-kpis">
          <Stat label="Rendez-vous aujourd’hui" value={s.todayAppointments} tone="info" icon={<CalendarClock size={16} />} />
          <Stat label="Rendez-vous à venir" value={s.upcomingAppointments} tone="brand" icon={<CalendarDays size={16} />} />
          <Stat label="Rencontres réalisées" value={s.completedMeetings} tone="violet" icon={<CheckCircle2 size={16} />} />
          <Stat label="Relances à faire" value={s.pendingFollowUps} tone="warning" icon={<BellRing size={16} />} hint={s.overdueFollowUps ? `${s.overdueFollowUps} en retard` : undefined} />
          <Stat label="Deals gagnés" value={s.dealsWon} tone="success" icon={<Trophy size={16} />} hint={`${s.wonThisMonth} ce mois-ci`} />
          <Stat label="Deals perdus" value={s.dealsLost} tone="danger" icon={<XCircle size={16} />} />
          <Stat label="Revenu mensuel" value={money(s.monthlyRevenue, s.currency)} tone="success" icon={<Coins size={16} />} hint="Abonnements actifs de vos clients" />
        </div>
      ) : null}

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
        <Panel title="Prochains rendez-vous" description="Pris par l’équipe CRM dans vos disponibilités." action={<Link to={'/commercial/rendez-vous' as never}><Button size="sm" variant="ghost">Tout voir</Button></Link>}>
          {upcoming.length === 0 ? (
            <EmptyBox icon={<CalendarDays size={20} />} title="Aucun rendez-vous à venir" text="Ajoutez des disponibilités pour que l’équipe CRM puisse vous confier des rendez-vous." action={<Link to={'/commercial/disponibilites' as never}><Button size="sm">Mes disponibilités</Button></Link>} />
          ) : (
            <ul className="divide-y divide-ink-100">
              {upcoming.map((a) => (
                <li key={a.id} className="cm-row">
                  <div className="cm-when"><strong className="capitalize">{a.date === today ? 'Aujourd’hui' : longDate(a.date)}</strong><span className="tabular-nums">{a.start} – {a.end}</span></div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold text-ink-950">{a.company || 'Prospect'}</p>
                    <p className="truncate text-sm text-ink-600">{[a.contactPerson, a.contactPhone, a.sector].filter(Boolean).join(' · ') || '—'}</p>
                    <div className="mt-1 flex flex-wrap gap-1.5"><Badge tone="neutral">{MODE_LABEL[a.meetingMode]}</Badge>{a.type ? <Badge tone="neutral">{a.type}</Badge> : null}<Badge tone={a.status === 'confirmed' ? 'success' : 'warning'}>{me!.labels[a.status] || a.status}</Badge></div>
                  </div>
                  <div className="cm-actions">
                    {a.contactPhone ? <a href={telHref(a.contactPhone)} aria-label={`Appeler ${a.company}`}><Button size="sm" variant="outline"><Phone size={14} /><span className="cm-hide-sm">Appeler</span></Button></a> : null}
                    <Link to={'/commercial/rendez-vous/$id' as never} params={{ id: a.id } as never}><Button size="sm"><Eye size={14} />Détails</Button></Link>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Panel>

        <div className="space-y-5">
          <Panel title="Relances à faire" description="Prospects à recontacter après la rencontre.">
            {followUps.length === 0 ? <p className="px-5 py-6 text-sm text-ink-500">Aucune relance en attente.</p> : (
              <ul className="divide-y divide-ink-100">
                {followUps.map((a) => (
                  <li key={a.id}>
                    <Link to={'/commercial/rendez-vous/$id' as never} params={{ id: a.id } as never} className="flex items-center gap-3 px-5 py-3 hover:bg-ink-50">
                      <span className="min-w-0 flex-1"><span className="block truncate font-semibold text-ink-900">{a.company}</span><span className="text-xs text-ink-500">Relance le {a.followUpAt ? longDate(a.followUpAt) : '—'}</span></span>
                      {a.followUpAt && a.followUpAt < today ? <Badge tone="danger">En retard</Badge> : <Badge tone={STAGE_TONE.follow_up}>À relancer</Badge>}
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
          {s ? (
            <Panel title="Objectif du mois" description={s.target ? `${s.wonThisMonth} deal(s) gagné(s) sur ${s.target}.` : 'Aucun objectif fixé par l’administration pour ce mois.'} action={<Link to={'/commercial/performance' as never}><Button size="sm" variant="ghost">Ma performance</Button></Link>}>
              <div className="p-5">
                {s.target ? <div className="cm-progress" role="progressbar" aria-valuenow={s.targetProgress ?? 0} aria-valuemin={0} aria-valuemax={100}><i style={{ width: `${s.targetProgress ?? 0}%` }} /><span>{s.targetProgress}%</span></div> : null}
                <p className="mt-3 flex items-center gap-2 text-sm text-ink-600"><CalendarCheck2 size={15} />Taux de conversion : <b className="text-ink-900">{s.conversionRate === null ? '—' : `${s.conversionRate} %`}</b></p>
              </div>
            </Panel>
          ) : null}
        </div>
      </div>
    </div>
  )
}
