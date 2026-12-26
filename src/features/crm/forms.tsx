/* Formulaires CRM partagés : contact, appel, rendez-vous, recherche de contact. */
import { useEffect, useState } from 'react'
import { Link } from '@tanstack/react-router'
import { CalendarCheck2, CalendarX2, CheckCircle2, Search, UserX } from 'lucide-react'
import { Alert, Button, Checkbox, Field, Input, Modal, Select, Textarea } from '@/components/ui'
import { addDays, crmGet, crmSend, errorText, fromLocalInput, localDay, statusOptions, toLocalInput, useCrm, useNotify, type Appointment, type Call, type Contact, type Page } from './core'

/* ---------- Contact ---------- */
/** Nom d'un membre du CRM avec son rôle, pour les listes d'assignation. */
export const crmMemberLabel = (member: { name: string; role?: string }) => `${member.name}${member.role === 'admin' ? ' · Administrateur' : member.role === 'crm' || member.role === 'agent' ? ' · Agent CRM' : ''}`

export function ContactModal({ contact, defaultDatabaseId, onClose, onSaved }: { contact: Contact | null; defaultDatabaseId?: string; onClose: () => void; onSaved: (c: Contact) => void }) {
  const { me, lookups } = useCrm()
  const notify = useNotify()
  const isAdmin = Boolean(me?.isAdmin)
  const [form, setForm] = useState({
    firstName: contact?.firstName || '', lastName: contact?.lastName || '', fullName: contact?.fullName || '', phone: contact?.phone || '', phone2: contact?.phone2 || '', email: contact?.email || '',
    address: contact?.address || '', city: contact?.city || '', region: contact?.region || '', postalCode: contact?.postalCode || '', country: contact?.country || '', mainSector: contact?.mainSector || '', businessCategory: contact?.businessCategory || '', leadOpportunity: contact?.leadOpportunity || '', mapsUrl: contact?.mapsUrl || '',
    lat: contact?.lat?.toString() || '', lng: contact?.lng?.toString() || '', status: contact?.status || 'new', notes: contact?.notes || '', tags: (contact?.tags || []).join(', '),
    databaseId: contact?.databaseId || defaultDatabaseId || lookups?.databases.find((d) => d.status !== 'archived')?.id || '', agentId: contact?.agentId || '', campaignId: contact?.campaignId || '', nextCallbackAt: toLocalInput(contact?.nextCallbackAt),
  })
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [serverError, setServerError] = useState('')
  const [duplicate, setDuplicate] = useState<{ id: string; name: string } | null>(null)
  const [busy, setBusy] = useState(false)
  const set = (k: string, v: string) => setForm((f) => ({ ...f, [k]: v }))

  function validate() {
    const e: Record<string, string> = {}
    if (!form.firstName.trim() && !form.lastName.trim() && !form.fullName.trim()) e.lastName = 'Indiquez au moins un nom.'
    const importedWithoutContact = Boolean(contact && !contact.phone && !contact.email)
    if (!importedWithoutContact && !form.phone.trim() && !form.email.trim()) e.phone = 'Un téléphone ou un e-mail est requis.'
    if (form.phone && !/^[+0-9\s().-]{4,30}$/.test(form.phone)) e.phone = 'Numéro invalide.'
    if (form.phone2 && !/^[+0-9\s().-]{4,30}$/.test(form.phone2)) e.phone2 = 'Numéro invalide.'
    if (form.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email)) e.email = 'E-mail invalide.'
    if ((form.lat === '') !== (form.lng === '')) e.lat = 'Latitude et longitude vont ensemble.'
    if (form.lat && (Number.isNaN(Number(form.lat)) || Math.abs(Number(form.lat)) > 90)) e.lat = 'Latitude invalide (-90 à 90).'
    if (form.lng && (Number.isNaN(Number(form.lng)) || Math.abs(Number(form.lng)) > 180)) e.lng = 'Longitude invalide (-180 à 180).'
    if (!contact && !form.databaseId) e.databaseId = 'Choisissez une base.'
    setErrors(e)
    return !Object.keys(e).length
  }
  async function submit(allowDuplicate = false) {
    if (!validate()) return
    setBusy(true)
    setServerError('')
    const body: Record<string, unknown> = { ...form, lat: form.lat === '' ? null : Number(form.lat), lng: form.lng === '' ? null : Number(form.lng), tags: form.tags, nextCallbackAt: fromLocalInput(form.nextCallbackAt), allowDuplicate }
    if (!isAdmin) { delete body.agentId; delete body.campaignId; if (contact) delete body.databaseId }
    else { body.agentId = form.agentId || null; body.campaignId = form.campaignId || null }
    try {
      const saved = contact ? await crmSend<Contact>(`/contacts/${contact.id}`, 'PATCH', body) : await crmSend<Contact>('/contacts', 'POST', body)
      notify(contact ? 'Contact mis à jour' : 'Contact créé')
      onSaved(saved)
      onClose()
    } catch (e) {
      const err = e as { status?: number; message?: string }
      if (err.status === 409 && !contact) setDuplicate({ id: '', name: err.message || 'contact existant' })
      else setServerError(errorText(e))
    } finally {
      setBusy(false)
    }
  }
  return (
    <Modal open onClose={onClose} title={contact ? `Modifier · ${contact.fullName}` : 'Nouveau contact'} size="lg">
      <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); void submit() }} noValidate>
        {serverError ? <Alert tone="danger">{serverError}</Alert> : null}
        {duplicate ? <Alert tone="warning" title="Doublon possible">{duplicate.name}. <button type="button" className="font-semibold underline" onClick={() => void submit(true)}>Créer quand même</button></Alert> : null}
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Prénom"><Input value={form.firstName} onChange={(e) => set('firstName', e.target.value)} maxLength={80} autoFocus /></Field>
          <Field label="Nom" error={errors.lastName}><Input value={form.lastName} onChange={(e) => set('lastName', e.target.value)} maxLength={80} /></Field>
          <Field label="Nom complet / structure" hint="Si pas de prénom/nom"><Input value={form.fullName} onChange={(e) => set('fullName', e.target.value)} maxLength={160} /></Field>
          <Field label="Téléphone" error={errors.phone}><Input type="tel" value={form.phone} onChange={(e) => set('phone', e.target.value)} maxLength={30} /></Field>
          <Field label="Téléphone 2" error={errors.phone2}><Input type="tel" value={form.phone2} onChange={(e) => set('phone2', e.target.value)} maxLength={30} /></Field>
          <Field label="E-mail" error={errors.email}><Input type="email" value={form.email} onChange={(e) => set('email', e.target.value)} maxLength={200} /></Field>
          <Field label="Main_Sector"><Input value={form.mainSector} onChange={(e) => set('mainSector', e.target.value)} maxLength={120} /></Field>
          <Field label="Business_Category"><Input value={form.businessCategory} onChange={(e) => set('businessCategory', e.target.value)} maxLength={120} /></Field>
          <Field label="Besoins (Lead_Opportunity)" className="sm:col-span-2" hint="Séparez les besoins par « ; ». Ajoutez « (to verify) » pour un besoin à confirmer."><Input value={form.leadOpportunity} onChange={(e) => set('leadOpportunity', e.target.value)} maxLength={1000} placeholder="Website Creation (to verify); Social Media Setup" /></Field>
          <Field label="Lien Google Maps" className="sm:col-span-2" hint="Un lien avec coordonnées place le contact sur la carte s’il n’a pas encore de position."><Input type="url" value={form.mapsUrl} onChange={(e) => set('mapsUrl', e.target.value)} maxLength={2000} placeholder="https://maps.app.goo.gl/…" /></Field>
          <Field label="Adresse" className="sm:col-span-2"><Input value={form.address} onChange={(e) => set('address', e.target.value)} maxLength={240} /></Field>
          <Field label="Code postal"><Input value={form.postalCode} onChange={(e) => set('postalCode', e.target.value)} maxLength={20} /></Field>
          <Field label="Ville"><Input value={form.city} onChange={(e) => set('city', e.target.value)} maxLength={100} list="crm-cities" /></Field>
          <Field label="Région"><Input value={form.region} onChange={(e) => set('region', e.target.value)} maxLength={100} list="crm-regions" /></Field>
          <Field label="Pays"><Input value={form.country} onChange={(e) => set('country', e.target.value)} maxLength={80} /></Field>
          <Field label="Latitude" error={errors.lat} hint="Coordonnées réelles uniquement"><Input inputMode="decimal" value={form.lat} onChange={(e) => set('lat', e.target.value)} /></Field>
          <Field label="Longitude" error={errors.lng}><Input inputMode="decimal" value={form.lng} onChange={(e) => set('lng', e.target.value)} /></Field>
          <Field label="Statut"><Select value={form.status} onChange={(e) => set('status', e.target.value)}>{statusOptions(me?.labels, 'contact').map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</Select></Field>
          {!contact || isAdmin ? <Field label="Base" required error={errors.databaseId}><Select value={form.databaseId} onChange={(e) => set('databaseId', e.target.value)}><option value="">Choisir…</option>{(lookups?.databases || []).filter((d) => d.status !== 'archived' || d.id === form.databaseId).map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</Select></Field> : null}
          {isAdmin ? <Field label="Agent"><Select value={form.agentId} onChange={(e) => set('agentId', e.target.value)}><option value="">Non assigné</option>{(lookups?.agents || []).filter((a) => a.active).map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</Select></Field> : null}
          {isAdmin ? <Field label="Campagne" hint="Sinon celle de la base"><Select value={form.campaignId} onChange={(e) => set('campaignId', e.target.value)}><option value="">Celle de la base</option>{(lookups?.campaigns || []).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</Select></Field> : null}
          <Field label="Prochain rappel"><Input type="datetime-local" value={form.nextCallbackAt} onChange={(e) => set('nextCallbackAt', e.target.value)} /></Field>
          <Field label="Tags" hint="Séparés par des virgules" className="sm:col-span-2"><Input value={form.tags} onChange={(e) => set('tags', e.target.value)} /></Field>
        </div>
        <Field label="Notes"><Textarea rows={3} value={form.notes} onChange={(e) => set('notes', e.target.value)} maxLength={4000} /></Field>
        <datalist id="crm-cities">{(lookups?.cities || []).map((c) => <option key={c} value={c} />)}</datalist>
        <datalist id="crm-regions">{(lookups?.regions || []).map((c) => <option key={c} value={c} />)}</datalist>
        <div className="flex justify-end gap-2 border-t border-ink-100 pt-4">
          <Button type="button" variant="ghost" onClick={onClose}>Annuler</Button>
          <Button type="submit" disabled={busy}>{busy ? 'Enregistrement…' : contact ? 'Enregistrer' : 'Créer le contact'}</Button>
        </div>
      </form>
    </Modal>
  )
}

/* ---------- Appel ---------- */
export function CallModal({ contact, call, onClose, onSaved }: { contact: Pick<Contact, 'id' | 'fullName' | 'phone' | 'phone2'>; call?: Call | null; onClose: () => void; onSaved: (call: Call, bookAppointment: boolean) => void }) {
  const { me } = useCrm()
  const notify = useNotify()
  const [form, setForm] = useState({ status: call?.status || 'answered', phone: call?.phone || contact.phone || contact.phone2 || '', minutes: call?.durationSec ? String(Math.floor(call.durationSec / 60)) : '', seconds: call?.durationSec ? String(call.durationSec % 60) : '', result: call?.result || '', notes: call?.notes || '', callbackAt: toLocalInput(call?.callbackAt), book: false })
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const set = (k: string, v: string | boolean) => setForm((f) => ({ ...f, [k]: v }))
  const needsCallback = form.status === 'callback_requested'
  async function submit() {
    if (needsCallback && !form.callbackAt) { setError('Indiquez la date du rappel.'); return }
    const m = Number(form.minutes || 0), s = Number(form.seconds || 0)
    if (Number.isNaN(m) || Number.isNaN(s) || m < 0 || s < 0 || s > 59) { setError('Durée invalide.'); return }
    setBusy(true)
    setError('')
    const durationSec = form.minutes === '' && form.seconds === '' ? null : m * 60 + s
    const body = { contactId: contact.id, status: form.status, phone: form.phone, durationSec, result: form.result, notes: form.notes, callbackAt: fromLocalInput(form.callbackAt) }
    try {
      const saved = call ? await crmSend<Call>(`/calls/${call.id}`, 'PATCH', body) : await crmSend<Call>('/calls', 'POST', body)
      notify(call ? 'Appel modifié' : 'Appel enregistré')
      onSaved(saved, form.book || form.status === 'appointment_booked')
      onClose()
    } catch (e) {
      setError(errorText(e))
    } finally {
      setBusy(false)
    }
  }
  return (
    <Modal open onClose={onClose} title={call ? 'Modifier l’appel' : `Enregistrer un appel · ${contact.fullName}`} description="Aucun appel n’est passé automatiquement : composez le numéro, puis consignez le résultat ici.">
      <div className="space-y-4">
        {error ? <Alert tone="danger">{error}</Alert> : null}
        {form.phone ? <a href={`tel:${form.phone.replace(/\s+/g, '')}`} className="crm-dial">Appeler le {form.phone}</a> : null}
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Résultat de l’appel" required><Select value={form.status} onChange={(e) => set('status', e.target.value)}>{statusOptions(me?.labels, 'call').filter((o) => o.value !== 'new').map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</Select></Field>
          <Field label="Numéro composé">
            <Select value={form.phone} onChange={(e) => set('phone', e.target.value)}>{[contact.phone, contact.phone2].filter(Boolean).map((p) => <option key={p} value={p}>{p}</option>)}</Select>
          </Field>
          <Field label="Durée" hint="Facultatif">
            <div className="flex items-center gap-2"><Input inputMode="numeric" value={form.minutes} onChange={(e) => set('minutes', e.target.value)} placeholder="min" aria-label="Minutes" /><span>:</span><Input inputMode="numeric" value={form.seconds} onChange={(e) => set('seconds', e.target.value)} placeholder="s" aria-label="Secondes" /></div>
          </Field>
          <Field label={needsCallback ? 'Date du rappel' : 'Programmer un rappel'} required={needsCallback}><Input type="datetime-local" value={form.callbackAt} min={toLocalInput(new Date().toISOString())} onChange={(e) => set('callbackAt', e.target.value)} /></Field>
        </div>
        <Field label="Résultat en une phrase" hint="Ex. intéressé par une démo"><Input value={form.result} onChange={(e) => set('result', e.target.value)} maxLength={200} /></Field>
        <Field label="Notes"><Textarea rows={3} value={form.notes} onChange={(e) => set('notes', e.target.value)} maxLength={4000} /></Field>
        {!call && me?.permissions.includes('appointments.create') && form.status !== 'appointment_booked' ? <Checkbox label="Prendre un rendez-vous juste après" checked={form.book} onChange={(e) => set('book', e.target.checked)} /> : null}
        {form.status === 'appointment_booked' && !call ? <Alert tone="info">Le formulaire de rendez-vous s’ouvrira après l’enregistrement.</Alert> : null}
        <div className="flex justify-end gap-2 border-t border-ink-100 pt-4"><Button variant="ghost" onClick={onClose}>Annuler</Button><Button disabled={busy} onClick={() => void submit()}>{busy ? 'Enregistrement…' : 'Enregistrer'}</Button></div>
      </div>
    </Modal>
  )
}

/* ---------- Recherche de contact ---------- */
export function ContactPicker({ value, onChange }: { value: Contact | null; onChange: (c: Contact | null) => void }) {
  const [q, setQ] = useState('')
  const [rows, setRows] = useState<Contact[]>([])
  useEffect(() => {
    if (q.trim().length < 2) { setRows([]); return }
    const t = window.setTimeout(() => { crmGet<Page<Contact>>('/contacts', { q, pageSize: 8 }).then((p) => setRows(p.rows), () => setRows([])) }, 250)
    return () => window.clearTimeout(t)
  }, [q])
  if (value) return <div className="flex items-center justify-between rounded-xl border border-ink-200 px-3 py-2 text-sm"><span><b>{value.fullName}</b> · {value.phone || value.email}</span><button type="button" className="text-xs font-semibold text-brand-700" onClick={() => onChange(null)}>Changer</button></div>
  return (
    <div className="relative">
      <label className="crm-search w-full"><Search size={15} /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Nom, téléphone ou e-mail du contact…" aria-label="Rechercher un contact" autoFocus /></label>
      {rows.length ? <ul className="crm-picker">{rows.map((c) => <li key={c.id}><button type="button" onClick={() => onChange(c)}><b>{c.fullName}</b><span>{[c.phone, c.city].filter(Boolean).join(' · ')}</span></button></li>)}</ul> : null}
    </div>
  )
}

/* ---------- Rendez-vous ---------- */
export function AppointmentModal({ appointment, contact, callId, defaultDate, defaultStart, onClose, onSaved }: { appointment?: Appointment | null; contact?: Contact | null; callId?: string; defaultDate?: string; defaultStart?: string; onClose: () => void; onSaved: (a: Appointment) => void }) {
  const { me, lookups } = useCrm()
  const notify = useNotify()
  const isAdmin = Boolean(me?.isAdmin)
  const duration = me?.defaultDurationMin || 60
  const endFrom = (start: string) => { const [h, m] = start.split(':').map(Number); const t = Math.min(23 * 60 + 59, h * 60 + m + duration); return `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}` }
  const [picked, setPicked] = useState<Contact | null>(contact || null)
  const start0 = appointment?.start || defaultStart || '10:00'
  const [form, setForm] = useState({ title: appointment?.title || '', date: appointment?.date || defaultDate || addDays(localDay(), 1), start: start0, end: appointment?.end || endFrom(start0), type: appointment?.type || me?.appointmentTypes[0] || '', status: appointment?.status || 'pending', agentId: appointment?.agentId || contact?.agentId || '', commercialId: appointment?.commercialId || '', address: appointment?.address ?? contact?.address ?? '', city: appointment?.city ?? contact?.city ?? '', region: appointment?.region ?? contact?.region ?? '', notes: appointment?.notes || '', meetingMode: appointment?.meetingMode || 'physical', requirements: appointment?.requirements || (contact?.leadOpportunity ? contact.leadOpportunity.split(/[;\n|]+/).map((x) => x.trim()).filter(Boolean).join(' · ') : '') })
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const set = (k: string, v: string) => setForm((f) => ({ ...f, [k]: v }))
  useEffect(() => { if (!appointment && picked) setForm((f) => ({ ...f, address: picked.address || '', city: picked.city || '', region: picked.region || '', agentId: f.agentId || picked.agentId || '' })) }, [picked, appointment])

  async function save(statusOverride?: string) {
    if (!appointment && !picked) { setError('Choisissez un contact.'); return }
    if (!form.date) { setError('Choisissez une date.'); return }
    if (!form.start || !form.end || form.end <= form.start) { setError('L’heure de fin doit suivre l’heure de début.'); return }
    setBusy(true)
    setError('')
    const body: Record<string, unknown> = { ...form, status: statusOverride || form.status, commercialId: form.commercialId || null }
    if (!isAdmin) delete body.agentId
    else body.agentId = form.agentId || null
    try {
      const saved = appointment ? await crmSend<Appointment>(`/appointments/${appointment.id}`, 'PATCH', body) : await crmSend<Appointment>('/appointments', 'POST', { ...body, contactId: picked!.id, callId })
      notify(appointment ? (statusOverride ? 'Statut du rendez-vous mis à jour' : 'Rendez-vous mis à jour') : 'Rendez-vous créé')
      onSaved(saved)
      onClose()
    } catch (e) {
      setError(errorText(e))
    } finally {
      setBusy(false)
    }
  }
  const canEdit = !appointment || isAdmin || appointment.agentId === me?.user.id
  const statuses = appointment ? statusOptions(me?.labels, 'appointment') : statusOptions(me?.labels, 'appointment').filter((o) => ['pending', 'confirmed'].includes(o.value))
  return (
    <Modal open onClose={onClose} title={appointment ? appointment.title : 'Nouveau rendez-vous'} description={appointment ? `${appointment.contactName} · ${appointment.phone || ''}` : 'Le rendez-vous est rattaché au contact, à sa base et à sa campagne.'} size="lg">
      <div className="space-y-4">
        {error ? <Alert tone="danger">{error}</Alert> : null}
        {appointment?.registrationId ? <Link to={`/crm/dossiers/${appointment.registrationId}` as never} onClick={onClose} className="inline-block text-sm font-semibold text-brand-700 hover:underline">Ouvrir le dossier client</Link> : null}
        {!canEdit ? <Alert tone="info">Ce rendez-vous est suivi par un autre agent : lecture seule.</Alert> : null}
        {!appointment ? <Field label="Contact" required><ContactPicker value={picked} onChange={setPicked} /></Field> : null}
        {appointment && canEdit ? (
          <div className="flex flex-wrap gap-2">
            {appointment.status !== 'confirmed' ? <Button size="sm" variant="outline" disabled={busy} onClick={() => void save('confirmed')}><CalendarCheck2 size={14} />Confirmer</Button> : null}
            {appointment.status !== 'completed' ? <Button size="sm" variant="outline" disabled={busy} onClick={() => void save('completed')}><CheckCircle2 size={14} />Marquer réalisé</Button> : null}
            {appointment.status !== 'no_show' ? <Button size="sm" variant="outline" disabled={busy} onClick={() => void save('no_show')}><UserX size={14} />Absent</Button> : null}
            {appointment.status !== 'cancelled' ? <Button size="sm" variant="ghost" disabled={busy} onClick={() => void save('cancelled')}><CalendarX2 size={14} className="text-red-600" />Annuler le RDV</Button> : null}
          </div>
        ) : null}
        <fieldset disabled={!canEdit} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Titre" className="sm:col-span-2" hint="Facultatif"><Input value={form.title} onChange={(e) => set('title', e.target.value)} maxLength={160} placeholder={picked ? `Rendez-vous · ${picked.fullName}` : ''} /></Field>
            <Field label="Type"><Select value={form.type} onChange={(e) => set('type', e.target.value)}>{(me?.appointmentTypes || []).map((t) => <option key={t} value={t}>{t}</option>)}</Select></Field>
            <Field label="Date" required hint={appointment ? 'Changer la date ou l’heure reporte le rendez-vous.' : undefined}><Input type="date" value={form.date} onChange={(e) => set('date', e.target.value)} /></Field>
            <Field label="Début" required><Input type="time" value={form.start} onChange={(e) => { set('start', e.target.value); if (!appointment && e.target.value) set('end', endFrom(e.target.value)) }} /></Field>
            <Field label="Fin" required><Input type="time" value={form.end} onChange={(e) => set('end', e.target.value)} /></Field>
            <Field label="Statut"><Select value={form.status} onChange={(e) => set('status', e.target.value)}>{statuses.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</Select></Field>
            {isAdmin ? <Field label="Agent"><Select value={form.agentId} onChange={(e) => set('agentId', e.target.value)}><option value="">Non assigné</option>{(lookups?.agents || []).filter((a) => a.active).map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</Select></Field> : null}
            <CommercialPicker appointmentId={appointment?.id} contactId={appointment?.contactId || picked?.id} mode={form.meetingMode} city={form.city} date={form.date} start={form.start} end={form.end} value={form.commercialId} onChange={(v) => set('commercialId', v)} />
            <Field label="Adresse" className={isAdmin ? '' : 'sm:col-span-2'}><Input value={form.address} onChange={(e) => set('address', e.target.value)} maxLength={240} /></Field>
            <Field label="Ville"><Input value={form.city} onChange={(e) => set('city', e.target.value)} maxLength={100} /></Field>
            <Field label="Région"><Input value={form.region} onChange={(e) => set('region', e.target.value)} maxLength={100} /></Field>
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Type de rencontre"><Select value={form.meetingMode} onChange={(e) => set('meetingMode', e.target.value)}><option value="physical">Présentiel</option><option value="online">En ligne</option></Select></Field>
            <Field label="Besoins du prospect" className="sm:col-span-2" hint="Transmis au commercial"><Textarea rows={2} value={form.requirements} onChange={(e) => set('requirements', e.target.value)} maxLength={4000} /></Field>
          </div>
          <Field label="Notes"><Textarea rows={3} value={form.notes} onChange={(e) => set('notes', e.target.value)} maxLength={4000} /></Field>
        </fieldset>
        {appointment?.commercialId ? <CommercialFollowUp appointment={appointment} canEdit={canEdit} onSaved={(a) => { onSaved(a); onClose() }} /> : null}
        {appointment?.history?.length ? (
          <details className="rounded-xl border border-ink-100 p-3 text-sm">
            <summary className="cursor-pointer font-semibold text-ink-800">Historique ({appointment.history.length})</summary>
            <ul className="mt-2 space-y-1.5 text-xs text-ink-600">{[...appointment.history].reverse().map((h, i) => <li key={i}><b className="text-ink-800">{h.action}</b> · {new Date(h.at).toLocaleString('fr-FR')} · {h.byName}</li>)}</ul>
          </details>
        ) : null}
        <div className="flex justify-end gap-2 border-t border-ink-100 pt-4">
          <Button variant="ghost" onClick={onClose}>{canEdit ? 'Annuler' : 'Fermer'}</Button>
          {canEdit ? <Button disabled={busy} onClick={() => void save()}>{busy ? 'Enregistrement…' : appointment ? 'Enregistrer' : 'Créer le rendez-vous'}</Button> : null}
        </div>
      </div>
    </Modal>
  )
}

/** Suivi saisi par le commercial (lecture seule côté CRM). Ses notes privées ne sont jamais transmises. */
function CommercialFollowUp({ appointment: a, canEdit, onSaved }: { appointment: Appointment; canEdit: boolean; onSaved: (a: Appointment) => void }) {
  const [busy, setBusy] = useState(false)
  const notify = useNotify()
  const rows: Array<[string, string]> = [
    ['Étape commerciale', a.salesStageLabel || '—'],
    ['Rencontre démarrée', a.meetingStartedAt ? new Date(a.meetingStartedAt).toLocaleString('fr-FR') : ''],
    ['Terminé à', a.actualEnd ? `${a.actualEnd} (prévu jusqu’à ${a.end})` : ''],
    ['Compte rendu', a.meetingSummary || ''],
    ['Abonnement choisi', a.proposal ? `${[a.proposal.saas ? 'Espace métier SaaS' : '', a.proposal.needsPlan ? `Besoins ${a.proposal.needsPlanName || a.proposal.needsPlan}` : '', a.proposal.offerCode ? `Accompagnement ${a.proposal.offerCode}` : ''].filter(Boolean).join(' + ')}${a.proposal.monthlyTotal ? ` · ${a.proposal.monthlyTotal} MAD / mois` : ''}${a.proposal.offerCode ? ` · offre ${a.proposal.offerPrice} MAD` : ''}` : ''],
    ['Besoins identifiés', a.discoveredNeeds || ''],
    ['Relance prévue le', a.followUpAt ? new Date(`${a.followUpAt}T12:00:00`).toLocaleDateString('fr-FR') : ''],
    ['Motif de la perte', a.lostReason || ''],
  ].filter(([, v]) => v) as Array<[string, string]>
  const req = a.rescheduleRequest
  return (
    <div className="rounded-xl border border-ink-100 p-4 text-sm">
      <p className="mb-2 font-semibold text-ink-900">Suivi du commercial{a.commercialName ? ` · ${a.commercialName}` : ''}</p>
      {req?.status === 'open' ? (
        <Alert tone="warning" className="mb-3">
          Demande de report : {req.reason}{req.proposedDate ? ` (proposé : ${new Date(`${req.proposedDate}T12:00:00`).toLocaleDateString('fr-FR')}${req.proposedStart ? ` à ${req.proposedStart}` : ''})` : ''}. Changez la date ou le commercial ci-dessus, ou marquez la demande comme traitée.
          {canEdit ? <div className="mt-2"><Button size="sm" variant="outline" disabled={busy} onClick={async () => { setBusy(true); try { onSaved(await crmSend<Appointment>(`/appointments/${a.id}`, 'PATCH', { rescheduleHandled: true })); notify('Demande de report traitée') } catch (e) { alert(errorText(e)) } finally { setBusy(false) } }}>Marquer comme traitée</Button></div> : null}
        </Alert>
      ) : null}
      {rows.length ? <dl className="grid gap-x-4 gap-y-1.5 sm:grid-cols-[180px_minmax(0,1fr)]">{rows.map(([k, v]) => <div key={k} className="contents"><dt className="text-ink-500">{k}</dt><dd className="whitespace-pre-line text-ink-900">{v}</dd></div>)}</dl> : <p className="text-ink-500">Le commercial n’a encore rien saisi.</p>}
    </div>
  )
}

type CommercialOption = {
  id: string; name: string; state: 'available' | 'busy' | 'no_slot' | 'out_of_zone' | 'too_far' | null
  distanceKm?: number | null; travelMin?: number; gapMin?: number; after?: string; before?: string; placeLabel?: string; radiusKm?: number | null; from?: 'slot' | 'previous'; sameCity?: boolean | null
  slots: Array<{ start: string; end: string; place: { label: string; radiusKm: number } | null }>
}
type CommercialPayload = { rows: CommercialOption[]; recommendedId: string | null; location: { known: boolean; online: boolean; city: string }; travelSpeedKmh: number }
const km = (n: number) => `${n.toLocaleString('fr-FR', { maximumFractionDigits: 1 })} km`
function stateText(r: CommercialOption) {
  if (r.state === 'busy') return 'déjà un rendez-vous'
  if (r.state === 'no_slot') return 'pas disponible'
  if (r.state === 'out_of_zone') return `hors zone, à ${km(r.distanceKm ?? 0)} de « ${r.placeLabel} »`
  if (r.state === 'too_far') return `trajet impossible : ${km(r.distanceKm ?? 0)} ${r.after ? `après son RDV de ${r.after}` : `avant son RDV de ${r.before}`}`
  if (r.state === 'available' && r.distanceKm !== null && r.distanceKm !== undefined) return `à ${km(r.distanceKm)}${r.from === 'previous' ? ' de son RDV précédent' : r.placeLabel ? ` de « ${r.placeLabel} »` : ''}`
  if (r.state === 'available' && r.sameCity) return 'même ville'
  return ''
}

/**
 * Commercial terrain à qui confier la visite. Le serveur ne propose que ceux qui sont libres, dans leur zone
 * de déplacement et capables d'arriver à temps ; ils sont classés du plus proche au plus éloigné et le plus
 * proche est présélectionné tant que l'agent n'a pas fait d'autre choix.
 */
function CommercialPicker({ appointmentId, contactId, mode, city, date, start, end, value, onChange }: { appointmentId?: string; contactId?: string; mode: string; city: string; date: string; start: string; end: string; value: string; onChange: (v: string) => void }) {
  const [data, setData] = useState<CommercialPayload | null>(null)
  const [error, setError] = useState('')
  const [manual, setManual] = useState(Boolean(appointmentId))
  useEffect(() => {
    let live = true
    const timer = window.setTimeout(() => {
      crmGet<CommercialPayload>('/commercials', { date, start, end, appointmentId, contactId, mode, city })
        .then((r) => {
          if (!live) return
          setData(r); setError('')
          if (!manual && r.recommendedId && r.recommendedId !== value) onChange(r.recommendedId)
        })
        .catch((e) => { if (live) setError(errorText(e)) })
    }, 250)
    return () => { live = false; window.clearTimeout(timer) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [date, start, end, appointmentId, contactId, mode, city, manual])
  const rows = data?.rows
  const selected = rows?.find((r) => r.id === value)
  const available = rows?.filter((r) => r.state === 'available').length ?? 0
  const located = data ? (data.location.online ? 'Rendez-vous en ligne : la distance n’est pas prise en compte.' : data.location.known ? `Classés du plus proche au plus éloigné (trajet estimé à ${data.travelSpeedKmh} km/h).` : 'Ce contact n’a pas de position enregistrée : la distance ne peut pas être calculée.') : ''
  const hint = error ? error
    : !rows ? 'Chargement des disponibilités…'
    : rows.length === 0 ? 'Aucun commercial terrain n’a encore de compte.'
    : selected && selected.state !== 'available' ? `${selected.name} : ${stateText(selected)}. Choisissez un autre commercial.`
    : available ? `${available} commercial(aux) disponible(s). ${located}${selected && data?.recommendedId === selected.id && !manual ? ' Le plus proche est présélectionné.' : ''}` : 'Aucun commercial disponible et assez proche sur ce créneau : changez l’horaire ou laissez vide.'
  return (
    <Field label="Commercial terrain" hint={hint}>
      <Select value={value} onChange={(e) => { setManual(true); onChange(e.target.value) }}>
        <option value="">Aucun pour l’instant</option>
        {(rows || []).map((r) => {
          const detail = stateText(r)
          return (
            <option key={r.id} value={r.id} disabled={r.state !== 'available' && r.id !== value}>
              {r.id === data?.recommendedId ? '★ ' : ''}{r.name}{detail ? ` (${detail})` : ''}{r.state === 'no_slot' && r.slots.length ? ` · ${r.slots.map((x) => `${x.start}–${x.end}`).join(', ')}` : ''}
            </option>
          )
        })}
      </Select>
    </Field>
  )
}
