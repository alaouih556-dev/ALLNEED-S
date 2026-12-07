import { useMemo, useState } from 'react'
import { Link, createFileRoute } from '@tanstack/react-router'
import { ArrowDownUp, CalendarDays, ChevronLeft, ChevronRight, Eye, List, MapPin, MapPinned, MessageCircle, Phone, Search } from 'lucide-react'
import { PageHeader } from '@/components/layouts'
import { Badge, Button, Input, Select } from '@/components/ui'
import { EmptyBox, Panel, Segmented } from '@/components/admin-kit'
import { CrmMap, esc, type MapPoint } from '@/features/crm/CrmMap'
import { extraRequirements, MODE_LABEL, STAGE_HEX, STAGE_LABEL, STAGE_ORDER, STAGE_TONE, longDate, mapsHref, telHref, useField, whatsappHref, type FieldAppointment, type SalesStage } from '@/features/commercial/core'
import { NeedChips } from '@/features/crm/core'

export const Route = createFileRoute('/commercial/rendez-vous/')({ component: MyAppointments })

type View = 'list' | 'calendar' | 'map'

/** Rendez-vous confiés au commercial connecté (le serveur ne renvoie que les siens). */
function MyAppointments() {
  const { me } = useField()
  const today = me!.today
  const [view, setView] = useState<View>('list')
  const [q, setQ] = useState('')
  const [stage, setStage] = useState<'' | SalesStage>('')
  const [sector, setSector] = useState('')
  const [period, setPeriod] = useState<'upcoming' | 'today' | 'past' | 'all' | 'range'>('upcoming')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [desc, setDesc] = useState(false)

  const sectors = useMemo(() => [...new Set(me!.appointments.map((a) => a.sector).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'fr')), [me])
  const rows = useMemo(() => {
    const term = q.trim().toLowerCase()
    const list = me!.appointments.filter((a) => {
      if (stage && a.salesStage !== stage) return false
      if (sector && a.sector !== sector) return false
      if (period === 'upcoming' && a.date < today) return false
      if (period === 'today' && a.date !== today) return false
      if (period === 'past' && a.date >= today) return false
      if (period === 'range' && ((from && a.date < from) || (to && a.date > to))) return false
      if (term && !`${a.company} ${a.contactPerson} ${a.contactPhone} ${a.contactEmail} ${a.city} ${a.sector}`.toLowerCase().includes(term)) return false
      return true
    })
    return list.sort((x, y) => `${x.date}${x.start}`.localeCompare(`${y.date}${y.start}`) * (desc ? -1 : 1))
  }, [me, q, stage, sector, period, from, to, desc, today])

  return (
    <div className="space-y-5">
      <PageHeader eyebrow="Commercial" title="Mes rendez-vous" description="Uniquement les rendez-vous qui vous ont été confiés par l’équipe CRM." />

      <Panel>
        <div className="cm-filters">
          <label className="cm-search"><Search size={15} /><Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Entreprise, contact, téléphone, ville…" aria-label="Rechercher" /></label>
          <Select value={period} onChange={(e) => setPeriod(e.target.value as typeof period)} aria-label="Période">
            <option value="upcoming">À venir</option><option value="today">Aujourd’hui</option><option value="past">Passés</option><option value="all">Toutes les dates</option><option value="range">Entre deux dates</option>
          </Select>
          {period === 'range' ? <><Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} aria-label="Du" /><Input type="date" value={to} onChange={(e) => setTo(e.target.value)} aria-label="Au" /></> : null}
          <Select value={sector} onChange={(e) => setSector(e.target.value)} aria-label="Secteur"><option value="">Tous les secteurs</option>{sectors.map((x) => <option key={x} value={x}>{x}</option>)}</Select>
          <Select value={stage} onChange={(e) => setStage(e.target.value as '' | SalesStage)} aria-label="Statut"><option value="">Tous les statuts</option>{STAGE_ORDER.map((x) => <option key={x} value={x}>{STAGE_LABEL[x]}</option>)}</Select>
          <Button variant="ghost" size="sm" onClick={() => setDesc(!desc)} aria-label="Inverser le tri par date"><ArrowDownUp size={14} />{desc ? 'Plus récents' : 'Plus proches'}</Button>
          <span className="ml-auto" />
          <Segmented value={view} onChange={setView} options={[{ value: 'list', label: <span className="inline-flex items-center gap-1.5"><List size={14} />Liste</span> }, { value: 'calendar', label: <span className="inline-flex items-center gap-1.5"><CalendarDays size={14} />Calendrier</span> }, { value: 'map', label: <span className="inline-flex items-center gap-1.5"><MapPinned size={14} />Carte</span> }] as never} />
        </div>
      </Panel>

      {view === 'list' ? <ListView rows={rows} labels={me!.labels} /> : view === 'calendar' ? <CalendarView rows={rows} today={today} /> : <MapView rows={rows} />}
    </div>
  )
}

function ListView({ rows, labels }: { rows: FieldAppointment[]; labels: Record<string, string> }) {
  if (!rows.length) return <Panel><EmptyBox icon={<CalendarDays size={20} />} title="Aucun rendez-vous" text="Aucun rendez-vous ne correspond à ces filtres." /></Panel>
  return (
    <div className="space-y-3">
      {rows.map((a) => {
        const wa = a.contactPhone ? whatsappHref(a.contactPhone) : null
        const maps = mapsHref(a)
        return (
          <Panel key={a.id}>
            <div className="cm-card">
              <div className="cm-card-when"><strong className="capitalize">{longDate(a.date)}</strong><span className="tabular-nums">{a.start} – {a.end}</span><Badge tone={STAGE_TONE[a.salesStage]}>{STAGE_LABEL[a.salesStage]}</Badge>{a.meetingStartedAt && a.salesStage === 'scheduled' ? <Badge tone="info">En cours</Badge> : a.awaitingReport ? <Badge tone="warning">Compte rendu à rédiger</Badge> : null}</div>
              <div className="min-w-0 flex-1 space-y-1">
                <p className="text-lg font-bold text-ink-950">{a.company || 'Prospect'}</p>
                <dl className="cm-facts">
                  <div><dt>Contact</dt><dd>{a.contactPerson || '—'}</dd></div>
                  <div><dt>Téléphone</dt><dd>{a.contactPhone || '—'}</dd></div>
                  <div><dt>E-mail</dt><dd className="truncate">{a.contactEmail || '—'}</dd></div>
                  <div><dt>Secteur</dt><dd>{a.sector || '—'}</dd></div>
                  <div><dt>Lieu</dt><dd>{[a.address, a.city].filter(Boolean).join(', ') || '—'}</dd></div>
                  <div><dt>Rencontre</dt><dd>{MODE_LABEL[a.meetingMode]}{a.type ? ` · ${a.type}` : ''}</dd></div>
                  <div><dt>Agent CRM</dt><dd>{a.agentName || '—'}</dd></div>
                  <div><dt>Commercial</dt><dd>{a.commercialName || '—'}</dd></div>
                </dl>
                {a.leadOpportunity ? <div className="crm-needs-block"><h3>Besoins</h3><NeedChips value={a.leadOpportunity} /></div> : null}
                {extraRequirements(a) ? <p className="cm-note"><b>Besoins du prospect :</b> {extraRequirements(a)}</p> : null}
                {a.notes ? <p className="cm-note"><b>Notes de l’agent :</b> {a.notes}</p> : null}
                {a.status === 'confirmed' || a.status === 'pending' ? null : <p className="text-xs text-ink-500">Statut du rendez-vous : {labels[a.status] || a.status}</p>}
              </div>
              <div className="cm-card-actions">
                <Link to={'/commercial/rendez-vous/$id' as never} params={{ id: a.id } as never}><Button size="sm"><Eye size={14} />Détails</Button></Link>
                {a.contactPhone ? <a href={telHref(a.contactPhone)}><Button size="sm" variant="outline"><Phone size={14} />Appeler</Button></a> : null}
                {wa ? <a href={wa} target="_blank" rel="noreferrer"><Button size="sm" variant="outline"><MessageCircle size={14} />WhatsApp</Button></a> : null}
                {maps && a.meetingMode === 'physical' ? <a href={maps} target="_blank" rel="noreferrer"><Button size="sm" variant="outline"><MapPin size={14} />Itinéraire</Button></a> : null}
              </div>
            </div>
          </Panel>
        )
      })}
    </div>
  )
}

function CalendarView({ rows, today }: { rows: FieldAppointment[]; today: string }) {
  const [month, setMonth] = useState(today.slice(0, 7))
  const first = new Date(`${month}-01T12:00:00`)
  const offset = (first.getDay() + 6) % 7
  const days = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate()
  const cells = Array.from({ length: Math.ceil((offset + days) / 7) * 7 }, (_, i) => {
    const n = i - offset + 1
    return n >= 1 && n <= days ? `${month}-${String(n).padStart(2, '0')}` : null
  })
  const byDay = useMemo(() => { const m = new Map<string, FieldAppointment[]>(); for (const a of rows) m.set(a.date, [...(m.get(a.date) || []), a]); return m }, [rows])
  const shift = (n: number) => { const d = new Date(`${month}-15T12:00:00`); d.setMonth(d.getMonth() + n); setMonth(d.toISOString().slice(0, 7)) }
  return (
    <Panel title={<span className="capitalize">{first.toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' })}</span>} action={<div className="flex gap-1"><Button size="sm" variant="ghost" onClick={() => shift(-1)} aria-label="Mois précédent"><ChevronLeft size={15} /></Button><Button size="sm" variant="ghost" onClick={() => setMonth(today.slice(0, 7))}>Aujourd’hui</Button><Button size="sm" variant="ghost" onClick={() => shift(1)} aria-label="Mois suivant"><ChevronRight size={15} /></Button></div>}>
      <div className="cm-cal">
        {['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim'].map((d) => <div key={d} className="cm-cal-head">{d}</div>)}
        {cells.map((day, i) => (
          <div key={day || `x${i}`} className={`cm-cal-cell${day === today ? ' is-today' : ''}${day ? '' : ' is-empty'}`}>
            {day ? <span className="cm-cal-num">{Number(day.slice(8))}</span> : null}
            {(day ? byDay.get(day) || [] : []).map((a) => (
              <Link key={a.id} to={'/commercial/rendez-vous/$id' as never} params={{ id: a.id } as never} className="cm-cal-item" style={{ ['--c' as string]: STAGE_HEX[a.salesStage] }} title={`${a.start} · ${a.company} · ${STAGE_LABEL[a.salesStage]}`}>
                <b>{a.start}</b> {a.company}
              </Link>
            ))}
          </div>
        ))}
      </div>
    </Panel>
  )
}

function MapView({ rows }: { rows: FieldAppointment[] }) {
  const [open, setOpen] = useState<{ id: string; nonce: number } | null>(null)
  const located = rows.filter((a) => a.lat !== null && a.lng !== null)
  const points: MapPoint[] = located.map((a) => ({
    id: a.id, lat: a.lat as number, lng: a.lng as number, kind: 'appointment', color: STAGE_HEX[a.salesStage], label: a.start,
    popup: `<b>${esc(a.company)}</b><br>${esc(longDate(a.date))} · ${esc(a.start)} – ${esc(a.end)}<br>${esc([a.address, a.city].filter(Boolean).join(', '))}<br><a href="#" data-nav="/commercial/rendez-vous/${esc(a.id)}">Voir le rendez-vous</a>`,
  }))
  return (
    <>
      <Panel bodyClassName="p-0"><CrmMap points={points} cluster={false} height={460} fitKey={`${points.length}-${points.map((p) => p.id).join()}`} openPoint={open} /></Panel>
      <Panel title={`${rows.length} rendez-vous`} description={rows.length - located.length ? `${rows.length - located.length} sans position enregistrée : l’équipe CRM peut la renseigner sur la fiche du contact.` : undefined}>
        {rows.length === 0 ? <p className="px-5 py-6 text-sm text-ink-500">Aucun rendez-vous pour ces filtres.</p> : (
          <ul className="divide-y divide-ink-100">
            {rows.map((a) => {
              const hasPos = a.lat !== null && a.lng !== null
              return (
                <li key={a.id}>
                  <button type="button" disabled={!hasPos} onClick={() => setOpen({ id: a.id, nonce: Date.now() })} className="flex w-full flex-wrap items-center gap-3 px-5 py-3 text-left enabled:hover:bg-ink-50">
                    <span className="w-44 text-sm font-semibold capitalize text-ink-700">{longDate(a.date)} · {a.start}</span>
                    <span className="flex-1 font-semibold text-ink-900">{a.company}<span className="font-normal text-ink-500">{a.city ? ` · ${a.city}` : ''}</span></span>
                    {hasPos ? null : <Badge tone="neutral">Sans position</Badge>}
                  </button>
                </li>
              )
            })}
          </ul>
        )}
      </Panel>
    </>
  )
}
