import { Link, Navigate, createFileRoute } from '@tanstack/react-router'
import { AppShell } from '@/components/layouts'
import { ExpertShell } from '@/components/ExpertWorkspace'
import { Button } from '@/components/ui'
import { useAuth } from '@/features/auth/AuthContext'
import { GateMessage } from '@/features/auth/WorkspaceGate'
import { CrmProvider } from '@/features/crm/core'
import { OrgProvider } from '@/features/organization/core'
import { MyProfile } from '@/features/profile/MyProfile'

/** « Mon profil » pour tous les comptes, ouvert dans l'espace habituel du rôle. */
export const Route = createFileRoute('/mon-profil')({
  head: () => ({ meta: [{ title: 'Mon profil — ALLNEEDS' }, { name: 'robots', content: 'noindex' }] }),
  component: ProfileRoute,
})

const CLIENT_ROLES = ['dirigeant', 'manager', 'collaborateur']

function ProfileRoute() {
  const auth = useAuth()
  if (auth.status === 'loading') return <GateMessage title="Vérification de votre session" detail="Nous vérifions votre accès avant d’ouvrir votre profil." />
  if (auth.status !== 'authenticated' || !auth.user) return <GateMessage title="Connexion requise" detail="Connectez-vous pour voir votre profil."><Link to="/connexion"><Button>Se connecter</Button></Link></GateMessage>
  const { role } = auth.user
  // Les clients ont déjà leur page, avec en plus leur établissement.
  if (CLIENT_ROLES.includes(role)) return <Navigate to={'/app/parametres' as never} replace />
  if (role === 'sales') return <AppShell variant="commercial"><MyProfile /></AppShell>
  if (role === 'responsable_pole' || role === 'employe_pole') return <AppShell variant="pole"><MyProfile /></AppShell>
  if (role === 'prestataire') return <ExpertShell><MyProfile /></ExpertShell>
  if (role === 'admin') return <AppShell variant="admin"><MyProfile /></AppShell>
  if (role === 'concierge') return <AppShell variant="concierge"><MyProfile /></AppShell>
  if (role === 'agent' || role === 'crm') return <CrmProvider><AppShell variant="crm"><MyProfile /></AppShell></CrmProvider>
  if (role === 'staff' || auth.user.orgPosition) return <OrgProvider><AppShell variant="org"><MyProfile /></AppShell></OrgProvider>
  return <AppShell variant="client"><MyProfile /></AppShell>
}
