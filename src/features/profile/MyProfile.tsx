import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { Camera, Check, Circle, Eye, EyeOff, KeyRound, Save, Trash2, UserRound } from 'lucide-react'
import { PageHeader } from '@/components/layouts'
import { Alert, Avatar, Button, Field, Input } from '@/components/ui'
import { useAuth } from '@/features/auth/AuthContext'

/**
 * « Mon profil », le même pour tous les comptes : photo, nom, téléphone, mot de passe.
 * Chaque modification passe par le serveur, qui ne touche que le compte connecté.
 */
const AVATAR_SIZE = 320
const AVATAR_MAX_BYTES = 200 * 1024
const MIN_PASSWORD = 12

async function send(url: string, method: string, body?: unknown) {
  const response = await fetch(url, {
    method,
    credentials: 'same-origin',
    headers: body ? { 'content-type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  })
  const data = await response.json().catch(() => ({}))
  if (!response.ok) throw new Error(capitalize(data.error) || 'Enregistrement impossible.')
  return data
}

function capitalize(text?: string) {
  return text ? text.charAt(0).toUpperCase() + text.slice(1) + (/[.!?]$/.test(text) ? '' : '.') : ''
}

/** Recadre la photo en carré, la réduit et la compresse avant l'envoi. */
async function toAvatarDataUrl(file: File) {
  if (!/^image\/(jpeg|png|webp)$/.test(file.type)) throw new Error('Choisissez une photo au format JPG, PNG ou WebP.')
  if (file.size > 15 * 1024 * 1024) throw new Error('Cette photo est trop lourde (15 Mo au plus).')
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' }).catch(() => null)
  if (!bitmap) throw new Error('Cette photo ne peut pas être lue. Essayez-en une autre.')
  const side = Math.min(bitmap.width, bitmap.height)
  const canvas = document.createElement('canvas')
  canvas.width = AVATAR_SIZE
  canvas.height = AVATAR_SIZE
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Votre navigateur ne peut pas préparer la photo.')
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side, 0, 0, AVATAR_SIZE, AVATAR_SIZE)
  bitmap.close()
  for (const quality of [0.86, 0.75, 0.6, 0.45]) {
    let url = canvas.toDataURL('image/webp', quality)
    if (!url.startsWith('data:image/webp')) url = canvas.toDataURL('image/jpeg', quality)
    if ((url.length - url.indexOf(',') - 1) * 0.75 <= AVATAR_MAX_BYTES) return url
  }
  throw new Error('Cette photo est trop lourde. Essayez-en une autre.')
}

export function MyProfile({ children }: { children?: ReactNode }) {
  const auth = useAuth()
  const user = auth.user
  if (!user) return null
  if (user.role === 'sales') {
    return (
      <div className="mp">
        <PageHeader title="Mon profil" description="Ce compte commercial est partagé : son profil ne peut pas être modifié." />
      </div>
    )
  }
  return (
    <div className="mp">
      <PageHeader title="Mon profil" description="Votre photo, votre nom, votre téléphone et votre mot de passe." />
      <div className="mp-grid">
        <PhotoCard />
        <InfoCard />
        <PasswordCard />
      </div>
      {children}
    </div>
  )
}

function Card({ icon, title, text, children }: { icon: ReactNode; title: string; text: string; children: ReactNode }) {
  return (
    <section className="mp-card">
      <header className="mp-card-head">
        <span className="mp-card-ic" aria-hidden>{icon}</span>
        <div>
          <h2 className="mp-card-title">{title}</h2>
          <p className="mp-card-text">{text}</p>
        </div>
      </header>
      {children}
    </section>
  )
}

function PhotoCard() {
  const auth = useAuth()
  const user = auth.user!
  const input = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [done, setDone] = useState('')

  async function choose(file?: File) {
    if (!file) return
    setError(''); setDone(''); setBusy(true)
    try {
      const image = await toAvatarDataUrl(file)
      await send('/api/me/avatar', 'PUT', { image })
      await auth.refresh()
      setDone('Votre nouvelle photo est enregistrée.')
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Enregistrement impossible.')
    } finally {
      setBusy(false)
      if (input.current) input.current.value = ''
    }
  }

  async function remove() {
    setError(''); setDone(''); setBusy(true)
    try {
      await send('/api/me/avatar', 'DELETE')
      await auth.refresh()
      setDone('Votre photo a été retirée.')
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Suppression impossible.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Card icon={<Camera size={18} />} title="Ma photo" text="Elle apparaît en haut de l’écran, à côté de votre nom.">
      <div className="mp-photo">
        <button type="button" className="mp-photo-pick" onClick={() => input.current?.click()} disabled={busy} aria-label="Choisir une photo">
          <Avatar name={user.name || user.email} src={user.avatarUrl} size="xl" />
          <span className="mp-photo-badge" aria-hidden><Camera size={15} /></span>
        </button>
        <div className="mp-photo-actions">
          <Button type="button" size="sm" onClick={() => input.current?.click()} disabled={busy}>
            <Camera size={14} />{busy ? 'Un instant…' : user.avatarUrl ? 'Changer la photo' : 'Choisir une photo'}
          </Button>
          {user.avatarUrl ? <Button type="button" size="sm" variant="outline" onClick={() => void remove()} disabled={busy}><Trash2 size={14} />Retirer</Button> : null}
          <p className="mp-hint">JPG, PNG ou WebP. La photo est recadrée en carré.</p>
        </div>
        <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={(event) => void choose(event.target.files?.[0])} />
      </div>
      {error ? <Alert tone="danger" className="mt-4">{error}</Alert> : null}
      {done ? <Alert tone="success" className="mt-4">{done}</Alert> : null}
    </Card>
  )
}

function InfoCard() {
  const auth = useAuth()
  const user = auth.user!
  const [name, setName] = useState(user.name ?? '')
  const [phone, setPhone] = useState(user.phone ?? '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [done, setDone] = useState(false)
  useEffect(() => { setName(user.name ?? ''); setPhone(user.phone ?? '') }, [user.id, user.name, user.phone])

  const changed = name.trim() !== (user.name ?? '') || phone.trim() !== (user.phone ?? '')

  async function save(event: FormEvent) {
    event.preventDefault()
    setError(''); setDone(false)
    if (!name.trim()) return setError('Écrivez votre nom.')
    if (phone.trim() && !/^[+0-9\s\-()]{6,30}$/.test(phone.trim())) return setError('Ce numéro de téléphone ne semble pas correct. Utilisez seulement des chiffres, des espaces et « + ».')
    setBusy(true)
    try {
      await send('/api/me/profile', 'PATCH', { name: name.trim(), phone: phone.trim() })
      await auth.refresh()
      setDone(true)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Enregistrement impossible.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Card icon={<UserRound size={18} />} title="Mes informations" text="Votre nom et votre numéro, pour que l’équipe puisse vous joindre.">
      <form className="mp-form" onSubmit={(event) => void save(event)}>
        <Field label="Mon nom" required><Input value={name} onChange={(e) => { setName(e.target.value); setDone(false) }} autoComplete="name" maxLength={200} /></Field>
        <Field label="Mon téléphone" hint="Par exemple : +212 6 00 00 00 00"><Input type="tel" value={phone} onChange={(e) => { setPhone(e.target.value); setDone(false) }} autoComplete="tel" inputMode="tel" maxLength={30} /></Field>
        <Field label="Mon e-mail" hint="C’est l’adresse pour vous connecter. Elle ne se change pas ici."><Input value={user.email} disabled /></Field>
        {error ? <Alert tone="danger">{error}</Alert> : null}
        {done ? <Alert tone="success">C’est enregistré.</Alert> : null}
        <div><Button type="submit" size="sm" disabled={busy || !changed}><Save size={14} />{busy ? 'Enregistrement…' : 'Enregistrer'}</Button></div>
      </form>
    </Card>
  )
}

function PasswordCard() {
  const auth = useAuth()
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [confirm, setConfirm] = useState('')
  const [show, setShow] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [done, setDone] = useState(false)

  const longEnough = next.length >= MIN_PASSWORD
  const same = next.length > 0 && next === confirm
  const ready = current.length > 0 && longEnough && same

  async function save(event: FormEvent) {
    event.preventDefault()
    setError(''); setDone(false)
    if (!ready) return
    setBusy(true)
    try {
      await send('/api/me/password', 'POST', { currentPassword: current, newPassword: next })
      setCurrent(''); setNext(''); setConfirm('')
      setDone(true)
      await auth.refresh()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Changement impossible.')
    } finally {
      setBusy(false)
    }
  }

  const type = show ? 'text' : 'password'
  return (
    <Card icon={<KeyRound size={18} />} title="Mon mot de passe" text="Pour le changer, écrivez d’abord celui que vous utilisez aujourd’hui.">
      <form className="mp-form" onSubmit={(event) => void save(event)}>
        <Field label="Mot de passe actuel"><Input type={type} value={current} onChange={(e) => setCurrent(e.target.value)} autoComplete="current-password" /></Field>
        <Field label="Nouveau mot de passe"><Input type={type} value={next} onChange={(e) => setNext(e.target.value)} autoComplete="new-password" /></Field>
        <Field label="Nouveau mot de passe, encore une fois"><Input type={type} value={confirm} onChange={(e) => setConfirm(e.target.value)} autoComplete="new-password" /></Field>
        <ul className="mp-rules" aria-live="polite">
          <li className={longEnough ? 'is-ok' : undefined}>{longEnough ? <Check size={14} /> : <Circle size={14} />}Au moins {MIN_PASSWORD} caractères</li>
          <li className={same ? 'is-ok' : undefined}>{same ? <Check size={14} /> : <Circle size={14} />}Les deux nouveaux mots de passe sont identiques</li>
        </ul>
        <button type="button" className="mp-show" onClick={() => setShow((value) => !value)}>
          {show ? <EyeOff size={14} /> : <Eye size={14} />}{show ? 'Cacher les mots de passe' : 'Afficher les mots de passe'}
        </button>
        {error ? <Alert tone="danger">{error}</Alert> : null}
        {done ? <Alert tone="success">Mot de passe changé. Vos autres appareils ont été déconnectés.</Alert> : null}
        <div><Button type="submit" size="sm" disabled={busy || !ready}><KeyRound size={14} />{busy ? 'Changement…' : 'Changer le mot de passe'}</Button></div>
      </form>
    </Card>
  )
}
