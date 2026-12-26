import { createFileRoute } from '@tanstack/react-router'
import { ClientFile } from '@/features/journey/ClientFile'

export const Route = createFileRoute('/account-manager/dossiers/$id')({ component: ClientFilePage })

function ClientFilePage() {
  const { id } = Route.useParams()
  return <ClientFile key={id} id={id} />
}
