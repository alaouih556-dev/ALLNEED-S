import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { Link, useNavigate, useRouterState, type LinkProps } from '@tanstack/react-router'
import { BarChart3, Bell, Briefcase, Building2, CalendarDays, ChevronDown, ChevronRight, Check, Monitor, Moon, Palette, Sun, Home, PanelLeftClose, PanelLeftOpen, Search, Sparkles, ClipboardCheck, ClipboardList, FolderOpen, ListTodo, FileText, Gauge, Inbox, LayoutDashboard, LineChart, LogOut, Menu, MessageSquare, Network, Receipt, RefreshCcw, FileSearch, UserRound, UserRoundCog, UsersRound, X, BadgeCheck, Presentation, Contact as ContactIcon, Database, PhoneCall, MapPinned, Megaphone, Settings, Activity, Globe2, Hammer, Plus, CalendarCheck2 } from 'lucide-react'
import { useDemo } from '@/store/store'
import { canAccessSalesPresentation, useAuth, type AuthUser } from '@/features/auth/AuthContext'
import { useCrmOptional } from '@/features/crm/core'
import { clientModules, type AccessModule } from '@/lib/access'
import { HeroLogo } from '@/components/HeroLogo'
import { useOrgOptional, type OrgMe } from '@/features/organization/core'
import { cn } from '@/lib/utils'
import { THEMES, useWorkspaceTheme, type ThemeMode } from '@/lib/theme'
import { Avatar } from '@/components/ui'
import { LanguageSwitch } from '@/i18n/LanguageSwitch'
import { ProjectBell } from '@/features/projects/shell'
import { AssignmentPopup, useNotices, type JourneyNotice } from '@/features/journey/JourneyNotices'
import { useJourney, type JourneyAccess } from '@/features/journey/useJourney'

/* ------------------------------------------------------------------ */
/* Toaster                                                             */
/* ------------------------------------------------------------------ */

export function Toaster() {
  const { state, dispatch } = useDemo()

  useEffect(() => {
    if (state.toasts.length === 0) return
    const timers = state.toasts.map((toast) =>
      window.setTimeout(() => dispatch({ type: 'TOAST_REMOVE', id: toast.id }), 5200),
    )
    return () => timers.forEach((t) => window.clearTimeout(t))
  }, [state.toasts, dispatch])

  if (state.toasts.length === 0) return null

  const tones = {
    success: 'border-emerald-200 bg-emerald-50 text-emerald-900',
    info: 'border-sky-200 bg-sky-50 text-sky-900',
    warning: 'border-amber-200 bg-amber-50 text-amber-900',
  }

  return (
    <div className="pointer-events-none fixed bottom-4 right-4 z-[60] flex w-[min(24rem,calc(100vw-2rem))] flex-col gap-2">
      {state.toasts.map((toast) => (
        <div key={toast.id} className={cn('pointer-events-auto animate-fade-up rounded-2xl border px-4 py-3 shadow-[0_18px_40px_-12px_rgba(16,36,76,.25)]', tones[toast.tone])}>
          <p className="text-sm font-semibold">{toast.title}</p>
          {toast.description ? <p className="mt-0.5 text-xs opacity-80">{toast.description}</p> : null}
        </div>
      ))}
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Sidebar                                                             */
/* ------------------------------------------------------------------ */

interface NavItem {
  label: string
  to: LinkProps['to']
  icon: ReactNode
  badge?: number
  disabled?: boolean
  disabledHint?: string
  group: string
}

/** Nav client : chaque section apparaît quand le serveur l'a ouverte (parcours client). Avant le diagnostic, seuls le questionnaire et le profil sont là. */
function buildClientNav(
  modules: Record<AccessModule, boolean>,
  unreadMessages: number,
  pendingDocs: number,
  access: JourneyAccess,
): NavItem[] {
  const profile: NavItem = { group: 'Compte', label: 'Mon profil', to: '/app/parametres' as any, icon: <UserRound className="h-4 w-4" /> }
  const items: NavItem[] = [
    { group: 'Mon parcours', label: 'Accueil', to: '/app', icon: <LayoutDashboard className="h-4 w-4" /> },
    { group: 'Mon parcours', label: 'Diagnostic 360°', to: '/app/diagnostic-auto' as any, icon: <Gauge className="h-4 w-4" /> },
  ]
  if (!access.diagnosticCompleted) return [...items, profile]
  if (access.report) items.push({ group: 'Mon parcours', label: 'Rapport de diagnostic', to: '/app/diagnostics' as any, icon: <FileSearch className="h-4 w-4" /> })
  if (access.offers) items.push({ group: 'Mon parcours', label: 'Offres', to: '/app/offres' as any, icon: <Receipt className="h-4 w-4" /> })

  const optional: Array<{ key: AccessModule; group: string; label: string; to: string; icon: ReactNode; badge?: number }> = [
    { key: 'besoins', group: 'Piloter', label: 'Besoins', to: '/app/besoins', icon: <Inbox className="h-4 w-4" /> },
    { key: 'missions', group: 'Piloter', label: 'Missions', to: '/app/missions', icon: <Briefcase className="h-4 w-4" /> },
    { key: 'results', group: 'Piloter', label: 'Résultats', to: '/app/performance', icon: <LineChart className="h-4 w-4" /> },
    { key: 'documents', group: 'Collaborer', label: 'Documents', to: '/app/documents', icon: <FileText className="h-4 w-4" />, badge: pendingDocs },
    { key: 'messages', group: 'Collaborer', label: 'Messages', to: '/app/messages', icon: <MessageSquare className="h-4 w-4" />, badge: unreadMessages },
    { key: 'rendezVous', group: 'Collaborer', label: 'Rendez-vous', to: '/app/rendez-vous', icon: <CalendarDays className="h-4 w-4" /> },
    { key: 'equipe', group: 'Collaborer', label: 'Équipe', to: '/app/equipe', icon: <UsersRound className="h-4 w-4" /> },
    { key: 'notifications', group: 'Collaborer', label: 'Notifications', to: '/app/notifications', icon: <Bell className="h-4 w-4" /> },
    { key: 'prestataires', group: 'Réseau', label: 'Prestataires', to: '/app/prestataires', icon: <Network className="h-4 w-4" /> },
    { key: 'devis', group: 'Compte', label: 'Devis', to: '/app/devis', icon: <ClipboardList className="h-4 w-4" /> },
  ]

  for (const def of optional) {
    if (def.key === 'missions' ? access.missions : def.key === 'besoins' ? access.needs : modules[def.key]) items.push({ group: def.group, label: def.label, to: def.to as any, icon: def.icon, badge: def.badge })
  }

  items.push({ group: 'Réseau', label: 'Espace métier', to: '/app/espace-metier' as any, icon: <Building2 className="h-4 w-4" /> })

  if (access.subscription) items.push({ group: 'Compte', label: 'Abonnement', to: '/app/mon-abonnement-besoins' as any, icon: <RefreshCcw className="h-4 w-4" /> })
  return [...items, profile]
}


/** Account Manager : d'abord le travail du jour, puis le suivi des clients étape par étape, puis le reste. */
/** Commercial terrain : ses disponibilités, les rendez-vous que le CRM lui confie, la carte. */
function buildCommercialNav(): NavItem[] {
  return [
    { group: 'Mon activité', label: 'Tableau de bord', to: '/commercial' as any, icon: <LayoutDashboard className="h-4 w-4" /> },
    { group: 'Mon activité', label: 'Dossiers clients', to: '/commercial/dossiers' as any, icon: <FolderOpen className="h-4 w-4" /> },
    { group: 'Mon activité', label: 'Mes rendez-vous', to: '/commercial/rendez-vous' as any, icon: <CalendarCheck2 className="h-4 w-4" /> },
    { group: 'Mon activité', label: 'Mes tâches', to: '/commercial/taches' as any, icon: <ListTodo className="h-4 w-4" /> },
    { group: 'Mon activité', label: 'Mes clients', to: '/commercial/clients' as any, icon: <Building2 className="h-4 w-4" /> },
    { group: 'Mon activité', label: 'Présentation SaaS', to: '/commercial/presentation-saas' as any, icon: <Presentation className="h-4 w-4" /> },
    { group: 'Mon activité', label: 'Ma performance', to: '/commercial/performance' as any, icon: <LineChart className="h-4 w-4" /> },
    { group: 'Mon compte', label: 'Mes disponibilités', to: '/commercial/disponibilites' as any, icon: <CalendarDays className="h-4 w-4" /> },
    { group: 'Mon compte', label: 'Mon profil', to: '/mon-profil' as any, icon: <UserRound className="h-4 w-4" /> },
  ]
}

/** Responsable de pôle et expert : même espace, l'expert ne voit que son propre travail. */
function buildPoleNav(lead: boolean): NavItem[] {
  const item = (label: string, path: string, icon: ReactNode, group = 'Mon travail'): NavItem => ({ group, label, to: `/pole${path}` as any, icon })
  const icon = 'h-4 w-4'
  return [
    item('Tableau de bord', '', <LayoutDashboard className={icon} />),
    item(lead ? 'Missions' : 'Mes missions', '/missions', <Briefcase className={icon} />),
    lead ? item('Mon équipe', '/equipe', <UsersRound className={icon} />) : item('Mes tâches', '/taches', <ListTodo className={icon} />),
    item(lead ? 'Planning' : 'Mon planning', '/planning', <CalendarDays className={icon} />),
    item(lead ? 'Propositions' : 'Mes propositions', '/propositions', <Presentation className={icon} />, 'Production'),
    item(lead ? 'Livrables' : 'Mes livrables', '/livrables', <FolderOpen className={icon} />, 'Production'),
    ...(lead ? [item('Validations', '/validations', <BadgeCheck className={icon} />, 'Production'), item('Performance', '/performance', <LineChart className={icon} />, 'Production')] : []),
    item('Notifications', '/notifications', <Bell className={icon} />, 'Mon compte'),
    { group: 'Mon compte', label: 'Mon profil', to: '/mon-profil' as any, icon: <UserRound className={icon} /> },
  ]
}

function buildConciergeNav(): NavItem[] {
  return [
    { group: 'Mon travail', label: 'Accueil', to: '/account-manager' as any, icon: <LayoutDashboard className="h-4 w-4" /> },
    { group: 'Mon travail', label: 'Dossiers clients', to: '/account-manager/dossiers' as any, icon: <FolderOpen className="h-4 w-4" /> },
    { group: 'Mon travail', label: 'Mes entreprises', to: '/account-manager/entreprises' as any, icon: <Building2 className="h-4 w-4" /> },
    { group: 'Mon travail', label: 'Rendez-vous', to: '/account-manager/rendez-vous' as any, icon: <CalendarDays className="h-4 w-4" /> },
    { group: 'Mon travail', label: 'Messages', to: '/account-manager/messages' as any, icon: <MessageSquare className="h-4 w-4" /> },
    { group: 'Mon équipe', label: 'Progression', to: '/account-manager/equipe' as any, icon: <Activity className="h-4 w-4" /> },
    { group: 'Mon équipe', label: 'Tâches de l’équipe', to: '/account-manager/taches' as any, icon: <ListTodo className="h-4 w-4" /> },
    { group: 'Suivi des clients', label: 'Diagnostics', to: '/account-manager/diagnostics' as any, icon: <Gauge className="h-4 w-4" /> },
    { group: 'Suivi des clients', label: 'Propositions', to: '/account-manager/suivi-commercial' as any, icon: <BarChart3 className="h-4 w-4" /> },
    { group: 'Expertise', label: 'Pôles d’expertise', to: '/account-manager/poles' as any, icon: <UsersRound className="h-4 w-4" /> },
    { group: 'Expertise', label: 'Gestion des missions', to: '/account-manager/missions' as any, icon: <Briefcase className="h-4 w-4" /> },
    { group: 'Suivi des clients', label: 'Besoins', to: '/account-manager/besoins' as any, icon: <Inbox className="h-4 w-4" /> },
    { group: 'Suivi des clients', label: 'Documents', to: '/account-manager/documents' as any, icon: <FileText className="h-4 w-4" /> },
    { group: 'Autres', label: 'Prestataires', to: '/account-manager/prestataires' as any, icon: <Network className="h-4 w-4" /> },
    { group: 'Autres', label: 'Mon équipe', to: '/organisation' as any, icon: <UsersRound className="h-4 w-4" /> },
  ]
}

/** Navigation de l'organisation : uniquement les services, équipes et outils du périmètre de l'utilisateur. */
function buildOrgNav(me: OrgMe | null, user: AuthUser | null): NavItem[] {
  if (!me) return []
  const has = (perm: string) => me.permissions.includes(perm)
  const items: NavItem[] = []
  const adminGroup = me.position.level === 'pdg' ? 'Direction' : 'Administration'
  if (me.position.level === 'pdg') items.push({ group: 'Direction', label: 'Vue d’ensemble', to: '/organisation' as any, icon: <LayoutDashboard className="h-4 w-4" /> })
  if (user?.role === 'admin') items.push({ group: adminGroup, label: 'Comptes & accès', to: '/organisation/comptes' as any, icon: <UserRoundCog className="h-4 w-4" /> })
  if (has('members.view')) items.push({ group: adminGroup, label: 'Membres', to: '/organisation/membres' as any, icon: <UsersRound className="h-4 w-4" /> })
  if (has('settings.manage')) items.push({ group: adminGroup, label: 'Permissions par niveau', to: '/organisation/permissions' as any, icon: <BadgeCheck className="h-4 w-4" /> })
  for (const department of me.departments) {
    if (has('department.view')) items.push({ group: department.name, label: 'Tableau de bord', to: `/organisation/services/${department.id}` as any, icon: <BarChart3 className="h-4 w-4" /> })
    for (const team of department.teams) items.push({ group: department.name, label: team.name, to: `/organisation/equipes/${team.id}` as any, icon: TEAM_ICONS[team.id] ?? <UsersRound className="h-4 w-4" /> })
    if (department.id === 'marketing' && has('strategies.view')) items.push({ group: department.name, label: 'Plans & objectifs', to: '/organisation/strategies' as any, icon: <LineChart className="h-4 w-4" /> })
  }
  items.push({ group: 'Mon travail', label: me.position.level === 'pdg' ? 'Toutes les tâches' : 'Mes tâches', to: '/organisation/taches' as any, icon: <ClipboardList className="h-4 w-4" /> })
  if (user?.crmAccess) items.push({ group: 'Outils', label: 'CRM', to: '/crm' as any, icon: <PhoneCall className="h-4 w-4" /> })
  if (user?.role === 'concierge') items.push({ group: 'Outils', label: 'Espace Account Manager', to: '/account-manager' as any, icon: <Briefcase className="h-4 w-4" /> })
  if (canAccessSalesPresentation(user)) items.push({ group: 'Outils', label: 'Sales Presentation', to: '/sales-presentation' as any, icon: <Presentation className="h-4 w-4" /> })
  if (me.position.level === 'pdg') items.push({ group: 'Outils', label: 'Back-office clients', to: '/admin' as any, icon: <Building2 className="h-4 w-4" /> })
  return items
}

const TEAM_ICONS: Record<string, ReactNode> = {
  'dev-ai': <Activity className="h-4 w-4" />,
  community: <MessageSquare className="h-4 w-4" />,
  design: <FileText className="h-4 w-4" />,
  strategies: <Gauge className="h-4 w-4" />,
  teleprospection: <PhoneCall className="h-4 w-4" />,
  'account-manager': <Briefcase className="h-4 w-4" />,
}

/** Groupe replié en bas du menu : pages encore basées sur des données de démonstration. */
const PREVIEW_GROUP = 'En préparation'

function buildAdminNav(): NavItem[] {
  return [
    { group: 'Organisation', label: 'Vue d’ensemble', to: '/organisation' as any, icon: <Network className="h-4 w-4" /> },
    { group: 'Organisation', label: 'Comptes & accès', to: '/organisation/comptes' as any, icon: <UserRoundCog className="h-4 w-4" /> },
    { group: 'Pilotage', label: 'Back-office', to: '/admin', icon: <LayoutDashboard className="h-4 w-4" /> },
    { group: 'Pilotage', label: 'Sales Presentation', to: '/sales-presentation' as any, icon: <Presentation className="h-4 w-4" /> },
    { group: 'Pilotage', label: 'CRM', to: '/crm' as any, icon: <PhoneCall className="h-4 w-4" /> },
    { group: 'Clients', label: 'Dossiers clients', to: '/admin/dossiers' as any, icon: <FolderOpen className="h-4 w-4" /> },
    { group: 'Clients', label: 'Inscriptions', to: '/admin/inscriptions' as any, icon: <ClipboardCheck className="h-4 w-4" /> },
    { group: 'Clients', label: 'Clients & accès', to: '/admin/clients', icon: <Building2 className="h-4 w-4" /> },
    { group: 'Clients', label: 'Diagnostics', to: '/admin/diagnostics/reel' as any, icon: <Gauge className="h-4 w-4" /> },
    { group: 'Clients', label: 'Questionnaires', to: '/admin/questionnaires' as any, icon: <ClipboardList className="h-4 w-4" /> },
    { group: 'Commercial', label: 'Offres', to: '/admin/offres' as any, icon: <Receipt className="h-4 w-4" /> },
    { group: 'Commercial', label: 'Abonnements Besoins', to: '/admin/abonnements' as any, icon: <RefreshCcw className="h-4 w-4" /> },
    { group: 'Commercial', label: 'Besoins', to: '/admin/besoins', icon: <Inbox className="h-4 w-4" /> },
    { group: 'Expertise', label: 'Pôles d’expertise', to: '/admin/poles' as any, icon: <UsersRound className="h-4 w-4" /> },
    { group: 'Expertise', label: 'Gestion des missions', to: '/admin/missions' as any, icon: <Briefcase className="h-4 w-4" /> },
    { group: 'Équipe', label: 'Account Managers', to: '/admin/account-managers' as any, icon: <UserRoundCog className="h-4 w-4" /> },
    { group: 'Équipe', label: 'Grille STARTER', to: '/admin/grille', icon: <ClipboardList className="h-4 w-4" /> },
    { group: PREVIEW_GROUP, label: 'Pipeline', to: '/admin/pipeline', icon: <BarChart3 className="h-4 w-4" /> },
    { group: PREVIEW_GROUP, label: 'Relances', to: '/admin/relances', icon: <Bell className="h-4 w-4" /> },
    { group: PREVIEW_GROUP, label: 'Qualification', to: '/admin/qualification', icon: <MessageSquare className="h-4 w-4" /> },
    { group: PREVIEW_GROUP, label: 'Prestataires', to: '/admin/prestataires', icon: <Network className="h-4 w-4" /> },
    { group: PREVIEW_GROUP, label: 'Quotas', to: '/admin/quotas', icon: <LineChart className="h-4 w-4" /> },
    { group: PREVIEW_GROUP, label: 'Autoévaluations', to: '/admin/diagnostics-auto', icon: <FileText className="h-4 w-4" /> },
    { group: PREVIEW_GROUP, label: 'Diagnostics internes', to: '/admin/diagnostics', icon: <ClipboardList className="h-4 w-4" /> },
  ]
}

/** Navigation CRM : chaque entrée n'apparaît que si le serveur accorde la permission correspondante. */
function buildCrmNav(perms: string[], isAdmin: boolean, userId?: string, salesAccess = false): NavItem[] {
  const has = (p: string) => perms.includes(p)
  const items: Array<NavItem & { perm?: string }> = [
    { group: 'Organisation', label: 'Mon équipe', to: '/organisation' as any, icon: <Network className="h-4 w-4" /> },
    { group: 'Pilotage', label: 'Tableau de bord', to: '/crm' as any, icon: <LayoutDashboard className="h-4 w-4" />, perm: 'dashboard.view' },
    { group: 'Équipe', label: 'Utilisateurs', to: '/crm/utilisateurs' as any, icon: <UsersRound className="h-4 w-4" />, perm: 'users.manage' },
    { group: 'Équipe', label: 'Agents', to: '/crm/agents' as any, icon: <UserRoundCog className="h-4 w-4" />, perm: 'agents.view' },
    ...(!isAdmin && userId ? [{ group: 'Équipe', label: 'Ma performance', to: `/crm/agents/${userId}` as any, icon: <Activity className="h-4 w-4" />, perm: 'reports.view' }] : []),
    { group: 'Données', label: 'Bases de contacts', to: '/crm/bases' as any, icon: <Database className="h-4 w-4" />, perm: 'contacts.view' },
    { group: 'Données', label: 'Contacts', to: '/crm/contacts' as any, icon: <ContactIcon className="h-4 w-4" />, perm: 'contacts.view' },
    ...(!isAdmin ? [{ group: 'Activité', label: 'Mes tâches', to: '/crm/taches' as any, icon: <ListTodo className="h-4 w-4" /> }] : []),
    { group: 'Activité', label: 'Dossiers clients', to: '/crm/dossiers' as any, icon: <FolderOpen className="h-4 w-4" /> },
    { group: 'Activité', label: 'Appels', to: '/crm/appels' as any, icon: <PhoneCall className="h-4 w-4" />, perm: 'contacts.view' },
    { group: 'Activité', label: 'Rendez-vous', to: '/crm/rendez-vous' as any, icon: <CalendarDays className="h-4 w-4" />, perm: 'appointments.view' },
    { group: 'Activité', label: 'Carte géographique', to: '/crm/carte' as any, icon: <MapPinned className="h-4 w-4" />, perm: 'map.view' },
    { group: 'Développement', label: 'Campagnes', to: '/crm/campagnes' as any, icon: <Megaphone className="h-4 w-4" />, perm: 'campaigns.view' },
    { group: 'Développement', label: 'Rapports', to: '/crm/rapports' as any, icon: <LineChart className="h-4 w-4" />, perm: 'reports.view' },
    ...(salesAccess ? [{ group: 'Développement', label: 'Sales Presentation', to: '/sales-presentation' as any, icon: <Presentation className="h-4 w-4" /> }] : []),
    { group: 'Compte', label: 'Notifications', to: '/crm/notifications' as any, icon: <Bell className="h-4 w-4" /> },
    { group: 'Compte', label: 'Réglages', to: '/crm/reglages' as any, icon: <Settings className="h-4 w-4" />, perm: 'settings.manage' },
    ...(isAdmin ? [{ group: 'Compte', label: 'Administration ALLNEEDS', to: '/admin' as any, icon: <Home className="h-4 w-4" /> }] : []),
  ]
  return items.filter((i) => !i.perm || has(i.perm)).map(({ perm: _perm, ...rest }) => rest)
}

/** Studio IA et sites web : mêmes entrées dans tous les espaces, selon les droits renvoyés par le serveur. */
function withProjectTools(nav: NavItem[], user: AuthUser | null, { studio = true }: { studio?: boolean } = {}): NavItem[] {
  const tools = user?.tools
  if (!tools) return nav
  const group = 'Studio & sites web'
  const items: NavItem[] = []
  // Studio IA n'apparaît pas dans l'espace CRM.
  if (tools.studio && studio) items.push({ group, label: 'Studio IA', to: '/studio-ia' as any, icon: <Sparkles className="h-4 w-4" /> })
  if (tools.websiteAdmin) items.push({ group, label: 'Demandes de sites', to: '/admin/sites-web' as any, icon: <Globe2 className="h-4 w-4" /> })
  if (tools.websites) {
    items.push({ group, label: 'Créer un site', to: '/sites-web/nouveau' as any, icon: <Plus className="h-4 w-4" /> })
    if (!tools.websiteAdmin) items.push({ group, label: 'Mes sites', to: '/sites-web/mes-sites' as any, icon: <Globe2 className="h-4 w-4" /> })
  }
  if (tools.developer) items.push({ group, label: 'Mes sites à réaliser', to: '/developpeur/sites-web' as any, icon: <Hammer className="h-4 w-4" /> })
  const preview = nav.findIndex((item) => item.group === PREVIEW_GROUP)
  return preview < 0 ? [...nav, ...items] : [...nav.slice(0, preview), ...items, ...nav.slice(preview)]
}

/* ------------------------------------------------------------------ */
/* App shell                                                           */
/* ------------------------------------------------------------------ */

const VARIANT_META = {
  org: { label: 'Organisation', badge: 'Organisation', palette: 'bordeaux' },
  admin: { label: 'Administration', badge: 'Admin', palette: 'bordeaux' },
  concierge: { label: 'Account Manager', badge: 'Account Manager', palette: 'bordeaux' },
  crm: { label: 'CRM', badge: 'CRM', palette: 'bordeaux' },
  commercial: { label: 'Commercial', badge: 'Commercial', palette: 'bordeaux' },
  pole: { label: 'Pôle d’expertise', badge: 'Pôle d’expertise', palette: 'bordeaux' },
  client: { label: 'Espace client', badge: 'Client', palette: 'bordeaux' },
} as const

function TODAY_LABEL() {
  const lang = (() => { try { return window.localStorage.getItem('allneeds-lang') === 'en' ? 'en-GB' : 'fr-FR' } catch { return 'fr-FR' } })()
  return new Date().toLocaleDateString(lang, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
}

function readCollapsed() {
  try {
    /* V60 : rail d’icônes flottant par défaut (une seule fois, ensuite le choix est respecté). */
    if (window.localStorage.getItem('an-sidebar-v60') !== '1') {
      window.localStorage.setItem('an-sidebar-v60', '1')
      return true
    }
    return window.localStorage.getItem('an-sidebar-collapsed') === '1'
  } catch {
    return false
  }
}

export function AppShell({
  children,
  variant,
}: {
  children: ReactNode
  variant: 'client' | 'admin' | 'concierge' | 'crm' | 'org' | 'commercial' | 'pole'
}) {
  const { state, user } = useDemo()
  const crm = useCrmOptional()
  const org = useOrgOptional()
  const auth = useAuth()
  const navigate = useNavigate()
  const pathname = useRouterState({ select: (s) => s.location.pathname })
  const [mobileNavOpen, setMobileNavOpen] = useState(false)
  const [collapsed, setCollapsed] = useState(readCollapsed)
  const [paletteOpen, setPaletteOpen] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)
  const meta = VARIANT_META[variant]
  const theme = useWorkspaceTheme(meta.palette)
  const [themeOpen, setThemeOpen] = useState(false)
  const { access } = useJourney()
  const { items: notices, setItems: setNotices } = useNotices<JourneyNotice>(auth.status === 'authenticated', pathname)
  const markRead = useCallback((id: string) => setNotices((rows) => rows.map((row) => (row.id === id ? { ...row, readAt: new Date().toISOString() } : row))), [setNotices])

  const displayUser = auth.status === 'authenticated' && auth.user ? {
    ...user,
    id: auth.user.id,
    name: auth.user.name,
    email: auth.user.email,
    avatarUrl: auth.user.avatarUrl ?? null,
    roleLabel: auth.user.role === 'admin' ? 'PDG' : auth.user.role === 'staff' ? (org?.me?.position.levelLabel ?? 'Équipe interne') : auth.user.role === 'concierge' ? 'Account Manager' : auth.user.role === 'agent' || auth.user.role === 'crm' ? 'Agent CRM' : auth.user.role === 'sales' ? 'Commercial' : auth.user.role === 'responsable_pole' ? 'Responsable de pôle' : auth.user.role === 'employe_pole' ? 'Expert' : auth.user.role === 'manager' ? 'Responsable' : auth.user.role === 'collaborateur' ? 'Collaborateur' : user.roleLabel,
  } : user

  const unread = auth.status === 'authenticated' ? 0 : state.threads.reduce((acc, t) => acc + t.unread, 0)
  const pendingDocs = auth.status === 'authenticated' ? 0 : state.documents.filter((d) => d.status !== 'valide').length
  const clientOrg = auth.status === 'authenticated' ? auth.user?.organization : state.orgs.find((org) => org.id === user.orgId)
  const modules = clientModules(auth.user?.organization ?? null)
  const nav = withProjectTools(variant === 'org' ? buildOrgNav(org?.me ?? null, auth.user) : variant === 'crm' ? buildCrmNav(crm?.me?.permissions ?? [], Boolean(crm?.me?.isAdmin), crm?.me?.user.id, canAccessSalesPresentation(auth.user)) : variant === 'admin' ? buildAdminNav() : variant === 'concierge' ? buildConciergeNav() : variant === 'commercial' ? buildCommercialNav() : variant === 'pole' ? buildPoleNav(auth.user?.role === 'responsable_pole') : buildClientNav(modules, unread, pendingDocs, access), auth.user, { studio: variant !== 'crm' && variant !== 'commercial' })
  const current = [...nav].sort((a, b) => String(b.to).length - String(a.to).length).find((item) => {
    const to = String(item.to).replace(/\/$/, '')
    return pathname === to || pathname === `${to}/` || (to.split('/').length > 2 && pathname.startsWith(`${to}/`))
  })

  useEffect(() => {
    try {
      window.localStorage.setItem('an-sidebar-collapsed', collapsed ? '1' : '0')
    } catch {
      /* stockage indisponible */
    }
  }, [collapsed])

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        setPaletteOpen((open) => !open)
      }
      if (event.key === 'Escape') {
        setPaletteOpen(false)
        setMenuOpen(false)
        setMobileNavOpen(false)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  useEffect(() => {
    setMobileNavOpen(false)
    setMenuOpen(false)
  }, [pathname])

  const logout = () => {
    void auth.logout().catch(() => undefined)
    void navigate({ to: '/' })
  }

  const subtitle = variant === 'commercial' ? 'Rendez-vous sur le terrain' : variant === 'pole' ? 'Missions des clients ALLNEEDS' : variant === 'org' ? (org?.me?.position.levelLabel ?? 'Organisation') : variant === 'crm' ? (crm?.me?.crmName ?? 'CRM') : variant === 'admin' ? 'Pilotage ALLNEEDS' : variant === 'concierge' ? 'Entreprises attribuées' : clientOrg ? `${clientOrg.sector ?? 'Entreprise'} · accès sécurisé` : 'Votre espace ALLNEEDS'
  const orgName = variant === 'client' ? (clientOrg?.name ?? 'Espace client') : null
  const profilePath = variant === 'client' ? '/app/parametres' : '/mon-profil'

  return (
    <div
      className={cn('an-shell', `workspace-${variant}`, collapsed && 'is-collapsed')}
      data-mode={theme.dark ? 'dark' : 'light'}
      data-palette={theme.palette.id}
      style={{ ['--an-accent' as string]: theme.palette.accent, ['--an-accent-2' as string]: theme.palette.accent2, colorScheme: theme.dark ? 'dark' : 'light' }}
    >
      <div className="an-shell-sidebar-wrap">
        <aside className="an-sidebar" aria-label="Barre latérale">
          <SidebarContent
            nav={nav}
            meta={meta}
            collapsed={collapsed}
            orgName={orgName}
            user={displayUser}
            profilePath={profilePath}
            onLogout={logout}
            onToggle={() => setCollapsed((c) => !c)}
            onNavigate={() => setMobileNavOpen(false)}
          />
        </aside>
      </div>

      {mobileNavOpen ? (
        <div className="an-drawer-backdrop" onClick={() => setMobileNavOpen(false)}>
          <aside className="an-sidebar an-drawer" onClick={(event) => event.stopPropagation()}>
            <SidebarContent nav={nav} meta={meta} collapsed={false} orgName={orgName} user={displayUser} profilePath={profilePath} onLogout={logout} onNavigate={() => setMobileNavOpen(false)} onClose={() => setMobileNavOpen(false)} />
          </aside>
        </div>
      ) : null}

      <div className="an-shell-main">
        <header className="an-topbar">
          <div className="flex min-w-0 items-center gap-3">
            <button type="button" onClick={() => setMobileNavOpen(true)} aria-label="Ouvrir le menu" className="an-icon-btn an-mobile-only shrink-0">
              <Menu size={18} />
            </button>
            <div className="min-w-0">
              <p className="an-topbar-date truncate">{TODAY_LABEL()}</p>
              <p className="an-crumb truncate">
                <span>{meta.label}</span>
                <ChevronRight size={13} />
                <b>{current?.label ?? (pathname === profilePath ? 'Mon profil' : 'Espace')}</b>
              </p>
              <p className="an-topbar-sub truncate">{orgName ?? subtitle}</p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2">
            <LanguageSwitch className="hidden sm:inline-flex" />
            <div className="relative">
              <button type="button" onClick={() => setThemeOpen((o) => !o)} className="an-icon-btn" aria-label="Changer le thème" aria-expanded={themeOpen} title="Thème">
                {theme.dark ? <Moon size={17} /> : <Palette size={17} />}
              </button>
              {themeOpen ? (
                <>
                  <div className="fixed inset-0 z-40" onClick={() => setThemeOpen(false)} />
                  <ThemeMenu theme={theme} />
                </>
              ) : null}
            </div>

            <button type="button" onClick={() => setPaletteOpen(true)} className="an-search-trigger" aria-label="Rechercher une page">
              <Search size={15} />
              <span className="hidden md:inline">Rechercher…</span>
              <kbd className="hidden md:inline">Ctrl K</kbd>
            </button>

            {/* Une seule cloche : parcours clients, CRM et Sites web y sont réunis */}
            <ProjectBell notices={notices} onRead={markRead} extra={variant === 'crm' ? { label: 'Notifications CRM', unread: crm?.me?.unread ?? 0, to: '/crm/notifications' } : undefined} />

            {variant === 'client' && modules.messages ? (
              <Link to="/app/messages" className="an-icon-btn relative" aria-label="Messages">
                <MessageSquare size={17} />
                {unread > 0 ? <span className="absolute right-2 top-2 h-2 w-2 rounded-full bg-red-500 ring-2 ring-white" /> : null}
              </Link>
            ) : null}

            <div className="relative">
              <button type="button" onClick={() => setMenuOpen((o) => !o)} className="an-user-trigger" aria-expanded={menuOpen} aria-haspopup="menu">
                <Avatar name={displayUser.name} src={(displayUser as { avatarUrl?: string | null }).avatarUrl} size="sm" />
                <span className="hidden text-left leading-tight md:block">
                  <span className="block text-xs font-semibold text-ink-900">{displayUser.name}</span>
                  <span className="block text-[0.68rem] text-ink-500">{displayUser.roleLabel}</span>
                </span>
                <ChevronDown size={14} className="hidden text-ink-400 md:block" />
              </button>
              {menuOpen ? (
                <>
                  <div className="fixed inset-0 z-40" onClick={() => setMenuOpen(false)} />
                  <div role="menu" className="an-menu">
                    <div className="border-b border-ink-100 px-3 pb-3 pt-2">
                      <p className="truncate text-sm font-semibold text-ink-950">{displayUser.name}</p>
                      <p className="truncate text-xs text-ink-500">{displayUser.email}</p>
                      <span className="an-role-chip mt-2">{meta.badge}</span>
                    </div>
                    <div className="flex items-center justify-between px-3 py-2 sm:hidden"><span className="text-xs font-semibold text-ink-500">Langue</span><LanguageSwitch /></div>
                    <Link to="/" role="menuitem" className="an-menu-item"><Home size={15} />Site public</Link>
                    <Link to={profilePath as never} role="menuitem" className="an-menu-item"><UserRound size={15} />Mon profil</Link>
                    <button type="button" role="menuitem" onClick={logout} className="an-menu-item text-red-600"><LogOut size={15} />Se déconnecter</button>
                  </div>
                </>
              ) : null}
            </div>
          </div>
        </header>

        <main className="an-main">{children}</main>
      </div>

      <AssignmentPopup notices={notices} role={auth.user?.role} onRead={markRead} />
      {paletteOpen ? <CommandPalette items={nav} onClose={() => setPaletteOpen(false)} /> : null}
    </div>
  )
}

function SidebarContent({
  nav,
  meta,
  collapsed,
  orgName,
  user,
  profilePath,
  onLogout,
  onToggle,
  onNavigate,
  onClose,
}: {
  nav: NavItem[]
  meta: (typeof VARIANT_META)[keyof typeof VARIANT_META]
  collapsed: boolean
  orgName: string | null
  user: { name: string; email?: string; roleLabel: string; avatarUrl?: string | null }
  profilePath: string
  onLogout: () => void
  onToggle?: () => void
  onNavigate: () => void
  onClose?: () => void
}) {
  return (
    <>
      <div className="an-sidebar-head">
        <Link to="/" className="flex min-w-0 items-center gap-2.5" onClick={onNavigate}>
          <span className="an-logo-mark"><img src="/allneeds-icon.svg" alt="" /></span>
          {!collapsed ? (
            <span className="min-w-0 leading-none">
              <span className="an-logo-text">all<em>needs</em></span>
              <span className="an-logo-sub">{meta.label}</span>
            </span>
          ) : null}
        </Link>
        {onClose ? <button type="button" onClick={onClose} className="an-side-icon" aria-label="Fermer le menu"><X size={17} /></button> : null}
      </div>

      {orgName && !collapsed ? (
        <div className="an-org-card">
          <span>{orgName.slice(0, 1).toUpperCase()}</span>
          <div className="min-w-0"><b className="truncate">{orgName}</b><small>Organisation</small></div>
        </div>
      ) : null}

      <WorkspaceNavigation items={nav} collapsed={collapsed} onNavigate={onNavigate} />

      <div className="an-sidebar-foot">
        {!collapsed ? (
          <div className="an-side-user">
            <Link to={profilePath as never} onClick={onNavigate} className="an-side-user-link" title="Mon profil">
              <Avatar name={user.name} src={user.avatarUrl} size="sm" />
              <div className="min-w-0 flex-1"><b className="truncate">{user.name}</b><small className="truncate">{user.roleLabel}</small></div>
            </Link>
            <button type="button" onClick={onLogout} className="an-side-icon" title="Se déconnecter" aria-label="Se déconnecter"><LogOut size={15} /></button>
          </div>
        ) : (
          <button type="button" onClick={onLogout} className="an-side-icon mx-auto" title="Se déconnecter" aria-label="Se déconnecter"><LogOut size={16} /></button>
        )}
        {onToggle ? (
          <button type="button" onClick={onToggle} className="an-collapse-btn" aria-label={collapsed ? 'Déplier la barre latérale' : 'Replier la barre latérale'}>
            {collapsed ? <PanelLeftOpen size={16} /> : <><PanelLeftClose size={16} /><span>Replier</span></>}
          </button>
        ) : null}
      </div>
    </>
  )
}

function NavLinkItem({ item, collapsed, exact, onNavigate }: { item: NavItem; collapsed: boolean; exact: boolean; onNavigate: () => void }) {
  if (item.disabled) {
    return (
      <div title={item.disabledHint} className="an-nav-link is-disabled">
        <span className="an-nav-icon">{item.icon}</span>
        {!collapsed ? <span className="truncate">{item.label}</span> : null}
      </div>
    )
  }
  return (
    <Link
      to={item.to}
      onClick={onNavigate}
      title={collapsed ? item.label : undefined}
      className="an-nav-link"
      activeOptions={{ exact }}
      activeProps={{ className: 'is-active' }}
    >
      <span className="an-nav-icon">{item.icon}</span>
      {!collapsed ? <span className="flex-1 truncate">{item.label}</span> : null}
      {item.badge && !collapsed ? <span className="an-nav-badge">{item.badge}</span> : null}
    </Link>
  )
}

function WorkspaceNavigation({ items, collapsed, onNavigate }: { items: NavItem[]; collapsed: boolean; onNavigate: () => void }) {
  const pathname = useRouterState({ select: (s) => s.location.pathname })
  const main = items.filter((item) => item.group !== PREVIEW_GROUP)
  const preview = items.filter((item) => item.group === PREVIEW_GROUP)
  const previewActive = preview.some((item) => pathname === String(item.to) || pathname.startsWith(`${String(item.to)}/`) && !main.some((m) => pathname.startsWith(String(m.to)) && String(m.to).length > String(item.to).length))
  const groups = [...new Set(main.map((item) => item.group))]
  // Un lien qui est le préfixe d’un autre (ex. /admin, /admin/diagnostics) n’est actif que sur sa page exacte.
  const isExact = (item: NavItem) => items.some((other) => other !== item && String(other.to).startsWith(`${String(item.to).replace(/\/$/, '')}/`))
  return <nav aria-label="Navigation de l’espace" className="an-nav">
    {groups.map((group) => (
      <div key={group}>
        {collapsed ? <hr className="an-nav-sep" /> : <p className="an-nav-group">{group}</p>}
        {main.filter((item) => item.group === group).map((item) => <NavLinkItem key={String(item.to)} item={item} collapsed={collapsed} exact={isExact(item)} onNavigate={onNavigate} />)}
      </div>
    ))}
    {preview.length && !collapsed ? (
      <details className="an-nav-preview" open={previewActive || undefined}>
        <summary>
          <span>{PREVIEW_GROUP}</span>
          <ChevronDown size={14} />
        </summary>
        <p className="an-nav-preview-note">Pages de démonstration, pas encore reliées aux données réelles.</p>
        {preview.map((item) => <NavLinkItem key={String(item.to)} item={item} collapsed={false} exact={isExact(item)} onNavigate={onNavigate} />)}
      </details>
    ) : null}
  </nav>
}

function ThemeMenu({ theme }: { theme: ReturnType<typeof useWorkspaceTheme> }) {
  const modes: Array<{ id: ThemeMode; label: string; icon: ReactNode }> = [
    { id: 'light', label: 'Clair', icon: <Sun size={15} /> },
    { id: 'dark', label: 'Sombre', icon: <Moon size={15} /> },
    { id: 'auto', label: 'Auto', icon: <Monitor size={15} /> },
  ]
  return (
    <div role="dialog" aria-label="Thème" className="an-menu an-theme-menu">
      <p className="an-theme-label">Apparence</p>
      <div className="an-theme-modes">
        {modes.map((m) => (
          <button key={m.id} type="button" onClick={() => theme.setMode(m.id)} className={cn(theme.mode === m.id && 'is-on')} aria-pressed={theme.mode === m.id}>
            {m.icon}{m.label}
          </button>
        ))}
      </div>
      <p className="an-theme-label">Couleur</p>
      <div className="an-theme-swatches">
        {THEMES.map((t) => (
          <button key={t.id} type="button" onClick={() => theme.setPalette(t.id)} aria-pressed={theme.palette.id === t.id} className={cn(theme.palette.id === t.id && 'is-on')} title={t.label}>
            <span style={{ background: `linear-gradient(135deg, ${t.accent}, ${t.accent2})` }}>{theme.palette.id === t.id ? <Check size={14} /> : null}</span>
            <small>{t.label}</small>
          </button>
        ))}
      </div>
    </div>
  )
}

function CommandPalette({ items, onClose }: { items: NavItem[]; onClose: () => void }) {
  const navigate = useNavigate()
  const [query, setQuery] = useState('')
  const [active, setActive] = useState(0)
  const q = query.trim().toLowerCase()
  const results = items.filter((item) => !item.disabled && (!q || `${item.label} ${item.group}`.toLowerCase().includes(q)))

  const go = (item?: NavItem) => {
    if (!item) return
    onClose()
    void navigate({ to: item.to as any })
  }

  return (
    <div className="an-palette-backdrop" onClick={onClose}>
      <div className="an-palette" role="dialog" aria-label="Recherche rapide" onClick={(event) => event.stopPropagation()}>
        <div className="flex items-center gap-3 border-b border-ink-100 px-4">
          <Search size={17} className="text-ink-400" />
          <input
            autoFocus
            value={query}
            onChange={(event) => { setQuery(event.target.value); setActive(0) }}
            onKeyDown={(event) => {
              if (event.key === 'ArrowDown') { event.preventDefault(); setActive((a) => Math.min(results.length - 1, a + 1)) }
              if (event.key === 'ArrowUp') { event.preventDefault(); setActive((a) => Math.max(0, a - 1)) }
              if (event.key === 'Enter') go(results[active])
            }}
            placeholder="Aller à une page…"
            className="h-14 flex-1 bg-transparent text-[0.95rem] text-ink-900 outline-none placeholder:text-ink-400"
          />
          <kbd className="an-kbd">Échap</kbd>
        </div>
        <ul className="max-h-[50vh] overflow-y-auto p-2">
          {results.map((item, index) => (
            <li key={String(item.to)}>
              <button type="button" onMouseEnter={() => setActive(index)} onClick={() => go(item)} className={cn('an-palette-item', index === active && 'is-active')}>
                <span className="an-palette-icon">{item.icon}</span>
                <span className="flex-1 text-left">{item.label}</span>
                <small>{item.group}</small>
              </button>
            </li>
          ))}
          {results.length === 0 ? <li className="px-3 py-8 text-center text-sm text-ink-500">Aucune page ne correspond à « {query} ».</li> : null}
        </ul>
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Page header (used inside app + admin)                               */
/* ------------------------------------------------------------------ */

export function PageHeader({
  eyebrow,
  title,
  description,
  actions,
  className,
}: {
  eyebrow?: string
  title: string
  description?: ReactNode
  actions?: ReactNode
  className?: string
}) {
  return (
    <section className={cn('an-page-header an-hero-banner mb-6', className)}>
      <div className="an-hero-layout relative z-[1] flex flex-wrap items-end justify-between gap-5">
        <HeroLogo />
        <div className="an-hero-copy min-w-0 max-w-3xl">
          {eyebrow ? <span className="an-hero-chip"><Sparkles size={12} />{eyebrow}</span> : null}
          <h1 className="mt-3.5 font-display text-2xl font-extrabold tracking-tight sm:text-[1.9rem]">{title}</h1>
          {description ? <div className="an-hero-desc mt-2 text-sm leading-relaxed">{description}</div> : null}
        </div>
        {actions ? <div className="an-hero-actions flex flex-wrap items-center gap-2">{actions}</div> : null}
      </div>
    </section>
  )
}
