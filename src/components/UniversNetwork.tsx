import { useEffect, useState, type SyntheticEvent } from 'react'
import { Link } from '@tanstack/react-router'
import type { UniversCompany } from '@/data/univers'
import { SECTORS_CONFIG, type SectorSlug } from '@/lib/sectors'

/** Au-delà, le schéma devient illisible ; toutes les entreprises restent listées dans l'annuaire dessous. */
const MAX_NODES = 24
const MAX_COMPACT_NODES = 14
const COMPACT_QUERY = '(max-width: 767px)'

/** Positions des logos autour d'ALLNEEDS, en % du schéma : un anneau, ou deux au-delà de 8 (10 sur téléphone). */
function networkPositions(count: number, compact: boolean) {
  const place = (n: number, rx: number, ry: number, offset: number) =>
    Array.from({ length: n }, (_, i) => {
      const angle = (i / n) * Math.PI * 2 - Math.PI / 2 + offset
      return { x: 50 + rx * Math.cos(angle), y: 50 + ry * Math.sin(angle) }
    })
  if (compact) return count <= 10 ? place(count, 40, 42, 0) : [...place(5, 25, 22, 0.63), ...place(count - 5, 42, 44, 0)]
  if (count <= 8) return place(count, 33, 38, 0)
  const inner = Math.min(8, Math.round(count * 0.4))
  return [...place(inner, 22, 26, 0.2), ...place(count - inner, 43, 43, 0)]
}

export function UniversNetwork({ companies, filter, onLogoError }: {
  companies: UniversCompany[]
  filter: SectorSlug | 'tous'
  onLogoError: (event: SyntheticEvent<HTMLImageElement>) => void
}) {
  const [compact, setCompact] = useState(() => typeof window !== 'undefined' && window.matchMedia(COMPACT_QUERY).matches)
  useEffect(() => {
    const query = window.matchMedia(COMPACT_QUERY)
    const sync = () => setCompact(query.matches)
    sync()
    query.addEventListener('change', sync)
    return () => query.removeEventListener('change', sync)
  }, [])

  const nodes = companies.slice(0, compact ? MAX_COMPACT_NODES : MAX_NODES)
  const positions = networkPositions(nodes.length, compact)
  const center = <span className="sx-network-center"><img src="/allneeds-logo-dark.svg" alt="ALLNEEDS" width={1030} height={320} /></span>

  return (
    <section className="uv-net mk-bg-ink" aria-labelledby="uv-net-title">
      <div className="mk-wrap uv-net-inner">
        <div className="uv-net-copy">
          <h1 id="uv-net-title" className="uv-net-title">L’univers ALLNEEDS</h1>
          <p className="uv-net-lead">
            Les entreprises et partenaires avec lesquels nous avons travaillé, rangés par secteur.
            Chacune figure ici avec son accord.
          </p>
          <nav className="uv-net-filter" aria-label="Filtrer le schéma par secteur">
            <Link to="/univers" search={{ secteur: 'tous' }} replace resetScroll={false} className="sx-chip" data-selected={filter === 'tous'}>Tous</Link>
            {SECTORS_CONFIG.map((sector) => (
              <Link key={sector.slug} to="/univers" search={{ secteur: sector.slug }} replace resetScroll={false} className="sx-chip" data-selected={filter === sector.slug}>
                {sector.label.fr}
              </Link>
            ))}
          </nav>
        </div>

        {nodes.length ? (
          <div className="sx-network" role="group" aria-label="Réseau des entreprises ALLNEEDS">
            <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
              {positions.map((position, index) => (
                <line key={nodes[index].id} x1="50" y1="50" x2={position.x} y2={position.y} vectorEffect="non-scaling-stroke" />
              ))}
            </svg>
            {center}
            {nodes.map((company, index) => (
              <a key={company.id} href={`#entreprise-${company.id}`} className="sx-node" style={{ left: `${positions[index].x}%`, top: `${positions[index].y}%` }} aria-label={company.name}>
                <img src={company.logo} alt="" width={56} height={56} loading="lazy" onError={onLogoError} />
                <span>{company.name}</span>
              </a>
            ))}
          </div>
        ) : (
          <div className="sx-network is-empty">
            {center}
            <p>Bientôt dans l’univers ALLNEEDS</p>
          </div>
        )}
      </div>
    </section>
  )
}
