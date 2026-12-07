import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Link, useNavigate, useRouterState } from '@tanstack/react-router'
import { ArrowRight, Check, ChevronDown, LayoutGrid } from 'lucide-react'
import { useAuth } from '@/features/auth/AuthContext'
import { cn } from '@/lib/utils'
import { SECTORS_CONFIG, getSector, type SectorSlug } from '@/lib/sectors'
import { chooseAllSectors, onSectorChange, readSectorChoice, selectSector, useSectorChoice, useSelectedSector } from '@/lib/sector-filter'
import { SECTOR_UI } from '@/sectors'

/** Paramètre d'URL transmis à l'inscription pour conserver le secteur choisi. */
export const signupSearch = (sector: SectorSlug | null | undefined) => (sector ? { secteur: sector } : {})

/** Lien « Faire le point gratuitement » : conserve toujours le secteur choisi. */
export function SignupLink({ className, children, onClick }: { className?: string; children: ReactNode; onClick?: () => void }) {
  const sector = useSelectedSector()
  return <Link to="/inscription" search={signupSearch(sector)} className={className} onClick={onClick}>{children}</Link>
}

/* Pages où l'écran de choix ne s'affiche pas : la page secteur choisit d'elle-même, les pages légales restent accessibles. */
const GATE_EXEMPT = [/^\/secteurs\/[^/]+/, /^\/conditions/]

/** Première visite : choix du secteur avant d'afficher le site. */
export function SectorGate() {
  const choice = useSectorChoice()
  const pathname = useRouterState({ select: (state) => state.location.pathname })
  const navigate = useNavigate()
  const [picked, setPicked] = useState<SectorSlug | null>(null)
  const first = useRef<HTMLButtonElement>(null)
  const open = choice.mode === 'unset' && !GATE_EXEMPT.some((pattern) => pattern.test(pathname))

  useEffect(() => {
    if (!open) return
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    first.current?.focus()
    return () => { document.body.style.overflow = previous }
  }, [open])

  if (!open) return null
  const confirm = () => {
    if (!picked) return
    selectSector(picked)
    if (pathname !== '/') void navigate({ to: '/' })
    window.scrollTo({ top: 0 })
  }
  return (
    <div className="mk sg-overlay" role="dialog" aria-modal="true" aria-labelledby="sg-title">
      <div className="sg-panel">
        <img src="/allneeds-logo.svg" alt="allneeds" className="sg-logo" />
        <p className="mk-eyebrow">{SECTOR_UI.gate.eyebrow.fr}</p>
        <h1 id="sg-title" className="sg-title">{SECTOR_UI.gate.title.fr}</h1>
        <p className="sg-lead">{SECTOR_UI.gate.lead.fr}</p>
        <div className="sg-grid" role="radiogroup" aria-label={SECTOR_UI.switcher.label.fr}>
          {SECTORS_CONFIG.map((sector, index) => {
            const Icon = sector.icon
            const active = picked === sector.slug
            return (
              <button
                key={sector.slug}
                ref={index === 0 ? first : undefined}
                type="button"
                role="radio"
                aria-checked={active}
                className={cn('sg-card', active && 'is-active')}
                onClick={() => setPicked(sector.slug)}
                onDoubleClick={() => { setPicked(sector.slug); selectSector(sector.slug); if (pathname !== '/') void navigate({ to: '/' }) }}
              >
                <span className="sg-ic"><Icon /></span>
                <strong>{sector.label.fr}</strong>
                <span className="sg-types">{sector.establishmentTypes.map((type, i) => <span key={type.value}>{i > 0 ? ' · ' : ''}<span>{type.title.fr}</span></span>)}</span>
                <span className="sg-check" aria-hidden="true"><Check /></span>
              </button>
            )
          })}
        </div>
        <div className="sg-actions">
          <button type="button" className="mk-btn mk-btn-dark" disabled={!picked} onClick={confirm}>
            {SECTOR_UI.gate.confirm.fr} <ArrowRight />
          </button>
          <button type="button" className="mk-btn mk-btn-line" onClick={() => chooseAllSectors()}>
            <LayoutGrid /> {SECTOR_UI.gate.all.fr}
          </button>
        </div>
        <p className="sg-hint">{SECTOR_UI.gate.hint.fr}</p>
      </div>
    </div>
  )
}

/** Sélecteur de secteur dans l'en-tête : change toute l'expérience du site. */
export function SectorSwitcher({ className, onPicked }: { className?: string; onPicked?: () => void }) {
  const choice = useSectorChoice()
  const [open, setOpen] = useState(false)
  const pathname = useRouterState({ select: (state) => state.location.pathname })
  const navigate = useNavigate()
  const current = getSector(choice.sector)
  const CurrentIcon = current?.icon ?? LayoutGrid
  const onSectorPage = /^\/secteurs\/[^/]+/.test(pathname)

  const pick = (slug: SectorSlug | null) => {
    setOpen(false)
    onPicked?.()
    if (slug) {
      selectSector(slug)
      if (onSectorPage) void navigate({ to: '/secteurs/$sector', params: { sector: slug } })
    } else {
      chooseAllSectors()
      if (onSectorPage) void navigate({ to: '/secteurs' })
    }
  }

  return (
    <div className={cn('sw', className)}>
      <button type="button" className="sw-trigger" aria-haspopup="listbox" aria-expanded={open} onClick={() => setOpen((value) => !value)}>
        <CurrentIcon />
        <span className="sw-label" title={current?.label.fr}>{current ? current.label.fr : choice.mode === 'all' ? SECTOR_UI.switcher.allSectors.fr : SECTOR_UI.switcher.choose.fr}</span>
        <ChevronDown className="sw-chevron" />
      </button>
      {open ? (
        <>
          <div className="sw-backdrop" onClick={() => setOpen(false)} />
          <ul className="sw-menu" role="listbox" aria-label={SECTOR_UI.switcher.label.fr}>
            {SECTORS_CONFIG.map((sector) => {
              const Icon = sector.icon
              const active = sector.slug === choice.sector
              return (
                <li key={sector.slug}>
                  <button type="button" role="option" aria-selected={active} className={cn('sw-item', active && 'is-active')} onClick={() => pick(sector.slug)}>
                    <Icon /> <span>{sector.label.fr}</span> {active ? <Check className="sw-tick" /> : null}
                  </button>
                </li>
              )
            })}
            <li className="sw-sep" role="presentation" />
            <li>
              <button type="button" role="option" aria-selected={choice.mode === 'all'} className={cn('sw-item', choice.mode === 'all' && 'is-active')} onClick={() => pick(null)}>
                <LayoutGrid /> <span>{SECTOR_UI.switcher.allSectors.fr}</span>
              </button>
            </li>
          </ul>
        </>
      ) : null}
    </div>
  )
}

/**
 * Compte connecté : le secteur suit le compte.
 * - sans choix local, on reprend le secteur enregistré sur le compte, à défaut celui de l'entreprise ;
 * - un changement fait par le visiteur est enregistré sur son compte.
 */
export function SectorAccountSync() {
  const auth = useAuth()
  const user = auth.status === 'authenticated' ? auth.user : null
  useEffect(() => {
    if (!user) return
    if (readSectorChoice().mode === 'unset') {
      const fromAccount = getSector(user.publicSector) ?? getSector(user.organization?.sector)
      if (fromAccount) selectSector(fromAccount.slug, 'account')
    }
    return onSectorChange((change) => {
      if (change.source !== 'visitor') return
      void fetch('/api/me/public-sector', { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ sector: change.sector }) }).catch(() => undefined)
    })
  }, [user])
  return null
}
