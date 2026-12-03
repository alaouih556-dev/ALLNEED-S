import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, createFileRoute } from '@tanstack/react-router'
import { ArrowRight, Building2, MapPin, Plus } from 'lucide-react'
import { LoadingRows, SearchBox, matches } from '@/components/admin-kit'
import { ConciergeGuard } from '@/features/account-manager/ScopedSection'
import { PageHeader } from '@/components/layouts'
import { Alert, Button } from '@/components/ui'
import { useAuth } from '@/features/auth/AuthContext'
import { JourneyTrack, STEPS, isAppointmentPending, progressOf, type StepNumber } from '@/features/account-manager/journey'

export const Route = createFileRoute('/account-manager/entreprises/')({ component: ConciergeCompanies })
type Org = { id: string; name: string; sector: string; city?: string; contactName?: string; contactRole?: string; diagnosticStatus?: string | null; restitutionPublished?: boolean; offerStatus?: string | null; missionsCount?: number; needsCount?: number }

function ConciergeCompanies() {
  const auth = useAuth()
  const [orgs, setOrgs] = useState<Org[]>([])
  const [pendingOrgIds, setPendingOrgIds] = useState<Set<string>>(new Set())
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const [query, setQuery] = useState('')
  const [step, setStep] = useState<StepNumber | 'you' | null>(null)

  const load = useCallback(async () => {
    setLoading(true); setError('')
    try {
      const [r, regs] = await Promise.all([
        fetch('/api/account-manager/orgs', { credentials: 'same-origin', cache: 'no-store' }),
        fetch('/api/account-manager/registrations', { credentials: 'same-origin', cache: 'no-store' }),
      ])
      const b = await r.json()
      if (!r.ok) throw new Error(b.error || 'Chargement impossible')
      const rows: Array<{ orgId?: string; appointmentStatus?: string; status?: string }> = regs.ok ? await regs.json() : []
      setPendingOrgIds(new Set(rows.filter((row) => row.orgId && isAppointmentPending(row)).map((row) => row.orgId!)))
      setOrgs(b)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Chargement impossible')
    } finally {
      setLoading(false)
    }
  }, [])
  useEffect(() => { if (auth.status === 'authenticated') void load() }, [auth.status, auth.user?.id, load])

  const progress = useMemo(() => new Map(orgs.map((org) => [org.id, progressOf({ ...org, appointmentPending: pendingOrgIds.has(org.id) })])), [orgs, pendingOrgIds])
  const yourTurn = orgs.filter((org) => progress.get(org.id)!.yourTurn).length
  const visible = orgs
    .filter((org) => matches(query, org.name, org.city, org.contactName))
    .filter((org) => step === null || (step === 'you' ? progress.get(org.id)!.yourTurn : progress.get(org.id)!.step === step))
    // Celles où c'est à vous d'agir d'abord.
    .sort((a, b) => Number(progress.get(b.id)!.yourTurn) - Number(progress.get(a.id)!.yourTurn))

  return (
    <ConciergeGuard>
      <div className="am-home">
        <PageHeader
          title="Mes entreprises"
          description={loading ? 'Chargement…' : !orgs.length ? 'Aucune entreprise pour l’instant.' : `${orgs.length} entreprise${orgs.length > 1 ? 's' : ''}. ${yourTurn ? `${yourTurn} attend${yourTurn > 1 ? 'ent' : ''} une action de votre part.` : 'Aucune n’attend d’action de votre part.'}`}
          actions={<Link to="/account-manager/entreprises/nouvelle"><Button size="sm"><Plus size={14} />Ajouter une entreprise</Button></Link>}
        />
        {error ? <Alert tone="danger" className="mb-5">{error} <button type="button" className="am-inline-btn" onClick={() => void load()}>Réessayer</button></Alert> : null}

        {orgs.length > 0 ? (
          <div className="am-filters">
            <div className="am-chips" role="group" aria-label="Filtrer les entreprises">
              <button type="button" className="am-chip" aria-pressed={step === null} onClick={() => setStep(null)}>Toutes <b>{orgs.length}</b></button>
              <button type="button" className="am-chip" aria-pressed={step === 'you'} onClick={() => setStep(step === 'you' ? null : 'you')}>À vous d’agir <b>{yourTurn}</b></button>
              {STEPS.map((s) => (
                <button key={s.n} type="button" className="am-chip" aria-pressed={step === s.n} onClick={() => setStep(step === s.n ? null : s.n)}>
                  {s.n}. {s.title} <b>{orgs.filter((org) => progress.get(org.id)!.step === s.n).length}</b>
                </button>
              ))}
            </div>
            <SearchBox value={query} onChange={setQuery} placeholder="Chercher un nom, une ville…" />
          </div>
        ) : null}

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
        {!loading && orgs.length > 0 && !visible.length ? <p className="am-sub">Aucune entreprise ne correspond. <button type="button" className="am-inline-btn" onClick={() => { setStep(null); setQuery('') }}>Tout afficher</button></p> : null}

        <ul className="am-orgs">
          {visible.map((org) => {
            const p = progress.get(org.id)!
            return (
              <li key={org.id}>
                <Link to="/account-manager/entreprises/$id" params={{ id: org.id }} className="am-org">
                  <span className="am-org-id">
                    <span className="am-org-name">{org.name}</span>
                    <span className="am-org-city"><MapPin size={12} aria-hidden />{org.city || 'Ville non renseignée'}{org.contactName ? `, ${org.contactName}` : ''}</span>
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
      </div>
    </ConciergeGuard>
  )
}
