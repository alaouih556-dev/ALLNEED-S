import { useMemo, useState, type FormEvent } from 'react'
import { Link } from '@tanstack/react-router'
import { AlertTriangle, CalendarClock, CheckCircle2, ClipboardList, Hourglass, ListTodo, MessageSquareText, Pencil, Plus, Trash2, UserRound } from 'lucide-react'
import { Alert, Badge, Button, Field, Input, Modal, Progress, Select, Textarea } from '@/components/ui'
import { EmptyBox, Initial, LoadingRows, MiniStat, Panel, Segmented, StatGrid, Toolbar, type KitTone } from '@/components/admin-kit'
import { apiRequest } from '@/lib/accompagnement'
import { useApiResource } from '@/lib/useApiResource'
import { useLang } from '@/i18n'
import { TASK_PRIORITY, TASK_STATUS, type TaskPriority, type TaskStatus } from '@/features/organization/core'

/* ------------------------------------------------------------------ */
/* Types et API                                                        */
/* ------------------------------------------------------------------ */

export type TeamTask = {
  id: string; title: string; description: string; status: TaskStatus; priority: TaskPriority; dueDate: string | null
  assigneeId: string | null; assigneeName: string; assigneeRole: string; createdBy: string; createdByName: string
  createdAt: string; updatedAt: string; doneAt: string | null; assigneeNote: string; source: string; overdue: boolean; editable: boolean
}
export type TeamTaskStats = { total: number; done: number; open: number; inProgress: number; blocked: number; overdue: number; completion: number | null }
export type TeamMember = {
  id: string; name: string; email: string; role: 'crm' | 'sales' | 'staff' | 'concierge'; roleLabel: string; isMe: boolean; lastLoginAt: string | null
  tasks: TeamTaskStats & { doneInPeriod: number }
  crm: { calls: number; reached: number; appointmentsBooked: number; lastCallAt: string | null } | null
  sales: { meetings: number; meetingsDone: number; won: number; lost: number; pendingReports: number; upcoming: number } | null
}

const send = <T,>(path: string, method: string, body?: unknown) =>
  apiRequest<T>(path, { method, headers: body === undefined ? undefined : { 'content-type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) })
const errorText = (cause: unknown) => (cause instanceof Error ? cause.message : 'Action impossible.')

const statusMeta = (status: TaskStatus) => TASK_STATUS.find((s) => s.id === status) ?? TASK_STATUS[0]
const today = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Africa/Casablanca' })
const plusDays = (n: number) => { const d = new Date(); d.setDate(d.getDate() + n); return d.toLocaleDateString('sv-SE', { timeZone: 'Africa/Casablanca' }) }
export const dueLabel = (value: string) => {
  if (value === today()) return 'Aujourd’hui'
  if (value === plusDays(1)) return 'Demain'
  return new Date(`${value}T12:00:00`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })
}
const sinceLabel = (iso: string | null, lang: 'fr' | 'en') => {
  if (!iso) return 'Jamais connecté'
  const days = Math.floor((Date.now() - Date.parse(iso)) / 86_400_000)
  if (days <= 0) return 'Connecté aujourd’hui'
  if (days === 1) return 'Connecté hier'
  return lang === 'en' ? `Signed in ${days} days ago` : `Connecté il y a ${days} jours`
}

const ROLE_FILTERS = [
  { value: 'all', label: 'Tous' },
  { value: 'sales', label: 'Commerciaux' },
  { value: 'crm', label: 'Agents CRM' },
  { value: 'staff', label: 'Marketing' },
  { value: 'concierge', label: 'Account Managers' },
] as const
type RoleFilter = (typeof ROLE_FILTERS)[number]['value']
const ROLE_TONE: Record<TeamMember['role'], KitTone> = { sales: 'teal', crm: 'sky', staff: 'amber', concierge: 'indigo' }

/* ------------------------------------------------------------------ */
/* Account Manager : progression de l'équipe                           */
/* ------------------------------------------------------------------ */

const PERIODS = [
  { value: '7', label: '7 derniers jours' },
  { value: '30', label: '30 derniers jours' },
  { value: 'month', label: 'Ce mois' },
  { value: 'all', label: 'Depuis le début' },
] as const
type Period = (typeof PERIODS)[number]['value']
const periodRange = (p: Period) => {
  if (p === 'all') return ''
  const from = p === 'month' ? `${today().slice(0, 8)}01` : plusDays(-(Number(p) - 1))
  return `?from=${from}&to=${today()}`
}

export function TeamProgress() {
  const [period, setPeriod] = useState<Period>('30')
  const [role, setRole] = useState<RoleFilter>('all')
  const [assignTo, setAssignTo] = useState<TeamMember | null>(null)
  const { data, loading, error, refresh } = useApiResource<{ members: TeamMember[]; stats: TeamTaskStats }>(`/api/account-manager/team${periodRange(period)}`)
  const members = data?.members ?? []
  const shown = role === 'all' ? members : members.filter((m) => m.role === role)
  const counts = useMemo(() => Object.fromEntries(ROLE_FILTERS.map((f) => [f.value, f.value === 'all' ? members.length : members.filter((m) => m.role === f.value).length])), [members])
  const stats = data?.stats

  return (
    <div className="space-y-5">
      {error ? <Alert tone="danger">{error}</Alert> : null}
      {stats ? (
        <StatGrid>
          <MiniStat icon={<ListTodo size={18} />} tone="indigo" label="Tâches ouvertes" value={stats.open} hint={`${stats.inProgress} en cours`} />
          <MiniStat icon={<AlertTriangle size={18} />} tone="rose" label="En retard" value={stats.overdue} hint="Échéance dépassée" />
          <MiniStat icon={<Hourglass size={18} />} tone="amber" label="Bloquées" value={stats.blocked} hint="Avec la raison donnée" />
          <MiniStat icon={<CheckCircle2 size={18} />} tone="emerald" label="Terminées" value={stats.done} hint={stats.completion === null ? 'Aucune tâche donnée' : `${stats.completion} % de toutes les tâches`} ratio={stats.completion === null ? 0 : stats.completion / 100} />
        </StatGrid>
      ) : null}
      <Panel>
        <Toolbar>
          <Segmented value={role} onChange={setRole} options={ROLE_FILTERS.map((f) => ({ value: f.value, label: f.label, count: counts[f.value] }))} />
          <Select aria-label="Période de l’activité" value={period} onChange={(e) => setPeriod(e.target.value as Period)} className="md:w-52">
            {PERIODS.map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}
          </Select>
        </Toolbar>
        {loading && !data ? <LoadingRows /> : null}
        {data && !shown.length ? <EmptyBox icon={<UserRound size={20} />} title="Personne dans ce groupe" text="Les comptes actifs de l’équipe apparaissent ici dès leur création." /> : null}
        {shown.length ? (
          <ul className="divide-y divide-ink-100">
            {shown.map((m) => <MemberRow key={m.id} member={m} onAssign={() => setAssignTo(m)} />)}
          </ul>
        ) : null}
      </Panel>
      <p className="text-xs text-ink-500">L’activité vient directement du CRM : appels et rendez-vous des agents, rencontres et deals des commerciaux, sur la période choisie. Les tâches sont comptées depuis le début.</p>
      {assignTo ? <TaskModal task={null} members={members} defaultAssignee={assignTo.id} onClose={() => setAssignTo(null)} onSaved={() => { setAssignTo(null); void refresh() }} /> : null}
    </div>
  )
}

function MemberRow({ member: m, onAssign }: { member: TeamMember; onAssign: () => void }) {
  const lang = useLang()
  const t = m.tasks
  return (
    <li className="grid gap-4 p-4 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)_minmax(0,1.3fr)_auto] lg:items-center">
      <div className="flex min-w-0 items-center gap-3">
        <Initial name={m.name} tone={ROLE_TONE[m.role]} />
        <div className="min-w-0">
          <p className="truncate font-semibold text-ink-900">{m.name}{m.isMe ? <span className="ml-1.5 text-xs font-normal text-ink-500">(vous)</span> : null}</p>
          <p className="truncate text-xs text-ink-500">{m.roleLabel} · {sinceLabel(m.lastLoginAt, lang)}</p>
        </div>
      </div>
      <div className="min-w-0">
        {t.total ? (
          <>
            <div className="mb-1.5 flex items-baseline justify-between gap-2 text-sm">
              <span className="font-semibold text-ink-900">{t.done}/{t.total} tâches</span>
              <span className="text-xs text-ink-500">{t.completion} %</span>
            </div>
            <Progress value={t.done} max={t.total} tone={t.overdue ? 'red' : t.blocked ? 'amber' : 'emerald'} label={`${t.done} tâches terminées sur ${t.total}`} />
            {t.overdue || t.blocked ? (
              <p className="mt-1.5 flex flex-wrap gap-1.5">
                {t.overdue ? <Badge tone="danger">{t.overdue} en retard</Badge> : null}
                {t.blocked ? <Badge tone="warning">{t.blocked} bloquée{t.blocked > 1 ? 's' : ''}</Badge> : null}
              </p>
            ) : null}
          </>
        ) : <p className="text-sm text-ink-500">Aucune tâche donnée</p>}
      </div>
      <WorkFigures member={m} />
      <div className="flex gap-2 lg:justify-end">
        <Button size="sm" variant="outline" onClick={onAssign}><Plus size={14} />Tâche</Button>
        <Link to={'/account-manager/taches' as any} search={{ person: m.id } as any} className="inline-flex h-8 items-center rounded-lg px-2.5 text-sm font-semibold text-indigo-600 hover:bg-indigo-50">Ses tâches</Link>
      </div>
    </li>
  )
}

function WorkFigures({ member: m }: { member: TeamMember }) {
  const items: Array<{ label: string; value: number; tone?: 'danger' }> = m.crm
    ? [{ label: 'appels', value: m.crm.calls }, { label: 'joints', value: m.crm.reached }, { label: 'RDV pris', value: m.crm.appointmentsBooked }]
    : m.sales
      ? [{ label: 'rencontres', value: m.sales.meetingsDone }, { label: 'gagnés', value: m.sales.won }, { label: 'à venir', value: m.sales.upcoming }, ...(m.sales.pendingReports ? [{ label: 'CR à écrire', value: m.sales.pendingReports, tone: 'danger' as const }] : [])]
      : []
  if (!items.length) return <p className="text-sm text-ink-500">Suivi par les tâches</p>
  return (
    <dl className="flex flex-wrap gap-x-5 gap-y-2">
      {items.map((i) => (
        <div key={i.label} className="min-w-[3.5rem]">
          <dt className="sr-only">{i.label}</dt>
          <dd className={i.tone === 'danger' ? 'text-lg font-bold leading-none text-rose-600' : 'text-lg font-bold leading-none text-ink-900'}>{i.value}</dd>
          <p className="mt-1 text-xs text-ink-500" aria-hidden>{i.label}</p>
        </div>
      ))}
    </dl>
  )
}

/* ------------------------------------------------------------------ */
/* Account Manager : toutes les tâches de l'équipe                     */
/* ------------------------------------------------------------------ */

const STATUS_FILTERS = [
  { value: 'open', label: 'Ouvertes' },
  { value: 'overdue', label: 'En retard' },
  { value: 'blocked', label: 'Bloquées' },
  { value: 'done', label: 'Terminées' },
  { value: 'all', label: 'Toutes' },
] as const
type StatusFilter = (typeof STATUS_FILTERS)[number]['value']

export function TeamTaskList({ person, onPersonChange }: { person: string; onPersonChange: (id: string) => void }) {
  const [status, setStatus] = useState<StatusFilter>('open')
  const [editing, setEditing] = useState<TeamTask | 'new' | null>(null)
  const [actionError, setActionError] = useState('')
  const team = useApiResource<{ members: TeamMember[] }>('/api/account-manager/team')
  const list = useApiResource<{ tasks: TeamTask[]; stats: TeamTaskStats }>(`/api/account-manager/tasks${person ? `?assigneeId=${encodeURIComponent(person)}` : ''}`)
  const members = team.data?.members ?? []
  const all = list.data?.tasks ?? []
  const match = (t: TeamTask, f: StatusFilter) => f === 'all' || (f === 'open' ? t.status !== 'done' : f === 'overdue' ? t.overdue : t.status === f)
  const shown = all.filter((t) => match(t, status))

  async function remove(task: TeamTask) {
    if (!window.confirm(`Supprimer la tâche « ${task.title} » ? Elle disparaîtra aussi pour ${task.assigneeName}.`)) return
    setActionError('')
    try { await send(`/api/account-manager/tasks/${task.id}`, 'DELETE'); await list.refresh() } catch (cause) { setActionError(errorText(cause)) }
  }

  return (
    <Panel>
      <Toolbar>
        <Segmented value={status} onChange={setStatus} options={STATUS_FILTERS.map((f) => ({ value: f.value, label: f.label, count: all.filter((t) => match(t, f.value)).length }))} />
        <div className="flex gap-2">
          <Select aria-label="Personne" value={person} onChange={(e) => onPersonChange(e.target.value)} className="md:w-56">
            <option value="">Toute l’équipe</option>
            {members.map((m) => <option key={m.id} value={m.id}>{m.name} · {m.roleLabel}</option>)}
          </Select>
          <Button onClick={() => setEditing('new')}><Plus size={15} />Nouvelle tâche</Button>
        </div>
      </Toolbar>
      {list.error || actionError ? <div className="p-4"><Alert tone="danger">{list.error || actionError}</Alert></div> : null}
      {list.loading && !list.data ? <LoadingRows /> : null}
      {list.data && !shown.length ? (
        <EmptyBox icon={<ClipboardList size={20} />} title={all.length ? 'Aucune tâche dans ce filtre' : 'Aucune tâche donnée'} text={all.length ? 'Changez de filtre pour voir les autres tâches.' : 'Donnez une tâche à un commercial, un agent CRM ou un membre du marketing.'} action={all.length ? undefined : <Button size="sm" onClick={() => setEditing('new')}><Plus size={14} />Nouvelle tâche</Button>} />
      ) : null}
      {shown.length ? <ul className="divide-y divide-ink-100">{shown.map((t) => <TaskRow key={t.id} task={t} onEdit={() => setEditing(t)} onDelete={() => void remove(t)} />)}</ul> : null}
      {editing ? <TaskModal task={editing === 'new' ? null : editing} members={members} defaultAssignee={person} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); void list.refresh() }} /> : null}
    </Panel>
  )
}

function TaskRow({ task: t, onEdit, onDelete }: { task: TeamTask; onEdit: () => void; onDelete: () => void }) {
  const s = statusMeta(t.status)
  return (
    <li className="flex flex-col gap-3 p-4 sm:flex-row sm:items-start">
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className={t.status === 'done' ? 'font-semibold text-ink-500 line-through decoration-ink-300' : 'font-semibold text-ink-900'}>{t.title}</h3>
          <Badge tone={s.tone}>{s.label}</Badge>
          {t.priority !== 'normal' ? <Badge tone={TASK_PRIORITY[t.priority].tone}>{TASK_PRIORITY[t.priority].label}</Badge> : null}
        </div>
        {t.description ? <p className="mt-1 whitespace-pre-line text-sm text-ink-600">{t.description}</p> : null}
        {t.assigneeNote ? <p className="mt-2 flex gap-1.5 rounded-lg bg-ink-50 px-2.5 py-1.5 text-sm text-ink-700"><MessageSquareText size={14} className="mt-0.5 shrink-0 text-ink-400" /><span><b className="font-semibold">{t.assigneeName} :</b> {t.assigneeNote}</span></p> : null}
        <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink-500">
          <span className="inline-flex items-center gap-1"><UserRound size={12} />{t.assigneeName} · {t.assigneeRole}</span>
          {t.dueDate ? <span className={t.overdue ? 'inline-flex items-center gap-1 font-semibold text-rose-600' : 'inline-flex items-center gap-1'}><CalendarClock size={12} />{t.overdue ? 'En retard · ' : 'Pour '}{dueLabel(t.dueDate)}</span> : null}
          <span>Donnée par {t.createdByName || '—'}{t.source !== 'account-manager' ? ' (Organisation)' : ''}</span>
        </p>
      </div>
      {t.editable ? (
        <div className="flex shrink-0 gap-1">
          <Button size="sm" variant="ghost" aria-label={`Modifier ${t.title}`} onClick={onEdit}><Pencil size={14} /></Button>
          <Button size="sm" variant="ghost" aria-label={`Supprimer ${t.title}`} onClick={onDelete}><Trash2 size={14} className="text-rose-600" /></Button>
        </div>
      ) : null}
    </li>
  )
}

function TaskModal({ task, members, defaultAssignee, onClose, onSaved }: { task: TeamTask | null; members: TeamMember[]; defaultAssignee?: string; onClose: () => void; onSaved: () => void }) {
  const [form, setForm] = useState({
    title: task?.title ?? '', description: task?.description ?? '', assigneeId: task?.assigneeId ?? defaultAssignee ?? '',
    priority: task?.priority ?? ('normal' as TaskPriority), dueDate: task?.dueDate ?? '', status: task?.status ?? ('todo' as TaskStatus),
  })
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const groups = ROLE_FILTERS.filter((f) => f.value !== 'all').map((f) => ({ label: f.label, people: members.filter((m) => m.role === f.value) })).filter((g) => g.people.length)

  async function submit(event: FormEvent) {
    event.preventDefault()
    setSaving(true)
    setError('')
    try {
      const body = { title: form.title, description: form.description, assigneeId: form.assigneeId, priority: form.priority, dueDate: form.dueDate || null }
      if (task) await send(`/api/account-manager/tasks/${task.id}`, 'PATCH', { ...body, status: form.status })
      else await send('/api/account-manager/tasks', 'POST', body)
      onSaved()
    } catch (cause) {
      setError(errorText(cause))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal open onClose={onClose} title={task ? 'Modifier la tâche' : 'Nouvelle tâche'} description={task ? undefined : 'La personne est prévenue et la voit dans « Mes tâches ».'}>
      <form className="grid gap-4 p-6 sm:grid-cols-2" onSubmit={submit}>
        <Field label="Tâche" required className="sm:col-span-2"><Input value={form.title} maxLength={200} required autoFocus placeholder="Ex. : rappeler les cabinets dentaires de Rabat" onChange={(e) => setForm({ ...form, title: e.target.value })} /></Field>
        <Field label="Détails" className="sm:col-span-2"><Textarea rows={3} value={form.description} maxLength={4000} placeholder="Ce qu’il faut faire, et comment savoir que c’est fini." onChange={(e) => setForm({ ...form, description: e.target.value })} /></Field>
        <Field label="Pour" required className="sm:col-span-2">
          <Select value={form.assigneeId} required onChange={(e) => setForm({ ...form, assigneeId: e.target.value })}>
            <option value="" disabled>Choisir une personne</option>
            {groups.map((g) => (
              <optgroup key={g.label} label={g.label}>
                {g.people.map((m) => <option key={m.id} value={m.id}>{m.name}{m.isMe ? ' (vous)' : ''}</option>)}
              </optgroup>
            ))}
          </Select>
        </Field>
        <Field label="Priorité">
          <Select value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value as TaskPriority })}>
            {Object.entries(TASK_PRIORITY).map(([id, p]) => <option key={id} value={id}>{p.label}</option>)}
          </Select>
        </Field>
        <Field label="À faire avant le"><Input type="date" value={form.dueDate} min={task ? undefined : today()} onChange={(e) => setForm({ ...form, dueDate: e.target.value })} /></Field>
        {task ? (
          <Field label="Statut" className="sm:col-span-2">
            <Select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as TaskStatus })}>
              {TASK_STATUS.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
            </Select>
          </Field>
        ) : null}
        {error ? <Alert tone="danger" className="sm:col-span-2">{error}</Alert> : null}
        <div className="flex justify-end gap-2 sm:col-span-2">
          <Button type="button" variant="outline" onClick={onClose}>Annuler</Button>
          <Button type="submit" disabled={saving}>{saving ? 'Enregistrement…' : task ? 'Enregistrer' : 'Donner la tâche'}</Button>
        </div>
      </form>
    </Modal>
  )
}

/* ------------------------------------------------------------------ */
/* Chaque membre : mes tâches                                          */
/* ------------------------------------------------------------------ */

const NEXT_STEP: Partial<Record<TaskStatus, { status: TaskStatus; label: string }>> = {
  todo: { status: 'in_progress', label: 'Commencer' },
  in_progress: { status: 'done', label: 'Terminer' },
  review: { status: 'done', label: 'Terminer' },
  blocked: { status: 'in_progress', label: 'Reprendre' },
}

export function MyTasks() {
  const { data, loading, error, refresh } = useApiResource<{ tasks: TeamTask[]; stats: TeamTaskStats }>('/api/my-tasks')
  const [showDone, setShowDone] = useState(false)
  const [noting, setNoting] = useState<{ task: TeamTask; status: TaskStatus } | null>(null)
  const [actionError, setActionError] = useState('')
  const tasks = data?.tasks ?? []
  const open = tasks.filter((t) => t.status !== 'done')
  const done = tasks.filter((t) => t.status === 'done')

  async function update(task: TeamTask, patch: { status?: TaskStatus; note?: string }) {
    setActionError('')
    try { await send(`/api/my-tasks/${task.id}`, 'PATCH', patch); await refresh(); return true } catch (cause) { setActionError(errorText(cause)); return false }
  }

  return (
    <div className="space-y-5">
      {data ? (
        <StatGrid>
          <MiniStat icon={<ListTodo size={18} />} tone="indigo" label="À faire" value={data.stats.open} hint={`${data.stats.inProgress} en cours`} />
          <MiniStat icon={<AlertTriangle size={18} />} tone="rose" label="En retard" value={data.stats.overdue} hint="Échéance dépassée" />
          <MiniStat icon={<Hourglass size={18} />} tone="amber" label="Bloquées" value={data.stats.blocked} hint="En attente d’aide" />
          <MiniStat icon={<CheckCircle2 size={18} />} tone="emerald" label="Terminées" value={data.stats.done} ratio={data.stats.completion === null ? 0 : data.stats.completion / 100} hint={data.stats.completion === null ? 'Aucune tâche' : `${data.stats.completion} % terminées`} />
        </StatGrid>
      ) : null}
      {error || actionError ? <Alert tone="danger">{error || actionError}</Alert> : null}
      <Panel title="À faire" description="Les tâches que l’Account Manager ou votre responsable vous a données.">
        {loading && !data ? <LoadingRows /> : null}
        {data && !open.length ? <EmptyBox icon={<CheckCircle2 size={20} />} title="Rien à faire pour l’instant" text="Les nouvelles tâches apparaissent ici, et vous recevez une notification." /> : null}
        {open.length ? (
          <ul className="divide-y divide-ink-100">
            {open.map((t) => {
              const s = statusMeta(t.status), next = NEXT_STEP[t.status]
              return (
                <li key={t.id} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-start">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-semibold text-ink-900">{t.title}</h3>
                      <Badge tone={s.tone}>{s.label}</Badge>
                      {t.priority !== 'normal' ? <Badge tone={TASK_PRIORITY[t.priority].tone}>{TASK_PRIORITY[t.priority].label}</Badge> : null}
                    </div>
                    {t.description ? <p className="mt-1 whitespace-pre-line text-sm text-ink-600">{t.description}</p> : null}
                    {t.assigneeNote ? <p className="mt-2 flex gap-1.5 text-sm text-ink-600"><MessageSquareText size={14} className="mt-0.5 shrink-0 text-ink-400" />{t.assigneeNote}</p> : null}
                    <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink-500">
                      {t.dueDate ? <span className={t.overdue ? 'inline-flex items-center gap-1 font-semibold text-rose-600' : 'inline-flex items-center gap-1'}><CalendarClock size={12} />{t.overdue ? 'En retard · ' : 'Pour '}{dueLabel(t.dueDate)}</span> : null}
                      <span>Donnée par {t.createdByName || '—'}</span>
                    </p>
                  </div>
                  <div className="flex shrink-0 flex-wrap gap-2">
                    {next ? <Button size="sm" onClick={() => void update(t, { status: next.status })}>{next.label}</Button> : null}
                    {t.status !== 'blocked' ? <Button size="sm" variant="outline" onClick={() => setNoting({ task: t, status: 'blocked' })}>Je suis bloqué</Button> : null}
                    <Button size="sm" variant="ghost" onClick={() => setNoting({ task: t, status: t.status })}>Note</Button>
                  </div>
                </li>
              )
            })}
          </ul>
        ) : null}
      </Panel>
      {done.length ? (
        <Panel title={`Terminées (${done.length})`} action={<Button size="sm" variant="ghost" onClick={() => setShowDone(!showDone)}>{showDone ? 'Masquer' : 'Afficher'}</Button>}>
          {showDone ? (
            <ul className="divide-y divide-ink-100">
              {done.map((t) => (
                <li key={t.id} className="flex items-center justify-between gap-3 px-4 py-3">
                  <span className="text-sm text-ink-500 line-through decoration-ink-300">{t.title}</span>
                  <Button size="sm" variant="ghost" onClick={() => void update(t, { status: 'in_progress' })}>Rouvrir</Button>
                </li>
              ))}
            </ul>
          ) : <span className="sr-only">Liste masquée</span>}
        </Panel>
      ) : null}
      {noting ? <NoteModal task={noting.task} blocking={noting.status === 'blocked' && noting.task.status !== 'blocked'} onClose={() => setNoting(null)} onSave={async (note) => { if (await update(noting.task, { status: noting.status, note })) setNoting(null) }} /> : null}
    </div>
  )
}

function NoteModal({ task, blocking, onClose, onSave }: { task: TeamTask; blocking: boolean; onClose: () => void; onSave: (note: string) => Promise<void> }) {
  const [note, setNote] = useState(task.assigneeNote)
  const [saving, setSaving] = useState(false)
  return (
    <Modal open onClose={onClose} title={blocking ? 'Qu’est-ce qui vous bloque ?' : 'Note pour l’Account Manager'} description={task.title}>
      <form className="grid gap-4 p-6" onSubmit={async (e) => { e.preventDefault(); setSaving(true); await onSave(note.trim()); setSaving(false) }}>
        <Field label={blocking ? 'Raison' : 'Note'} required={blocking}>
          <Textarea rows={3} value={note} maxLength={1000} required={blocking} autoFocus placeholder={blocking ? 'Ex. : la base de contacts n’est pas encore importée.' : 'Où vous en êtes, ce qu’il reste à faire…'} onChange={(e) => setNote(e.target.value)} />
        </Field>
        <p className="text-xs text-ink-500">{blocking ? 'La personne qui vous a donné la tâche est prévenue.' : 'Visible par la personne qui vous a donné la tâche.'}</p>
        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={onClose}>Annuler</Button>
          <Button type="submit" disabled={saving}>{saving ? 'Enregistrement…' : blocking ? 'Signaler le blocage' : 'Enregistrer'}</Button>
        </div>
      </form>
    </Modal>
  )
}
