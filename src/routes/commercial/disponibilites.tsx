import { useMemo, useState } from 'react'
import { Link, createFileRoute } from '@tanstack/react-router'
import { CalendarDays, CalendarPlus, Clock, Crosshair, MapPin, Trash2 } from 'lucide-react'
import { PageHeader } from '@/components/layouts'
import { Alert, Badge, Button, Field, Input, Select } from '@/components/ui'
import { EmptyBox, Panel } from '@/components/admin-kit'
import { addDaysTo, fieldSend, isPlanned as isActive, longDate, useField, type Slot, type SlotPlace } from '@/features/commercial/core'
import { CrmMap } from '@/features/crm/CrmMap'

const RADII = [5, 10, 20, 40, 80, 150]
/** Zoom qui laisse voir tout le cercle de déplacement. */
const zoomFor = (km: number) => (km <= 5 ? 11 : km <= 10 ? 10 : km <= 20 ? 9 : km <= 40 ? 8 : km <= 80 ? 7 : 6)
const samePlace = (a?: SlotPlace | null, b?: SlotPlace | null) => Boolean(a && b && a.label === b.label && a.lat === b.lat && a.lng === b.lng && a.radiusKm === b.radiusKm)

export const Route = createFileRoute('/commercial/disponibilites')({ component: Availability })

/** Le commercial indique quand il peut se déplacer chez un client. Le CRM ne lui confie un rendez-vous que dans ces créneaux. */
function Availability() {
  const { me, setMe } = useField()
  const today = me!.today
  const [form, setForm] = useState({ date: addDaysTo(today, 1), start: '09:00', end: '12:00', weeks: '0' })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  // Lieu de départ du créneau : point réel choisi sur la carte ou position actuelle, jamais deviné.
  const [place, setPlace] = useState<{ label: string; city: string; lat: number | null; lng: number | null; radiusKm: number }>({ label: '', city: '', lat: null, lng: null, radiusKm: 10 })
  const [focus, setFocus] = useState<{ lat: number; lng: number; zoom?: number } | null>(null)
  const [locating, setLocating] = useState(false)
  const known = useMemo(() => {
    const out: SlotPlace[] = []
    for (const s of me!.slots) if (s.place && !out.some((p) => samePlace(p, s.place))) out.push(s.place)
    return out
  }, [me])
  const placeReady = place.lat !== null && place.lng !== null && place.label.trim().length > 0
  const currentPlace = (): SlotPlace | null => (placeReady ? { label: place.label.trim(), city: place.city.trim(), lat: place.lat!, lng: place.lng!, radiusKm: place.radiusKm } : null)

  function locate() {
    if (!navigator.geolocation) { setError('Votre navigateur ne permet pas de partager votre position : choisissez le point sur la carte.'); return }
    setLocating(true); setError('')
    navigator.geolocation.getCurrentPosition(
      (pos) => { const lat = Math.round(pos.coords.latitude * 1e6) / 1e6, lng = Math.round(pos.coords.longitude * 1e6) / 1e6; setPlace((p) => ({ ...p, lat, lng, label: p.label || 'Ma position' })); setFocus({ lat, lng, zoom: zoomFor(place.radiusKm) }); setLocating(false) },
      () => { setError('Position refusée ou indisponible : cliquez plutôt sur la carte.'); setLocating(false) },
      { enableHighAccuracy: true, timeout: 10000 },
    )
  }

  const booked = useMemo(() => me!.appointments.filter((a) => isActive(a) && a.date >= today), [me, today])
  const byDate = useMemo(() => {
    const groups = new Map<string, Slot[]>()
    for (const slot of me!.slots) groups.set(slot.date, [...(groups.get(slot.date) || []), slot])
    return [...groups.entries()].sort(([a], [b]) => a.localeCompare(b))
  }, [me])
  const inSlot = (slot: Slot) => booked.filter((a) => a.date === slot.date && a.start >= slot.start && a.end <= slot.end).sort((a, b) => a.start.localeCompare(b.start))

  async function save(slots: Slot[], message: string) {
    setBusy(true); setError(''); setNotice('')
    try {
      const result = await fieldSend<{ slots: Slot[] }>('/availability', 'PUT', { slots })
      setMe({ ...me!, slots: result.slots })
      setNotice(message)
    } catch (e) { setError(e instanceof Error ? e.message : String(e)) } finally { setBusy(false) }
  }

  function add() {
    if (!form.date || form.date < today) { setError('Choisissez une date à partir d’aujourd’hui.'); return }
    if (!form.start || !form.end || form.end <= form.start) { setError('L’heure de fin doit suivre l’heure de début.'); return }
    const where = currentPlace()
    if (!where) { setError('Indiquez où vous serez : cliquez sur la carte (ou utilisez votre position) et donnez un nom au lieu.'); return }
    const repeat = Number(form.weeks)
    const added = Array.from({ length: repeat + 1 }, (_, i) => ({ date: addDaysTo(form.date, i * 7), start: form.start, end: form.end, place: where }))
    const clash = added.find((n) => me!.slots.some((s) => s.date === n.date && n.start < s.end && s.start < n.end))
    if (clash) { setError(`Vous avez déjà un créneau qui chevauche celui-ci le ${longDate(clash.date)}.`); return }
    void save([...me!.slots, ...added], added.length > 1 ? `${added.length} créneaux ajoutés.` : 'Créneau ajouté.')
  }

  return (
    <div className="space-y-5">
      <PageHeader eyebrow="Mon terrain" title="Mes disponibilités" description="Indiquez quand et où vous pouvez rencontrer des clients. L’équipe CRM ne vous confie que des rendez-vous dans ces créneaux, proches de vous, et attribue chaque visite au commercial le plus proche." />
      {error ? <Alert tone="danger">{error}</Alert> : null}
      {notice ? <Alert tone="success">{notice}</Alert> : null}

      <Panel title="Ajouter une disponibilité" description="Par exemple : mardi de 9 h à 12 h. Vous pouvez répéter le même créneau les semaines suivantes.">
        <div className="grid gap-4 p-5 sm:grid-cols-5 sm:items-end">
          <Field label="Date" required><Input type="date" min={today} value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} /></Field>
          <Field label="De" required><Input type="time" value={form.start} onChange={(e) => setForm({ ...form, start: e.target.value })} /></Field>
          <Field label="À" required><Input type="time" value={form.end} onChange={(e) => setForm({ ...form, end: e.target.value })} /></Field>
          <Field label="Répéter">
            <Select value={form.weeks} onChange={(e) => setForm({ ...form, weeks: e.target.value })}>
              <option value="0">Une seule fois</option>
              <option value="3">4 semaines</option>
              <option value="7">8 semaines</option>
            </Select>
          </Field>
          <Button disabled={busy} onClick={add}><CalendarPlus size={15} />{busy ? 'Enregistrement…' : 'Ajouter'}</Button>
        </div>
        <div className="border-t border-ink-100 p-5">
          <h3 className="text-sm font-semibold text-ink-900">Où serez-vous ?</h3>
          <p className="mb-4 mt-1 text-sm text-ink-600">Le CRM ne vous confiera que des clients situés dans ce rayon, et seulement si vous avez le temps de faire le trajet entre deux rendez-vous. Sur plusieurs créneaux le même jour, indiquez un lieu par créneau (par exemple Casablanca le matin, Rabat l’après-midi).</p>
          <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)]">
            <div className="space-y-4">
              {known.length ? (
                <Field label="Reprendre un lieu déjà utilisé">
                  <Select value="" onChange={(e) => { const p = known[Number(e.target.value)]; if (p) { setPlace({ ...p }); setFocus({ lat: p.lat, lng: p.lng, zoom: zoomFor(p.radiusKm) }) } }}>
                    <option value="">Choisir…</option>
                    {known.map((p, i) => <option key={i} value={i}>{p.label} · {p.radiusKm} km</option>)}
                  </Select>
                </Field>
              ) : null}
              <Field label="Nom du lieu" required hint="Quartier ou ville, pour l’équipe CRM. Ex. : Casablanca – Maârif"><Input value={place.label} maxLength={120} onChange={(e) => setPlace({ ...place, label: e.target.value })} /></Field>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Ville"><Input value={place.city} maxLength={100} onChange={(e) => setPlace({ ...place, city: e.target.value })} /></Field>
                <Field label="Rayon de déplacement"><Select value={String(place.radiusKm)} onChange={(e) => { const radiusKm = Number(e.target.value); setPlace({ ...place, radiusKm }); if (place.lat !== null && place.lng !== null) setFocus({ lat: place.lat, lng: place.lng, zoom: zoomFor(radiusKm) }) }}>{RADII.map((r) => <option key={r} value={r}>{r} km</option>)}</Select></Field>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Button size="sm" variant="outline" disabled={locating} onClick={locate}><Crosshair size={14} />{locating ? 'Localisation…' : 'Utiliser ma position'}</Button>
                {place.lat !== null ? <Badge tone="success"><MapPin size={12} />Point choisi</Badge> : <span className="text-sm text-ink-500">ou cliquez sur la carte</span>}
              </div>
            </div>
            <CrmMap points={place.lat !== null && place.lng !== null ? [{ id: 'base', lat: place.lat, lng: place.lng, color: '#7a1f3d', kind: 'appointment', popup: place.label || 'Point de départ' }] : []} height={300} cluster={false} onMapClick={(lat, lng) => setPlace((p) => ({ ...p, lat, lng }))} draft={place.lat !== null && place.lng !== null ? { type: 'circle', lat: place.lat, lng: place.lng, radiusKm: place.radiusKm } : null} focus={focus} />
          </div>
        </div>
      </Panel>

      <Panel title="Mes prochains créneaux" description={booked.length ? `${booked.length} rendez-vous à venir.` : 'Aucun rendez-vous à venir pour l’instant.'} action={booked.length ? <Link to={'/commercial/rendez-vous' as never}><Button size="sm" variant="outline">Voir mes rendez-vous</Button></Link> : undefined}>
        {byDate.length === 0 ? (
          <EmptyBox icon={<CalendarDays size={20} />} title="Aucune disponibilité" text="Ajoutez vos premiers créneaux : l’équipe CRM pourra alors vous confier des rendez-vous." />
        ) : (
          <ul className="divide-y divide-ink-100">
            {byDate.map(([date, slots]) => (
              <li key={date} className="grid gap-3 px-5 py-4 sm:grid-cols-[200px_1fr]">
                <div className="font-semibold capitalize text-ink-900">{longDate(date)}{date === today ? <Badge tone="info" className="ml-2">Aujourd’hui</Badge> : null}</div>
                <div className="space-y-2">
                  {slots.map((slot) => {
                    const taken = inSlot(slot)
                    return (
                      <div key={slot.id || `${slot.date}${slot.start}`} className="flex flex-wrap items-center gap-2 rounded-xl border border-ink-100 px-3 py-2">
                        <Clock size={15} className="text-ink-400" />
                        <span className="font-semibold tabular-nums text-ink-900">{slot.start} – {slot.end}</span>
                        {slot.place ? <span className="inline-flex items-center gap-1 text-sm text-ink-700"><MapPin size={14} className="text-ink-400" />{slot.place.label} · {slot.place.radiusKm} km</span> : <Badge tone="warning">Lieu non précisé</Badge>}
                        {taken.length ? taken.map((a) => <Badge key={a.id} tone="success">{a.start} · {a.company}{a.city ? ` · ${a.city}` : ''}</Badge>) : <Badge tone="neutral">Libre</Badge>}
                        <span className="ml-auto" />
                        {placeReady && !samePlace(slot.place, currentPlace()) ? <Button size="sm" variant="outline" disabled={busy} title="Appliquer le lieu choisi ci-dessus à ce créneau" onClick={() => void save(me!.slots.map((s) => (s === slot ? { ...s, place: currentPlace() } : s)), 'Lieu du créneau mis à jour.')}><MapPin size={14} />Mettre « {place.label.trim()} »</Button> : null}
                        <Button size="sm" variant="ghost" disabled={busy || taken.length > 0} title={taken.length ? 'Un rendez-vous est prévu sur ce créneau' : 'Retirer ce créneau'} onClick={() => void save(me!.slots.filter((s) => s !== slot), 'Créneau retiré.')}>
                          <Trash2 size={14} />Retirer
                        </Button>
                      </div>
                    )
                  })}
                </div>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  )
}
