import { createFileRoute } from '@tanstack/react-router'
import { QuestionnaireEditor } from '@/features/diagnostic/QuestionnaireAdmin'

export const Route = createFileRoute('/admin/questionnaires/$id')({ component: () => { const { id } = Route.useParams(); return <QuestionnaireEditor key={id} id={id} /> } })
