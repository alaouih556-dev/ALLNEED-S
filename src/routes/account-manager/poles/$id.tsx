import { createFileRoute } from '@tanstack/react-router'
import { PoleDetailPage } from '@/features/delivery/poles'

export const Route = createFileRoute('/account-manager/poles/$id')({ component: Page })

function Page() {
  const { id } = Route.useParams()
  return <PoleDetailPage key={id} id={id} />
}
