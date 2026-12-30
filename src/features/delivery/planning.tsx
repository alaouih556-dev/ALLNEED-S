import { useMemo, useState } from 'react'
import { Link } from '@tanstack/react-router'
import { CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react'
import { Badge, Button, Select } from '@/components/ui'
import { EmptyBox, Panel, Segmented } from '@/components/admin-kit'
import { dayShort, localDay } from '@/features/journey/core'
import { cn } from '@/lib/utils'
import { Bar } from './bits'
import { CLOSED, PREPARATION, TASK_TONE, useBase, type Member, type MissionRow, type Task, nb, hours } from './core'

type View = 'calendrier' | 'liste' | 'kanban' | 'chronologie' | 'charge'
const iso = (d: Date) => d.toLocaleDateString('sv-SE')
const COLUMNS = [['a_faire', 'À faire'], ['en_cours', 'En cours'], ['bloquee', 'Bloquées'], ['a_valider', 'À valider'], ['corrections', 'Corrections'], ['validee', 'Terminées']] as const

/** Planning commun : mêmes tâches et mêmes missions, vues de cinq façons. */
export function Planning({ tasks, missions, team }: { tasks: Task[]; missions: MissionRow[]; team?: Member[] }) {
  const [view, setView] = useState<View>('calendrier'), [mission, setMission] = useState(''), [person, setPerson] = useState('')
  const live = missions.filter((m) => !CLOSED.has(m.state) && !PREPARATION.has(m.state))
  const people = useMemo(() => [...new Map(tasks.flatMap((t) => t.assignees).map((a) => [a.id, a])).values()].sort((a, b) => a.name.localeCompare(b.name)), [tasks])
  const shown = tasks.filter((t) => (!mission || t.missionId === mission) && (!person || t.assigneeIds.includes(person)))
  const shownMissions = live.filter((m) => (!mission || m.id === mission) && (!person || m.experts.some((e) => e.id === person)))
  return (
    <Panel>
      <div className="flex flex-wrap items-center gap-3 border-b border-ink-100 p-4">
        <Segmented value={view} onChange={setView} options={[{ value: 'calendrier', label: 'Calendrier' }, { value: 'liste', label: 'Liste' }, { value: 'kanban', label: 'Kanban' }, { value: 'chronologie', label: 'Chronologie' }, ...(team ? [{ value: 'charge' as const, label: 'Charge' }] : [])]} />
        <span className="ml-auto flex flex-wrap gap-2">
          <Select aria-label="Filtrer par mission" value={mission} onChange={(e) => setMission(e.target.value)} className="w-52"><option value="">Toutes les missions</option>{live.map((m) => <option key={m.id} value={m.id}>{`${m.clientName} · ${m.title}`}</option>)}</Select>
          {people.length > 1 ? <Select aria-label="Filtrer par expert" value={person} onChange={(e) => setPerson(e.target.value)} className="w-44"><option value="">Tous les experts</option>{people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</Select> : null}
        </span>
      </div>
      {view === 'calendrier' ? <Calendar tasks={shown} missions={shownMissions} /> : view === 'charge' && team ? <LoadView team={team} /> : !shown.length ? <EmptyBox icon={<CalendarDays size={20} />} title="Aucune tâche à afficher" text="Les tâches apparaissent ici dès qu’elles sont créées dans une mission." /> : view === 'liste' ? <TaskList tasks={shown} /> : view === 'kanban' ? <Kanban tasks={shown} /> : <Gantt tasks={shown} />}
    </Panel>
  )
}
export function TaskList({ tasks }: { tasks: Task[] }) {
  const base = useBase()
  return (
    <ul className="divide-y divide-ink-100">{[...tasks].sort((a, b) => (a.dueDate || '9').localeCompare(b.dueDate || '9')).map((t) => (
      <li key={t.id}><Link to={`${base}/missions/${t.missionId}` as never} className="grid gap-x-5 gap-y-2 px-5 py-3.5 hover:bg-ink-50 md:grid-cols-[minmax(0,2fr)_minmax(0,1.2fr)_minmax(0,1fr)] md:items-center">
        <div className="min-w-0"><p className="font-semibold text-ink-950" data-no-translate>{t.title}</p><p className="truncate text-xs text-ink-500" data-no-translate>{`${t.clientName} · ${t.missionTitle}`}</p></div>
        <div className="flex flex-wrap items-center gap-1.5"><Badge tone={TASK_TONE[t.status]}>{t.statusLabel}</Badge>{t.late ? <Badge tone="danger">En retard</Badge> : null}{t.waitingFor.length ? <span className="text-xs text-ink-500">{`Attend : ${t.waitingFor.join(', ')}`}</span> : null}</div>
        <p className="text-xs text-ink-600">{[t.dueDate ? dayShort(t.dueDate) : 'Sans échéance', t.assignees.map((a) => a.name).join(', ')].filter(Boolean).join(' · ')}</p>
      </Link></li>
    ))}</ul>
  )
}
function Kanban({ tasks }: { tasks: Task[] }) {
  const base = useBase()
  return (
    <div className="grid auto-cols-[minmax(210px,1fr)] grid-flow-col gap-3 overflow-x-auto p-4">{COLUMNS.map(([status, label]) => {
      const rows = tasks.filter((t) => t.status === status)
      return <section key={status} className="rounded-xl bg-ink-50 p-2.5"><h3 className="flex justify-between px-1 pb-2 text-xs font-semibold text-ink-700"><span>{label}</span><span className="tabular-nums">{rows.length}</span></h3><div className="space-y-2">{rows.map((t) => <Link key={t.id} to={`${base}/missions/${t.missionId}` as never} className="block rounded-lg border border-ink-100 bg-white p-3 hover:border-ink-300"><p className="text-sm font-semibold text-ink-950" data-no-translate>{t.title}</p><p className="mt-0.5 text-xs text-ink-500" data-no-translate>{t.clientName}</p><p className={cn('mt-2 text-xs', t.late ? 'font-semibold text-red-700' : 'text-ink-600')}>{[t.dueDate ? dayShort(t.dueDate) : '', t.assignees.map((a) => a.name.split(' ')[0]).join(', ')].filter(Boolean).join(' · ')}</p></Link>)}</div></section>
    })}</div>
  )
}
function Calendar({ tasks, missions }: { tasks: Task[]; missions: MissionRow[] }) {
  const base = useBase(), [month, setMonth] = useState(() => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), 1) }), today = localDay()
  const start = new Date(month); start.setDate(1 - ((month.getDay() + 6) % 7))
  const days = Array.from({ length: 42 }, (_, i) => { const d = new Date(start); d.setDate(start.getDate() + i); return d }).filter((_, i, all) => i < 35 || all[35].getMonth() === month.getMonth())
  const shift = (n: number) => setMonth(new Date(month.getFullYear(), month.getMonth() + n, 1))
  const items = (day: string) => [...missions.filter((m) => m.dueDate === day).map((m) => ({ id: m.id, missionId: m.id, label: m.title, mission: true, late: m.overdue })), ...tasks.filter((t) => t.dueDate === day).map((t) => ({ id: t.id, missionId: t.missionId, label: t.title, mission: false, late: t.late }))]
  return (
    <div className="p-4">
      <div className="mb-3 flex items-center gap-2"><h3 className="flex-1 font-display text-lg font-bold text-ink-950 first-letter:uppercase">{month.toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' })}</h3><Button size="sm" variant="outline" onClick={() => setMonth(new Date(new Date().getFullYear(), new Date().getMonth(), 1))}>Aujourd’hui</Button><Button size="sm" variant="outline" aria-label="Mois précédent" onClick={() => shift(-1)}><ChevronLeft size={15} /></Button><Button size="sm" variant="outline" aria-label="Mois suivant" onClick={() => shift(1)}><ChevronRight size={15} /></Button></div>
      <div className="overflow-x-auto"><div className="grid min-w-[680px] grid-cols-7 overflow-hidden rounded-xl border border-ink-100">
        {['lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.', 'dim.'].map((d) => <span key={d} className="border-b border-ink-100 bg-ink-50 px-2 py-2 text-xs font-semibold text-ink-600">{d}</span>)}
        {days.map((d) => { const key = iso(d), rows = items(key); return <div key={key} className={cn('min-h-24 border-b border-r border-ink-100 p-1.5', d.getMonth() !== month.getMonth() && 'bg-ink-50/50 text-ink-400')}><span className={cn('inline-grid h-6 min-w-6 place-items-center rounded-full text-xs tabular-nums', key === today && 'bg-brand-700 font-bold text-white')}>{d.getDate()}</span><div className="mt-1 space-y-1">{rows.slice(0, 4).map((r) => <Link key={r.id} to={`${base}/missions/${r.missionId}` as never} title={r.label} className={cn('block truncate rounded px-1.5 py-0.5 text-[0.7rem] font-medium', r.late ? 'bg-red-50 text-red-800' : r.mission ? 'bg-brand-700 text-white' : 'bg-brand-50 text-brand-800')} data-no-translate>{r.label}</Link>)}{rows.length > 4 ? <span className="text-[0.7rem] text-ink-500">{`+ ${rows.length - 4}`}</span> : null}</div></div> })}
      </div></div>
      <p className="mt-3 text-xs text-ink-500">Fond plein : échéance d’une mission. Fond clair : échéance d’une tâche. Rouge : en retard.</p>
    </div>
  )
}
/** Chronologie : une barre par tâche datée, du début à l'échéance. */
function Gantt({ tasks }: { tasks: Task[] }) {
  const base = useBase(), day = 86400000, at = (d: string) => Date.parse(`${d}T00:00:00Z`)
  const dated = tasks.filter((t) => t.dueDate).map((t) => ({ t, from: at(t.startDate || t.dueDate!), to: at(t.dueDate!) + day })).sort((a, b) => a.t.missionTitle.localeCompare(b.t.missionTitle) || a.from - b.from)
  if (!dated.length) return <EmptyBox icon={<CalendarDays size={20} />} title="Aucune tâche datée" text="Ajoutez un début et une échéance aux tâches pour les voir sur la chronologie." />
  const now = at(localDay()), min = Math.min(now, ...dated.map((d) => d.from)) - day, max = Math.max(now, ...dated.map((d) => d.to)) + day, span = max - min, pos = (v: number) => `${((v - min) / span) * 100}%`
  const step = Math.max(1, Math.ceil(span / day / 8)), ticks = Array.from({ length: Math.ceil(span / day / step) }, (_, i) => min + i * step * day)
  return (
    <div className="overflow-x-auto p-4"><div className="min-w-[760px]">
      <div className="ml-60 flex h-6 text-[0.7rem] text-ink-500"><div className="relative w-full">{ticks.map((v) => <span key={v} className="absolute" style={{ left: pos(v) }}>{new Date(v).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', timeZone: 'UTC' })}</span>)}</div></div>
      {dated.map(({ t, from, to }, i) => <div key={t.id}>
        {i === 0 || dated[i - 1].t.missionId !== t.missionId ? <p className="border-t border-ink-100 pb-1 pt-3 text-xs font-semibold text-ink-700" data-no-translate>{`${t.clientName} · ${t.missionTitle}`}</p> : null}
        <Link to={`${base}/missions/${t.missionId}` as never} className="flex items-center py-1 hover:bg-ink-50"><span className="w-60 shrink-0 truncate pr-3 text-sm text-ink-900" data-no-translate>{t.title}</span><span className="relative h-6 flex-1 rounded bg-ink-50"><span className="absolute inset-y-0 w-px bg-ink-400" style={{ left: pos(now) }} /><span title={`${t.statusLabel} · ${dayShort(t.dueDate!)}`} className={cn('absolute inset-y-1 rounded', t.late ? 'bg-red-600' : t.status === 'validee' ? 'bg-emerald-600' : 'bg-brand-600')} style={{ left: pos(from), width: `max(6px, ${((to - from) / span) * 100}%)` }} /></span><span className="w-28 pl-3 text-xs text-ink-600">{t.statusLabel}</span></Link>
      </div>)}
    </div></div>
  )
}
export function LoadView({ team }: { team: Member[] }) {
  if (!team.length) return <EmptyBox icon={<CalendarDays size={20} />} title="Aucun expert dans l’équipe" />
  return (
    <ul className="divide-y divide-ink-100">{[...team].sort((a, b) => b.workload.percent - a.workload.percent).map((u) => (
      <li key={u.id} className="grid gap-2 px-5 py-4 md:grid-cols-[minmax(0,1.2fr)_minmax(0,1.5fr)_minmax(0,1.3fr)] md:items-center md:gap-6">
        <div><p className="font-semibold text-ink-950" data-no-translate>{u.name}</p><p className="text-xs text-ink-500" data-no-translate>{u.jobTitle}</p></div>
        <div><Bar value={u.workload.percent} /><p className="mt-1 text-xs text-ink-500">{`${nb(u.workload.activeMissions, 'mission')} · ${nb(u.workload.openTasks, 'tâche')} · ${hours(u.workload.hours)} sur 14 jours`}</p>{u.workload.percent > 100 ? <p className="mt-1 text-xs font-semibold text-red-700">Charge supérieure au temps disponible</p> : null}</div>
        <ul className="space-y-0.5 text-xs text-ink-600">{u.workload.deadlines.map((d, i) => <li key={i} className="flex gap-2"><time className="w-20 shrink-0 tabular-nums">{dayShort(d.date)}</time><span className="truncate" data-no-translate>{d.label}</span></li>)}</ul>
      </li>
    ))}</ul>
  )
}
