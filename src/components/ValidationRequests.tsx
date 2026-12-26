import { useEffect, useState } from 'react'
import { Link } from '@tanstack/react-router'
import { CheckCircle2, Clock3, XCircle } from 'lucide-react'
import { Alert, Badge, Button, Input } from '@/components/ui'
import { useAuth } from '@/features/auth/AuthContext'
import { clientFilePath } from '@/features/journey/core'
import { apiRequest } from '@/lib/accompagnement'
import { longDate } from '@/lib/format'

type RawValidationRequest = {
  id?: string | number
  /** Client du parcours : la décision se prend dans son dossier. */
  fileId?: string | null
  requestId?: string | number
  type?: string
  requestType?: string
  kind?: string
  orgName?: string
  organizationName?: string
  companyName?: string
  planName?: string
  offerName?: string
  name?: string
  price?: number | string
  requestedAt?: string
  createdAt?: string
  status?: string
}

export function ValidationRequests() {
  const role = useAuth().user?.role
  const [requests, setRequests] = useState<RawValidationRequest[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState('')
  const [reasons, setReasons] = useState<Record<string, string>>({})

  async function load() {
    setLoading(true)
    setError('')
    try {
      const payload = await apiRequest<{ requests?: RawValidationRequest[] }>('/api/staff/requests')
      setRequests(Array.isArray(payload.requests) ? payload.requests : [])
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Demandes indisponibles.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { void load() }, [])

  async function decide(request: RawValidationRequest, decision: 'approve' | 'refuse') {
    const id = String(request.id ?? request.requestId ?? '')
    const type = String(request.type ?? request.requestType ?? request.kind ?? '')
    if (!id || !type) {
      setError('Cette demande ne contient pas les identifiants nécessaires à son traitement.')
      return
    }
    const key = `${type}:${id}`
    setBusy(key)
    setError('')
    try {
      await apiRequest(`/api/staff/requests/${encodeURIComponent(type)}/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ decision, ...(decision === 'refuse' && reasons[key]?.trim() ? { reason: reasons[key].trim() } : {}) }),
      })
      await load()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Décision non enregistrée.')
    } finally {
      setBusy('')
    }
  }

  const TYPE_LABEL: Record<string, string> = { offer: 'Offre d’accompagnement', needs: 'Abonnement Besoins', saas: 'Accès logiciel (SaaS)' }
  const STATUS_LABEL: Record<string, string> = { pending: 'En attente', en_attente_validation: 'En attente' }

  return (
    <section className="am-block" aria-labelledby="validation-requests-title">
      <div className="am-title-row">
        <h2 id="validation-requests-title" className="am-title">Demandes à valider</h2>
        <button type="button" className="am-inline-btn" onClick={() => void load()} disabled={loading}>Actualiser</button>
      </div>
      <p className="am-sub">Un client a demandé une offre ou un abonnement. Rien n’est activé tant que vous n’avez pas validé.</p>
      {error ? <Alert tone="danger" className="mb-4">{error}</Alert> : null}
      {loading ? <p className="am-sub">Chargement…</p> : null}
      {!loading && requests.length === 0 ? (
        <div className="am-done">
          <span className="am-done-ic"><CheckCircle2 size={22} /></span>
          <div><p className="am-done-title">Aucune demande en attente</p><p className="am-done-text">Les nouvelles demandes apparaîtront ici.</p></div>
        </div>
      ) : null}
      <ul className="am-items am-items-2">
        {requests.map((request, index) => {
          const id = String(request.id ?? request.requestId ?? index)
          const type = String(request.type ?? request.requestType ?? request.kind ?? 'demande')
          const key = `${type}:${id}`
          const orgName = request.orgName ?? request.organizationName ?? request.companyName ?? 'Entreprise non renseignée'
          const planName = request.planName ?? request.offerName ?? request.name ?? 'Formule non renseignée'
          const numericPrice = Number(request.price)
          const date = request.requestedAt ?? request.createdAt
          const refusing = reasons[key] !== undefined
          return (
            <li key={key} className="am-item">
              <div className="am-item-head">
                <div className="am-item-id">
                  <span className="am-item-org">{TYPE_LABEL[type] ?? type.replaceAll('_', ' ')}</span>
                  <h3 className="am-item-title">{orgName}</h3>
                  <p className="am-item-text">Formule demandée : <strong>{planName}</strong></p>
                </div>
                <Badge tone="warning">{STATUS_LABEL[request.status ?? ''] ?? (request.status ? request.status.replaceAll('_', ' ') : 'En attente')}</Badge>
              </div>
              <dl className="am-item-facts am-item-facts-2">
                <div><dt>Prix</dt><dd>{Number.isFinite(numericPrice) && request.price !== undefined && request.price !== '' ? `${numericPrice.toLocaleString('fr-FR')} MAD` : 'Non renseigné'}</dd></div>
                <div><dt>Demandé le</dt><dd className="inline-flex items-center gap-1"><Clock3 size={13} />{date ? longDate(date) : 'Date inconnue'}</dd></div>
              </dl>
              {request.fileId && type === 'offer' ? <p className="am-item-text">Son commercial active l’offre depuis le dossier client.</p> : null}
              {refusing ? (
                <Input value={reasons[key]} onChange={(event) => setReasons((current) => ({ ...current, [key]: event.target.value }))} placeholder="Pourquoi refusez-vous ? (facultatif, le client le verra)" aria-label={`Motif du refus pour ${orgName}`} autoFocus />
              ) : null}
              <div className="am-item-foot">
                {refusing ? (
                  <>
                    <Button size="sm" variant="danger" onClick={() => void decide(request, 'refuse')} disabled={busy === key}><XCircle size={14} />Confirmer le refus</Button>
                    <Button size="sm" variant="outline" onClick={() => setReasons((current) => { const next = { ...current }; delete next[key]; return next })} disabled={busy === key}>Annuler</Button>
                  </>
                ) : (
                  <>
                    {request.fileId ? <Link to={clientFilePath(role, request.fileId) as never}><Button size="sm">{type === 'offer' ? 'Voir le dossier' : 'Enregistrer le paiement'}</Button></Link> : <Button size="sm" onClick={() => void decide(request, 'approve')} disabled={busy === key}><CheckCircle2 size={14} />Valider et activer</Button>}
                    <Button size="sm" variant="outline" onClick={() => setReasons((current) => ({ ...current, [key]: '' }))} disabled={busy === key}>Refuser</Button>
                  </>
                )}
              </div>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
