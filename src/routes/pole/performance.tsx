import { createFileRoute } from '@tanstack/react-router'
import { PolePerformance } from '@/features/delivery/space'

export const Route = createFileRoute('/pole/performance')({ component: PolePerformance })
