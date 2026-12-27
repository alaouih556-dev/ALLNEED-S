import { createFileRoute } from '@tanstack/react-router'
import { MissionPage } from '@/features/delivery/mission'

export const Route = createFileRoute('/account-manager/missions/$id')({ component: Page })

function Page() {
  const { id } = Route.useParams()
  return <MissionPage key={id} id={id} />
}
