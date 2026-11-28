import { createFileRoute } from '@tanstack/react-router'
import { ToolShell } from '@/features/projects/shell'
import { StudioWorkspace } from '@/features/studio/StudioWorkspace'

export const Route = createFileRoute('/studio-ia')({
  validateSearch: (search: Record<string, unknown>): { m?: string; p?: string } => ({
    m: typeof search.m === 'string' ? search.m : undefined,
    p: typeof search.p === 'string' ? search.p : undefined,
  }),
  head: () => ({ meta: [{ title: 'Studio IA · ALLNEEDS' }, { name: 'robots', content: 'noindex' }] }),
  component: () => <ToolShell tool="studio"><StudioWorkspace /></ToolShell>,
})
