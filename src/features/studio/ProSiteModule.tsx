import { useEffect, useState } from 'react'
import { Link } from '@tanstack/react-router'
import { ArrowRight, ExternalLink, PenLine, Plus, ShieldCheck } from 'lucide-react'
import { Alert, Button } from '@/components/ui'
import { EmptyBox, LoadingRows, Panel } from '@/components/admin-kit'
import { useAuth } from '@/features/auth/AuthContext'
import { StatusPill } from '@/features/projects/shell'
import { formatDateTime, type WebsiteSummary } from '@/features/projects/api'
import { WebsiteWizard } from '@/features/projects/WebsiteWizard'
import { api, errorMessage, type MiniSite } from './api'
import { ModuleHeader, useStudio } from './kit'

/* ---------- 9. Site Web Professionnel : demandes et livraisons existantes, réalisées par l'équipe ---------- */
export function ProSiteModule() {
  const { profile, go } = useStudio()
  const auth = useAuth()
  const [requests, setRequests] = useState<WebsiteSummary[] | null>(null)
  const [sites, setSites] = useState<MiniSite[]>([])
  const [creating, setCreating] = useState(false)
  const [error, setError] = useState('')
  const canRequest = Boolean(auth.user?.tools?.websites)
  const base = auth.user?.tools?.websiteAdmin ? '/admin/sites-web' : '/sites-web'

  useEffect(() => {
    if (!profile.orgId || !canRequest) { setRequests([]); return }
    Promise.all([api<WebsiteSummary[]>('/api/websites'), api<MiniSite[]>(`/api/studio/profiles/${profile.id}/sites`)])
      .then(([rows, miniSites]) => { setRequests(rows.filter((row) => row.orgId === profile.orgId)); setSites(miniSites) })
      .catch((cause) => setError(errorMessage(cause)))
  }, [profile.id, profile.orgId, canRequest])

  const header = <ModuleHeader icon={<ShieldCheck size={20} />} title="Site Web Professionnel" description="Un site complet préparé par l’équipe ALLNEEDS, à partir de votre profil et, si vous le souhaitez, de votre mini-site IA comme référence." provider="Équipe ALLNEEDS" />
  if (!profile.orgId) return <div className="space-y-5">{header}<Alert tone="info" title="Espace prospect">Une demande de site professionnel se fait pour un compte client. Rattachez d’abord ce profil au compte du client depuis « Profil d’entreprise ».</Alert><Button variant="outline" onClick={() => go('profile')}>Ouvrir le profil</Button></div>
  if (!canRequest) return <div className="space-y-5">{header}<Alert tone="warning">Votre compte ne permet pas de demander un site professionnel pour cette entreprise.</Alert></div>

  const previewable = sites.filter((site) => site.currentVersion > 0)
  if (creating && !previewable.length) {
    return (
      <div className="space-y-5">
        {header}
        <Button variant="ghost" onClick={() => setCreating(false)}>← Retour aux demandes</Button>
        <Alert tone="info" title="Aperçu requis avant la demande">Générez d’abord un mini-site IA et vérifiez son aperçu : il sert de référence réelle au développeur. La demande s’ouvre dès que l’aperçu est prêt.</Alert>
        <Button onClick={() => go('site')}>Générer le mini-site</Button>
      </div>
    )
  }
  if (creating) {
    const brand = profile.brand?.palette
    return (
      <div className="space-y-5">
        {header}
        <Button variant="ghost" onClick={() => setCreating(false)}>← Retour aux demandes</Button>
        <WebsiteWizard embedded prefill={{
          orgId: profile.orgId,
          aiSites: previewable.map((site) => ({ id: site.id, name: `${site.name} · v${site.currentVersion}` })),
          values: {
            company: profile.companyName, description: profile.description || profile.descriptions.longDescription || '', contactName: profile.contactName || '', phone: profile.phone || '', email: profile.email || '',
            address: profile.address || '', city: profile.city || '', country: profile.country || 'Maroc', socialLinks: profile.socialLinks.join('\n'), existingUrl: profile.websiteUrl || '',
            colors: brand ? `${brand.primary}, ${brand.secondary}, ${brand.accent}` : '', introduction: profile.descriptions.presentation || '', servicesDescription: profile.services || '', productInfo: profile.products || '',
            objective: profile.objectives || '', audience: profile.audience || '', marketingMessage: profile.descriptions.usp || '', whatsapp: Boolean(profile.phone),
          },
        }} />
      </div>
    )
  }

  return (
    <div className="space-y-5">
      {header}
      {error ? <Alert tone="danger">{error}</Alert> : null}
      <Panel title="Vos demandes" action={<Button size="sm" variant="outline" onClick={() => setCreating(true)}><Plus size={14} />Nouvelle demande</Button>}>
        {requests === null ? <LoadingRows count={3} /> : requests.length ? (
          <ul className="st-requests">
            {requests.map((request) => (
              <li key={request.id}>
                <div className="min-w-0">
                  <b>{request.company}</b>
                  <small>{request.reference} · mis à jour {formatDateTime(request.updatedAt)}</small>
                </div>
                <StatusPill status={request.status} />
                {request.status === 'delivered' && request.websiteUrl ? (
                  <div className="st-delivered">
                    <strong>Votre site web est prêt !</strong>
                    <a href={request.websiteUrl} target="_blank" rel="noopener noreferrer"><Button size="sm"><ExternalLink size={13} />Voir mon site</Button></a>
                    {request.canRevise ? <Link to={`${base}/${request.id}` as never}><Button size="sm" variant="outline"><PenLine size={13} />Demander une modification</Button></Link> : null}
                  </div>
                ) : <Link to={`${base}/${request.id}` as never} className="text-sm font-semibold text-brand-700">Suivre<ArrowRight size={13} className="ml-1 inline" /></Link>}
              </li>
            ))}
          </ul>
        ) : <EmptyBox icon={<ShieldCheck size={20} />} title="Aucune demande" text="Notre équipe prépare votre site web personnalisé dès réception de votre demande." action={<Button size="sm" onClick={() => setCreating(true)}><Plus size={14} />Demander mon site</Button>} />}
      </Panel>
    </div>
  )
}
