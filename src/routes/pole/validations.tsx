import { createFileRoute } from '@tanstack/react-router'
import { PoleValidations } from '@/features/delivery/space'

export const Route = createFileRoute('/pole/validations')({ component: PoleValidations })
