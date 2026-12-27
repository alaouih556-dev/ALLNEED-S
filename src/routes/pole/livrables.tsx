import { createFileRoute } from '@tanstack/react-router'
import { PoleDeliverables } from '@/features/delivery/space'

export const Route = createFileRoute('/pole/livrables')({ component: PoleDeliverables })
