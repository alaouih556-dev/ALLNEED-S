import { createFileRoute } from '@tanstack/react-router'
import { ClientMissionPage } from '@/features/delivery/client'

export const Route = createFileRoute('/app/missions/$id')({ component: Page })

function Page() {
  const { id } = Route.useParams()
  return <ClientMissionPage key={id} id={id} />
}
