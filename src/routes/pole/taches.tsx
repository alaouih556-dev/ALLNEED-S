import { createFileRoute } from '@tanstack/react-router'
import { PoleTasks } from '@/features/delivery/space'

export const Route = createFileRoute('/pole/taches')({ component: PoleTasks })
