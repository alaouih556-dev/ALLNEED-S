import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { CalendarDays, UserRoundCheck } from 'lucide-react'
import { Button, Modal } from '@/components/ui'
import { apiRequest } from '@/lib/accompagnement'
import { clientFilePath, dayLong } from './core'

export interface JourneyNotice {
  id: string; type: string; title: string; message: string; createdAt: string; readAt?: string | null
  meta?: { requestId?: string; registrationId?: string; clientName?: string; important?: boolean; role?: string; appointmentDate?: string | null; appointmentStart?: string | null; appointmentEnd?: string | null; assignedBy?: string; link?: string; missionId?: string; missionTitle?: string; dueDate?: string | null } | null
}
export const isJourneyNotice = (n: { type: string }) => n.type.startsWith('journey.')
/** Page à ouvrir depuis une notification du parcours. */
export const noticePath = (n: JourneyNotice, role?: string) => n.meta?.link || (n.meta?.link === undefined && n.meta?.registrationId ? clientFilePath(role, n.meta.registrationId) : null)

/** Nouveau client affecté : message au centre de l'écran, gardé jusqu'à ce qu'il soit lu, y compris à la prochaine connexion. */
export function AssignmentPopup({ notices, role, onRead }: { notices: JourneyNotice[]; role?: string; onRead: (id: string) => void }) {
  const navigate = useNavigate()
  const notice = notices.find((n) => (n.type === 'journey.assigned' || n.type.startsWith('mission.')) && n.meta?.important && !n.readAt)
  const read = useCallback(() => { if (notice) { onRead(notice.id); void apiRequest(`/api/notifications/${notice.id}/read`, { method: 'POST' }).catch(() => undefined) } }, [notice, onRead])
  const action = useRef<HTMLDivElement>(null)
  // La mission annoncée est déjà ouverte : inutile d'arrêter la personne.
  const here = Boolean(notice?.meta?.missionId && notice.meta.link === window.location.pathname)
  useEffect(() => { if (here) read(); else if (notice) action.current?.querySelector('button')?.focus() }, [notice, here, read])
  if (!notice || here) return null
  const m = notice.meta!
  if (m.missionId) {
    return (
      <Modal open onClose={read} title={notice.title} size="sm">
        <div className="text-center">
          <p className="font-display text-2xl font-bold text-ink-950" data-no-translate>{m.missionTitle}</p>
          <p className="mt-1 text-sm text-ink-600" data-no-translate>{m.clientName}</p>
          {m.assignedBy || m.dueDate ? <p className="mt-4 text-sm text-ink-700">{m.dueDate ? `Échéance : ${dayLong(m.dueDate)}` : 'Échéance à définir'}</p> : null}
          {m.assignedBy ? <p className="mt-1 text-sm text-ink-600">Confiée par <span data-no-translate>{m.assignedBy}</span></p> : null}
          <div ref={action} className="mt-5 flex flex-wrap justify-center gap-2">
            <Button onClick={() => { read(); if (m.link) void navigate({ to: m.link as never }) }}>Ouvrir la mission</Button>
            <Button variant="ghost" onClick={read}>Plus tard</Button>
          </div>
        </div>
      </Modal>
    )
  }
  return (
    <Modal open onClose={read} title="Nouveau client affecté" size="sm">
      <div className="text-center">
        <span className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-brand-50 text-brand-700"><UserRoundCheck size={26} /></span>
        <p className="mt-4 font-display text-2xl font-bold text-ink-950">{m.clientName}</p>
        <p className="mt-1 text-sm text-ink-600">{m.assignedBy ? `Confié par ${m.assignedBy}, vous êtes son ${m.role}.` : `Vous êtes son ${m.role}.`}</p>
        <div className="mt-5 rounded-xl border border-ink-100 bg-ink-50 p-4">
          <p className="flex items-center justify-center gap-2 text-xs font-semibold text-ink-500"><CalendarDays size={14} />Rendez-vous</p>
          {m.appointmentDate ? <><p className="mt-1 font-semibold text-ink-950 first-letter:uppercase">{dayLong(m.appointmentDate)}</p><p className="text-sm text-ink-700">{`${m.appointmentStart} – ${m.appointmentEnd}`}</p></> : <p className="mt-1 text-sm text-ink-700">Pas encore de rendez-vous</p>}
        </div>
        <div ref={action} className="mt-5 flex flex-wrap justify-center gap-2">
          <Button onClick={() => { read(); const to = noticePath(notice, role); if (to) void navigate({ to: to as never }) }}>Ouvrir le dossier client</Button>
          <Button variant="ghost" onClick={read}>Plus tard</Button>
        </div>
      </div>
    </Modal>
  )
}

/** Lecture régulière des notifications du compte. */
export function useNotices<T>(enabled: boolean, reloadOn: string) {
  const [items, setItems] = useState<T[]>([])
  const load = useCallback(async () => {
    if (!enabled) return
    try { setItems(await apiRequest<T[]>('/api/notifications')) } catch { /* la cloche reste telle quelle si le service ne répond pas */ }
  }, [enabled])
  useEffect(() => {
    void load()
    const tick = () => { if (document.visibilityState === 'visible') void load() }
    const timer = window.setInterval(tick, 30_000)
    document.addEventListener('visibilitychange', tick)
    return () => { window.clearInterval(timer); document.removeEventListener('visibilitychange', tick) }
  }, [load, reloadOn])
  return { items, setItems }
}
