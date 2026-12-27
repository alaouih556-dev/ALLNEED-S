import { createFileRoute } from '@tanstack/react-router'
import { PoleTeam } from '@/features/delivery/space'

export const Route = createFileRoute('/pole/equipe')({ component: PoleTeam })
