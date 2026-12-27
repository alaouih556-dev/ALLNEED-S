import { type ReactNode } from 'react'
import { Link, Navigate, useRouterState } from '@tanstack/react-router'
import { LockKeyhole, ShieldCheck } from 'lucide-react'
import { AppShell } from '@/components/layouts'
import { ExpertShell } from '@/components/ExpertWorkspace'
import { Button, Card } from '@/components/ui'
import { useAuth, type AuthUser } from '@/features/auth/AuthContext'
import { blockedModuleForPath, clientModules, isDiagnosticGuardedPath, isSaasRoute, orgSaasActive } from '@/lib/access'
import { JourneyProvider, lockedReason, useJourney } from '@/features/journey/useJourney'
import { DiagnosticPending } from '@/features/parcours/DiagnosticPending'

type Workspace='client'|'admin'|'concierge'|'expert'|'pole'

export function WorkspaceGate({workspace,children}:{workspace:Workspace;children:ReactNode}){
  const auth=useAuth()
  const realRole=auth.user?.role
  const roleMatches=workspace==='admin'
    ? realRole==='admin'
    : workspace==='concierge'
      ? realRole==='concierge'
      : workspace==='expert'
        ? realRole==='prestataire'
        : workspace==='pole'
          ? realRole==='responsable_pole'||realRole==='employe_pole'
        : ['dirigeant','manager','collaborateur'].includes(realRole||'')

  if(auth.status==='loading') return <GateMessage title="Vérification de votre session" detail="Nous vérifions votre accès avant d’ouvrir cet espace."/>
  if(auth.status!=='authenticated') return <GateMessage title="Connexion requise" detail="Cet espace est protégé et nécessite un compte ALLNEEDS actif."><Link to="/connexion"><Button>Se connecter</Button></Link></GateMessage>
  if(!roleMatches) return <GateMessage title="Accès non autorisé" detail="Votre compte ne possède pas le rôle nécessaire pour cet espace."/>

  if(workspace==='client') return <ClientWorkspaceGate auth={auth}>{children}</ClientWorkspaceGate>

  return workspace==='expert'?<ExpertShell>{children}</ExpertShell>:<AppShell variant={workspace}>{children}</AppShell>
}

function ClientWorkspaceGate({auth,children}:{auth:ReturnType<typeof useAuth>;children:ReactNode}){
  const path=useRouterState({ select: (s) => s.location.pathname })
  const org=auth.user?.organization
  if(!org) return <GateMessage title="Entreprise introuvable" detail="Votre compte n’est rattaché à aucune entreprise active."/>
  if(org.active===false) return <GateMessage title="Compte désactivé" detail="L’accès de votre entreprise a été désactivé par l’administration ALLNEEDS."/>
  if(isSaasRoute(path) && path !== '/app/espace-metier' && !orgSaasActive(org)) return <Navigate to="/app/espace-metier" replace />

  return <JourneyProvider><AppShell variant="client"><ClientAccessGate org={org} path={path}>{children}</ClientAccessGate></AppShell></JourneyProvider>
}

/**
 * Garde du parcours, d'après l'état calculé par le serveur :
 * 1. diagnostic 360° obligatoire : il s'ouvre à chaque connexion tant qu'il n'est pas envoyé ;
 * 2. rapport, offres, missions, abonnement et besoins s'ouvrent chacun à leur étape.
 */
function ClientAccessGate({org,path,children}:{org:AuthUser['organization'] & {id:string};path:string;children:ReactNode}){
  const { journey, access, loading, error, refresh } = useJourney()
  const guarded = isDiagnosticGuardedPath(path)
  const free = path.startsWith('/app/parametres')
  if(free) return <>{children}</>
  if(loading) return <GateMessage inside title="Vérification de votre parcours" detail="Nous vérifions où vous en êtes avant d’ouvrir cette page."/>
  if(!journey) return <GateMessage inside title="Parcours indisponible" detail={error || 'Le service ne répond pas.'}><Button onClick={()=>void refresh()}>Réessayer</Button></GateMessage>
  if(!access.diagnosticCompleted){
    if(!journey.diagnostic.available) return guarded ? <DiagnosticPending/> : <>{children}</>
    if(!journey.diagnostic.canAnswer) return <GateMessage inside title="Diagnostic en attente" detail="Votre espace s’ouvrira dès que le dirigeant de votre entreprise aura terminé le Diagnostic 360°."/>
    if(!path.startsWith('/app/diagnostic-auto')) return <Navigate to={'/app/diagnostic-auto' as never} replace/>
    return <>{children}</>
  }
  const locked=lockedReason(path,access)
  if(locked) return <GateMessage inside title="Cette section n’est pas encore ouverte" detail={locked}><Link to="/app"><Button>Retour à l’accueil</Button></Link></GateMessage>
  // Missions, besoins et abonnement suivent le parcours ; les autres pages suivent les modules du compte.
  const blocked=blockedModuleForPath(path, {...clientModules(org), missions:access.missions, besoins:access.needs, abonnement:access.subscription})
  if(blocked) return <Navigate to="/app" replace />
  return <>{children}</>
}

/** inside : affiché dans l'espace déjà ouvert, sans fond de page propre. */
export function GateMessage({title,detail,children,inside=false}:{title:string;detail:string;children?:ReactNode;inside?:boolean}){
  return <div className={`flex items-center justify-center p-5 ${inside?'min-h-[60vh]':'min-h-screen bg-[#f6f9fd]'}`}><Card className="max-w-xl p-8 text-center"><div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-50 text-brand-700"><ShieldCheck className="h-6 w-6"/></div><LockKeyhole className="mx-auto mt-4 h-5 w-5 text-ink-400"/><h1 className="mt-3 font-display text-2xl text-ink-950">{title}</h1><p className="mt-3 text-sm leading-relaxed text-ink-600">{detail}</p><div className="mt-6 flex justify-center">{children??<Link to="/"><Button variant="outline">Retour à l’accueil</Button></Link>}</div></Card></div>
}
