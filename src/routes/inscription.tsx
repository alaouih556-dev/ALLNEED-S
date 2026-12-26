import { useEffect, useRef, useState } from 'react'
import { Link, createFileRoute, useNavigate } from '@tanstack/react-router'
import { ArrowLeft, ArrowRight, Building2, MapPin, Phone, Sprout, TrendingUp, Video, type LucideIcon } from 'lucide-react'
import { ACCESS_OFFERS } from '@/data/catalog'
import { AuthLayout } from '@/components/AuthLayout'
import { Note } from '@/components/marketing'
import { SlotPicker } from '@/features/journey/SlotPicker'
import { Checkbox, Field, Input } from '@/components/ui'
import { SECTORS_CONFIG, getSector, type SectorSlug } from '@/lib/sectors'
import { onSectorChange, readSelectedSector, selectSector } from '@/lib/sector-filter'
import { SECTOR_UI, assessmentFor, getExperience, type AssessmentQuestion } from '@/sectors'
import type { AccessTier } from '@/types'
import { dayLong } from '@/features/journey/core'

export const Route = createFileRoute('/inscription')({
  validateSearch: (search: Record<string, unknown>): { offre?: AccessTier; secteur?: SectorSlug } => {
    const value = search.offre ? String(search.offre).toUpperCase() : null
    const valid = ACCESS_OFFERS.some((o) => o.tier === value)
    const sector = getSector(search.secteur)
    // Omit invalid keys, otherwise the router writes "?offre=null" into every link.
    return { ...(valid ? { offre: value as AccessTier } : {}), ...(sector ? { secteur: sector.slug } : {}) }
  },
  component: InscriptionPage,
  head: () => ({
    meta: [
      { title: 'Créer un compte — ALLNEEDS' },
      { name: 'description', content: 'Créez votre compte ALLNEEDS, choisissez votre secteur et votre espace métier.' },
    ],
  }),
})

const STEP_LABELS = ['Votre établissement', SECTOR_UI.assessment.step.fr, 'Votre contact', 'Votre créneau', 'Récapitulatif']
type Answers = Record<string, string | string[]>
const answered = (value: string | string[] | undefined) => (Array.isArray(value) ? value.length > 0 : Boolean(value))
/** Réponses envoyées avec la demande : identifiant stable, question et réponses telles qu'affichées. */
function assessmentPayload(questions: AssessmentQuestion[], answers: Answers) {
  return questions.filter((question) => answered(answers[question.id])).map((question) => {
    const values = ([] as string[]).concat(answers[question.id] as string | string[])
    return { id: question.id, question: question.label.fr, kind: question.kind, values, labels: values.map((value) => question.options.find((option) => option.value === value)?.label.fr ?? value) }
  })
}

type Situation = 'entreprise_existante' | 'creation' | 'investisseur'
type Format = 'sur_site' | 'visio' | 'telephone'

const SITUATIONS: { value: Situation; label: string; desc: string; recap: string; icon: LucideIcon }[] = [
  { value: 'entreprise_existante', label: 'Mon activité existe', desc: 'Mieux organiser, résoudre, développer.', recap: 'Entreprise existante', icon: Building2 },
  { value: 'creation', label: 'Je prépare un projet', desc: 'Poser des bases solides, étape par étape.', recap: 'Entreprise en création', icon: Sprout },
  { value: 'investisseur', label: 'J’étudie une opportunité', desc: 'Évaluer le projet et les besoins.', recap: 'Investisseur', icon: TrendingUp },
]

const FORMATS: { value: Format; label: string; icon: LucideIcon }[] = [
  { value: 'visio', label: 'Visio', icon: Video },
  { value: 'sur_site', label: 'Sur site', icon: MapPin },
  { value: 'telephone', label: 'Téléphone', icon: Phone },
]

function InscriptionPage() {
  const { offre: offreFromUrl, secteur: sectorFromSearch } = Route.useSearch()
  // Secteur transmis par le lien, sinon celui choisi sur le site (mémorisé), pour que toute inscription garde le secteur.
  const sectorFromUrl = sectorFromSearch ?? readSelectedSector() ?? undefined
  const navigate = useNavigate()
  const [step, setStep] = useState(0)
  const [form, setForm] = useState({
    situation: 'entreprise_existante' as Situation, org: '', sector: (sectorFromUrl ?? '') as SectorSlug | '', city: '',
    name: '', role: '', email: '', phone: '', appointmentDate: '', appointmentSlot: '', appointmentFormat: 'visio' as Format, accept: false,
  })
  const [answers, setAnswers] = useState<Answers>({})
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const stepperRef = useRef<HTMLDivElement>(null)
  const firstRender = useRef(true)

  // Bring the top of the new step into view; "Continuer" sits at the bottom of a long form.
  useEffect(() => {
    if (firstRender.current) { firstRender.current = false; return }
    stepperRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }, [step])

  function set<K extends keyof typeof form>(key: K, value: (typeof form)[K]) { setForm((v) => ({ ...v, [key]: value })) }
  // Secteur déjà choisi sur le site : on n'affiche que celui-ci (avec « Changer »), pas toute la liste.
  const [pickingSector, setPickingSector] = useState(!sectorFromUrl)
  function setSector(sector: SectorSlug, remember = true) {
    setForm((v) => (v.sector === sector ? v : { ...v, sector }))
    setPickingSector(false)
    if (remember) selectSector(sector)
  }
  // Les réponses dépendent des questions du secteur : on repart de zéro quand il change.
  const answeredSector = useRef(form.sector)
  useEffect(() => { if (answeredSector.current !== form.sector) { answeredSector.current = form.sector; setAnswers({}) } }, [form.sector])
  useEffect(() => { if (sectorFromUrl) setSector(sectorFromUrl, false) }, [sectorFromUrl]) // eslint-disable-line react-hooks/exhaustive-deps
  // Changement depuis le sélecteur de l'en-tête pendant l'inscription.
  useEffect(() => onSectorChange((choice) => {
    if (choice.mode === 'sector' && choice.sector) setSector(choice.sector, false)
    else if (choice.mode === 'all') setPickingSector(true)
  }), []) // eslint-disable-line react-hooks/exhaustive-deps
  const selectedSector = getSector(form.sector)
  const experience = getExperience(form.sector)?.experience ?? null
  const questions = assessmentFor(form.sector)
  function answer(question: AssessmentQuestion, value: string) {
    setAnswers((current) => {
      if (question.kind === 'single') return { ...current, [question.id]: value }
      const list = Array.isArray(current[question.id]) ? (current[question.id] as string[]) : []
      return { ...current, [question.id]: list.includes(value) ? list.filter((item) => item !== value) : [...list, value] }
    })
  }
  function validate(current: number) {
    if (current === 0 && !form.sector) return 'Choisissez votre secteur.'
    if (current === 0 && !form.org.trim()) return 'Indiquez le nom de votre établissement.'
    if (current === 1 && questions.some((question) => question.required && !answered(answers[question.id]))) return SECTOR_UI.assessment.required.fr
    if (current === 2 && (!form.name.trim() || !form.email.includes('@'))) return 'Nom et adresse e-mail valides sont nécessaires.'
    if (current === 3 && (!form.appointmentDate || !form.appointmentSlot)) return 'Choisissez un créneau pour votre rendez-vous.'
    if (current === 4 && !form.accept) return 'Vous devez accepter les conditions.'
    return ''
  }
  function next() { const m=validate(step); if(m){setError(m);return}; setError(''); setStep((v)=>Math.min(v+1, STEP_LABELS.length-1)) }
  async function submit() {
    for (const index of [0, 1, 2, 3, 4]) { const m = validate(index); if (m) { setError(m); setStep(index); return } }
    setError(''); setBusy(true)
    try {
      const response = await fetch('/api/registrations', {
        method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ orgName: form.org, name: form.name, email: form.email, phone: form.phone, sector: form.sector, city: form.city, contactRole: form.role, situation: form.situation, appointmentFormat: form.appointmentFormat, appointmentDate: form.appointmentDate, appointmentSlot: form.appointmentSlot, assessment: assessmentPayload(questions, answers) }),
      })
      const body = await response.json().catch(() => ({})) as { error?: string; code?: string; accountToken?: string }
      if (body.code === 'SLOT_UNAVAILABLE') { set('appointmentSlot', ''); setStep(3) }
      if (!response.ok || !body.accountToken) throw new Error(body.error ? body.error.charAt(0).toUpperCase() + body.error.slice(1) + '.' : 'La demande n’a pas pu être envoyée.')
      void navigate({ to: '/creer-compte', search: { token: body.accountToken }, replace: true })
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'La demande n’a pas pu être envoyée.')
    } finally { setBusy(false) }
  }

  const isLast = step === STEP_LABELS.length - 1

  return <AuthLayout
    wide
    sector={selectedSector}
    title="Commençons par votre réalité."
    subtitle="Quelques repères pour préparer votre échange et vous orienter vers le bon parcours. Vous créez votre compte juste après, avec la même adresse e-mail."
    footer={<>Déjà client ? <Link to="/connexion">Se connecter</Link></>}
  >
    <div ref={stepperRef} className="mk-stepper" aria-label="Progression">
      <div className="mk-stepper-head">
        <strong>{STEP_LABELS[step]}</strong>
        <span>Étape {step + 1} sur {STEP_LABELS.length}</span>
      </div>
      <div className="mk-stepper-bars" role="progressbar" aria-valuemin={1} aria-valuemax={STEP_LABELS.length} aria-valuenow={step + 1} aria-valuetext={`${STEP_LABELS[step]}, étape ${step + 1} sur ${STEP_LABELS.length}`}>
        {STEP_LABELS.map((label, i) => <i key={label} className={i <= step ? 'on' : undefined} />)}
      </div>
    </div>

    <div className="mk-form">
      {step === 0 ? <>
        <div>
          <div className="mk-q-label"><strong>Où en êtes-vous aujourd’hui ?</strong><span>Choisissez le contexte qui ressemble le plus à votre situation.</span></div>
          <div className="mk-choices">
            {SITUATIONS.map(({ value, label, desc, icon: Icon }) => (
              <button key={value} type="button" className="mk-choice" aria-pressed={form.situation === value} onClick={() => set('situation', value)}>
                <span className="ic"><Icon /></span>
                <strong>{label}</strong>
                <span>{desc}</span>
              </button>
            ))}
          </div>
        </div>

        <div>
          <div className="mk-q-label"><strong>{selectedSector && !pickingSector ? 'Votre secteur' : 'Dans quel secteur travaillez-vous ?'}</strong><span>{selectedSector && !pickingSector ? 'Les questions qui suivent sont propres à ce secteur.' : 'Le reste du formulaire s’adapte à votre choix.'}</span></div>
          {selectedSector && !pickingSector ? (() => {
            const Icon = selectedSector.icon
            return (
              <div className="sx-sector-current">
                <span className="ic"><Icon /></span>
                <strong>{selectedSector.label.fr}</strong>
                <button type="button" className="sx-sector-change" onClick={() => setPickingSector(true)}>Changer de secteur</button>
              </div>
            )
          })() : <div className="mk-choices sx-sector-choices" role="group" aria-label="Secteur">
            {SECTORS_CONFIG.map((sector) => {
              const Icon = sector.icon
              return (
                <button key={sector.slug} type="button" className="mk-choice" aria-pressed={form.sector === sector.slug} onClick={() => setSector(sector.slug)}>
                  <span className="ic"><Icon /></span>
                  <strong>{sector.label.fr}</strong>
                </button>
              )
            })}
          </div>}
        </div>

        <Field label="Nom de l’établissement" required><Input value={form.org} onChange={(e) => set('org', e.target.value)} placeholder={selectedSector?.placeholders.name.fr ?? 'Nom de votre établissement'} autoComplete="organization" /></Field>
        <Field label="Ville"><Input value={form.city} onChange={(e) => set('city', e.target.value)} placeholder={selectedSector?.placeholders.city.fr ?? 'Casablanca'} autoComplete="address-level2" /></Field>
        <Note>{selectedSector?.privacy.fr ?? 'Nous ne demandons aucune donnée nominative pour ce premier échange.'}</Note>
      </> : null}

      {step === 1 ? <>
        <div className="mk-q-label"><strong>{experience ? SECTOR_UI.assessment.title.fr : ''}</strong><span>{experience?.assessment.intro.fr}</span></div>
        {questions.map((question) => (
          <div key={question.id} className="sa-question">
            <div className="mk-q-label">
              <strong>{question.label.fr}{question.required ? <span className="sa-req" aria-hidden="true"> *</span> : null}</strong>
              {question.help ? <span>{question.help.fr}</span> : null}
            </div>
            <div className="mk-chips" role="group" aria-label={question.label.fr}>
              {question.options.map((option) => {
                const value = answers[question.id]
                const on = Array.isArray(value) ? value.includes(option.value) : value === option.value
                return (
                  <button key={option.value} type="button" className="mk-chip-btn" aria-pressed={on} onClick={() => answer(question, option.value)}>
                    {option.label.fr}
                  </button>
                )
              })}
            </div>
          </div>
        ))}
      </> : null}

      {step === 2 ? <>
        <div className="mk-row-2">
          <Field label="Votre nom" required><Input value={form.name} onChange={(e) => set('name', e.target.value)} placeholder="Amina Bennani" autoComplete="name" /></Field>
          <Field label="Votre fonction"><Input value={form.role} onChange={(e) => set('role', e.target.value)} placeholder="Directrice" autoComplete="organization-title" /></Field>
        </div>
        <Field label="Adresse e-mail" required><Input type="email" value={form.email} onChange={(e) => set('email', e.target.value)} placeholder="vous@etablissement.ma" autoComplete="email" /></Field>
        <Field label="Téléphone" hint="Utilisé pour les rendez-vous et WhatsApp."><Input type="tel" value={form.phone} onChange={(e) => set('phone', e.target.value)} placeholder="+212 6 ..." autoComplete="tel" /></Field>
        <Note>STARTER reste le diagnostic de lancement. CONNECT, PLUS et PRIORITÉ sont proposés séparément dans votre compte, selon les conditions de la fiche ALLNEEDS ACCÈS.</Note>
      </> : null}

      {step === 3 ? <>
        <Note>Choisissez le créneau souhaité. L’équipe ALLNEEDS pourra le confirmer après examen de votre demande.</Note>
        <SlotPicker date={form.appointmentDate} slot={form.appointmentSlot} onChange={(appointmentDate, appointmentSlot) => setForm((v) => ({ ...v, appointmentDate, appointmentSlot }))} />
        <div>
          <div className="mk-q-label"><strong>Format du rendez-vous</strong></div>
          <div className="mk-chips" role="group" aria-label="Format du rendez-vous">
            {FORMATS.map(({ value, label, icon: Icon }) => (
              <button key={value} type="button" className="mk-chip-btn" aria-pressed={form.appointmentFormat === value} onClick={() => set('appointmentFormat', value)}>
                <Icon /> {label}
              </button>
            ))}
          </div>
        </div>
      </> : null}

      {step === 4 ? <>
        <div className="mk-recap">
          <div className="mk-recap-head">Récapitulatif</div>
          <dl>
            {[
              ['Situation', SITUATIONS.find((x) => x.value === form.situation)?.recap, 0],
              ['Établissement', form.org, 0],
              ['Secteur', selectedSector?.label.fr, 0],
              [SECTOR_UI.assessment.recap.fr, assessmentPayload(questions, answers).map((item) => item.labels.join(', ')).join(' · '), 1],
              ['Contact', form.name, 2],
              ['Rendez-vous', `${form.appointmentDate ? dayLong(form.appointmentDate) : ''} · ${form.appointmentSlot} · ${FORMATS.find((x) => x.value === form.appointmentFormat)?.label}`, 3],
              ['ALLNEEDS ACCÈS', 'À choisir après création du compte', null],
            ].map(([label, value, target]) => (
              <div key={label as string}>
                <dt>{label}</dt>
                <dd>
                  {value}
                  {target !== null ? <> <button type="button" onClick={() => setStep(target as number)}>Modifier</button></> : null}
                </dd>
              </div>
            ))}
          </dl>
        </div>
        {offreFromUrl ? <Note>Vous avez consulté la formule {offreFromUrl}. Elle ne sera pas activée automatiquement : vous la confirmerez depuis votre compte.</Note> : null}
        <Checkbox checked={form.accept} onChange={(e) => set('accept', e.target.checked)} label="J’accepte les conditions et la politique de confidentialité." />
      </> : null}

      {error ? <Note tone="danger">{error}</Note> : null}

      <div className="mk-form-nav">
        <button type="button" className="mk-btn mk-btn-ghost" onClick={() => { setError(''); setStep((v) => Math.max(0, v - 1)) }} disabled={step === 0}>
          <ArrowLeft /> Retour
        </button>
        {!isLast
          ? <button type="button" className="mk-btn mk-btn-dark" onClick={next}>Continuer <ArrowRight /></button>
          : <button type="button" className="mk-btn mk-btn-dark" onClick={submit} disabled={busy}>{busy ? 'Envoi…' : 'Envoyer ma demande'} <ArrowRight /></button>}
      </div>
    </div>
  </AuthLayout>
}
