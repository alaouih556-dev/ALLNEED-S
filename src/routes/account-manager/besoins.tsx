import { useMemo, useState } from 'react'
import { Link, createFileRoute } from '@tanstack/react-router'
import { ArrowRight, CheckCircle2 } from 'lucide-react'
import { SearchBox } from '@/components/admin-kit'
import { ConciergeGuard, ConciergeHeading, OrgIdentity, ScopedEmpty } from '@/features/account-manager/ScopedSection'
import { conciergeScope, useDemo } from '@/store/store'
import { useAuth } from '@/features/auth/AuthContext'
import { NeedDecision } from '@/features/delivery/links'
import { useOperationalNeeds } from '@/features/operations/useOperationalNeeds'
import { Alert, Badge, Select } from '@/components/ui'
import { NEED_FLOW, NEED_STATUS, normalizeNeedStatus } from '@/lib/status'
import type { Need, NeedStatus } from '@/types'

export const Route = createFileRoute('/account-manager/besoins')({ component: ConciergeNeeds })

type Filter = 'a_suivre' | 'urgents' | 'decision' | 'tous'

const CLOSED_NEED_STATUSES = new Set(['valide', 'cloture', 'annule'])
function isClosed(status: NeedStatus) {
  const normalized = normalizeNeedStatus(status) ?? status
  return CLOSED_NEED_STATUSES.has(normalized)
}

function phase(status: NeedStatus) {
  const s = normalizeNeedStatus(status) ?? status
  if (s === 'nouveau' || s === 'en_analyse') return 0
  if (s === 'en_recherche') return 1
  if (s === 'propositions_disponibles' || s === 'en_attente_client') return 2
  return 3
}

function guidance(need: Need) {
  const s = normalizeNeedStatus(need.status) ?? need.status
  if (s === 'nouveau') return { title: 'Clarifier la demande avec le client', detail: 'Confirmer le besoin, la date souhaitée et ce qui fera une solution adaptée.', client: 'Une demande bien cadrée, sans mauvaise surprise.', allneeds: 'Une mission cadrée que le bon prestataire peut chiffrer.', action: 'Contacter le client' }
  if (s === 'en_analyse') return { title: 'Valider le périmètre et le délai', detail: 'Vérifier que la demande et les critères de choix sont compris avant la recherche.', client: 'Des propositions qui répondent à son vrai besoin.', allneeds: 'Une comparaison plus pertinente et un meilleur suivi.', action: 'Vérifier le cadrage' }
  if (s === 'en_recherche') return { title: 'Trouver et qualifier les prestataires', detail: 'Vérifier la disponibilité et l’adéquation des prestataires, puis saisir les propositions depuis la fiche entreprise.', client: 'Des options sérieuses et adaptées à son activité.', allneeds: 'Une mise en relation suivie, avec des critères vérifiables.', action: 'Suivre la recherche' }
  if (s === 'propositions_disponibles') return { title: 'Présenter les options et obtenir un choix', detail: 'Les propositions sont transmises au client. L’aider à comparer périmètre, délai et coût.', client: 'Comprendre les options avant d’engager son budget.', allneeds: 'Une décision tracée et une demande qui avance.', action: 'Faire le point sur les propositions' }
  if (s === 'en_attente_client') return { title: 'Sécuriser les derniers points', detail: 'Confirmer les conditions, le périmètre et la prochaine date de suivi avant validation.', client: 'Un accord clair avant de démarrer.', allneeds: 'Un dossier documenté et une transition vers l’exécution.', action: 'Suivre la décision client' }
  if (s === 'valide') return { title: 'Organiser le démarrage et vérifier le résultat', detail: 'Confirmer le lancement, le responsable et la première échéance.', client: 'Savoir qui intervient et à quoi s’attendre.', allneeds: 'Une mission qui tient la promesse faite au client.', action: 'Confirmer le démarrage' }
  return { title: 'Faire le bilan du dossier', detail: 'Noter le résultat et les suites éventuelles.', client: 'Une demande clôturée avec un retour clair.', allneeds: 'Un historique utile pour améliorer le service.', action: 'Consulter le bilan' }
}

function ConciergeNeeds() {
  const { state, dispatch } = useDemo()
  const auth = useAuth()
  const operations = useOperationalNeeds(state.needs)
  const demoScope = conciergeScope(state)
  const liveOrgIds = useMemo(() => new Set(auth.user?.orgIds ?? []), [auth.user?.orgIds])
  const { orgs } = demoScope
  const orgIds = auth.status === 'authenticated' ? liveOrgIds : demoScope.orgIds
  const [filter, setFilter] = useState<Filter>('a_suivre')
  const [query, setQuery] = useState('')
  const items = useMemo(() => operations.needs.filter((need) => orgIds.has(need.orgId)), [operations.needs, orgIds])
  const urgent = items.filter((need) => need.urgency === 'haute' && !isClosed(need.status))
  const waitingDecision = items.filter((need) => ['propositions_disponibles', 'en_attente_client'].includes(normalizeNeedStatus(need.status) ?? need.status))
  const active = items.filter((need) => !isClosed(need.status))
  const visible = useMemo(() => items.filter((need) => {
    if (filter === 'a_suivre' && isClosed(need.status)) return false
    if (filter === 'urgents' && need.urgency !== 'haute') return false
    if (filter === 'decision' && !['propositions_disponibles', 'en_attente_client'].includes(normalizeNeedStatus(need.status) ?? need.status)) return false
    const company = orgs.find((org) => org.id === need.orgId)?.name ?? ''
    return `${company} ${need.title} ${need.categoryLabel}`.toLowerCase().includes(query.toLowerCase())
  }).sort((a, b) => Number(b.urgency === 'haute') - Number(a.urgency === 'haute') || phase(b.status) - phase(a.status) || a.submittedAt.localeCompare(b.submittedAt)), [items, filter, query, orgs])

  return <ConciergeGuard><div className="am-home">
    <ConciergeHeading eyebrow="Suivi" title="Besoins" description="Ce que vos clients vous demandent. Commencez par le premier de la liste : les urgents sont en haut."/>

    {operations.loading ? <Alert tone="info" className="mb-4">Chargement…</Alert> : null}
    {operations.error ? <Alert tone="danger" className="mb-4" title="Chargement des besoins impossible">{operations.error}</Alert> : null}

    <div className="am-filters">
      <div className="am-chips" role="group" aria-label="Filtrer les besoins">
        {([['a_suivre', 'À suivre', active.length], ['urgents', 'Urgents', urgent.length], ['decision', 'Le client doit choisir', waitingDecision.length], ['tous', 'Tous', items.length]] as const).map(([key, label, n]) => (
          <button type="button" key={key} className="am-chip" aria-pressed={filter === key} onClick={() => setFilter(key)}>{label} <b>{n}</b></button>
        ))}
      </div>
      <SearchBox value={query} onChange={setQuery} placeholder="Chercher une entreprise, un besoin…" />
    </div>

    <ul className="am-items">{visible.map((item) => {
      const company = orgs.find((org) => org.id === item.orgId)
      const status = NEED_STATUS[normalizeNeedStatus(item.status) ?? item.status] ?? NEED_STATUS.nouveau
      const next = guidance(item)
      const index = phase(item.status)
      const closed = isClosed(item.status)
      const urgentNow = item.urgency === 'haute' && !closed
      return <li key={item.id} className={`am-item${urgentNow ? ' is-urgent' : ''}`}>
        <div className="am-item-head">
          <div className="am-item-id">
            <span className="am-item-org"><OrgIdentity orgId={item.orgId}/></span>
            <h3 className="am-item-title">{item.title}</h3>
            <p className="am-item-text">{[item.categoryLabel, item.location].filter(Boolean).join(', ')}</p>
          </div>
          <div className="am-item-badges">{urgentNow ? <Badge tone="danger">Urgent</Badge> : null}<Badge tone={status.tone}>{status.label}</Badge></div>
        </div>

        <ol className="am-mini-steps" aria-label={`Étape ${index + 1} sur 4`}>
          {['Comprendre', 'Chercher', 'Faire choisir', 'Démarrer'].map((step, i) => <li key={step} className={i < index ? 'is-done' : i === index ? 'is-now' : ''}><span>{i < index ? <CheckCircle2 size={13}/> : i + 1}</span>{step}</li>)}
        </ol>

        {!closed || index === 3 ? <div className="am-item-next"><strong>À faire : {next.title}</strong><p>{next.detail}</p></div> : null}

        <div className="am-item-foot">
          <label className="am-item-status">
            <span>Étape du besoin</span>
            <Select aria-label={`Mettre à jour l’étape de ${item.title}`} value={normalizeNeedStatus(item.status) ?? item.status} onChange={(event) => { const status = event.target.value as NeedStatus; const label = `Étape mise à jour par l’Account Manager : ${(NEED_STATUS[status] ?? NEED_STATUS.nouveau).label}`; if (auth.status === 'authenticated') void operations.setStatus(item.id, status, label).catch((cause) => dispatch({ type: 'TOAST_ADD', toast: { title: 'Étape non enregistrée', description: cause instanceof Error ? cause.message : 'Réessayez.', tone: 'warning' } })); else dispatch({ type: 'NEED_SET_STATUS', id: item.id, status, label }) }}>{[...NEED_FLOW, 'annule' as const].map((value) => <option key={value} value={value}>{(NEED_STATUS[value] ?? NEED_STATUS.nouveau).label}</option>)}</Select>
          </label>
          <span className="am-item-meta">{company?.contactName ? <span>{company.contactName}</span> : null}<span>{item.candidateIds.length} proposition{item.candidateIds.length > 1 ? 's' : ''}</span><span>{item.quoteIds.length} devis</span></span>
          {operations.live ? <NeedDecision need={item} onDone={operations.refresh} /> : null}
          <Link to="/account-manager/entreprises/$id" params={{ id: item.orgId }} className="am-item-link">{next.action}<ArrowRight size={15}/></Link>
        </div>
      </li>
    })}</ul>
    {!visible.length ? <ScopedEmpty icon={<CheckCircle2 size={20}/>} title={items.length ? 'Aucun besoin pour ce filtre' : 'Aucun besoin pour le moment'} description={items.length ? 'Choisissez un autre filtre ci-dessus.' : 'Quand un client dépose un besoin, il apparaît ici avec la prochaine chose à faire.'}/> : null}
  </div></ConciergeGuard>
}
