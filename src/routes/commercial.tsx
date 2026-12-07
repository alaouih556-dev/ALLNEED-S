import { type ReactNode } from 'react'
import { Link, Outlet, createFileRoute } from '@tanstack/react-router'
import { AppShell } from '@/components/layouts'
import { Button } from '@/components/ui'
import { LoadingRows } from '@/components/admin-kit'
import { GateMessage } from '@/features/auth/WorkspaceGate'
import { useAuth } from '@/features/auth/AuthContext'
import { FieldProvider, useField } from '@/features/commercial/core'

export const Route = createFileRoute('/commercial')({
  head: () => ({ meta: [{ title: 'Commercial · ALLNEEDS' }, { name: 'robots', content: 'noindex' }] }),
  component: CommercialLayout,
})

/** Espace du commercial terrain. Le serveur vérifie aussi le rôle sur chaque route /api/crm/field. */
function CommercialLayout() {
  const auth = useAuth()
  if (auth.status === 'loading') return <GateMessage title="Vérification de votre session" detail="Nous vérifions votre accès." />
  if (auth.status !== 'authenticated') return <GateMessage title="Connexion requise" detail="Cet espace est réservé aux commerciaux ALLNEEDS."><Link to="/connexion"><Button>Se connecter</Button></Link></GateMessage>
  if (auth.user?.role !== 'sales') return <GateMessage title="Accès non autorisé" detail="Cet espace est réservé aux commerciaux terrain." />
  return (
    <FieldProvider>
      <AppShell variant="commercial">
        <FieldReady><Outlet /></FieldReady>
      </AppShell>
    </FieldProvider>
  )
}

function FieldReady({ children }: { children: ReactNode }) {
  const { me, error, loading, refresh } = useField()
  if (loading && !me) return <LoadingRows count={5} />
  if (!me) return <GateMessage title="Espace indisponible" detail={error || 'Le service ne répond pas.'}><Button onClick={() => void refresh()}>Réessayer</Button></GateMessage>
  return <>{children}</>
}
