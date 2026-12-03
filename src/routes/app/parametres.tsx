import { createFileRoute } from '@tanstack/react-router'
import { Building2 } from 'lucide-react'
import { Panel } from '@/components/admin-kit'
import { useAuth } from '@/features/auth/AuthContext'
import { MyProfile } from '@/features/profile/MyProfile'
import { getSectorLabel } from '@/lib/sectors'

export const Route = createFileRoute('/app/parametres')({
  component: ClientProfilePage,
  head: () => ({ meta: [{ title: 'Mon profil — ALLNEEDS' }] }),
})

/** Profil du client : le même que pour tous les comptes, avec en plus son établissement. */
function ClientProfilePage() {
  const auth = useAuth()
  const org = auth.user?.organization ?? null
  return (
    <MyProfile>
      {org ? (
        <Panel
          className="mt-5"
          title={<span className="flex items-center gap-2"><Building2 size={16} className="text-[var(--an-accent)]" />Mon établissement</span>}
          description="Pour modifier ces informations, contactez votre Account Manager."
        >
          <dl className="cl-facts">
            {([
              ['Établissement', org.name],
              ['Secteur', getSectorLabel(org.sector)],
              ['Type de structure', org.kind],
              ['Ville', org.city],
              ['Taille', org.size],
              ['Account Manager', org.concierge?.name || org.concierge?.email],
            ] as Array<[string, string | null | undefined]>).map(([label, value]) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>{value || <span className="text-ink-400">Non renseigné</span>}</dd>
              </div>
            ))}
          </dl>
        </Panel>
      ) : null}
    </MyProfile>
  )
}
