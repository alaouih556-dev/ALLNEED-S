import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { Link, createFileRoute } from '@tanstack/react-router'
import {
  ArrowRight,
  Briefcase,
  Building2,
  CalendarDays,
  Check,
  Clock3,
  FileSearch,
  FileText,
  Hand,
  Handshake,
  Inbox,
  LineChart,
  Lock,
  Mail,
  MessageSquare,
  Network,
  Receipt,
  RefreshCcw,
  Sparkles,
  UserRound,
  UsersRound,
} from 'lucide-react'
import { Initial } from '@/components/admin-kit'
import { HeroLogo } from '@/components/HeroLogo'
import { useAuth } from '@/features/auth/AuthContext'
import { useDemo } from '@/store/store'
import { useOrgContext } from '@/features/parcours/useOrgContext'
import { MEETING_FORMAT, MEETING_STATUS, dayLong } from '@/features/journey/core'
import { useJourney } from '@/features/journey/useJourney'
import { clientModules, type AccessModule } from '@/lib/access'
import { getSectorLabel, isDiagnosticPending } from '@/lib/sectors'
import { longDate } from '@/lib/format'

export const Route = createFileRoute('/app/')({
  component: ClientHome,
  head: () => ({ meta: [{ title: 'Accueil — ALLNEEDS' }] }),
})

type Offer = { status?: string; plan?: string; name?: string; title?: string } | null
type Notification = { id: string; title: string; message?: string; readAt?: string | null; createdAt: string }

/** Les 4 étapes, dites simplement. Le compte créé est toujours fait : on ne le montre plus. */
const JOURNEY = [
  { key: 'diagnostic', label: 'Questionnaire', you: 'Vous répondez aux questions.' },
  { key: 'analyse', label: 'Analyse', you: 'Votre commercial approfondit vos réponses avec vous.' },
  { key: 'rapport', label: 'Votre rapport', you: 'Vous découvrez vos priorités.' },
  { key: 'accompagnement', label: 'Accompagnement', you: 'On travaille ensemble.' },
] as const

function greeting() {
  const h = new Date().getHours()
  return h < 12 ? 'Bonjour' : h < 18 ? 'Bon après-midi' : 'Bonsoir'
}

function ClientHome() {
  const auth = useAuth()
  const { orgId: fallbackOrgId } = useDemo()
  const { orgId, orgName, sector } = useOrgContext()
  const effectiveOrgId = orgId || fallbackOrgId
  const user = auth.user
  const org = user?.organization ?? null
  const modules = clientModules(org)
  const { journey, access, loading } = useJourney()
  const submitted = access.diagnosticCompleted
  const published = access.report

  const [offer, setOffer] = useState<Offer>(null)
  const [notifications, setNotifications] = useState<Notification[] | null>(null)

  useEffect(() => {
    if (auth.status !== 'authenticated') return
    let cancelled = false
    void fetch('/api/offers/current', { credentials: 'same-origin', cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : { current: null }))
      .then((body) => { if (!cancelled) setOffer(body?.current ?? null) })
      .catch(() => undefined)
    void fetch('/api/notifications', { credentials: 'same-origin', cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : []))
      .then((body) => { if (!cancelled) setNotifications(Array.isArray(body) ? body : []) })
      .catch(() => { if (!cancelled) setNotifications([]) })
    return () => { cancelled = true }
  }, [auth.status, user?.id])

  const offerActive = access.missions
  const request = journey?.subscriptionRequest ?? null
  const offerPending = Boolean(offer && !offerActive)

  /** Index de l'étape en cours dans JOURNEY. */
  const stage = offerActive ? 4 : published ? 3 : submitted ? 2 : 1

  const diagnosticPending = isDiagnosticPending(org?.sector)
  const next = useMemo<{ icon: ReactNode; eyebrow: string; title: string; text: string; meta?: string; cta?: string; to?: string }>(() => {
    if (diagnosticPending) return { icon: <Sparkles size={20} />, eyebrow: 'Questionnaire en préparation', title: 'Votre diagnostic sectoriel arrive bientôt', text: 'Votre Account Manager vous contacte pour préparer votre premier échange.' }
    if (request) return { icon: <Clock3 size={20} />, eyebrow: 'Abonnement choisi', title: `Abonnement ${request.planName} : ${request.status === 'pending_payment' ? 'en attente de paiement' : 'en attente de validation'}`, text: request.status === 'pending_payment' ? 'Réglez votre abonnement auprès de votre Account Manager. Il enregistre le paiement et ouvre votre espace Besoins.' : 'Votre paiement est enregistré. Votre Account Manager valide votre abonnement et ouvre votre espace Besoins.', cta: 'Voir mon abonnement', to: '/app/mon-abonnement-besoins' }
    if (offerActive && !access.needs) return { icon: <Handshake size={20} />, eyebrow: 'Offre active', title: 'Choisissez votre abonnement', text: 'Votre offre est active et vos missions sont ouvertes. L’abonnement vous donne accès à l’espace Besoins.', cta: 'Choisir mon abonnement', to: '/app/mon-abonnement-besoins' }
    if (offerActive) return { icon: <Handshake size={20} />, eyebrow: 'Accompagnement en cours', title: 'Suivez vos missions et vos résultats', text: 'Votre offre est active. Retrouvez l’avancement des missions, vos documents et vos échanges avec ALLNEEDS.', cta: 'Voir mes missions', to: '/app/missions' }
    if (offerPending) return { icon: <Receipt size={20} />, eyebrow: 'Offre choisie', title: 'Votre offre sera bientôt activée', text: 'Votre choix est transmis à votre commercial, qui active l’offre avec vous.', cta: 'Voir mon choix', to: '/app/offres' }
    if (published) return { icon: <FileSearch size={20} />, eyebrow: 'Rapport disponible', title: 'Découvrez votre rapport de diagnostic', text: 'Vos priorités et recommandations sont prêtes, ainsi que les offres adaptées à votre établissement.', cta: 'Lire mon rapport', to: '/app/diagnostics' }
    return { icon: <Sparkles size={20} />, eyebrow: 'Analyse en cours', title: 'Votre commercial prépare votre rapport', meta: journey?.diagnostic.submittedAt ? `Diagnostic envoyé le ${longDate(journey.diagnostic.submittedAt)}` : undefined, text: 'Votre commercial reprend vos réponses avec vous pendant le rendez-vous, puis valide votre rapport. Vous serez prévenu dès qu’il est prêt.' }
  }, [diagnosticPending, offerActive, offerPending, published, journey, access])

  const spaces: Array<{ key: string; to: string; label: string; text: string; icon: ReactNode; open: boolean; lock: string }> = [
    { key: 'rapport', to: '/app/diagnostics', label: 'Mon rapport', text: 'Vos priorités et conseils', icon: <FileSearch size={16} />, open: access.report, lock: '' },
    { key: 'offres', to: '/app/offres', label: 'Offres', text: 'Nos formules d’accompagnement', icon: <Receipt size={16} />, open: access.offers, lock: '' },
    { key: 'abonnement', to: '/app/mon-abonnement-besoins', label: 'Abonnement', text: 'Votre formule', icon: <RefreshCcw size={16} />, open: access.subscription, lock: '' },
    ...([
      ['missions', '/app/missions', 'Missions', 'Avancement et livrables', <Briefcase size={16} />],
      ['besoins', '/app/besoins', 'Besoins', 'Vos demandes ponctuelles', <Inbox size={16} />],
      ['documents', '/app/documents', 'Documents', 'Pièces partagées', <FileText size={16} />],
      ['messages', '/app/messages', 'Messages', 'Échanges avec ALLNEEDS', <MessageSquare size={16} />],
      ['rendezVous', '/app/rendez-vous', 'Rendez-vous', 'Vos prochains échanges', <CalendarDays size={16} />],
      ['equipe', '/app/equipe', 'Équipe', 'Invitez vos collaborateurs', <UsersRound size={16} />],
      ['results', '/app/performance', 'Résultats', 'Indicateurs de suivi', <LineChart size={16} />],
      ['prestataires', '/app/prestataires', 'Prestataires', 'Experts du réseau', <Network size={16} />],
    ] as Array<[AccessModule, string, string, string, ReactNode]>).map(([key, to, label, text, icon]) => ({ key, to, label, text, icon, open: key === 'missions' ? access.missions : key === 'besoins' ? access.needs : modules[key], lock: '' })),
  ]

  const firstName = (user?.firstName || user?.name || '').split(' ')[0] || ''
  const today = new Date().toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })
  const concierge = org?.concierge ?? null
  const companyName = org?.name ?? orgName
  const sectorLabel = getSectorLabel(org?.sector ?? sector)

  /** Étape affichée (0 à 3) : le compte créé n'est plus une étape. */
  const step = stage - 1
  /** Rien à faire pour le client : c'est ALLNEEDS qui agit. */
  const waiting = diagnosticPending || (submitted && !published)
  const unreadNotices = (notifications ?? []).filter((n) => !n.readAt)
  const shortcuts = spaces.filter((space) => space.open)
  if ((submitted || modules.documents) && !shortcuts.some((space) => space.key === 'documents')) {
    shortcuts.push({ key: 'documents', to: '/app/documents', label: 'Documents', text: 'Pièces partagées', icon: <FileText size={16} />, open: true, lock: '' })
  }
  const lockedCount = spaces.filter((space) => !space.open).length

  return (
    <div className="cl-home am-home cl-simple">
      <section className="cl-hero">
        <HeroLogo />
        <div className="cl-hero-copy">
          <span className="cl-hero-date"><CalendarDays size={14} />{today.charAt(0).toUpperCase() + today.slice(1)}</span>
          <h1>{firstName ? `${greeting()}, ${firstName}` : greeting()} <Hand className="cl-hero-wave" size={26} aria-hidden="true" /></h1>
          <p>{loading ? 'Un instant, nous regardons où vous en êtes…' : waiting ? 'Tout est en ordre. Pour l’instant, c’est à nous de travailler.' : 'Voici la prochaine chose à faire. Un seul bouton suffit.'}</p>
        </div>
      </section>

      <section className="am-block" aria-labelledby="cl-now">
        <h2 id="cl-now" className="am-title">{waiting ? 'Pour l’instant' : 'À faire maintenant'}</h2>
        {waiting ? (
          <div className="cl-now is-waiting">
            <span className="am-done-ic" aria-hidden><Check size={24} /></span>
            <div className="cl-now-copy">
              <p className="cl-now-title">Rien à faire de votre côté</p>
              <p className="cl-now-text">{next.text}</p>
              {next.meta ? <p className="cl-now-meta">{next.meta}</p> : null}
            </div>
            {next.to ? <Link to={next.to as any} className="am-item-link">{next.cta}<ArrowRight size={15} /></Link> : null}
          </div>
        ) : (
          <div className="cl-now">
            <span className="cl-now-ic" aria-hidden>{next.icon}</span>
            <div className="cl-now-copy">
              <p className="cl-now-title">{loading ? 'Vérification…' : next.title}</p>
              <p className="cl-now-text">{next.text}</p>
              {next.meta ? <p className="cl-now-meta">{next.meta}</p> : null}
            </div>
            {next.to ? <Link to={next.to as any} className="cl-now-btn">{next.cta}<ArrowRight size={18} /></Link> : null}
          </div>
        )}
      </section>

      {journey?.meeting && !['completed', 'cancelled'].includes(journey.meeting.status) ? (
        <section className="am-block" aria-labelledby="cl-meeting">
          <h2 id="cl-meeting" className="am-title">Votre rendez-vous</h2>
          <div className="am-done">
            <span className="am-done-ic"><CalendarDays size={22} /></span>
            <div>
              <p className="am-done-title first-letter:uppercase">{dayLong(journey.meeting.date)}</p>
              <p className="am-done-text">{[`${journey.meeting.start} – ${journey.meeting.end}`, journey.meeting.format ? MEETING_FORMAT[journey.meeting.format] : '', MEETING_STATUS[journey.meeting.status].label].filter(Boolean).join(' · ')}</p>
            </div>
          </div>
        </section>
      ) : null}

      <section className="am-block" aria-labelledby="cl-where">
        <h2 id="cl-where" className="am-title">Où vous en êtes</h2>
        <div className="am-where">
          <ol className="am-where-steps" aria-label={`Étape ${step + 1} sur 4`}>
            {JOURNEY.map((item, index) => (
              <li key={item.key} className={`am-where-step${index < step ? ' is-done' : index === step ? ' is-now' : ''}`} aria-current={index === step ? 'step' : undefined}>
                <span className="am-where-n">{index < step ? <Check size={14} /> : index + 1}</span>
                <span className="am-where-label">{item.label}</span>
              </li>
            ))}
          </ol>
          <p className="am-where-status">Étape {step + 1} sur 4 : {JOURNEY[step].you}</p>
        </div>
      </section>

      <section className="am-block" aria-labelledby="cl-help">
        <h2 id="cl-help" className="am-title">Besoin d’aide ?</h2>
        {concierge ? (
          <div className="am-contact cl-help">
            <Initial name={concierge.name || concierge.email} tone="indigo" size="lg" />
            <div className="am-contact-who">
              <span className="am-contact-name">{concierge.name || 'Votre Account Manager'}</span>
              <span className="am-contact-role">Votre Account Manager. Une question ? Écrivez-lui.</span>
            </div>
            {modules.messages ? <Link to="/app/messages" className="am-contact-link"><MessageSquare size={15} />Écrire un message</Link> : null}
            {concierge.email ? <a href={`mailto:${concierge.email}`} className="am-contact-link"><Mail size={15} />Envoyer un e-mail</a> : null}
          </div>
        ) : (
          <div className="am-done">
            <span className="am-done-ic"><UserRound size={22} /></span>
            <div><p className="am-done-title">Votre Account Manager arrive</p><p className="am-done-text">Son nom apparaîtra ici dès qu’il vous sera attribué.</p></div>
          </div>
        )}
      </section>

      {unreadNotices.length ? (
        <section className="am-block" aria-labelledby="cl-news">
          <div className="am-title-row">
            <h2 id="cl-news" className="am-title">Nouveau pour vous</h2>
            {modules.notifications ? <Link to="/app/notifications" className="am-inline-btn">Tout voir</Link> : null}
          </div>
          <ul className="am-orgs">
            {unreadNotices.slice(0, 3).map((n) => (
              <li key={n.id} className="am-org am-org-2 cl-news">
                <span className="am-org-id">
                  <span className="am-org-name">{n.title}</span>
                  <span className="am-org-city">{n.message || longDate(n.createdAt)}</span>
                </span>
                <span className="cl-news-dot" aria-label="Non lue" />
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <section className="am-block" aria-labelledby="cl-shortcuts">
        <h2 id="cl-shortcuts" className="am-title">Vos raccourcis</h2>
        <div className="cl-tiles">
          {shortcuts.map((space) => (
            <Link key={space.key} to={space.to as any} className="cl-tile">
              <span className="cl-tile-ic" aria-hidden>{space.icon}</span>
              <span className="cl-tile-label">{space.label}</span>
              <span className="cl-tile-text">{space.text}</span>
            </Link>
          ))}
          <Link to={'/app/parametres' as any} className="cl-tile">
            <span className="cl-tile-ic" aria-hidden><Building2 size={16} /></span>
            <span className="cl-tile-label">{companyName || 'Mon établissement'}</span>
            <span className="cl-tile-text">{[sectorLabel, org?.city].filter(Boolean).join(', ') || 'Vos informations'}</span>
          </Link>
        </div>
        {lockedCount ? <p className="am-more"><Lock size={13} aria-hidden /> {lockedCount} autre{lockedCount > 1 ? 's' : ''} espace{lockedCount > 1 ? 's' : ''} s’ouvrir{lockedCount > 1 ? 'ont' : 'a'} au fil de votre parcours.</p> : null}
      </section>
    </div>
  )
}
