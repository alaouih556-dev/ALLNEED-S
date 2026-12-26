import { useEffect, useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { Note } from '@/components/marketing'
import { useLang } from '@/i18n'

const MAX_DAYS = 180 // même limite que le serveur
const iso = (d: Date) => d.toLocaleDateString('sv-SE')
const at = (day: string) => new Date(`${day}T12:00:00`)
const plus = (n: number) => { const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() + n); return d }

/** Calendrier à gauche, heures à droite. La disponibilité vient du serveur, qui la revérifie à l'envoi. */
export function SlotPicker({ date, slot, onChange }: { date: string; slot: string; onChange: (date: string, slot: string) => void }) {
  const locale = useLang() === 'en' ? 'en-GB' : 'fr-FR'
  // En fin de journée, tous les créneaux du jour sont passés : on ouvre directement sur demain.
  const [first] = useState(() => iso(plus(new Date().getHours() >= 16 ? 1 : 0)))
  const day = date || first
  const [month, setMonth] = useState(() => day.slice(0, 7))
  const [slots, setSlots] = useState<{ slot: string; available: boolean }[] | null>(null)
  const [error, setError] = useState('')
  useEffect(() => {
    let live = true
    setSlots(null); setError('')
    fetch(`/api/registrations/slots?date=${day}`, { cache: 'no-store' })
      .then(async (r) => { if (!r.ok) throw new Error(); return r.json() as Promise<{ slots: { slot: string; available: boolean }[] }> })
      .then((body) => { if (live) setSlots(body.slots) })
      .catch(() => { if (live) setError('Les créneaux n’ont pas pu être chargés. Choisissez à nouveau le jour.') })
    return () => { live = false }
  }, [day])

  const last = iso(plus(MAX_DAYS)), start = at(`${month}-01`)
  const offset = (start.getDay() + 6) % 7 // semaine à partir du lundi
  const cell = (i: number) => { const d = new Date(start); d.setDate(1 - offset + i); return d }
  const weeks = Math.ceil((offset + new Date(start.getFullYear(), start.getMonth() + 1, 0).getDate()) / 7)
  const move = (n: number) => { const d = new Date(start); d.setMonth(d.getMonth() + n); setMonth(iso(d).slice(0, 7)) }
  const long = (d: Date) => d.toLocaleDateString(locale, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
  return (
    <div>
      <div className="mk-q-label"><strong>Choisissez votre créneau <span aria-hidden="true">*</span></strong><span className="first-letter:uppercase" data-no-translate>{`${long(at(day))}${date && slot ? `, ${slot}` : ''}`}</span></div>
      <div className="sp-picker">
        <div className="sp-cal">
          <div className="sp-head">
            <strong aria-live="polite" data-no-translate>{start.toLocaleDateString(locale, { month: 'long', year: 'numeric' })}</strong>
            <button type="button" className="sp-nav" aria-label="Mois précédent" disabled={month <= first.slice(0, 7)} onClick={() => move(-1)}><ChevronLeft /></button>
            <button type="button" className="sp-nav" aria-label="Mois suivant" disabled={month >= last.slice(0, 7)} onClick={() => move(1)}><ChevronRight /></button>
          </div>
          <div className="sp-grid" role="group" aria-label="Jour" data-no-translate>
            {Array.from({ length: 7 }, (_, i) => <span key={i} className="sp-wd" aria-hidden="true">{cell(i).toLocaleDateString(locale, { weekday: 'short' }).slice(0, 2)}</span>)}
            {Array.from({ length: weeks * 7 }, (_, i) => cell(i)).map((d) => {
              const key = iso(d)
              return <button key={key} type="button" className={key.startsWith(month) ? 'sp-date' : 'sp-date is-out'} disabled={key < first || key > last} aria-pressed={key === day} aria-label={long(d)} onClick={() => { setMonth(key.slice(0, 7)); if (key !== day || !date) onChange(key, '') }}>{d.getDate()}</button>
            })}
          </div>
        </div>
        <div className="sp-times" role="group" aria-label="Créneaux disponibles" aria-busy={!slots && !error}>
          {error ? <Note tone="danger">{error}</Note> : !slots ? <span className="sp-empty">Chargement des créneaux…</span> : slots.map((s) => (
            <button key={s.slot} type="button" className="mk-chip-btn sp-time" disabled={!s.available} aria-pressed={Boolean(date) && slot === s.slot} title={s.available ? undefined : 'Indisponible'} onClick={() => onChange(day, s.slot)}>{s.slot}</button>
          ))}
          {slots?.every((s) => !s.available) ? <span className="sp-empty">Aucun créneau libre ce jour-là, choisissez un autre jour.</span> : null}
        </div>
      </div>
    </div>
  )
}
