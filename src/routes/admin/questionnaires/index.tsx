import { createFileRoute } from '@tanstack/react-router'
import { QuestionnaireList } from '@/features/diagnostic/QuestionnaireAdmin'

export const Route = createFileRoute('/admin/questionnaires/')({ component: QuestionnaireList })
