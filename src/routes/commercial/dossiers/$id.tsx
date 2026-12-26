import { createFileRoute } from '@tanstack/react-router'
import { ClientFile } from '@/features/journey/ClientFile'

export const Route = createFileRoute('/commercial/dossiers/$id')({ component: ClientFilePage })

function ClientFilePage() {
  const { id } = Route.useParams()
  return <ClientFile key={id} id={id} />
}
