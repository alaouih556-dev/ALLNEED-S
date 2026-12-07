import { useState } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { Check, Download, ExternalLink, Printer } from 'lucide-react'
import { PageHeader } from '@/components/layouts'
import { Badge, Button } from '@/components/ui'
import { Panel } from '@/components/admin-kit'
import { SAAS_MONTHLY_PRICE } from '@/lib/saas-subscription'
import { NEEDS_PLAN_CODES, NEEDS_PLAN_LIMITS, NEEDS_PLAN_NAMES, NEEDS_PLAN_PRICES } from '@/lib/besoins'
import { SECTORS_CONFIG } from '@/lib/sectors'
import { modules, titles, type Industry } from '@/features/saas/model'
import { money } from '@/features/commercial/core'

export const Route = createFileRoute('/commercial/presentation-saas')({ component: SaasPresentation })

/*
 * Support de présentation pour les rendez-vous. Tout le contenu vient de la plateforme :
 * prix (saas-subscription, besoins), modules métier (features/saas/model), secteurs (lib/sectors)
 * et captures d'écran réelles (public/previews). Rien n'est inventé ici.
 */
const INDUSTRIES = Object.keys(modules) as Industry[]
const SECTOR_OF: Record<Industry, string> = { sante: 'sante', enseignement: 'enseignement-prive', tourisme: 'tourisme-hotellerie-restauration' }
const SCREENS: Record<Industry, string> = { sante: '/previews/client-sante.png', enseignement: '/previews/client-enseignement.png', tourisme: '/previews/client-tourisme.png' }
const RESOURCES = [
  { file: '/previews/client-sante.png', label: 'Espace métier Santé (capture)' },
  { file: '/previews/client-enseignement.png', label: 'Espace métier Éducation (capture)' },
  { file: '/previews/client-tourisme.png', label: 'Espace métier Tourisme (capture)' },
  { file: '/sales/mini-diagnostic.png', label: 'Mini-diagnostic (capture)' },
  { file: '/sales/inscription.png', label: 'Inscription client (capture)' },
]
const FAQ = [
  { q: 'Combien coûte l’espace métier ?', a: `${SAAS_MONTHLY_PRICE} MAD par mois. C’est un abonnement mensuel, distinct de l’offre d’accompagnement.` },
  { q: 'Quand le client a-t-il accès à ses outils ?', a: 'Après validation de sa demande par ALLNEEDS. Le lien d’accès apparaît alors dans son espace, sans autre démarche.' },
  { q: 'Qui accompagne le client après la signature ?', a: 'Son Account Manager ALLNEEDS, qui répond à ses questions avant et après l’activation.' },
  { q: 'Que se passe-t-il quand je marque un deal « Gagné » ?', a: 'Une demande de compte client est créée et transmise à l’administration, qui la valide. Si l’e-mail correspond déjà à une demande, elle est rattachée au lieu d’être dupliquée.' },
  { q: 'Le client peut-il compléter avec l’abonnement Besoins ?', a: `Oui : ${NEEDS_PLAN_CODES.map((c) => `${NEEDS_PLAN_NAMES[c]} ${NEEDS_PLAN_PRICES[c]} MAD`).join(', ')} par mois, selon le nombre de besoins à traiter.` },
]

function SaasPresentation() {
  const [industry, setIndustry] = useState<Industry>('sante')
  const sector = SECTORS_CONFIG.find((s) => s.slug === SECTOR_OF[industry] || s.key === SECTOR_OF[industry])
  return (
    <div className="space-y-5 cm-present">
      <PageHeader eyebrow="Support de rendez-vous" title="Présentation de l’espace métier ALLNEEDS" description="À montrer au prospect pendant la rencontre. Prix, modules et captures sont ceux de la plateforme." actions={<Button variant="outline" onClick={() => window.print()}><Printer size={15} />Imprimer / PDF</Button>} />

      <Panel title="L’offre en bref">
        <div className="grid gap-5 p-5 md:grid-cols-[minmax(0,1fr)_auto] md:items-center">
          <ul className="space-y-2 text-sm text-ink-800">
            <li className="flex gap-2"><Check size={16} className="mt-0.5 shrink-0 text-emerald-600" />Un espace de gestion adapté au secteur de l’établissement.</li>
            <li className="flex gap-2"><Check size={16} className="mt-0.5 shrink-0 text-emerald-600" />Abonnement mensuel, distinct de l’offre d’accompagnement.</li>
            <li className="flex gap-2"><Check size={16} className="mt-0.5 shrink-0 text-emerald-600" />Accès ouvert après validation de la demande par ALLNEEDS.</li>
            <li className="flex gap-2"><Check size={16} className="mt-0.5 shrink-0 text-emerald-600" />Un Account Manager répond aux questions avant et après l’activation.</li>
          </ul>
          <div className="cm-price"><strong>{SAAS_MONTHLY_PRICE}</strong><span>MAD / mois</span></div>
        </div>
      </Panel>

      <Panel title="Modules par secteur" description="Secteurs pour lesquels l’espace métier est disponible aujourd’hui." action={<div className="flex flex-wrap gap-1.5">{INDUSTRIES.map((x) => <Button key={x} size="sm" variant={x === industry ? 'primary' : 'ghost'} onClick={() => setIndustry(x)}>{titles[x]}</Button>)}</div>}>
        <div className="grid gap-5 p-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
          <div className="space-y-4">
            <ul className="space-y-3">
              {modules[industry].map((m) => <li key={m.id}><b className="block text-ink-950">{m.title}</b><span className="text-sm text-ink-600">{m.description}</span></li>)}
            </ul>
            {sector ? (
              <div className="border-t border-ink-100 pt-4">
                <h3 className="mb-2 text-sm font-semibold text-ink-900">Pour quels établissements</h3>
                <ul className="space-y-2 text-sm">{sector.establishmentTypes.map((t) => <li key={t.value}><b className="text-ink-900">{t.title.fr}</b> : <span className="text-ink-600">{t.description.fr}</span></li>)}</ul>
              </div>
            ) : null}
          </div>
          <figure className="cm-shot"><img src={SCREENS[industry]} alt={`Capture de l’espace métier ${titles[industry]}`} loading="lazy" /><figcaption>Espace métier {titles[industry]} (capture de la plateforme)</figcaption></figure>
        </div>
      </Panel>

      <Panel title="Démonstration" description="Pages publiques à ouvrir avec le prospect.">
        <div className="flex flex-wrap gap-2 p-5">
          <a href="/diagnostic" target="_blank" rel="noreferrer"><Button variant="outline"><ExternalLink size={15} />Mini-diagnostic</Button></a>
          <a href="/univers" target="_blank" rel="noreferrer"><Button variant="outline"><ExternalLink size={15} />Univers par secteur</Button></a>
          <a href="/inscription" target="_blank" rel="noreferrer"><Button variant="outline"><ExternalLink size={15} />Inscription</Button></a>
        </div>
      </Panel>

      <Panel title="Tarifs" description="Prix de la plateforme, en MAD par mois.">
        <div className="overflow-x-auto">
          <table className="cm-table">
            <thead><tr><th>Abonnement</th><th>Contenu</th><th className="text-right">Prix</th></tr></thead>
            <tbody>
              <tr><td><b>Espace métier SaaS</b></td><td>Modules du secteur, accès après validation ALLNEEDS</td><td className="text-right tabular-nums">{money(SAAS_MONTHLY_PRICE)}</td></tr>
              {NEEDS_PLAN_CODES.map((c) => {
                const l = NEEDS_PLAN_LIMITS[c]
                return <tr key={c}><td><b>Besoins {NEEDS_PLAN_NAMES[c]}</b>{c === 'AVANCE' ? <Badge tone="brand" className="ml-2">Proposition recommandée</Badge> : null}</td><td>{l.monthlyLimit} besoins par mois · jusqu’à {l.proposalsLimit} propositions · délai cible {l.targetDelayHours} h{l.negotiatedProposal ? ' · proposition négociée' : ''}</td><td className="text-right tabular-nums">{money(NEEDS_PLAN_PRICES[c])}</td></tr>
              })}
            </tbody>
          </table>
        </div>
      </Panel>

      <div className="grid gap-5 xl:grid-cols-2">
        <Panel title="Questions fréquentes">
          <div className="divide-y divide-ink-100">
            {FAQ.map((f) => <details key={f.q} className="px-5 py-3"><summary className="cursor-pointer font-semibold text-ink-900">{f.q}</summary><p className="mt-2 text-sm text-ink-700">{f.a}</p></details>)}
          </div>
        </Panel>
        <Panel title="Ressources à télécharger">
          <ul className="divide-y divide-ink-100">
            {RESOURCES.map((r) => <li key={r.file} className="flex items-center gap-3 px-5 py-3"><span className="flex-1 text-sm text-ink-800">{r.label}</span><a href={r.file} download><Button size="sm" variant="ghost"><Download size={14} />PNG</Button></a></li>)}
            <li className="flex items-center gap-3 px-5 py-3"><span className="flex-1 text-sm text-ink-800">Cette présentation</span><Button size="sm" variant="ghost" onClick={() => window.print()}><Printer size={14} />PDF</Button></li>
          </ul>
        </Panel>
      </div>
    </div>
  )
}
