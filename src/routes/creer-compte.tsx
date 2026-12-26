import { useEffect, useState, type FormEvent } from 'react'
import { Link, createFileRoute, useNavigate } from '@tanstack/react-router'
import { Eye, EyeOff, Lock } from 'lucide-react'
import { AuthLayout } from '@/components/AuthLayout'
import { Alert, Button, Field, Input } from '@/components/ui'
import { useAuth } from '@/features/auth/AuthContext'
import { dayLong } from '@/features/journey/core'
import { ApiError, apiRequest } from '@/lib/accompagnement'

export const Route = createFileRoute('/creer-compte')({
  validateSearch: (search: Record<string, unknown>) => ({ token: typeof search.token === 'string' ? search.token : '' }),
  component: CreateAccountPage,
  head: () => ({ meta: [{ title: 'Créer mon compte — ALLNEEDS' }, { name: 'robots', content: 'noindex' }, { name: 'referrer', content: 'no-referrer' }] }),
})
interface Onboarding { email: string; name: string; orgName: string; appointmentDate: string | null; appointmentSlot: string | null }
const post = <T,>(path: string, body: unknown) => apiRequest<T>(path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })
const message = (cause: unknown) => { const m = cause instanceof Error ? cause.message : 'Création impossible'; return m.charAt(0).toUpperCase() + m.slice(1) }

/** Suite directe du formulaire : l'e-mail est celui de la demande, la personne choisit seulement son mot de passe. */
function CreateAccountPage() {
  const { token } = Route.useSearch()
  const navigate = useNavigate(), auth = useAuth()
  const [info, setInfo] = useState<Onboarding | null>(null)
  const [form, setForm] = useState({ password: '', confirmPassword: '' })
  const [show, setShow] = useState(false), [busy, setBusy] = useState(false)
  const [error, setError] = useState(''), [existing, setExisting] = useState(false)
  useEffect(() => { void apiRequest<Onboarding>(`/api/auth/onboarding?token=${encodeURIComponent(token)}`).then(setInfo).catch((e) => setError(message(e))) }, [token])
  const set = (key: keyof typeof form, value: string) => setForm((v) => ({ ...v, [key]: value }))

  async function submit(e: FormEvent) {
    e.preventDefault(); setError('')
    if (form.password.length < 12) { setError('Le mot de passe doit contenir au moins 12 caractères.'); return }
    if (form.password !== form.confirmPassword) { setError('Les deux mots de passe sont différents.'); return }
    setBusy(true)
    try {
      await post('/api/auth/onboarding/account', { token, ...form })
      await auth.refresh()
      void navigate({ to: '/app', replace: true })
    } catch (cause) { setExisting(cause instanceof ApiError && cause.code === 'ACCOUNT_EXISTS'); setError(message(cause)); setBusy(false) }
  }
  const type = show ? 'text' : 'password'
  return (
    <AuthLayout title="Créez votre compte" subtitle={info ? `Demande enregistrée pour ${info.orgName}.${info.appointmentDate ? ` Rendez-vous demandé : ${dayLong(info.appointmentDate)}, ${info.appointmentSlot}.` : ''}` : 'Dernière étape avant votre espace.'} footer={<>Déjà client ? <Link to="/connexion">Se connecter</Link></>}>
      <div className="space-y-5">
        {error ? <Alert tone="danger">{error}</Alert> : null}
        {existing ? <Link to="/connexion"><Button fullWidth>Se connecter</Button></Link> : null}
        {!info && error ? <p className="text-sm text-ink-600">Refaites votre demande avec la même adresse : nous vous enverrons un nouveau lien.</p> : null}
        {info && !existing ? (
          <form onSubmit={submit} className="space-y-5">
            <Field label="Adresse e-mail"><div className="relative"><Input type="email" value={info.email} readOnly autoComplete="username" className="bg-ink-50 pr-10" /><Lock size={15} className="absolute right-3 top-1/2 -translate-y-1/2 text-ink-400" aria-hidden /></div></Field>
            <Field label="Mot de passe" required hint="12 caractères minimum."><div className="relative"><Input type={type} autoComplete="new-password" value={form.password} onChange={(e) => set('password', e.target.value)} className="pr-10" /><button type="button" className="absolute right-2 top-1/2 -translate-y-1/2 p-1" aria-label={show ? 'Masquer le mot de passe' : 'Afficher le mot de passe'} onClick={() => setShow((v) => !v)}>{show ? <EyeOff size={17} /> : <Eye size={17} />}</button></div></Field>
            <Field label="Confirmer le mot de passe" required><Input type={type} autoComplete="new-password" value={form.confirmPassword} onChange={(e) => set('confirmPassword', e.target.value)} /></Field>
            <Button type="submit" size="lg" fullWidth disabled={busy}>{busy ? 'Création…' : 'Créer mon compte'}</Button>
          </form>
        ) : null}
      </div>
    </AuthLayout>
  )
}
