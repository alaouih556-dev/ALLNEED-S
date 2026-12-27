import { createFileRoute } from '@tanstack/react-router'
import { ClientMissions } from '@/features/delivery/client'

export const Route = createFileRoute('/app/missions/')({ component: ClientMissions })
