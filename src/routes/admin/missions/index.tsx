import { createFileRoute } from '@tanstack/react-router'
import { MissionManager } from '@/features/delivery/manager'

export const Route = createFileRoute('/admin/missions/')({ component: MissionManager })
