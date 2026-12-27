import { useMemo, useState } from 'react'
import { Link } from '@tanstack/react-router'
import { CalendarDays, ChevronRight, UsersRound } from 'lucide-react'
import { PageHeader } from '@/components/layouts'
import { Alert, Badge } from '@/components/ui'
import { EmptyBox, Initial, LoadingRows, Panel, SearchBox, Segmented, Toolbar, matches } from '@/components/admin-kit'
import { useAuth } from '@/features/auth/AuthContext'
import { useApiResource } from '@/lib/useApiResource'
import { LIFECYCLE, MEETING_STATUS, clientFilePath, dayShort, reached, type ClientRow } from './core'

type Filter = 'todo' | 'progress' | 'done' | 'all'
/** Ce qui attend une action de la personne connectée. */
function needsAction(row: ClientRow, role?: string, userId?: string) {
  const subscription = ['pending_payment', 'pending_validation'].includes(row.statuses.subscription)
  if (role === 'sales') return subscription || row.statuses.diagnostic === 'completed' && row.statuses.offer === 'none'
  if (role === 'crm') return subscription || row.meeting?.status === 'requested'
  if (role === 'concierge' && row.team.manager && row.team.manager.id !== userId) return false // suivi par un collègue
  return !row.team.commercial || !row.team.crm || row.meeting?.status === 'requested' || subscription
}

/** Dossiers clients du périmètre : le serveur ne renvoie que ceux auxquels la personne a droit. */
export function ClientsList() {
  const user = useAuth().user, role = user?.role, userId = user?.id
  const { data, loading, error } = useApiResource<{ rows: ClientRow[] }>('/api/journey/clients')
  const [q, setQ] = useState(''), [filter, setFilter] = useState<Filter>('all')
  const rows = useMemo(() => data?.rows ?? [], [data])
  const test: Record<Filter, (r: ClientRow) => boolean> = useMemo(() => ({ all: () => true, todo: (r) => needsAction(r, role, userId), progress: (r) => !reached(r.lifecycle, 'OFFER_ACTIVATED'), done: (r) => reached(r.lifecycle, 'OFFER_ACTIVATED') }), [role, userId])
  const shown = rows.filter((r) => test[filter](r) && matches(q, r.company, r.contact, r.email, r.phone, r.city, r.sector))
  const own = role === 'sales' || role === 'crm'
  return (
    <>
      <PageHeader eyebrow="Clients" title="Dossiers clients" description={own ? 'Les clients qui vous sont confiés, avec leur rendez-vous et l’étape en cours.' : 'Toutes les demandes, de l’inscription à l’ouverture des Besoins.'} />
      {error ? <Alert tone="danger" className="mb-5">{error}</Alert> : null}
      <Panel>
        <Toolbar>
          <Segmented value={filter} onChange={setFilter} options={[{ value: 'all', label: 'Tous', count: rows.length }, { value: 'todo', label: 'À traiter', count: rows.filter(test.todo).length }, { value: 'progress', label: 'En cours', count: rows.filter(test.progress).length }, { value: 'done', label: 'Offre activée', count: rows.filter(test.done).length }]} />
          <SearchBox value={q} onChange={setQ} placeholder="Nom, e-mail, ville…" />
        </Toolbar>
        {loading && !data ? <LoadingRows count={5} /> : shown.length === 0 ? (
          <EmptyBox icon={<UsersRound size={20} />} title={rows.length ? 'Aucun dossier ne correspond' : 'Aucun dossier pour l’instant'} text={rows.length ? 'Changez de filtre ou de recherche.' : own ? 'Un dossier apparaît ici dès qu’un client vous est confié.' : 'Les demandes du formulaire apparaissent ici.'} />
        ) : (
          <ul className="divide-y divide-ink-100">
            {shown.map((r) => (
              <li key={r.id}>
                <Link to={clientFilePath(role, r.id) as never} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-4 transition hover:bg-ink-50">
                  <Initial name={r.company} />
                  <span className="min-w-[10rem] flex-1">
                    <span className="block font-semibold text-ink-950">{r.company}</span>
                    <span className="block text-xs text-ink-500">{[r.contact, r.sector, r.city].filter(Boolean).join(' · ')}</span>
                  </span>
                  <span className="min-w-[10rem] text-xs text-ink-600">
                    {r.meeting ? <><span className="flex items-center gap-1.5 font-semibold text-ink-900"><CalendarDays size={13} />{`${dayShort(r.meeting.date)}, ${r.meeting.start}`}</span><span>{MEETING_STATUS[r.meeting.status].label}</span></> : 'Pas de rendez-vous'}
                  </span>
                  {!own ? <span className="min-w-[9rem] text-xs text-ink-600"><span className="block font-semibold text-ink-900">{r.team.manager?.name ?? 'Account Manager à affecter'}</span><span className="block">{r.team.commercial?.name ?? 'Commercial à affecter'}</span><span className="block">{r.team.crm?.name ?? 'Agent CRM à affecter'}</span></span> : null}
                  <Badge tone={LIFECYCLE[r.lifecycle].tone}>{LIFECYCLE[r.lifecycle].label}</Badge>
                  <ChevronRight size={16} className="text-ink-400" />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </>
  )
}
