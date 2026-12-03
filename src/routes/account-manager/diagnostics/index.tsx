import { isSectorActive } from '@/lib/active-sectors'
import { Link, createFileRoute } from '@tanstack/react-router'
import { useEffect, useState } from 'react'
import { ArrowRight, Check } from 'lucide-react'
import { LoadingRows } from '@/components/admin-kit'
import { ConciergeHeading } from '@/features/account-manager/ScopedSection'
import { useSubmittedDiagnostics } from '@/features/parcours/useDiagnosticRecord'
import { PACKS, type SectorKey } from '@/features/health360/packs'
import { diagnosticStaffStatusLabel } from '@/lib/diagnostic-status'
import { Alert, Badge } from '@/components/ui'

export const Route = createFileRoute('/account-manager/diagnostics/')({ component: ConciergeDiagnostics })

function sectorKey(sector?: string): SectorKey {
  return sector === 'sante' || sector === 'enseignement' || sector === 'tourisme' ? sector : 'sante'
}

function contactLine(record: { conciergeRequest?: { contact?: string; phone?: string; city?: string } | null }) {
  const request = record.conciergeRequest
  return [request?.contact, request?.city].filter(Boolean).join(', ')
}

const frDate = (value?: string | null) => (value ? new Date(value).toLocaleDateString('fr-FR') : '')

function ConciergeDiagnostics() {
  const { records: allRecords, loading, error, refresh } = useSubmittedDiagnostics()
  const [names, setNames] = useState<Record<string, string>>({})
  useEffect(() => {
    // Noms des entreprises, au cas où le diagnostic ne les contient pas.
    fetch('/api/account-manager/orgs', { credentials: 'same-origin', cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : []))
      .then((orgs: Array<{ id: string; name: string }>) => setNames(Object.fromEntries(orgs.map((o) => [o.id, o.name]))))
      .catch(() => {})
  }, [])
  const companyName = (record: { orgId: string; orgName?: string; conciergeRequest?: { company?: string } | null }) =>
    record.conciergeRequest?.company || record.orgName || names[record.orgId] || 'Entreprise'
  const records = allRecords.filter((item) => !item.sector || isSectorActive(item.sector))
  const toAnalyse = records.filter((item) => item.status !== 'restitue')
  const published = records.filter((item) => item.status === 'restitue')

  return (
    <div className="am-home">
      <ConciergeHeading
        eyebrow="Suivi"
        title="Diagnostics"
        description={loading ? 'Chargement…' : toAnalyse.length ? `${toAnalyse.length} diagnostic${toAnalyse.length > 1 ? 's' : ''} à lire. Ouvrez-le, lisez les réponses, puis publiez le bilan.` : 'Aucun diagnostic à lire. Le client ne voit le bilan que lorsque vous le publiez.'}
      />

      {error ? <Alert tone="warning" title="Diagnostics indisponibles" className="mb-5">{error} <button type="button" className="am-inline-btn" onClick={() => void refresh()}>Réessayer</button></Alert> : null}

      <section className="am-block" aria-labelledby="diag-read">
        <h2 id="diag-read" className="am-title">À lire <span className="am-count">{loading ? '–' : toAnalyse.length}</span></h2>
        <p className="am-sub">Le client a répondu aux questions. Lisez ses réponses, puis publiez le bilan.</p>
        {loading && !records.length ? <LoadingRows /> : null}
        {!loading && !toAnalyse.length ? (
          <div className="am-done">
            <span className="am-done-ic"><Check size={22} /></span>
            <div><p className="am-done-title">Rien à lire</p><p className="am-done-text">Quand un client envoie ses réponses, elles apparaissent ici.</p></div>
          </div>
        ) : null}
        <ul className="am-orgs">
          {toAnalyse.map((record) => (
            <li key={record.id}>
              <Link to="/account-manager/diagnostics/$id" params={{ id: record.id }} className="am-org am-org-2">
                <span className="am-org-id">
                  <span className="am-org-name">{companyName(record)}</span>
                  <span className="am-org-city">{[PACKS[sectorKey(record.sector)].label, contactLine(record), `envoyé le ${frDate(record.createdAt)}`].filter(Boolean).join(', ')}</span>
                </span>
                <span className="am-todo-btn">Lire<ArrowRight size={16} /></span>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <section className="am-block" aria-labelledby="diag-done">
        <h2 id="diag-done" className="am-title">Bilans publiés <span className="am-count">{loading ? '–' : published.length}</span></h2>
        <p className="am-sub">Le client peut les voir dans son espace.</p>
        {!loading && !published.length ? <p className="am-sub">Aucun bilan publié pour l’instant.</p> : null}
        <ul className="am-orgs">
          {published.map((record) => (
            <li key={record.id}>
              <Link to="/account-manager/diagnostics/$id" params={{ id: record.id }} className="am-org am-org-2">
                <span className="am-org-id">
                  <span className="am-org-name">{companyName(record)}</span>
                  <span className="am-org-city">{PACKS[sectorKey(record.sector)].label}{record.publishedAt ? `, publié le ${frDate(record.publishedAt)}` : ''}</span>
                </span>
                <span className="am-org-badges">
                  {record.restitutionVisible === false ? <Badge tone="neutral">Caché au client</Badge> : <Badge tone="success">Visible par le client</Badge>}
                  <span className="am-org-open">Ouvrir<ArrowRight size={15} /></span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </div>
  )
}
