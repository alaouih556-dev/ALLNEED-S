import { createFileRoute } from '@tanstack/react-router'
import { ConciergeGuard, ConciergeHeading } from '@/features/account-manager/ScopedSection'
import { TeamProgress } from '@/features/team-tasks/core'

export const Route = createFileRoute('/account-manager/equipe')({ component: TeamPage })

/** Progression de l'équipe : tâches données et activité réelle du CRM, personne par personne (sans l'administrateur). */
function TeamPage() {
  return (
    <ConciergeGuard>
      <div className="am-home space-y-5">
        <ConciergeHeading eyebrow="Mon équipe" title="Progression de l’équipe" description="Commerciaux, agents CRM, marketing et Account Managers : leurs tâches et leur activité réelle, personne par personne." />
        <TeamProgress />
      </div>
    </ConciergeGuard>
  )
}
