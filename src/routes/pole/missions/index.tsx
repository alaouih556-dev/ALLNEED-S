import { createFileRoute } from '@tanstack/react-router'
import { PoleMissions } from '@/features/delivery/space'

export const Route = createFileRoute('/pole/missions/')({ component: PoleMissions })
