import { createFileRoute } from '@tanstack/react-router'
import { ClientsList } from '@/features/journey/ClientsList'

export const Route = createFileRoute('/account-manager/dossiers/')({ component: ClientsList })
