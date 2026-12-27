import { createFileRoute } from '@tanstack/react-router'
import { PolesPage } from '@/features/delivery/poles'

export const Route = createFileRoute('/account-manager/poles/')({ component: PolesPage })
