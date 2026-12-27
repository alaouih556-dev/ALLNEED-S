import { createFileRoute } from '@tanstack/react-router'
import { PoleProposals } from '@/features/delivery/space'

export const Route = createFileRoute('/pole/propositions')({ component: PoleProposals })
