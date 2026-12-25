import { createFileRoute } from '@tanstack/react-router'
import { PageHeader } from '@/components/layouts'
import { MyTasks } from '@/features/team-tasks/core'

export const Route = createFileRoute('/commercial/taches')({ component: MyTasksPage })

function MyTasksPage() {
  return (
    <div className="space-y-5">
      <PageHeader eyebrow="Commercial" title="Mes tâches" description="Ce que l’Account Manager vous demande. Passez chaque tâche à « En cours » puis « Terminée », ou signalez ce qui vous bloque." />
      <MyTasks />
    </div>
  )
}
