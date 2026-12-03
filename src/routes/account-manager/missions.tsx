import { useMemo, useState } from 'react'
import { Link, createFileRoute } from '@tanstack/react-router'
import { ArrowRight, Building2, CalendarClock, ClipboardCheck } from 'lucide-react'
import { LoadingRows, Panel } from '@/components/admin-kit'
import { ConciergeGuard, ConciergeHeading, ScopedEmpty } from '@/features/account-manager/ScopedSection'
import { Alert, Badge, Button, Select } from '@/components/ui'
import { useApiResource } from '@/lib/useApiResource'
import {
  MISSION_STATUS_META,
  MISSION_PRIORITY_LABELS,
  patchMission,
  type Mission,
  type MissionStatus,
} from '@/lib/accompagnement'
import { longDate } from '@/lib/format'

export const Route = createFileRoute('/account-manager/missions')({ component: ConciergeMissions })

type MissionFilter = 'actives' | 'a_faire' | 'en_cours' | 'a_valider_client' | 'terminee'

function ConciergeMissions() {
  const { data, loading, error, refresh } = useApiResource<Mission[]>('/api/account-manager/missions')

  return (
    <ConciergeGuard>
      <div className="am-home space-y-5">
        <ConciergeHeading
          eyebrow="Suivi"
          title="Missions"
          description="Le travail en cours avec vos clients. Changez le statut d’une mission quand elle avance."
          actions={<Link to={'/account-manager/rendez-vous' as any}><Button size="sm" variant="outline"><CalendarClock size={14} />Organiser un point client</Button></Link>}
        />
        {loading ? <Panel><LoadingRows /></Panel> : null}
        {error ? <Alert tone="danger" title="Missions indisponibles">{error}</Alert> : null}
        {!loading && !error ? <MissionsBoard missions={data ?? []} onRefresh={refresh} /> : null}
      </div>
    </ConciergeGuard>
  )
}

function MissionsBoard({ missions, onRefresh }: { missions: Mission[]; onRefresh: () => Promise<void> }) {
  const [filter, setFilter] = useState<MissionFilter>('actives')
  const [busy, setBusy] = useState<string | null>(null)
  const [actionError, setActionError] = useState('')

  const counts = useMemo(() => ({
    total: missions.length,
    a_faire: missions.filter((m) => m.status === 'a_faire').length,
    en_cours: missions.filter((m) => m.status === 'en_cours').length,
    a_valider_client: missions.filter((m) => m.status === 'a_valider_client').length,
    terminee: missions.filter((m) => m.status === 'terminee').length,
    attention: missions.filter((m) => m.status === 'a_valider_client').length,
  }), [missions])

  const visible = useMemo(
    () => missions.filter((m) => (filter === 'actives' ? m.status !== 'terminee' : m.status === filter)),
    [missions, filter],
  )

  async function changeStatus(mission: Mission, status: MissionStatus) {
    setBusy(mission.id)
    setActionError('')
    try {
      await patchMission(mission.id, { status })
      await onRefresh()
    } catch (cause) {
      setActionError(cause instanceof Error ? cause.message : 'Mise à jour impossible.')
    } finally {
      setBusy(null)
    }
  }

  return (
    <>
      <div className="am-filters">
        <div className="am-chips" role="group" aria-label="Filtrer les missions">
          {([['actives', 'En cours et à venir', counts.total - counts.terminee], ['a_faire', 'À faire', counts.a_faire], ['en_cours', 'En cours', counts.en_cours], ['a_valider_client', 'Le client doit répondre', counts.a_valider_client], ['terminee', 'Terminées', counts.terminee]] as const).map(([key, label, n]) => (
            <button key={key} type="button" className="am-chip" aria-pressed={filter === key} onClick={() => setFilter(key)}>{label} <b>{n}</b></button>
          ))}
        </div>
      </div>

      {actionError ? <Alert tone="danger" className="mb-4">{actionError}</Alert> : null}

      {visible.length === 0 ? <ScopedEmpty icon={<ClipboardCheck size={20} />} title="Aucune mission pour ce filtre" description="Une mission apparaît ici quand un client accepte une offre." /> : null}

      <ul className="am-items">
        {visible.map((mission) => {
          const status = MISSION_STATUS_META[mission.status]
          const waiting = mission.status === 'a_valider_client'
          return (
            <li key={mission.id} className={`am-item${waiting ? ' is-waiting' : ''}`}>
              <div className="am-item-head">
                <div className="am-item-id">
                  <span className="am-item-org"><Building2 size={13} aria-hidden />{mission.orgName || 'Entreprise'}{mission.offerCode ? ` · ${mission.offerCode}` : ''}</span>
                  <h3 className="am-item-title">{mission.title}</h3>
                  {mission.description ? <p className="am-item-text">{mission.description}</p> : null}
                </div>
                <Badge tone={status.tone}>{status.label}</Badge>
              </div>

              <dl className="am-item-facts">
                <div><dt>Priorité</dt><dd>{MISSION_PRIORITY_LABELS[mission.priority] ?? mission.priority}</dd></div>
                <div><dt>Échéance</dt><dd>{mission.dueDate ? longDate(mission.dueDate) : 'À définir'}</dd></div>
                <div><dt>Livrables</dt><dd>{mission.deliverables.length ? `${mission.deliverables.length}` : 'Aucun'}</dd></div>
              </dl>

              {mission.instructions ? <p className="am-item-note"><strong>Instructions : </strong>{mission.instructions}</p> : null}
              {mission.instructionsResponse ? <p className="am-item-note is-info"><strong>Réponse du client : </strong>{mission.instructionsResponse}</p> : null}
              {mission.clientFeedback ? <p className="am-item-note is-warn"><strong>Retour du client : </strong>{mission.clientFeedback}</p> : null}

              {mission.deliverables.length ? (
                <details className="am-item-more">
                  <summary>Voir les livrables ({mission.deliverables.length})</summary>
                  <ul>{mission.deliverables.map((item) => <li key={item}>{item}</li>)}</ul>
                </details>
              ) : null}

              <div className="am-item-foot">
                {waiting ? (
                  <span className="am-item-wait">Le client doit répondre avant que la mission continue.</span>
                ) : (
                  <label className="am-item-status">
                    <span>Où en est cette mission ?</span>
                    <Select value={mission.status} disabled={busy === mission.id} onChange={(e) => void changeStatus(mission, e.target.value as MissionStatus)}>
                      {(['a_faire', 'en_cours', 'a_valider_client', ...(mission.status === 'validee_client' ? ['validee_client', 'terminee'] as MissionStatus[] : [])] as MissionStatus[]).map((value) => (
                        <option key={value} value={value}>{MISSION_STATUS_META[value].label}</option>
                      ))}
                    </Select>
                  </label>
                )}
                <Link to="/account-manager/entreprises/$id" params={{ id: mission.orgId }} className="am-item-link">Voir l’entreprise<ArrowRight size={15} /></Link>
              </div>
            </li>
          )
        })}
      </ul>
    </>
  )
}
