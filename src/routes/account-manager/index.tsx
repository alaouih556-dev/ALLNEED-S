import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, createFileRoute } from '@tanstack/react-router'
import { ArrowRight, BellRing, Building2, CalendarClock, Check, FileSearch, MapPin, Plus, Send, Users } from 'lucide-react'
import { PageHeader } from '@/components/layouts'
import { Alert, Button } from '@/components/ui'
import { LoadingRows } from '@/components/admin-kit'
import { useAuth } from '@/features/auth/AuthContext'
import type { ClientRow } from '@/features/journey/core'
import { ValidationRequests } from '@/components/ValidationRequests'
import { JourneyTrack, STEPS, isAppointmentPending, progressOf, type StepNumber } from '@/features/account-manager/journey'

export const Route = createFileRoute('/account-manager/')({ component: AccountManagerHome })

type Org = {
  id: string
  fileId?: string | null
  name: string
  sector: string
  city?: string
  contactName?: string
  diagnosticStatus?: string | null
  restitutionPublished?: boolean
  offerStatus?: string | null
  missionsCount?: number
}
type Registration = { id: string; orgId?: string; orgName?: string; name?: string; appointmentDate?: string; appointmentSlot?: string; appointmentStatus?: string; status?: string }
type Todo = { id: string; icon: React.ReactNode; title: string; why: string; to: string; params?: Record<string, string>; button: string }

function greeting() {
  const h = new Date().getHours()
  return h < 18 ? 'Bonjour' : 'Bonsoir'
}

function AccountManagerHome() {
  const auth = useAuth()
  const [orgs, setOrgs] = useState<Org[]>([])
  const [registrations, setRegistrations] = useState<Registration[]>([])
  const [files, setFiles] = useState<ClientRow[]>([])
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const [stepFilter, setStepFilter] = useState<StepNumber | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const [o, r, f] = await Promise.all([
        fetch('/api/account-manager/orgs', { credentials: 'same-origin', cache: 'no-store' }),
        fetch('/api/account-manager/registrations', { credentials: 'same-origin', cache: 'no-store' }),
        fetch('/api/journey/clients', { credentials: 'same-origin', cache: 'no-store' }),
      ])
      const ob = await o.json()
      if (!o.ok) throw new Error(ob.error || 'Chargement impossible')
      setOrgs(ob)
      setRegistrations(r.ok ? await r.json() : [])
      setFiles(f.ok ? ((await f.json()) as { rows: ClientRow[] }).rows : [])
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Chargement impossible')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    if (auth.status === 'authenticated' && auth.user?.role === 'concierge') void load()
  }, [auth.status, auth.user?.id, auth.user?.role, load])

  const firstName = (auth.user?.name || '').split(' ')[0] || ''
  const progress = useMemo(() => {
    const pending = new Set(registrations.filter((r) => r.orgId && isAppointmentPending(r)).map((r) => r.orgId))
    return new Map(orgs.map((org) => [org.id, progressOf({ ...org, appointmentPending: pending.has(org.id) })]))
  }, [orgs, registrations])

  /** La liste « À faire », dans l'ordre où il vaut mieux s'en occuper. */
  const todos = useMemo<Todo[]>(() => {
    const list: Todo[] = []
    for (const f of files) {
      if (f.team.manager && f.team.manager.id !== auth.user?.id) continue // suivi par un collègue
      const open = { to: `/account-manager/dossiers/${f.id}`, button: 'Ouvrir' }
      if (f.statuses.subscription === 'pending_payment' || f.statuses.subscription === 'pending_validation') list.push({ ...open, id: `a-${f.id}`, icon: <Check size={20} />, title: `Traiter l’abonnement de ${f.company}`, why: f.statuses.subscription === 'pending_payment' ? 'Le client a choisi un abonnement. Enregistrez son paiement.' : 'Le paiement est enregistré. Activez l’abonnement pour ouvrir les Besoins.' })
      if (!f.team.commercial || !f.team.crm) list.push({ ...open, id: `t-${f.id}`, icon: <Users size={20} />, title: `Affecter une équipe à ${f.company}`, why: !f.team.commercial && !f.team.crm ? 'Choisissez un commercial et un agent CRM.' : !f.team.commercial ? 'Choisissez un commercial.' : 'Choisissez un agent CRM.' })
    }
    for (const r of registrations) {
      if (!isAppointmentPending(r)) continue
      const when = [r.appointmentDate, r.appointmentSlot].filter(Boolean).join(', ')
      list.push({ id: `s-${r.id}`, icon: <CalendarClock size={20} />, title: `Confirmer le rendez-vous de ${r.orgName || r.name || 'l’entreprise'}`, why: when ? `Le client a demandé : ${when}.` : 'Le client attend votre confirmation.', to: r.orgId ? '/account-manager/entreprises/$id' : '/account-manager/rendez-vous', params: r.orgId ? { id: r.orgId } : undefined, button: 'Confirmer' })
    }
    for (const org of orgs) {
      const p = progress.get(org.id)!
      if (!p.yourTurn) continue
      if (p.next === 'read') list.push({ id: `d-${org.id}`, icon: <FileSearch size={20} />, title: `Lire le diagnostic de ${org.name}`, why: 'Le client a répondu. Lisez ses réponses puis publiez le bilan.', to: '/account-manager/diagnostics', button: 'Lire' })
      if (p.next === 'approve') list.push({ id: `v-${org.id}`, icon: <Check size={20} />, title: `Valider l’offre choisie par ${org.name}`, why: 'Le client a choisi une offre. Validez-la pour lancer l’accompagnement.', to: '/account-manager/suivi-commercial', button: 'Valider' })
      else if (p.next === 'propose') list.push({ id: `o-${org.id}`, icon: <Send size={20} />, title: `Proposer la suite à ${org.name}`, why: org.offerStatus ? 'La dernière proposition n’a pas abouti. Proposez autre chose.' : 'Le bilan est publié. Proposez l’offre qui répond à ses priorités.', to: '/account-manager/suivi-commercial', button: 'Proposer' })
    }
    for (const org of orgs) {
      const p = progress.get(org.id)!
      if (p.next === 'remind') list.push({ id: `n-${org.id}`, icon: <BellRing size={20} />, title: `Rappeler à ${org.name} de commencer son diagnostic`, why: 'Le client n’a pas encore commencé à répondre.', to: '/account-manager/entreprises/$id', params: { id: org.id }, button: 'Ouvrir' })
    }
    return list
  }, [orgs, registrations, progress, files, auth.user?.id])

  const visibleTodos = todos.slice(0, 5)
  const countByStep = (n: StepNumber) => orgs.filter((org) => progress.get(org.id)!.step === n).length
  const shownOrgs = stepFilter ? orgs.filter((org) => progress.get(org.id)!.step === stepFilter) : orgs

  const summary = loading
    ? 'Un instant, nous préparons votre journée…'
    : !orgs.length && !todos.length
      ? 'Vous n’avez encore aucune entreprise. Commencez par en ajouter une.'
      : todos.length
        ? `Vous avez ${todos.length} chose${todos.length > 1 ? 's' : ''} à faire. Commencez par la première.`
        : 'Tout est fait pour aujourd’hui.'

  return (
    <div className="am-home">
      <PageHeader
        title={firstName ? `${greeting()} ${firstName}` : greeting()}
        description={summary}
        actions={
<Link to="/account-manager/entreprises/nouvelle"><Button size="sm"><Plus size={14} />Ajouter une entreprise</Button></Link>
        }
      />

      {error ? <Alert tone="danger" className="mb-5">{error} <button type="button" className="am-inline-btn" onClick={() => void load()}>Réessayer</button></Alert> : null}

      <section className="am-block" aria-labelledby="am-todo-title">
        <h2 id="am-todo-title" className="am-title">À faire maintenant</h2>
        {loading ? <LoadingRows /> : null}
        {!loading && !visibleTodos.length ? (
          <div className="am-done">
            <span className="am-done-ic"><Check size={22} /></span>
            <div>
              <p className="am-done-title">Rien à faire pour le moment</p>
              <p className="am-done-text">{orgs.length ? 'Quand un client avance, la prochaine action apparaîtra ici.' : 'Ajoutez votre première entreprise pour commencer.'}</p>
            </div>
          </div>
        ) : null}
        <ol className="am-todos">
          {visibleTodos.map((todo, index) => (
            <li key={todo.id}>
              <Link to={todo.to as any} params={todo.params as any} className={`am-todo${index === 0 ? ' is-first' : ''}`}>
                <span className="am-todo-n" aria-hidden>{index + 1}</span>
                <span className="am-todo-ic" aria-hidden>{todo.icon}</span>
                <span className="am-todo-copy">
                  <span className="am-todo-title">{todo.title}</span>
                  <span className="am-todo-why">{todo.why}</span>
                </span>
                <span className="am-todo-btn">{todo.button}<ArrowRight size={16} /></span>
              </Link>
            </li>
          ))}
        </ol>
        {todos.length > visibleTodos.length ? <p className="am-more">{todos.length - visibleTodos.length > 1 ? `${todos.length - visibleTodos.length} autres ensuite. Elles apparaîtront ici une fois celles-ci terminées.` : '1 autre ensuite. Elle apparaîtra ici une fois celles-ci terminées.'}</p> : null}
      </section>

      <section className="am-block" aria-labelledby="am-steps-title">
        <h2 id="am-steps-title" className="am-title">Le parcours d’un client</h2>
        <p className="am-sub">Chaque entreprise passe par ces 4 étapes. Touchez une étape pour voir les entreprises qui y sont.</p>
        <div className="am-steps" role="group" aria-label="Filtrer les entreprises par étape">
          {STEPS.map((s) => (
            <button key={s.n} type="button" className="am-step" aria-pressed={stepFilter === s.n} onClick={() => setStepFilter(stepFilter === s.n ? null : s.n)}>
              <span className="am-step-top">
                <span className="am-step-n">{s.n}</span>
                <span className="am-step-ic" aria-hidden>{s.icon}</span>
                <span className="am-step-count">{loading ? '–' : countByStep(s.n)}</span>
              </span>
              <span className="am-step-title">{s.title}</span>
              <span className="am-step-text">{s.text}</span>
            </button>
          ))}
        </div>
      </section>

      <section className="am-block" aria-labelledby="am-orgs-title">
        <div className="am-title-row">
          <h2 id="am-orgs-title" className="am-title">{stepFilter ? `Étape ${stepFilter} : ${STEPS[stepFilter - 1].title}` : 'Mes entreprises'}</h2>
          {stepFilter ? <button type="button" className="am-inline-btn" onClick={() => setStepFilter(null)}>Voir toutes les entreprises</button> : <Link to="/account-manager/entreprises" className="am-inline-btn">Tout voir</Link>}
        </div>
        {loading ? <LoadingRows /> : null}
        {!loading && !orgs.length ? (
          <div className="am-done">
            <span className="am-done-ic"><Building2 size={22} /></span>
            <div>
              <p className="am-done-title">Aucune entreprise pour l’instant</p>
              <p className="am-done-text">Ajoutez une entreprise, ou demandez à l’administrateur de vous en confier une.</p>
            </div>
            <Link to="/account-manager/entreprises/nouvelle" className="am-done-action"><Button size="sm"><Plus size={14} />Ajouter une entreprise</Button></Link>
          </div>
        ) : null}
        {!loading && orgs.length > 0 && !shownOrgs.length ? <p className="am-sub">Aucune entreprise à cette étape.</p> : null}
        <ul className="am-orgs">
          {shownOrgs.slice(0, 12).map((org) => {
            const p = progress.get(org.id)!
            return (
              <li key={org.id}>
                <Link to={'/account-manager/entreprises/$id' as any} params={{ id: org.id } as any} className="am-org">
                  <span className="am-org-id">
                    <span className="am-org-name">{org.name}</span>
                    <span className="am-org-city"><MapPin size={12} aria-hidden />{org.city || 'Ville non renseignée'}</span>
                  </span>
                  <span className="am-org-progress">
                    <JourneyTrack step={p.step} />
                    <span className={`am-org-status${p.yourTurn ? ' is-you' : ''}`}>Étape {p.step} · {p.status}</span>
                  </span>
                  <span className="am-org-open">Ouvrir<ArrowRight size={15} /></span>
                </Link>
              </li>
            )
          })}
        </ul>
        {shownOrgs.length > 12 ? <Link to="/account-manager/entreprises" className="am-inline-btn am-more">Voir les {shownOrgs.length} entreprises</Link> : null}
      </section>

      <div className="mt-6">
        <ValidationRequests />
      </div>
    </div>
  )
}
