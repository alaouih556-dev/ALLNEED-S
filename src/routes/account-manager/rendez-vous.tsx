import { useState } from 'react'
import { Link, createFileRoute } from '@tanstack/react-router'
import { CalendarCheck, CalendarDays } from 'lucide-react'
import { ConciergeGuard, ConciergeHeading, OrgIdentity, ScopedEmpty } from '@/features/account-manager/ScopedSection'
import { isAppointmentPending } from '@/features/account-manager/journey'
import { LoadingRows, Panel } from '@/components/admin-kit'
import { Alert, Badge, Button } from '@/components/ui'
import { apiRequest } from '@/lib/accompagnement'
import { useApiResource } from '@/lib/useApiResource'
import { longDate } from '@/lib/format'

export const Route = createFileRoute('/account-manager/rendez-vous')({ component: ConciergeMeetings })

type Registration = { id: string; orgId?: string | null; name?: string; phone?: string; status?: string; appointmentDate?: string; appointmentSlot?: string; appointmentStatus?: string }

/** Rendez-vous demandés par les clients à l'inscription, lus sur le serveur : à confirmer d'abord, puis les plus récents. */
function ConciergeMeetings() {
  const { data, loading, error, refresh } = useApiResource<Registration[]>('/api/account-manager/registrations')
  const [busy, setBusy] = useState('')
  const [actionError, setActionError] = useState('')
  const items = (data ?? [])
    .filter((r) => r.orgId && r.appointmentDate && r.status !== 'refusee')
    .sort((a, b) => Number(isAppointmentPending(b)) - Number(isAppointmentPending(a)) || String(b.appointmentDate).localeCompare(String(a.appointmentDate)))

  async function confirm(id: string) {
    setBusy(id)
    setActionError('')
    try {
      await apiRequest(`/api/account-manager/registrations/${encodeURIComponent(id)}/validate-slot`, { method: 'POST' })
      await refresh()
    } catch (cause) {
      setActionError(cause instanceof Error ? cause.message : 'Action impossible')
    } finally {
      setBusy('')
    }
  }

  return (
    <ConciergeGuard>
      <ConciergeHeading eyebrow="Agenda" title="Rendez-vous" description="Tous les rendez-vous liés aux entreprises qui vous sont attribuées." />
      {error || actionError ? <Alert tone="danger" className="mb-4">{error || actionError}</Alert> : null}
      {loading && !data ? <Panel><LoadingRows /></Panel> : null}
      {items.length ? (
        <Panel>
          <ul className="divide-y divide-ink-100">
            {items.map((r) => {
              const pending = isAppointmentPending(r)
              return (
                <li key={r.id} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <OrgIdentity orgId={r.orgId!} />
                    <p className="mt-2 font-semibold text-ink-950">{longDate(r.appointmentDate!)}{r.appointmentSlot ? `, ${r.appointmentSlot}` : ''}</p>
                    <p className="text-sm text-ink-500">{[r.name, r.phone].filter(Boolean).join(', ')}</p>
                  </div>
                  <div className="flex shrink-0 items-center gap-3">
                    <Link to={`/account-manager/dossiers/${r.id}` as never}><Button size="sm" variant="outline">Dossier</Button></Link>
                    <Badge tone={pending ? 'warning' : 'success'}>{pending ? 'À confirmer' : 'Confirmé'}</Badge>
                    {pending ? <Button size="sm" disabled={busy !== ''} onClick={() => void confirm(r.id)}><CalendarCheck size={14} />{busy === r.id ? 'Confirmation…' : 'Confirmer'}</Button> : null}
                  </div>
                </li>
              )
            })}
          </ul>
        </Panel>
      ) : null}
      {data && !items.length ? <ScopedEmpty icon={<CalendarDays size={20} />} title="Aucun rendez-vous" description="Les rendez-vous de vos entreprises (diagnostic, restitution, suivi) apparaîtront ici." /> : null}
    </ConciergeGuard>
  )
}
