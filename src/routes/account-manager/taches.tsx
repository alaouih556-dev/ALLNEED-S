import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { ConciergeGuard, ConciergeHeading } from '@/features/account-manager/ScopedSection'
import { TeamTaskList } from '@/features/team-tasks/core'

export const Route = createFileRoute('/account-manager/taches')({
  validateSearch: (search: Record<string, unknown>): { person?: string } => (typeof search.person === 'string' && search.person ? { person: search.person } : {}),
  component: TeamTasksPage,
})

function TeamTasksPage() {
  const { person = '' } = Route.useSearch()
  const navigate = useNavigate({ from: Route.fullPath })
  return (
    <ConciergeGuard>
      <div className="am-home space-y-5">
        <ConciergeHeading eyebrow="Mon équipe" title="Tâches de l’équipe" description="Donnez une tâche à n’importe qui dans l’équipe et suivez où elle en est. La personne est prévenue à chaque nouvelle tâche, et vous l’êtes quand elle la termine ou la bloque." />
        <TeamTaskList person={person} onPersonChange={(id) => void navigate({ search: id ? { person: id } : {}, replace: true })} />
      </div>
    </ConciergeGuard>
  )
}
