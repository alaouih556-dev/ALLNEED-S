import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { Link, createFileRoute } from '@tanstack/react-router'
import {
  ArrowRight,
  Briefcase,
  Building2,
  CalendarDays,
  Check,
  ClipboardCheck,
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
  Sparkles,
  UserRound,
  UsersRound,
} from 'lucide-react'
import { Initial } from '@/components/admin-kit'
import { HeroLogo } from '@/components/HeroLogo'
import { useAuth } from '@/features/auth/AuthContext'
import { useDemo } from '@/store/store'
import { useOrgContext } from '@/features/parcours/useOrgContext'
import { useDiagnosticStatus } from '@/features/diagnostic/useDiagnosticStatus'
import { isDiagnosticSubmitted } from '@/lib/diagnostic-status'
import { readDiagnosticDraft } from '@/lib/diagnostic-draft'
import { toSector } from '@/lib/parcours'
import { clientModules, type AccessModule } from '@/lib/access'
import { getSectorLabel, isDiagnosticPending } from '@/lib/sectors'
import type { SectorKey } from '@/features/health360/packs'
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
  { key: 'analyse', label: 'Analyse', you: 'ALLNEEDS lit vos réponses.' },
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
  const { info, loading } = useDiagnosticStatus(effectiveOrgId)
  const submitted = isDiagnosticSubmitted(info)
  const published = Boolean(info.restitutionPublished && info.publishedAt)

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

  const sectorKey = toSector(org?.sector ?? sector) as SectorKey | null
  const draft = sectorKey ? readDiagnosticDraft(sectorKey) : null
  const started = Boolean(draft?.started && draft.answered > 0)
  const questionsDone = Boolean(draft?.total && draft.completed === draft.total)
  const offerActive = Boolean(offer?.status && ['actif', 'acceptee'].includes(offer.status))
  const offerPending = Boolean(offer && !offerActive)

  /** Index de l'étape en cours dans JOURNEY. */
  const stage = offerActive ? 4 : published ? 3 : submitted ? 2 : 1

  const diagnosticPending = isDiagnosticPending(org?.sector)
  const next = useMemo<{ icon: ReactNode; eyebrow: string; title: string; text: string; meta?: string; cta?: string; to?: string; progress?: number }>(() => {
    if (diagnosticPending) return { icon: <Sparkles size={20} />, eyebrow: 'Questionnaire en préparation', title: 'Votre diagnostic sectoriel arrive bientôt', text: 'Votre Account Manager vous contacte pour préparer votre premier échange.' }
    if (offerActive) return { icon: <Handshake size={20} />, eyebrow: 'Accompagnement en cours', title: 'Suivez vos missions et vos résultats', text: 'Votre offre est active. Retrouvez l’avancement des missions, vos documents et vos échanges avec ALLNEEDS.', cta: modules.missions ? 'Voir mes missions' : 'Voir mon offre', to: modules.missions ? '/app/missions' : '/app/offres' }
    if (offerPending) return { icon: <Receipt size={20} />, eyebrow: 'Offre proposée', title: 'Une offre vous attend', text: 'Votre Account Manager vous a proposé un accompagnement adapté à votre rapport. Consultez-la pour l’accepter ou poser vos questions.', cta: 'Voir l’offre', to: '/app/offres' }
    if (published) return { icon: <FileSearch size={20} />, eyebrow: 'Rapport disponible', title: 'Découvrez votre rapport de diagnostic', meta: `Publié le ${longDate(info.publishedAt!)}`, text: 'Vos priorités et recommandations sont prêtes, ainsi que les offres adaptées à votre établissement.', cta: 'Lire mon rapport', to: '/app/diagnostics' }
    if (submitted) return { icon: <Sparkles size={20} />, eyebrow: 'Analyse en cours', title: 'Votre Account Manager analyse vos réponses', meta: info.submittedAt ? `Envoyé le ${longDate(info.submittedAt)}` : undefined, text: 'Vous serez notifié dès la publication de votre rapport : aucune action n’est requise de votre part.', cta: 'Suivre mon rapport', to: '/app/diagnostics' }
    if (questionsDone) return { icon: <ClipboardCheck size={20} />, eyebrow: 'Dernière étape', title: 'Envoyez votre diagnostic', text: 'Toutes les questions sont renseignées. Relisez votre synthèse puis envoyez-la à ALLNEEDS pour lancer l’analyse.', cta: 'Finaliser et envoyer', to: '/app/diagnostic-auto', progress: 1 }
    if (started) return { icon: <ClipboardCheck size={20} />, eyebrow: 'Diagnostic commencé', title: 'Reprenez votre diagnostic', text: 'Vos réponses sont enregistrées automatiquement : reprenez où vous en étiez.', cta: 'Continuer mon diagnostic', to: '/app/diagnostic-auto', progress: draft?.total ? (draft.answered ?? 0) / draft.total : 0 }
    return { icon: <ClipboardCheck size={20} />, eyebrow: 'Première étape', title: 'Réalisez votre diagnostic 360°', text: 'Une question à la fois, à votre rythme : vos réponses sont enregistrées au fur et à mesure. C’est le point de départ de votre accompagnement.', cta: 'Commencer mon diagnostic', to: '/app/diagnostic-auto', progress: 0 }
  }, [diagnosticPending, offerActive, offerPending, published, submitted, questionsDone, started, draft, info.publishedAt, info.submittedAt, modules.missions])

  const spaces: Array<{ key: string; to: string; label: string; text: string; icon: ReactNode; open: boolean; lock: string }> = [
    { key: 'rapport', to: '/app/diagnostics', label: 'Mon rapport', text: 'Vos priorités et conseils', icon: <FileSearch size={16} />, open: submitted, lock: 'Après l’envoi du diagnostic' },
    { key: 'offres', to: '/app/offres', label: 'Offres', text: 'Nos formules d’accompagnement', icon: <Receipt size={16} />, open: submitted, lock: 'Après l’envoi du diagnostic' },
    ...([
      ['missions', '/app/missions', 'Missions', 'Avancement et livrables', <Briefcase size={16} />],
      ['besoins', '/app/besoins', 'Besoins', 'Vos demandes ponctuelles', <Inbox size={16} />],
      ['documents', '/app/documents', 'Documents', 'Pièces partagées', <FileText size={16} />],
      ['messages', '/app/messages', 'Messages', 'Échanges avec ALLNEEDS', <MessageSquare size={16} />],
      ['rendezVous', '/app/rendez-vous', 'Rendez-vous', 'Vos prochains échanges', <CalendarDays size={16} />],
      ['equipe', '/app/equipe', 'Équipe', 'Invitez vos collaborateurs', <UsersRound size={16} />],
      ['results', '/app/performance', 'Résultats', 'Indicateurs de suivi', <LineChart size={16} />],
      ['prestataires', '/app/prestataires', 'Prestataires', 'Experts du réseau', <Network size={16} />],
    ] as Array<[AccessModule, string, string, string, ReactNode]>).map(([key, to, label, text, icon]) => ({ key, to, label, text, icon, open: modules[key] || (key === 'missions' && offerActive), lock: 'Activé avec votre offre' })),
  ]
  const openCount = spaces.filter((s) => s.open).length

  const firstName = (user?.firstName || user?.name || '').split(' ')[0] || ''
  const today = new Date().toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })
  const concierge = org?.concierge ?? null
  const companyName = org?.name ?? orgName
  const sectorLabel = getSectorLabel(org?.sector ?? sector)

  /** Étape affichée (0 à 3) : le compte créé n'est plus une étape. */
  const step = stage - 1
  /** Rien à faire pour le client : c'est ALLNEEDS qui agit. */
  const waiting = diagnosticPending || (submitted && !published && !offerActive && !offerPending)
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
              {next.progress !== undefined && started && draft?.total ? (
                <div className="cl-now-progress">
                  <div className="cl-progress"><i style={{ width: `${Math.max(3, Math.round(next.progress * 100))}%` }} /></div>
                  <span>{draft.answered ?? 0} questions sur {draft.total}</span>
                </div>
              ) : null}
            </div>
            {next.to ? <Link to={next.to as any} className="cl-now-btn">{next.cta}<ArrowRight size={18} /></Link> : null}
          </div>
        )}
      </section>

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
