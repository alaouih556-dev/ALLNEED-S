import { createFileRoute } from '@tanstack/react-router'
import { NoticesPage } from '@/features/delivery/space'

export const Route = createFileRoute('/pole/notifications')({ component: NoticesPage })
