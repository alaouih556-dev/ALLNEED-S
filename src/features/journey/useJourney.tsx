import { createContext, useCallback, useContext, useEffect, useMemo, useRef, type ReactNode } from 'react'
import { useAuth } from '@/features/auth/AuthContext'
import { useApiResource, type ApiResource } from '@/lib/useApiResource'
import type { Lifecycle, Meeting, PaymentState } from './core'

export interface JourneyAccess { diagnosticCompleted: boolean; report: boolean; offers: boolean; missions: boolean; subscription: boolean; needs: boolean }
export type DiagnosticAnswers = Record<string, { score: number; comment: string; completed: boolean }>
export interface ClientJourney {
  access: JourneyAccess; lifecycle: Lifecycle | null; meeting: Meeting | null
  diagnostic: { available: boolean; canAnswer: boolean; status: 'pending' | 'in_progress' | 'completed'; submittedAt: string | null; answers: DiagnosticAnswers; answered: number; total: number; version: number | null; renewed: boolean }
  offer: { code: string; name: string; payment: PaymentState } | null
  subscriptionRequest: { planCode: string; planName: string; status: 'pending_payment' | 'pending_validation'; payment: PaymentState } | null
}
const NONE: JourneyAccess = { diagnosticCompleted: false, report: false, offers: false, missions: false, subscription: false, needs: false }

const JourneyContext = createContext<ApiResource<ClientJourney> | null>(null)

/** État du parcours du client connecté, lu au serveur et partagé par le menu, les gardes et les pages. */
export function JourneyProvider({ children }: { children: ReactNode }) {
  const auth = useAuth()
  const resource = useApiResource<ClientJourney>('/api/journey/me')
  const { refresh } = resource
  const last = useRef(Date.now())
  const update = useCallback(async () => { last.current = Date.now(); await refresh() }, [refresh])
  // L'équipe peut ouvrir une section pendant que le client est connecté : relecture au retour sur l'onglet et chaque minute.
  useEffect(() => {
    const tick = () => { if (document.visibilityState === 'visible' && Date.now() - last.current > 20_000) void update() }
    const timer = window.setInterval(tick, 60_000)
    document.addEventListener('visibilitychange', tick)
    return () => { window.clearInterval(timer); document.removeEventListener('visibilitychange', tick) }
  }, [update])
  // Les modules du compte suivent les droits du parcours.
  const signature = JSON.stringify(resource.data?.access ?? null), known = JSON.stringify(auth.user?.organization?.access ?? null)
  const asked = useRef('')
  useEffect(() => { if (resource.data && signature !== known && asked.current !== signature) { asked.current = signature; void auth.refresh() } }, [signature, known, resource.data, auth])
  const value = useMemo(() => ({ ...resource, refresh: update }), [resource, update])
  return <JourneyContext.Provider value={value}>{children}</JourneyContext.Provider>
}

export function useJourney() {
  const context = useContext(JourneyContext)
  const auth = useAuth()
  const access = context?.data?.access ?? auth.user?.organization?.access ?? NONE
  return { journey: context?.data ?? null, access, loading: context ? context.loading && !context.data : false, error: context?.error ?? '', refresh: context?.refresh ?? (async () => undefined) }
}

/** Pages ouvertes par une étape du parcours. */
const GUARDED: Array<[string, keyof JourneyAccess, string]> = [
  ['/app/diagnostics', 'report', 'Votre rapport sera visible ici dès que votre commercial l’aura validé.'],
  ['/app/offres', 'offers', 'Les offres s’ouvrent avec votre rapport de diagnostic validé.'],
  ['/app/missions', 'missions', 'Vos missions s’ouvrent dès que votre offre est activée.'],
  ['/app/abonnement', 'subscription', 'Le choix de l’abonnement s’ouvre dès que votre offre est activée.'],
  ['/app/mon-abonnement-besoins', 'subscription', 'Le choix de l’abonnement s’ouvre dès que votre offre est activée.'],
  ['/app/besoins', 'needs', 'L’espace Besoins s’ouvre quand votre équipe ALLNEEDS a validé le paiement de votre abonnement.'],
]
export function lockedReason(path: string, access: JourneyAccess) {
  const rule = GUARDED.find(([prefix]) => path === prefix || path.startsWith(`${prefix}/`))
  return rule && !access[rule[1]] ? rule[2] : null
}
