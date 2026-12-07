import { useEffect, useMemo, type SyntheticEvent } from 'react'
import { Link, createFileRoute, useNavigate } from '@tanstack/react-router'
import { ArrowRight, ExternalLink, MapPin } from 'lucide-react'
import { CtaBand } from '@/components/marketing'
import { UniversNetwork } from '@/components/UniversNetwork'
import { UNIVERS_COMPANIES, isPlaceholderCompany, type UniversCompany } from '@/data/univers'
import { t, useLang } from '@/i18n'
import { onSectorChange, readSelectedSector } from '@/lib/sector-filter'
import { SECTORS_CONFIG, getSector, type SectorSlug } from '@/lib/sectors'

const PAGE_TITLE = 'L’univers ALLNEEDS — Entreprises et partenaires'
const PAGE_DESCRIPTION = 'Découvrez les entreprises et partenaires avec lesquels ALLNEEDS a travaillé, dans ses 9 secteurs d’activité.'
const PLACEHOLDER_LOGO = '/univers/placeholder-logo.svg'
const ALL = 'tous'

type Filter = SectorSlug | typeof ALL

export const Route = createFileRoute('/_public/univers')({
  validateSearch: (search: Record<string, unknown>): { secteur?: Filter } => {
    if (search.secteur === ALL) return { secteur: ALL }
    const sector = getSector(search.secteur)
    return sector ? { secteur: sector.slug } : {}
  },
  component: UniversPage,
  head: () => ({ meta: [{ title: PAGE_TITLE }, { name: 'description', content: PAGE_DESCRIPTION }] }),
})

/** Les entrées d'exemple ne doivent jamais passer pour de vraies références en production. */
const COMPANIES = UNIVERS_COMPANIES.filter((company) => import.meta.env.DEV || !isPlaceholderCompany(company))

function onLogoError(event: SyntheticEvent<HTMLImageElement>) {
  if (!event.currentTarget.src.endsWith(PLACEHOLDER_LOGO)) event.currentTarget.src = PLACEHOLDER_LOGO
}

function UniversPage() {
  const { secteur } = Route.useSearch()
  const navigate = useNavigate({ from: '/univers' })
  const lang = useLang()
  // Sans filtre dans l'adresse, on ouvre sur le secteur choisi sur le site.
  const filter: Filter = secteur ?? readSelectedSector() ?? ALL

  useEffect(() => {
    document.title = t(PAGE_TITLE)
    document.querySelector('meta[name="description"]')?.setAttribute('content', t(PAGE_DESCRIPTION))
  }, [lang])

  // Le sélecteur de l'en-tête change aussi le filtre de cette page.
  useEffect(() => onSectorChange((choice) => {
    void navigate({ search: { secteur: choice.sector ?? ALL }, replace: true, resetScroll: false })
  }), [navigate])

  const bySector = useMemo(() => new Map(SECTORS_CONFIG.map((sector) => [sector.slug, COMPANIES.filter((company) => company.sector === sector.slug)])), [])
  const shown = filter === ALL ? COMPANIES : bySector.get(filter)!
  const groups = SECTORS_CONFIG.filter((sector) => filter === ALL || sector.slug === filter)
  const signupSearch = filter === ALL ? {} : { secteur: filter }

  return (
    <div className="mk">
      <UniversNetwork companies={shown} filter={filter} onLogoError={onLogoError} />

      {COMPANIES.length ? (
        <section className="uv-dir">
          <div className="mk-wrap uv-dir-inner">
            <nav className="uv-index" aria-label="Filtrer par secteur">
              <Link to="/univers" search={{ secteur: ALL }} replace resetScroll={false} className="uv-index-item" data-active={filter === ALL}>
                <span className="uv-index-name">Tous les secteurs</span>
                <span className="uv-index-count">{COMPANIES.length}</span>
              </Link>
              {SECTORS_CONFIG.map((sector) => {
                const Icon = sector.icon
                return (
                  <Link key={sector.slug} to="/univers" search={{ secteur: sector.slug }} replace resetScroll={false} className="uv-index-item" data-active={filter === sector.slug}>
                    <Icon aria-hidden />
                    <span className="uv-index-name">{sector.label.fr}</span>
                    <span className="uv-index-count">{bySector.get(sector.slug)!.length}</span>
                  </Link>
                )
              })}
            </nav>

            <div className="uv-groups">
              {groups.map((sector) => {
                const companies = bySector.get(sector.slug)!
                const Icon = sector.icon
                return (
                  <section key={sector.slug} className="uv-group" aria-labelledby={`uv-${sector.slug}`}>
                    <div className="uv-group-head">
                      <span className="uv-group-ic"><Icon aria-hidden /></span>
                      <h2 id={`uv-${sector.slug}`}>{sector.label.fr}</h2>
                      <Link to="/secteurs/$sector" params={{ sector: sector.slug }} className="uv-group-link">Voir le secteur</Link>
                    </div>
                    {companies.length ? (
                      <ul className="uv-list">
                        {companies.map((company) => <CompanyRow key={company.id} company={company} lang={lang} />)}
                      </ul>
                    ) : (
                      <p className="uv-none">
                        Aucune entreprise publiée dans ce secteur pour l’instant.{' '}
                        <Link to="/inscription" search={{ secteur: sector.slug }}>Faire le point gratuitement</Link>
                      </p>
                    )}
                  </section>
                )
              })}
            </div>
          </div>
        </section>
      ) : (
        <section className="uv-dir">
          <div className="mk-wrap">
          <div className="uv-soon">
            <h2 className="mk-h3">Les premières références arrivent.</h2>
            <p className="mk-body">
              Nous publions une entreprise ici seulement une fois l’accompagnement terminé et avec son accord.
              En attendant, découvrez comment nous travaillons dans votre secteur.
            </p>
            <div className="uv-soon-actions">
              <Link to="/secteurs" className="mk-btn mk-btn-line">Voir les secteurs</Link>
              <Link to="/inscription" search={signupSearch} className="mk-btn mk-btn-dark">Faire le point gratuitement <ArrowRight /></Link>
            </div>
          </div>
          </div>
        </section>
      )}

      {COMPANIES.length ? (
        <CtaBand
          eyebrow="Rejoindre l’univers"
          title="Votre entreprise a sa place ici."
          description="Commencez par un diagnostic offert, sans engagement."
          primary={{ label: 'Faire le point gratuitement', to: '/inscription', search: signupSearch }}
          secondary={{ label: 'Nous contacter', to: '/contact' }}
          showOffer={false}
        />
      ) : null}
    </div>
  )
}

function CompanyRow({ company, lang }: { company: UniversCompany; lang: 'fr' | 'en' }) {
  return (
    <li id={`entreprise-${company.id}`} className="uv-row">
      <img src={company.logo} alt={`Logo ${company.name}`} width={52} height={52} loading="lazy" onError={onLogoError} />
      <div className="uv-row-id">
        <h3>{company.name}</h3>
        <p className="uv-city"><MapPin aria-hidden /> {company.city}</p>
        {isPlaceholderCompany(company) ? <span className="uv-placeholder">Exemple à remplacer</span> : null}
      </div>
      <p className="uv-row-desc">{lang === 'en' ? company.description_en : company.description_fr}</p>
      {company.url ? <a href={company.url} target="_blank" rel="noopener noreferrer" className="uv-row-link">Voir le site <ExternalLink aria-hidden /></a> : <span className="uv-row-link" aria-hidden />}
    </li>
  )
}
