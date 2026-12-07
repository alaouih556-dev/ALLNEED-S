import { useEffect, useMemo, useState } from 'react'
import { Link, createFileRoute } from '@tanstack/react-router'
import { Building2, Eye, Search } from 'lucide-react'
import { PageHeader } from '@/components/layouts'
import { Alert, Badge, Button, Input, Modal } from '@/components/ui'
import { EmptyBox, LoadingRows, Panel } from '@/components/admin-kit'
import { errorText, fieldSend, money, shortDate, useFieldQuery, type FieldClient } from '@/features/commercial/core'

export const Route = createFileRoute('/commercial/clients')({ component: MyClients })

const REG_STATUS: Record<string, 'warning' | 'success' | 'danger' | 'neutral'> = {
  'En attente de validation ALLNEEDS': 'warning',
  'Client actif': 'success',
  'Refusé': 'danger',
  'Désactivé': 'neutral',
}
const SUB_STATUS: Record<string, { label: string; tone: 'warning' | 'success' | 'danger' | 'neutral' }> = {
  active: { label: 'Actif', tone: 'success' },
  pending: { label: 'En attente', tone: 'warning' },
  en_attente_validation: { label: 'En attente', tone: 'warning' },
  refused: { label: 'Refusé', tone: 'danger' },
  refusee: { label: 'Refusé', tone: 'danger' },
  cancelled: { label: 'Résilié', tone: 'neutral' },
}
const regStatus = (s: string) => ({ label: s, tone: REG_STATUS[s] || ('neutral' as const) })
const subStatus = (s: string | null) => (s ? SUB_STATUS[s] || { label: s, tone: 'neutral' as const } : null)
const NOT_TRACKED = 'Non suivi dans la plateforme'

/** Clients convertis par le commercial connecté. Lecture seule : abonnements et facturation restent gérés par l'administration. */
function MyClients() {
  const { data, error, loading } = useFieldQuery<{ rows: FieldClient[] }>('/clients')
  const [q, setQ] = useState('')
  const [open, setOpen] = useState<string | null>(null)
  const rows = useMemo(() => {
    const needle = q.trim().toLowerCase()
    return (data?.rows ?? []).filter((c) => !needle || [c.company, c.contactPerson, c.email, c.sector, c.city].join(' ').toLowerCase().includes(needle))
  }, [data, q])

  return (
    <div className="space-y-5">
      <PageHeader eyebrow="Commercial" title="Mes clients" description="Les prospects que vous avez convertis. Les abonnements et la facturation sont gérés par l’administration ALLNEEDS : cette page est en lecture seule." />
      {error ? <Alert tone="danger">{error}</Alert> : null}
      <Panel title={`${data?.rows.length ?? 0} client(s)`} action={<label className="cm-search"><Search size={15} /><Input aria-label="Rechercher un client" placeholder="Rechercher…" value={q} onChange={(e) => setQ(e.target.value)} /></label>}>
        {loading && !data ? <LoadingRows count={4} /> : rows.length === 0 ? (
          <EmptyBox icon={<Building2 size={20} />} title={q ? 'Aucun client ne correspond' : 'Aucun client converti pour l’instant'} text={q ? 'Modifiez votre recherche.' : 'Quand vous marquez un rendez-vous « Gagné », le client apparaît ici après validation de son compte.'} action={q ? undefined : <Link to={'/commercial/rendez-vous' as never}><Button size="sm">Mes rendez-vous</Button></Link>} />
        ) : (
          <div className="overflow-x-auto">
            <table className="cm-table">
              <thead><tr><th>Entreprise</th><th>Secteur</th><th>Formule</th><th>Abonnement</th><th>Début</th><th>Renouvellement</th><th>Paiement</th><th>Converti le</th><th><span className="sr-only">Actions</span></th></tr></thead>
              <tbody>
                {rows.map((c) => {
                  const reg = regStatus(c.status)
                  const sub = subStatus(c.subscriptionStatus)
                  return (
                    <tr key={c.id}>
                      <td><b className="block text-ink-950">{c.company}</b><span className="text-xs text-ink-500">{c.contactPerson}{c.email ? ` · ${c.email}` : ''}</span></td>
                      <td>{c.sector || '—'}</td>
                      <td>{c.plan || (c.proposalLabel ? <span><span className="block text-ink-900">{c.proposalLabel}</span><span className="text-xs text-ink-500">Prévue · {money(c.proposal?.monthlyTotal || 0)} / mois</span></span> : <span className="text-ink-400">Aucune</span>)}</td>
                      <td>{sub ? <Badge tone={sub.tone}>{sub.label}</Badge> : <Badge tone={reg.tone}>{reg.label}</Badge>}</td>
                      <td className="tabular-nums">{shortDate(c.subscriptionStart)}</td>
                      <td className="tabular-nums">{shortDate(c.renewalDate)}</td>
                      <td>{c.paymentStatus || <span className="text-xs text-ink-500">{NOT_TRACKED}</span>}</td>
                      <td className="tabular-nums">{shortDate(c.convertedAt)}</td>
                      <td><Button size="sm" variant="ghost" onClick={() => setOpen(c.id)}><Eye size={14} />Détails</Button></td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
      {open ? <ClientModal id={open} onClose={() => setOpen(null)} /> : null}
    </div>
  )
}

function ClientModal({ id, onClose }: { id: string; onClose: () => void }) {
  const [c, setC] = useState<FieldClient | null>(null)
  const [error, setError] = useState('')
  useEffect(() => { fieldSend<FieldClient>(`/clients/${encodeURIComponent(id)}`).then(setC).catch((e) => setError(errorText(e))) }, [id])
  const reg = c ? regStatus(c.status) : null
  return (
    <Modal open onClose={onClose} title={c?.company || 'Client'} description={c ? [c.contactPerson, c.sector, c.city].filter(Boolean).join(' · ') : undefined}>
      {error ? <Alert tone="danger">{error}</Alert> : !c ? <LoadingRows count={3} /> : (
        <div className="space-y-4">
          <dl className="cm-detail">
            <div><dt>Compte</dt><dd><Badge tone={reg!.tone}>{reg!.label}</Badge></dd></div>
            <div><dt>Contact</dt><dd>{[c.contactPerson, c.email, c.phone].filter(Boolean).join(' · ') || '—'}</dd></div>
            <div><dt>Converti le</dt><dd>{shortDate(c.convertedAt)}</dd></div>
            <div><dt>Compte validé le</dt><dd>{c.approvedAt ? shortDate(c.approvedAt) : 'En attente de validation'}</dd></div>
            <div><dt>Formule signée</dt><dd>{c.proposalLabel ? `${c.proposalLabel} · ${money(c.proposal?.monthlyTotal || 0)} / mois${c.proposal?.offerCode ? ` · offre ${money(c.proposal.offerPrice)}` : ''}` : '—'}</dd></div>
            <div><dt>Statut de paiement</dt><dd>{c.paymentStatus || NOT_TRACKED}</dd></div>
          </dl>
          <div>
            <h3 className="mb-2 text-sm font-semibold text-ink-900">Abonnements</h3>
            {c.subscriptions?.length ? (
              <ul className="divide-y divide-ink-100 rounded-xl border border-ink-100">
                {c.subscriptions.map((s) => {
                  const st = subStatus(s.status)
                  return (
                    <li key={s.id} className="flex flex-wrap items-center gap-2 px-4 py-3 text-sm">
                      <span className="min-w-0 flex-1"><b className="text-ink-900">{s.planName}</b><span className="block text-xs text-ink-500">{s.kind === 'saas' ? 'Espace métier SaaS' : 'Abonnement Besoins'} · {money(s.price)} / mois</span></span>
                      <span className="text-xs text-ink-600">Début {shortDate(s.startDate)} · Renouvellement {shortDate(s.renewalDate)}</span>
                      {st ? <Badge tone={st.tone}>{st.label}</Badge> : null}
                    </li>
                  )
                })}
              </ul>
            ) : <p className="text-sm text-ink-500">Aucun abonnement pour l’instant.</p>}
          </div>
          {c.appointmentId ? <Link to={'/commercial/rendez-vous/$id' as never} params={{ id: c.appointmentId } as never} onClick={onClose} className="inline-block text-sm font-semibold underline">Voir le rendez-vous d’origine</Link> : null}
        </div>
      )}
    </Modal>
  )
}
