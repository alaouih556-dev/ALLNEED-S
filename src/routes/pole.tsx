import { Outlet, createFileRoute } from '@tanstack/react-router'
import { WorkspaceGate } from '@/features/auth/WorkspaceGate'

export const Route = createFileRoute('/pole')({
  head: () => ({ meta: [{ title: 'Pôle d’expertise · ALLNEEDS' }, { name: 'robots', content: 'noindex' }] }),
  component: () => (
    <WorkspaceGate workspace="pole">
      <Outlet />
    </WorkspaceGate>
  ),
})
