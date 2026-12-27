import { createFileRoute } from '@tanstack/react-router'
import { MissionManager } from '@/features/delivery/manager'

export const Route = createFileRoute('/account-manager/missions/')({ component: MissionManager })
