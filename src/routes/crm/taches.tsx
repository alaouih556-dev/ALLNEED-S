import { createFileRoute } from '@tanstack/react-router'
import { PageHeader } from '@/components/layouts'
import { MyTasks } from '@/features/team-tasks/core'

export const Route = createFileRoute('/crm/taches')({ component: MyTasksPage })

function MyTasksPage() {
  return (
    <div className="space-y-5">
      <PageHeader eyebrow="CRM" title="Mes tâches" description="Ce que l’Account Manager ou votre responsable vous demande. Passez chaque tâche à « En cours » puis « Terminée », ou signalez ce qui vous bloque." />
      <MyTasks />
    </div>
  )
}
