import { useEffect, useState } from 'react'
import { getSector, type SectorSlug } from '@/lib/sectors'

/**
 * Secteur choisi par le visiteur sur le site public.
 * - `sector` : un secteur choisi, tout le site s'adapte ;
 * - `all`    : « Voir tous les secteurs », expérience générale ;
 * - `unset`  : première visite, l'écran de choix s'affiche.
 * Mémorisé dans ce navigateur ; pour un compte connecté, le choix est aussi enregistré sur le compte (voir SectorAccountSync).
 */
const KEY = 'allneeds-public-sector'
const MODE_KEY = 'allneeds-public-sector-mode'
const EVENT = 'allneeds:sector-changed'

export type SectorMode = 'unset' | 'all' | 'sector'
export type SectorChoice = { sector: SectorSlug | null; mode: SectorMode }
export type SectorChangeSource = 'visitor' | 'account'

function read(key: string) {
  try { return window.localStorage.getItem(key) } catch { return null }
}
function write(key: string, value: string | null) {
  try { if (value === null) window.localStorage.removeItem(key); else window.localStorage.setItem(key, value) } catch { /* stockage indisponible */ }
}
function emit(detail: SectorChoice & { source: SectorChangeSource }) {
  window.dispatchEvent(new CustomEvent(EVENT, { detail }))
}

export function readSectorChoice(): SectorChoice {
  if (typeof window === 'undefined') return { sector: null, mode: 'unset' }
  const sector = getSector(read(KEY))?.slug ?? null
  if (sector) return { sector, mode: 'sector' }
  return { sector: null, mode: read(MODE_KEY) === 'all' ? 'all' : 'unset' }
}

export function readSelectedSector(): SectorSlug | null {
  return readSectorChoice().sector
}

export function selectSector(sector: SectorSlug, source: SectorChangeSource = 'visitor') {
  if (typeof window === 'undefined') return
  if (readSelectedSector() === sector) return
  write(KEY, sector)
  write(MODE_KEY, 'sector')
  emit({ sector, mode: 'sector', source })
}

/** « Voir tous les secteurs » : expérience générale, sans secteur imposé. */
export function chooseAllSectors(source: SectorChangeSource = 'visitor') {
  if (typeof window === 'undefined') return
  write(KEY, null)
  write(MODE_KEY, 'all')
  emit({ sector: null, mode: 'all', source })
}

/** Conservé pour compatibilité : équivaut à « Voir tous les secteurs ». */
export const clearSelectedSector = () => chooseAllSectors()

export function onSectorChange(listener: (choice: SectorChoice & { source: SectorChangeSource }) => void) {
  const handler = (event: Event) => listener((event as CustomEvent).detail)
  window.addEventListener(EVENT, handler)
  return () => window.removeEventListener(EVENT, handler)
}

export function useSectorChoice(): SectorChoice {
  const [choice, setChoice] = useState<SectorChoice>(() => readSectorChoice())
  useEffect(() => {
    const sync = () => setChoice(readSectorChoice())
    window.addEventListener('storage', sync)
    window.addEventListener(EVENT, sync)
    return () => {
      window.removeEventListener('storage', sync)
      window.removeEventListener(EVENT, sync)
    }
  }, [])
  return choice
}

export function useSelectedSector(): SectorSlug | null {
  return useSectorChoice().sector
}
