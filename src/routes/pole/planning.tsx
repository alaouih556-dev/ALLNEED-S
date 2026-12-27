import { createFileRoute } from '@tanstack/react-router'
import { PolePlanning } from '@/features/delivery/space'

export const Route = createFileRoute('/pole/planning')({ component: PolePlanning })
