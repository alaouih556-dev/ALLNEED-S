import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { Check, Download, Loader2, Mic, Save, Sparkles, Square, Trash2, UserRound } from 'lucide-react'
import { Alert, Button, Field, Input, Select } from '@/components/ui'
import { EmptyBox, LoadingRows, Panel } from '@/components/admin-kit'
import { api, downloadFileUrl, errorMessage, formatDate, postJson, type AvatarPassport as AvatarPassportRecord, type Generation } from './api'
import { ErrorLine, ModuleHeader, ProviderNotice, useAction, useProviderReady, useStudio } from './kit'
import animeThumbnail from './assets/avatar-style-anime.webp'
import illustrationThumbnail from './assets/avatar-style-illustration.webp'
import threeDThumbnail from './assets/avatar-style-3d.webp'
import photorealisticThumbnail from './assets/avatar-style-photorealistic.webp'
import { AvatarPassport } from './AvatarPassport'

type AvatarForm = {
  persona: string
  personaDetails: string
  gender: string
  customGender: string
  skinTone: string
  customSkinTone: string
  skinHex: string
  hairStyle: string
  customHairStyle: string
  hairColor: string
  customHairColor: string
  hairHex: string
  expression: string
  customExpression: string
  dressCode: string[]
  upperGarment: string
  clothingPalette: string[]
  distinctiveDetails: string
  artStyle: string
  framing: string
  aspectRatio: string
  backgroundType: string
  customBackground: string
  daylightLevel: number
  softboxLevel: number
  cinematicLevel: number
  brandPalette: string[]
  customBrandColor: string
  useCustomBrandColor: boolean
  language: string
  languageDetails: string
  voiceStyle: string
  voiceDetails: string
}

type VoiceSample = { url: string; mimeType: string; durationMs: number; sizeBytes: number }
type Choice = { value: string; label: string }
type ColorChoice = { value: string; label: string; color: string; promptLabel?: string }

const INITIAL_FORM: AvatarForm = {
  persona: 'modern tech founder',
  personaDetails: '',
  gender: 'Female',
  customGender: '',
  skinTone: 'tan',
  customSkinTone: '',
  skinHex: '#D4A373',
  hairStyle: 'short textured',
  customHairStyle: '',
  hairColor: 'dark brown',
  customHairColor: '',
  hairHex: '#281810',
  expression: 'Friendly smile',
  customExpression: '',
  dressCode: ['Smart Casual'],
  upperGarment: 'Navy blue blazer over crisp white shirt',
  clothingPalette: ['navy', 'white', 'slate'],
  distinctiveDetails: 'Modern wristwatch, minimalist lapel pin',
  artStyle: 'photo',
  framing: 'head-and-shoulders',
  aspectRatio: '1:1 Square',
  backgroundType: 'Modern blurred office',
  customBackground: '',
  daylightLevel: 55,
  softboxLevel: 25,
  cinematicLevel: 20,
  brandPalette: ['royal-blue', 'teal', 'soft-neutral'],
  customBrandColor: '#C66B4E',
  useCustomBrandColor: false,
  language: 'Français',
  languageDetails: '',
  voiceStyle: 'warm and confident',
  voiceDetails: '',
}

const PERSONAS: Choice[] = [
  { value: 'modern tech founder', label: 'Fondateur tech moderne' },
  { value: 'friendly advisor', label: 'Conseiller chaleureux' },
  { value: 'executive presenter', label: 'Présentateur exécutif' },
  { value: 'creative entrepreneur', label: 'Entrepreneur créatif' },
  { value: 'custom', label: 'Personnalisé' },
]
const GENDERS: Choice[] = [
  { value: 'Male', label: 'Masculin' },
  { value: 'Female', label: 'Féminin' },
  { value: 'Non-binary', label: 'Non-binaire' },
  { value: 'custom', label: 'Personnalisé' },
]
const SKIN_TONES: ColorChoice[] = [
  { value: 'fair', label: 'Peau claire', color: '#F3D5C0' },
  { value: 'olive', label: 'Olive', color: '#B99A70' },
  { value: 'tan', label: 'Hâlé', color: '#D4A373' },
  { value: 'deep', label: 'Foncé', color: '#754C24' },
]
const HAIR_STYLES: Choice[] = [
  { value: 'short textured', label: 'Court texturé' },
  { value: 'long wavy', label: 'Long ondulé' },
  { value: 'curly natural', label: 'Bouclé naturel' },
  { value: 'shoulder-length straight', label: 'Lisse aux épaules' },
  { value: 'close-cropped', label: 'Très court' },
  { value: 'custom', label: 'Personnalisé' },
]
const HAIR_COLORS: Choice[] = [
  { value: 'black', label: 'Noir' },
  { value: 'dark brown', label: 'Brun foncé' },
  { value: 'chestnut/auburn', label: 'Châtain / auburn' },
  { value: 'blonde', label: 'Blond' },
  { value: 'silver/white', label: 'Argenté / blanc' },
  { value: 'custom', label: 'Personnalisé' },
]
const HAIR_COLOR_HEX: Record<string, string> = {
  black: '#222222',
  'dark brown': '#281810',
  'chestnut/auburn': '#7B3F24',
  blonde: '#D6B56E',
  'silver/white': '#C8C8C8',
  custom: '#281810',
}
const EXPRESSIONS: Choice[] = [
  { value: 'Friendly smile', label: 'Sourire amical' },
  { value: 'Professional / Confident', label: 'Professionnel / assuré' },
  { value: 'Neutral', label: 'Neutre' },
  { value: 'Warm and approachable', label: 'Chaleureux et accessible' },
  { value: 'Thoughtful', label: 'Réfléchi' },
  { value: 'custom', label: 'Expression personnalisée' },
]
const DRESS_CODES: Choice[] = [
  { value: 'Business', label: 'Professionnel' },
  { value: 'Smart Casual', label: 'Chic décontracté' },
  { value: 'Casual', label: 'Décontracté' },
  { value: 'Creative', label: 'Créatif' },
]
const CLOTHING_COLORS: ColorChoice[] = [
  { value: 'navy', label: 'Bleu marine', color: '#1D3557', promptLabel: 'Navy' },
  { value: 'white', label: 'Blanc', color: '#F8F9FA', promptLabel: 'White' },
  { value: 'slate', label: 'Ardoise', color: '#457B9D', promptLabel: 'Slate' },
  { value: 'black', label: 'Noir', color: '#222222', promptLabel: 'Black' },
]
const ART_STYLES = [
  { value: 'photo', label: 'Photoréaliste (photo)', promptLabel: 'Photorealistic (Photo)', serverValue: 'photorealistic', thumbnail: photorealisticThumbnail },
  { value: '3d', label: '3D stylisé (Pixar/CGI)', promptLabel: '3D Stylized (Pixar/CGI)', serverValue: '3D stylized character', thumbnail: threeDThumbnail },
  { value: 'illustration', label: 'Illustration 2D', promptLabel: '2D Illustration', serverValue: 'custom', thumbnail: illustrationThumbnail },
  { value: 'anime', label: 'Anime / Manga', promptLabel: 'Anime/Manga', serverValue: 'custom', thumbnail: animeThumbnail },
] as const
const FRAMINGS: Choice[] = [
  { value: 'head-and-shoulders', label: 'Gros plan (tête et épaules)' },
  { value: 'bust portrait', label: 'Buste (plan poitrine)' },
  { value: 'waist-up', label: 'Plan moyen' },
]
const ASPECT_RATIOS: Choice[] = [
  { value: '1:1 Square', label: '1:1 Carré' },
  { value: '9:16 Vertical', label: '9:16 Vertical' },
  { value: '4:5 Portrait', label: '4:5 Portrait' },
  { value: '2:3 Portrait', label: '2:3 Portrait' },
  { value: '16:9 Landscape', label: '16:9 Paysage' },
]
const BACKGROUNDS: Choice[] = [
  { value: 'Modern blurred office', label: 'Bureau moderne flouté' },
  { value: 'Professional studio', label: 'Studio professionnel' },
  { value: 'Solid brand color', label: 'Couleur de marque unie' },
  { value: 'custom', label: 'Arrière-plan personnalisé' },
]
const BRAND_PALETTES: ColorChoice[] = [
  { value: 'royal-blue', label: 'Bleu royal', color: '#3157C8', promptLabel: 'Royal Blue' },
  { value: 'teal', label: 'Turquoise', color: '#168C8C', promptLabel: 'Teal' },
  { value: 'soft-neutral', label: 'Neutre doux', color: '#D9D2C5', promptLabel: 'Soft Neutral' },
  { value: 'terracotta', label: 'Terre cuite', color: '#C66B4E', promptLabel: 'Terracotta' },
  { value: 'forest', label: 'Vert forêt', color: '#35634A', promptLabel: 'Forest' },
]
const LIGHTING_SLIDERS = [
  { key: 'daylightLevel', label: 'Lumière naturelle douce' },
  { key: 'softboxLevel', label: 'Softbox studio' },
  { key: 'cinematicLevel', label: 'Cinématique chaleureuse' },
] as const
const LANGUAGES: Choice[] = [
  { value: 'Français', label: 'Français' },
  { value: 'English', label: 'Anglais' },
  { value: 'العربية', label: 'Arabe' },
  { value: 'Deutsch', label: 'Allemand' },
  { value: 'Español', label: 'Espagnol' },
  { value: 'custom', label: 'Autre langue' },
]
const VOICES: Choice[] = [
  { value: 'warm and confident', label: 'Chaleureuse et assurée' },
  { value: 'friendly and conversational', label: 'Amicale et conversationnelle' },
  { value: 'calm and reassuring', label: 'Calme et rassurante' },
  { value: 'energetic and expressive', label: 'Énergique et expressive' },
  { value: 'executive and articulate', label: 'Exécutive et articulée' },
  { value: 'custom', label: 'Personnalisée' },
]

const STRING_FIELDS: Array<keyof AvatarForm> = [
  'persona', 'personaDetails', 'gender', 'customGender', 'skinTone', 'customSkinTone',
  'skinHex', 'hairStyle', 'customHairStyle', 'hairColor', 'customHairColor', 'hairHex',
  'expression', 'customExpression', 'upperGarment', 'distinctiveDetails', 'artStyle',
  'framing', 'aspectRatio', 'backgroundType', 'customBackground', 'customBrandColor',
  'language', 'languageDetails', 'voiceStyle', 'voiceDetails',
]
const isAvatarForm = (value: unknown): value is AvatarForm => {
  if (!value || typeof value !== 'object') return false
  const form = value as Record<string, unknown>
  return STRING_FIELDS.every((key) => typeof form[key] === 'string')
    && Array.isArray(form.dressCode) && form.dressCode.every((item) => typeof item === 'string')
    && Array.isArray(form.clothingPalette) && form.clothingPalette.every((item) => typeof item === 'string')
    && Array.isArray(form.brandPalette) && form.brandPalette.every((item) => typeof item === 'string')
    && typeof form.useCustomBrandColor === 'boolean'
    && ['daylightLevel', 'softboxLevel', 'cinematicLevel'].every((key) => (
      typeof form[key] === 'number' && Number.isFinite(form[key]) && form[key] >= 0 && form[key] <= 100
    ))
}
const normalizeAvatarForm = (form: AvatarForm): AvatarForm => ({
  ...form,
  aspectRatio: ASPECT_RATIOS.some((option) => option.value === form.aspectRatio) ? form.aspectRatio : INITIAL_FORM.aspectRatio,
  dressCode: [DRESS_CODES.find((option) => form.dressCode.includes(option.value))?.value || INITIAL_FORM.dressCode[0]],
  clothingPalette: form.clothingPalette.filter((value) => CLOTHING_COLORS.some((option) => option.value === value)).slice(0, 3),
  brandPalette: form.brandPalette.filter((value) => BRAND_PALETTES.some((option) => option.value === value)).slice(0, 3 - Number(form.useCustomBrandColor)),
})

function Section({ number, title, description, children }: { number: string; title: string; description?: string; children: ReactNode }) {
  return (
    <section className="min-w-0 overflow-visible space-y-4 rounded-2xl border border-ink-200 bg-white p-4 sm:p-5" aria-labelledby={`avatar-section-${number}`}>
      <header className="flex items-start gap-3 border-b border-ink-100 pb-3">
        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-brand-50 text-xs font-extrabold text-brand-700">{number}</span>
        <div className="min-w-0">
          <h3 id={`avatar-section-${number}`} className="text-sm font-bold text-ink-900">{title}</h3>
          {description ? <p className="mt-1 text-xs text-ink-500">{description}</p> : null}
        </div>
      </header>
      {children}
    </section>
  )
}

function ChoiceButtons({ options, value, onChange, label }: {
  options: readonly Choice[]
  value: string
  onChange: (value: string) => void
  label: string
}) {
  return (
    <div className="st-chips min-w-0 overflow-visible" role="group" aria-label={label}>
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          className={`min-w-0 max-w-full whitespace-normal text-left ${value === option.value ? 'is-on' : ''}`}
          aria-pressed={value === option.value}
          onClick={() => onChange(option.value)}
        >{option.label}</button>
      ))}
    </div>
  )
}

function SkinToneChoices({ value, customColor, onChange, onCustomColorChange }: {
  value: string
  customColor: string
  onChange: (value: string) => void
  onCustomColorChange: (color: string) => void
}) {
  return (
    <div className="flex min-w-0 flex-wrap items-center gap-2" role="group" aria-label="Teint">
      <div className="grid min-w-[12.5rem] flex-1 grid-cols-4 gap-1.5">
        {SKIN_TONES.map((option) => {
          const color = option.color
          const rgb = Number.parseInt(color.slice(1), 16)
          const luminance = 0.299 * (rgb >> 16) + 0.587 * ((rgb >> 8) & 255) + 0.114 * (rgb & 255)
          return (
            <button
              key={option.value}
              type="button"
              className={`flex h-11 min-w-0 w-full items-center justify-center rounded-lg border px-1 text-center text-[11px] font-semibold leading-tight transition ${value === option.value ? 'border-white ring-2 ring-brand-600 ring-offset-1' : 'border-ink-300 hover:ring-1 hover:ring-brand-400'}`}
              style={{
                backgroundColor: color,
                color: luminance > 150 ? '#0f1b33' : '#fff',
                borderColor: value === option.value ? 'var(--an-accent)' : undefined,
                boxShadow: value === option.value ? '0 0 0 2px var(--an-surface), 0 0 0 4px var(--an-accent)' : undefined,
              }}
              aria-pressed={value === option.value}
              onClick={() => onChange(option.value)}
            >
              <span className="break-words">{option.label}</span>
            </button>
          )
        })}
      </div>
      <label
        className="relative block h-11 w-11 shrink-0 overflow-hidden rounded-lg border border-ink-300"
        style={value === 'custom' ? {
          borderColor: 'var(--an-accent)',
          boxShadow: '0 0 0 2px var(--an-surface), 0 0 0 4px var(--an-accent)',
        } : undefined}
      >
        <span className="absolute inset-0" style={{ backgroundColor: customColor }} aria-hidden="true" />
        <Input
          className="absolute inset-0 h-full w-full cursor-pointer rounded-none border-0 p-0 opacity-0"
          type="color"
          aria-label="Choisir une nuance de peau personnalisée"
          value={customColor}
          onChange={(event) => onCustomColorChange(event.target.value)}
        />
      </label>
      <span className="shrink-0 self-center font-mono text-[10px] font-semibold text-ink-700">{customColor.toUpperCase()}</span>
    </div>
  )
}

function ColorChoices({ options, value, onChange, label, maxSelections = 3, colorFilled = false, extraItem }: {
  options: readonly ColorChoice[]
  value: string[]
  onChange: (value: string[]) => void
  label: string
  maxSelections?: number
  colorFilled?: boolean
  extraItem?: ReactNode
}) {
  const selected = new Set(value)
  return (
    <div className="flex min-w-0 flex-wrap gap-2 overflow-visible" role="group" aria-label={label}>
      {options.map((option) => {
        const rgb = Number.parseInt(option.color.slice(1), 16)
        const luminance = 0.299 * (rgb >> 16) + 0.587 * ((rgb >> 8) & 255) + 0.114 * (rgb & 255)
        const selectedOption = selected.has(option.value)
        return (
          <button
            key={option.value}
            type="button"
            className={`inline-flex min-w-0 max-w-full ${colorFilled ? 'min-h-10 flex-1 basis-[5.5rem] items-center justify-center px-2 text-center' : 'items-center gap-2 px-3 text-left'} whitespace-normal rounded-xl border py-2 text-xs font-semibold transition disabled:cursor-not-allowed disabled:opacity-45 ${colorFilled ? `${selectedOption ? 'border-white ring-2 ring-brand-600 ring-offset-1' : 'border-ink-300 hover:ring-1 hover:ring-brand-400'}` : selectedOption ? 'border-brand-500 bg-brand-50 text-brand-800 ring-2 ring-brand-100' : 'border-ink-200 bg-white text-ink-700 hover:border-brand-300'}`}
            style={colorFilled ? {
              backgroundColor: option.color,
              color: luminance > 150 ? '#0f1b33' : '#fff',
              borderColor: selectedOption ? 'var(--an-accent)' : undefined,
              boxShadow: selectedOption ? '0 0 0 2px var(--an-surface), 0 0 0 4px var(--an-accent)' : undefined,
            } : undefined}
            disabled={!selectedOption && selected.size >= maxSelections}
            title={!selectedOption && selected.size >= maxSelections ? `Sélectionnez au maximum ${maxSelections} couleurs.` : undefined}
            aria-pressed={selectedOption}
            onClick={() => {
              const next = new Set(selected)
              if (next.has(option.value)) next.delete(option.value)
              else next.add(option.value)
              onChange(options.map((item) => item.value).filter((item) => next.has(item)))
            }}
          >
            {colorFilled ? (
              <span className="break-words">{option.label}</span>
            ) : (
              <>
                <span className="h-6 w-6 shrink-0 rounded-full border border-black/10" style={{ backgroundColor: option.color }} aria-hidden="true" />
                <span className="flex min-w-0 flex-col">
                  <span className="break-words">{option.label}</span>
                  <span className="font-mono text-[10px] text-ink-500">{option.color.toUpperCase()}</span>
                </span>
              </>
            )}
          </button>
        )
      })}
      {extraItem}
    </div>
  )
}

const STORAGE_KEY = (profileId: string) => `studio-avatar-specifications:${profileId}`
const LEGACY_STORAGE_KEY = (profileId: string) => `studio-avatar-specifications-v2:${profileId}`

export function AvatarModule() {
  const { profile } = useStudio()
  const [form, setForm] = useState<AvatarForm>(INITIAL_FORM)
  const [history, setHistory] = useState<Generation[] | null>(null)
  const [generatedAvatarId, setGeneratedAvatarId] = useState('')
  const [passportUnlocked, setPassportUnlocked] = useState(false)
  const [passportError, setPassportError] = useState('')
  const [passportBusy, setPassportBusy] = useState(false)
  const passportAnchor = useRef<HTMLDivElement | null>(null)
  const [historyError, setHistoryError] = useState('')
  const [recordingError, setRecordingError] = useState('')
  const [saveError, setSaveError] = useState('')
  const [savedAt, setSavedAt] = useState('')
  const [recording, setRecording] = useState(false)
  const [requestingMic, setRequestingMic] = useState(false)
  const [voiceSample, setVoiceSample] = useState<VoiceSample | null>(null)
  const recorder = useRef<MediaRecorder | null>(null)
  const stream = useRef<MediaStream | null>(null)
  const chunks = useRef<Blob[]>([])
  const recordingStarted = useRef(0)
  const stopTimer = useRef<number | null>(null)
  const mounted = useRef(true)
  const voiceUrl = useRef<string | null>(null)
  const generate = useAction()
  const ready = useProviderReady(['gemini', 'magnific'])
  useEffect(() => {
    if (!passportUnlocked && !generatedAvatarId) return
    const timer = window.setTimeout(() => passportAnchor.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 80)
    return () => window.clearTimeout(timer)
  }, [generatedAvatarId, passportUnlocked])

  useEffect(() => {
    mounted.current = true
    setForm(INITIAL_FORM)
    setHistory(null)
    setGeneratedAvatarId('')
    setPassportUnlocked(false)
    setPassportError('')
    setHistoryError('')
    setSaveError('')
    setSavedAt('')
    if (voiceUrl.current) URL.revokeObjectURL(voiceUrl.current)
    voiceUrl.current = null
    setVoiceSample(null)
    api<Generation[]>(`/api/studio/profiles/${profile.id}/generations?type=avatar`)
      .then(setHistory)
      .catch((cause) => setHistoryError(errorMessage(cause)))
    try {
      const saved = localStorage.getItem(STORAGE_KEY(profile.id)) || localStorage.getItem(LEGACY_STORAGE_KEY(profile.id))
      if (saved) {
        const parsed: unknown = JSON.parse(saved)
        if (!parsed || typeof parsed !== 'object') throw new Error('Les spécifications enregistrées sont invalides.')
        const record = parsed as Record<string, unknown>
        let restoredForm: AvatarForm | null = null
        if (record.version === 3 && isAvatarForm(record.form)) {
          restoredForm = normalizeAvatarForm(record.form)
        } else if (record.version === 2 && record.form && typeof record.form === 'object' && !Array.isArray(record.form)) {
          const legacyForm = { ...(record.form as Record<string, unknown>) }
          legacyForm.dressCode = typeof legacyForm.dressCode === 'string' ? [legacyForm.dressCode] : []
          legacyForm.customExpression = ''
          legacyForm.customBrandColor = INITIAL_FORM.customBrandColor
          legacyForm.useCustomBrandColor = false
          for (const key of ['ageRange', 'customAgeRange', 'beard', 'facialFeatures', 'customFeatures']) delete legacyForm[key]
          if (isAvatarForm(legacyForm)) restoredForm = normalizeAvatarForm(legacyForm)
        }
        if (!restoredForm || typeof record.savedAt !== 'string') {
          throw new Error('Les spécifications enregistrées sont invalides.')
        }
        setForm(restoredForm)
        setSavedAt(record.savedAt)
        if (record.version !== 3) {
          localStorage.setItem(STORAGE_KEY(profile.id), JSON.stringify({ version: 3, form: restoredForm, savedAt: record.savedAt }))
        }
      }
    } catch (cause) {
      setSaveError(errorMessage(cause))
    }
    return () => {
      mounted.current = false
      if (stopTimer.current !== null) window.clearTimeout(stopTimer.current)
      if (recorder.current) {
        recorder.current.ondataavailable = null
        recorder.current.onerror = null
        recorder.current.onstop = null
        if (recorder.current.state === 'recording') recorder.current.stop()
      }
      stream.current?.getTracks().forEach((track) => track.stop())
      stream.current = null
      recorder.current = null
      if (voiceUrl.current) URL.revokeObjectURL(voiceUrl.current)
    }
  }, [profile.id])

  const set = <K extends keyof AvatarForm>(key: K, value: AvatarForm[K]) => setForm((current) => ({ ...current, [key]: value }))
  const clearVoiceSample = () => {
    if (voiceUrl.current) URL.revokeObjectURL(voiceUrl.current)
    voiceUrl.current = null
    setVoiceSample(null)
    setRecordingError('')
  }
  const releaseStream = () => {
    stream.current?.getTracks().forEach((track) => track.stop())
    stream.current = null
    recorder.current = null
  }
  const stopRecording = () => {
    if (stopTimer.current !== null) window.clearTimeout(stopTimer.current)
    stopTimer.current = null
    if (recorder.current?.state === 'recording') recorder.current.stop()
  }
  const startRecording = async () => {
    setRecordingError('')
    if (requestingMic || recording) return
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setRecordingError('L’enregistrement audio n’est pas pris en charge par ce navigateur.')
      return
    }
    setRequestingMic(true)
    try {
      const activeStream = await navigator.mediaDevices.getUserMedia({ audio: true })
      if (!mounted.current) {
        activeStream.getTracks().forEach((track) => track.stop())
        return
      }
      stream.current = activeStream
      const activeRecorder = new MediaRecorder(activeStream)
      chunks.current = []
      recordingStarted.current = Date.now()
      recorder.current = activeRecorder
      activeRecorder.ondataavailable = (event) => {
        if (event.data.size) chunks.current.push(event.data)
      }
      activeRecorder.onerror = () => {
        releaseStream()
        if (mounted.current) {
          setRecording(false)
          setRecordingError('L’enregistrement a échoué. Vérifiez le microphone et réessayez.')
        }
      }
      activeRecorder.onstop = () => {
        const blob = new Blob(chunks.current, { type: activeRecorder.mimeType || chunks.current[0]?.type })
        const durationMs = Math.max(250, Date.now() - recordingStarted.current)
        releaseStream()
        if (!mounted.current) return
        setRecording(false)
        if (!blob.size || !blob.type.startsWith('audio/')) {
          setRecordingError('Aucun extrait audio exploitable n’a été enregistré.')
        } else if (blob.size > 600_000) {
          setRecordingError('L’extrait dépasse la limite de 600 Ko. Réenregistrez-le plus brièvement.')
        } else {
          const url = URL.createObjectURL(blob)
          if (voiceUrl.current) URL.revokeObjectURL(voiceUrl.current)
          voiceUrl.current = url
          setVoiceSample({ url, mimeType: blob.type, durationMs, sizeBytes: blob.size })
        }
      }
      activeRecorder.start()
      setRecording(true)
      stopTimer.current = window.setTimeout(stopRecording, 15_000)
    } catch (cause) {
      releaseStream()
      setRecording(false)
      setRecordingError(errorMessage(cause))
    } finally {
      if (mounted.current) setRequestingMic(false)
    }
  }

  const saveSpecifications = () => {
    setSaveError('')
    const savedTime = new Date().toISOString()
    try {
      localStorage.setItem(STORAGE_KEY(profile.id), JSON.stringify({ version: 3, form, savedAt: savedTime }))
      setSavedAt(savedTime)
    } catch (cause) {
      setSaveError(errorMessage(cause))
    }
  }

  const passportPayload = (generation: Generation, values: AvatarForm) => {
    const gender = values.gender === 'custom' ? values.customGender : values.gender
    const skinTone = SKIN_TONES.find((option) => option.value === values.skinTone)?.label || values.skinTone
    const hairStyle = values.hairStyle === 'custom' ? values.customHairStyle : values.hairStyle
    const hairColor = values.hairColor === 'custom' ? values.customHairColor : values.hairColor
    const expression = values.expression === 'custom' ? values.customExpression : values.expression
    const artStyle = ART_STYLES.find((style) => style.value === values.artStyle) || ART_STYLES[0]
    const background = values.backgroundType === 'custom' ? values.customBackground : values.backgroundType
    const lighting = `lumière naturelle ${values.daylightLevel} %, softbox ${values.softboxLevel} %, cinématique chaude ${values.cinematicLevel} %`
    const clothing = [values.dressCode.join(', '), values.upperGarment, values.distinctiveDetails].filter(Boolean).join('; ')
    const palette = [
      ...values.clothingPalette.map((value) => CLOTHING_COLORS.find((option) => option.value === value)?.color || value),
      ...values.brandPalette.map((value) => BRAND_PALETTES.find((option) => option.value === value)?.color || value),
      ...(values.useCustomBrandColor ? [values.customBrandColor] : []),
    ].join(', ')
    const imageUrl = generation.assets[0]?.url || ''
    const prompt = typeof generation.output?.prompt === 'string' ? generation.output.prompt : ''
    return {
      identity: {
        name: `${profile.companyName} — ${values.personaDetails || values.persona}`,
        role: `${gender} · ${values.personaDetails || values.persona}`,
        sector: profile.sector || '', apparentAge: '', nationality: '', height: '', silhouette: 'average',
        skinTone: `${skinTone}${values.skinHex ? ` (${values.skinHex})` : ''}`,
        hair: `${hairStyle} · ${hairColor}${values.hairHex ? ` (${values.hairHex})` : ''}`,
        eyes: '', brows: '', nose: '', makeup: '',
        style: `${artStyle.label} · ${expression} · ${values.framing} · ${values.aspectRatio} · arrière-plan : ${background} · éclairage : ${lighting}`,
        outfit: clothing, accessories: values.distinctiveDetails,
        personality: `${values.voiceStyle}${values.voiceDetails ? ` · ${values.voiceDetails}` : ''} · langue ${values.language}`,
        colorPalette: palette,
      },
      masterPrompt: prompt,
      negativeRules: ['No lettering, logos or watermarks', 'No extra people', 'No distorted anatomy'],
      avatarId: generation.id,
      references: { faceUrl: imageUrl, threeQuarterUrl: '', profileUrl: '', fullBodyUrl: '', environmentUrl: '', passportSheetUrl: imageUrl, expressions: {} },
      status: 'validated' as const,
      version: 1,
    }
  }

  const validateAvatarAndCreatePassport = async () => {
    const generation = history?.find((item) => item.id === generatedAvatarId)
    if (!generation || generation.status !== 'completed') { setPassportError('Générez un avatar terminé avant de créer son passeport.'); return }
    if (!profile.orgId) { setPassportError('Ce profil doit être rattaché à une organisation avant de créer un passeport.'); return }
    setPassportBusy(true)
    setPassportError('')
    try {
      const payload = passportPayload(generation, form)
      const existing = await api<AvatarPassportRecord[]>(`/api/studio/avatars?organization_id=${encodeURIComponent(profile.orgId)}`)
      const dedicated = existing.find((row) => row.payload.avatarId === generation.id)
      if (dedicated) await postJson<AvatarPassportRecord>(`/api/studio/avatars/${dedicated.id}`, { payload, major: true }, 'PATCH')
      else await postJson<AvatarPassportRecord>('/api/studio/avatars', { organization_id: profile.orgId, payload })
      setPassportUnlocked(true)
    } catch (cause) { setPassportError(errorMessage(cause)) } finally { setPassportBusy(false) }
  }

  const downloadAvatar = async (asset: Generation['assets'][number]) => {
    try {
      await downloadFileUrl(asset.downloadUrl || asset.url, `avatar-${profile.companyName || 'studio'}-${asset.id}.png`)
    } catch (cause) {
      setHistoryError(errorMessage(cause))
    }
  }

  const selectAvatar = (item: Generation) => {
    setGeneratedAvatarId(item.id)
    setPassportUnlocked(true)
    setPassportError('')
  }

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setHistoryError('')
    setPassportUnlocked(false)
    setPassportError('')
    const gender = form.gender === 'custom' ? form.customGender : form.gender
    const skinToneMap: Record<string, string> = { fair: 'fair', olive: 'olive', tan: 'brown', deep: 'deep brown', custom: 'custom' }
    const skinTone = skinToneMap[form.skinTone] || 'custom'
    const artStyle = ART_STYLES.find((style) => style.value === form.artStyle) || ART_STYLES[0]
    const hairStyle = form.hairStyle === 'custom' ? form.customHairStyle : form.hairStyle
    const hairColorDetail = form.hairColor === 'custom' ? `${form.customHairColor} ${form.hairHex}` : form.hairHex
    const expression = form.expression === 'custom' ? form.customExpression : form.expression
    const facialDetails = [
      `Expression: ${expression}`,
      `Art direction: ${artStyle.promptLabel}`,
      `Aspect ratio: ${form.aspectRatio}`,
    ].filter(Boolean).join('; ')
    const bodyDetails = [
      `Dress code: ${form.dressCode.join(', ')}`,
      form.upperGarment,
      form.distinctiveDetails ? `Details: ${form.distinctiveDetails}` : '',
    ].filter(Boolean).join('; ')
    const background = form.backgroundType === 'custom' ? form.customBackground : form.backgroundType
    const clothingPalette = form.clothingPalette.map((value) => {
      const color = CLOTHING_COLORS.find((option) => option.value === value)
      return color ? `${color.promptLabel || color.label} ${color.color}` : value
    }).join(', ')
    const brandPalette = [
      ...form.brandPalette.map((value) => {
        const color = BRAND_PALETTES.find((option) => option.value === value)
        return color ? `${color.promptLabel || color.label} ${color.color}` : value
      }),
      ...(form.useCustomBrandColor ? [`Custom ${form.customBrandColor}`] : []),
    ].join(', ')
    const result = await generate.run((submissionKey) => postJson<Generation>(`/api/studio/profiles/${profile.id}/avatars`, {
      submissionKey,
      persona: form.persona,
      personaDetails: [
        form.persona === 'custom' ? form.personaDetails : '',
        `Gender: ${gender}`,
      ].filter(Boolean).join('; '),
      faceStyle: artStyle.serverValue,
      faceDetails: facialDetails,
      bodyShape: 'average',
      framing: form.framing,
      bodyDetails,
      skinTone,
      skinToneDetails: form.skinHex,
      outfitPalette: `Clothing: ${clothingPalette}; Brand palette: ${brandPalette}`,
      aspectRatio: form.aspectRatio,
      backgroundTone: `Background: ${background}; Soft natural daylight ${form.daylightLevel}%; Studio softbox ${form.softboxLevel}%; Warm cinematic ${form.cinematicLevel}%`,
      hairColor: form.hairColor,
      hairDetails: `Style: ${hairStyle}; color detail: ${hairColorDetail}`,
      language: form.language,
      languageDetails: form.language === 'custom' ? form.languageDetails : '',
      voiceStyle: form.voiceStyle,
      voiceDetails: form.voiceStyle === 'custom' ? form.voiceDetails : '',
      ...(voiceSample ? { voiceMetadata: { mimeType: voiceSample.mimeType, durationMs: voiceSample.durationMs, sizeBytes: voiceSample.sizeBytes } } : {}),
    }))
    if (result) {
      setGeneratedAvatarId(result.id)
      setHistory((rows) => [result, ...(rows || []).filter((row) => row.id !== result.id)])
    }
    else {
      api<Generation[]>(`/api/studio/profiles/${profile.id}/generations?type=avatar`)
        .then(setHistory)
        .catch((cause) => setHistoryError(errorMessage(cause)))
    }
  }

  const choices = (options: readonly Choice[]) => options.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)
  const previewGeneration = history?.find((item) => item.id === generatedAvatarId) || history?.[0] || null
  const previewAsset = previewGeneration?.assets[0] || null
  const previewRatio = previewAsset?.width && previewAsset.height
    ? `${previewAsset.width} / ${previewAsset.height}`
    : ({ '1:1 Square': '1 / 1', '9:16 Vertical': '9 / 16', '4:5 Portrait': '4 / 5', '2:3 Portrait': '2 / 3', '16:9 Landscape': '16 / 9' }[form.aspectRatio] || '1 / 1')

  return (
    <div className="min-w-0 space-y-5 overflow-visible">
      <div ref={passportAnchor}><AvatarPassport enabled={passportUnlocked} avatarId={generatedAvatarId} onCreate={() => void validateAvatarAndCreatePassport()} /></div>
      <ModuleHeader icon={<UserRound size={20} />} title="Création visuelle d’avatar — spécifications" description="Définissez l’identité visuelle de votre avatar." />
      <ProviderNotice needs={['gemini', 'magnific']} />
      <Panel className="min-w-0 overflow-visible" title="Nouvel avatar" description="Définissez chaque détail du portrait, puis générez et enregistrez vos spécifications.">
        <form className="p-4 sm:p-5" onSubmit={(event) => void submit(event)}>
          <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-5 overflow-visible xl:grid-cols-[minmax(0,1.65fr)_minmax(320px,.8fr)]">
            <div className="grid min-w-0 content-start grid-cols-[minmax(0,1fr)] gap-4 overflow-visible lg:grid-cols-2 xl:grid-cols-1 2xl:grid-cols-2">
          <Section number="01" title="Identité physique & apparence" description="Définissez les caractéristiques du visage et l’expression de votre avatar.">
            <div className="st-form-grid min-w-0 [&>*]:min-w-0">
              <Field label="Persona / rôle">
                <Select value={form.persona} onChange={(event) => set('persona', event.target.value)}>{choices(PERSONAS)}</Select>
                {form.persona === 'custom' ? <Input className="mt-2" required maxLength={150} value={form.personaDetails} onChange={(event) => set('personaDetails', event.target.value)} placeholder="Préciser votre choix" /> : null}
              </Field>
              <Field label="Genre">
                <Select value={form.gender} onChange={(event) => set('gender', event.target.value)}>{choices(GENDERS)}</Select>
                {form.gender === 'custom' ? <Input className="mt-2" required maxLength={40} value={form.customGender} onChange={(event) => set('customGender', event.target.value)} placeholder="Précisez le genre…" /> : null}
              </Field>
              <Field className="st-span min-w-0" label="Teint / carnation">
                <SkinToneChoices value={form.skinTone} customColor={form.skinHex} onChange={(value) => {
                  const tone = SKIN_TONES.find((option) => option.value === value)
                  setForm((current) => ({ ...current, skinTone: value, skinHex: tone?.color || current.skinHex }))
                }} onCustomColorChange={(color) => setForm((current) => ({ ...current, skinTone: 'custom', skinHex: color }))} />
              </Field>
              <div className="st-span min-w-0 space-y-2">
                <div className="grid min-w-0 grid-cols-1 gap-2 sm:grid-cols-[minmax(0,0.4fr)_minmax(0,0.6fr)]">
                  <label htmlFor="avatar-hair-style" className="min-w-0 text-xs font-semibold text-ink-700">Coiffure</label>
                  <label htmlFor="avatar-hair-color" className="min-w-0 text-xs font-semibold text-ink-700">Couleur des cheveux</label>
                </div>
                <div className="grid min-w-0 grid-cols-1 gap-2 sm:grid-cols-[minmax(0,0.4fr)_minmax(0,0.6fr)]">
                  <div className="min-w-0">
                    <Select id="avatar-hair-style" className="w-fit min-w-0 max-w-full px-2 pr-6 text-[11px]" value={form.hairStyle} onChange={(event) => set('hairStyle', event.target.value)}>{choices(HAIR_STYLES)}</Select>
                    {form.hairStyle === 'custom' ? <Input className="mt-2" required maxLength={40} value={form.customHairStyle} onChange={(event) => set('customHairStyle', event.target.value)} placeholder="Décrivez la coiffure…" /> : null}
                  </div>
                  <div className="min-w-0">
                    <div className="flex min-w-0 items-stretch gap-1.5">
                      <Select id="avatar-hair-color" className="w-fit min-w-0 max-w-full px-2 pr-6 text-[11px]" value={form.hairColor} onChange={(event) => {
                        const hairColor = event.target.value
                        setForm((current) => ({ ...current, hairColor, hairHex: HAIR_COLOR_HEX[hairColor] || current.hairHex }))
                      }}>{choices(HAIR_COLORS)}</Select>
                      <label className="relative block h-10 w-10 shrink-0 overflow-hidden rounded-md border border-ink-300">
                        <span className="absolute inset-0" style={{ backgroundColor: form.hairHex }} aria-hidden="true" />
                        <Input className="absolute inset-0 h-full w-full cursor-pointer opacity-0" type="color" aria-label="Nuance hex des cheveux" value={form.hairHex} onChange={(event) => set('hairHex', event.target.value)} />
                      </label>
                      <span className="shrink-0 self-center text-[10px] font-mono text-ink-500">{form.hairHex.toUpperCase()}</span>
                    </div>
                    {form.hairColor === 'custom' ? <Input className="mt-2" required maxLength={30} value={form.customHairColor} onChange={(event) => set('customHairColor', event.target.value)} placeholder="Ex. Brun chocolat" /> : null}
                  </div>
                </div>
              </div>
              <Field className="st-span min-w-0" label="Expression">
                <ChoiceButtons options={EXPRESSIONS} value={form.expression} onChange={(value) => set('expression', value)} label="Expression du visage" />
                {form.expression === 'custom' ? <Input className="mt-2" required maxLength={100} value={form.customExpression} onChange={(event) => set('customExpression', event.target.value)} placeholder="Préciser votre expression" /> : null}
              </Field>
            </div>
          </Section>

          <Section number="02" title="Vêtements & style" description="Choisissez la tenue, ses couleurs et les détails distinctifs.">
            <div className="space-y-4">
              <Field label="Code vestimentaire">
                <ChoiceButtons
                  options={DRESS_CODES}
                  value={form.dressCode[0] || INITIAL_FORM.dressCode[0]}
                  onChange={(value) => set('dressCode', [value])}
                  label="Code vestimentaire"
                />
              </Field>
              <Field className="min-w-0" label="Vêtement supérieur">
                <Input maxLength={120} value={form.upperGarment} onChange={(event) => set('upperGarment', event.target.value)} placeholder="Ex. blazer bleu marine sur chemise blanche" />
              </Field>
              <div className="grid min-w-0 grid-cols-1 gap-4 overflow-visible">
                <Field className="min-w-0" label="Palette vestimentaire" hint="Sélectionnez jusqu’à trois couleurs.">
                  <ColorChoices options={CLOTHING_COLORS} value={form.clothingPalette} onChange={(value) => set('clothingPalette', value)} label="Palette vestimentaire" />
                </Field>
                <Field className="min-w-0" label="Détails distinctifs">
                  <Input maxLength={100} value={form.distinctiveDetails} onChange={(event) => set('distinctiveDetails', event.target.value)} placeholder="Ex. montre moderne, épingle minimaliste" />
                </Field>
              </div>
            </div>
          </Section>

          <Section number="03" title="Direction artistique & rendu" description="Déterminez le style d’image, le cadrage et le format final.">
            <div className="space-y-4">
              <fieldset>
                <legend className="mb-2 text-xs font-semibold text-ink-700">Style visuel</legend>
                <div className="grid min-w-0 grid-cols-1 gap-2 overflow-visible sm:grid-cols-2">
                  {ART_STYLES.map((style) => (
                    <button
                      key={style.value}
                      type="button"
                      className={`min-w-0 rounded-xl border p-3 text-left transition ${form.artStyle === style.value ? 'bg-brand-50' : 'border-ink-200 bg-white hover:border-brand-300'}`}
                      style={form.artStyle === style.value ? {
                        borderColor: 'var(--an-accent)',
                        boxShadow: '0 0 0 2px color-mix(in srgb,var(--an-accent) 24%,transparent)',
                      } : undefined}
                      aria-pressed={form.artStyle === style.value}
                      onClick={() => set('artStyle', style.value)}
                    >
                      <span className="flex min-w-0 items-center gap-2">
                        <img src={style.thumbnail} alt="" className="h-16 w-12 shrink-0 rounded-lg object-cover" />
                        <span className="min-w-0 break-words text-xs font-bold text-ink-900">{style.label}</span>
                      </span>
                    </button>
                  ))}
                </div>
              </fieldset>
              <div className="space-y-4 border-t border-ink-100 pt-4">
                <Field className="min-w-0" label="Cadrage / plan">
                  <ChoiceButtons options={FRAMINGS} value={form.framing} onChange={(value) => set('framing', value as string)} label="Cadrage / plan" />
                </Field>
                <Field className="min-w-0 border-t border-ink-100 pt-4" label="Format / ratio">
                  <ChoiceButtons options={ASPECT_RATIOS} value={form.aspectRatio} onChange={(value) => set('aspectRatio', value as string)} label="Format / ratio" />
                </Field>
              </div>
            </div>
          </Section>

          <Section number="04" title="Arrière-plan & éclairage" description="Harmonisez le décor et l’ambiance lumineuse avec votre identité.">
            <div className="min-w-0 space-y-4">
              <div className="st-form-grid min-w-0 [&>*]:min-w-0">
                <Field className="st-span min-w-0" label="Type d’arrière-plan">
                  <Select value={form.backgroundType} onChange={(event) => set('backgroundType', event.target.value)}>{choices(BACKGROUNDS)}</Select>
                  {form.backgroundType === 'custom' ? <Input className="mt-2" required maxLength={60} value={form.customBackground} onChange={(event) => set('customBackground', event.target.value)} placeholder="Décrivez le décor…" /> : null}
                </Field>
              </div>
              <div className="space-y-3 border-t border-ink-100 pt-4">
                <p className="text-xs font-bold text-ink-700">Ambiance lumineuse</p>
                <div className="grid min-w-0 grid-cols-1 gap-3">
                  {LIGHTING_SLIDERS.map(({ key, label }) => (
                    <label key={key} className="block min-w-0">
                      <span className="mb-1 flex min-w-0 items-center justify-between gap-2 text-[11px] font-semibold text-ink-700">
                        <span className="min-w-0 break-words">{label}</span>
                        <span className="shrink-0 text-ink-500">{form[key]}%</span>
                      </span>
                      <input
                        className="w-full max-w-full"
                        type="range"
                        min="0"
                        max="100"
                        step="1"
                        value={form[key]}
                        style={{ accentColor: 'var(--an-accent)' }}
                        onChange={(event) => set(key, Number(event.target.value))}
                        aria-label={label}
                        aria-valuetext={`${form[key]}%`}
                      />
                    </label>
                  ))}
                </div>
              </div>
              <div className="min-w-0 border-t border-ink-100 pt-4">
                <Field label="Palette / identité de marque" className="min-w-0">
                  <ColorChoices
                    options={BRAND_PALETTES}
                    value={form.brandPalette}
                    onChange={(value) => set('brandPalette', value)}
                    label="Palette de marque"
                    maxSelections={3 - Number(form.useCustomBrandColor)}
                    colorFilled
                    extraItem={
                      <div className="flex min-w-0 flex-1 basis-[8rem] items-center gap-2 rounded-xl border border-ink-200 bg-white px-2 py-1.5">
                        <label className="flex min-w-0 flex-1 items-center gap-1 text-xs font-semibold text-ink-700">
                          <input
                            className="shrink-0"
                            type="checkbox"
                            checked={form.useCustomBrandColor}
                            disabled={!form.useCustomBrandColor && form.brandPalette.length >= 3}
                            style={{ accentColor: 'var(--an-accent)' }}
                            onChange={(event) => set('useCustomBrandColor', event.target.checked)}
                          />
                          <span>Autre couleur</span>
                        </label>
                        <label className="relative block h-8 w-12 shrink-0 overflow-hidden rounded-md border border-ink-300">
                          <span className="absolute inset-0" style={{ backgroundColor: form.customBrandColor }} aria-hidden="true" />
                          <Input
                            className="absolute inset-0 h-full w-full cursor-pointer rounded-none border-0 p-0 opacity-0"
                            type="color"
                            aria-label="Choisir une couleur de marque personnalisée"
                            value={form.customBrandColor}
                            onChange={(event) => set('customBrandColor', event.target.value.toUpperCase())}
                          />
                        </label>
                      </div>
                    }
                  />
                </Field>
              </div>
            </div>
          </Section>

            </div>

            <aside className="min-w-0">
              <div className="space-y-4 xl:sticky xl:top-4">
                <section className="min-w-0 overflow-visible rounded-2xl border border-ink-200 bg-white p-4 sm:p-5" aria-labelledby="avatar-preview-title">
                  <header className="mb-3 flex items-center justify-between gap-3">
                    <div>
                      <h3 id="avatar-preview-title" className="text-sm font-bold text-ink-900">Aperçu de l’avatar</h3>
                      <p className="mt-1 text-xs text-ink-500">{previewGeneration ? `${formatDate(previewGeneration.createdAt)}` : 'Votre portrait généré apparaîtra ici.'}</p>
                    </div>
                    <span className="shrink-0 rounded-full bg-ink-50 px-2.5 py-1 text-[11px] font-bold text-ink-600">{form.aspectRatio}</span>
                  </header>
                  <div className="mx-auto flex w-full max-w-sm items-center justify-center overflow-hidden rounded-xl border border-ink-200 bg-ink-50 p-2" style={{ aspectRatio: previewRatio }}>
                    {previewAsset ? (
                      <img src={previewAsset.url} alt="Avatar généré" className="h-full w-full object-contain" />
                    ) : history === null ? (
                      <div className="text-center text-xs text-ink-500"><Loader2 size={20} className="mx-auto mb-2 animate-spin" />Chargement de l’aperçu…</div>
                    ) : (
                      <div className="px-5 text-center text-xs text-ink-500">
                        {previewGeneration?.status === 'running' ? <Loader2 size={26} className="mx-auto mb-2 animate-spin text-brand-600" /> : <UserRound size={28} className="mx-auto mb-2 text-ink-300" />}
                        {previewGeneration?.status === 'running' ? 'Génération de votre avatar en cours…' : 'Aucun aperçu disponible. Générez votre avatar pour le voir ici.'}
                      </div>
                    )}
                  </div>
                  {previewGeneration?.error ? <Alert tone="danger" className="mt-3">{previewGeneration.error}</Alert> : null}
                  {previewAsset ? (
                    <Button className="mt-3" size="sm" variant="outline" onClick={() => void downloadAvatar(previewAsset)}><Download size={13} />Télécharger l’avatar</Button>
                  ) : null}
                </section>

                <Section number="05" title="Voix & enregistrement">
                  <div className="grid min-w-0 gap-3 [&>*]:min-w-0">
                    <Field label="Langue">
                      <Select value={form.language} onChange={(event) => set('language', event.target.value)}>{choices(LANGUAGES)}</Select>
                      {form.language === 'custom' ? <Input className="mt-2" required maxLength={100} value={form.languageDetails} onChange={(event) => set('languageDetails', event.target.value)} placeholder="Préciser la langue ou l’accent" /> : null}
                    </Field>
                    <Field label="Style de voix">
                      <Select value={form.voiceStyle} onChange={(event) => set('voiceStyle', event.target.value)}>{choices(VOICES)}</Select>
                      {form.voiceStyle === 'custom' ? <Input className="mt-2" required maxLength={240} value={form.voiceDetails} onChange={(event) => set('voiceDetails', event.target.value)} placeholder="Préciser le style de voix" /> : null}
                    </Field>
                  </div>
                  <div className="min-w-0 rounded-xl border border-ink-200 bg-ink-50/60 p-3">
                    <h4 id="avatar-recorder-title" className="text-xs font-bold text-ink-900">Enregistrer ma voix</h4>
                    {recording ? (
                      <Button className="mt-2 w-full justify-center" type="button" variant="danger" onClick={stopRecording}><Square size={14} />Arrêter</Button>
                    ) : voiceSample ? (
                      <div className="mt-3 grid min-w-0 grid-cols-4 items-center gap-2">
                        <audio className="col-span-2 min-w-0 w-full" style={{ width: '100%', minWidth: 0 }} controls src={voiceSample.url} aria-label="Écouter l’enregistrement vocal" />
                        <Button className="col-span-1 w-full justify-center px-2" type="button" size="sm" variant="outline" disabled={generate.busy || requestingMic} title="Réenregistrer" aria-label="Réenregistrer" onClick={() => void startRecording()}>
                          <Mic size={14} />
                        </Button>
                        <Button className="col-span-1 w-full justify-center px-2" type="button" size="sm" variant="ghost" title="Supprimer l’enregistrement" aria-label="Supprimer l’enregistrement" onClick={clearVoiceSample}>
                          <Trash2 size={14} />
                        </Button>
                      </div>
                    ) : (
                      <Button className="mt-2 w-full justify-center" type="button" variant="outline" disabled={generate.busy || requestingMic} onClick={() => void startRecording()}>
                        {requestingMic ? <Loader2 size={14} className="animate-spin" /> : <Mic size={14} />}
                        {requestingMic ? 'Connexion au microphone…' : 'Démarrer l’enregistrement'}
                      </Button>
                    )}
                    <ErrorLine error={recordingError} />
                  </div>
                </Section>

                <section className="min-w-0 space-y-3 rounded-2xl border border-ink-200 bg-white p-4 sm:p-5" aria-label="Actions de l’avatar">
                  <Button className="w-full justify-center uppercase" type="submit" disabled={!ready || recording || requestingMic || generate.busy}>
                    {generate.busy ? <Loader2 size={15} className="animate-spin" /> : <Sparkles size={15} />}
                    {generate.busy ? 'Génération de l’avatar…' : 'Générer l’avatar'}
                  </Button>
                  <Button className="w-full justify-center uppercase" type="button" variant="outline" disabled={generate.busy} onClick={saveSpecifications}>
                    {savedAt ? <Check size={15} /> : <Save size={15} />}
                    Enregistrer les spécifications
                  </Button>
                  {savedAt ? <p className="text-center text-xs text-ink-500">Enregistré le {formatDate(savedAt)}</p> : null}
                  <ErrorLine error={generate.error} />
                  <ErrorLine error={saveError} />
                  <ErrorLine error={passportError} />
                  {history?.some((item) => item.id === generatedAvatarId && item.status === 'completed') ? <Button className="w-full justify-center" type="button" variant="outline" disabled={passportBusy} onClick={() => void validateAvatarAndCreatePassport()}>
                    {passportBusy ? <Loader2 size={15} className="animate-spin" /> : <Check size={15} />}
                    {passportBusy ? 'Création du passeport…' : 'Valider l’avatar et créer le passeport'}
                  </Button> : null}
                </section>
              </div>
            </aside>
          </div>
        </form>
      </Panel>

      {historyError ? <Alert tone="danger">{historyError}</Alert> : null}
      <Panel title="Historique des avatars">
        {history === null ? <div className="p-5"><LoadingRows count={2} /></div> : history.length ? (
          <div className="st-photo-list p-5">
            {history.map((item) => (
              <article key={item.id} className="st-photo cursor-pointer" onClick={() => selectAvatar(item)}>
                <header><b>{item.status === 'failed' ? 'Avatar non généré' : 'Avatar IA'}</b><small>{formatDate(item.createdAt)}</small></header>
                {item.error ? <Alert tone="danger">{item.error}</Alert> : null}
                {item.assets[0] ? (
                  <>
                    <div className="flex min-h-64 items-center justify-center overflow-hidden rounded-xl bg-ink-50 p-3 sm:min-h-96">
                      <img src={item.assets[0].url} alt="Avatar généré" className="max-h-[520px] max-w-full rounded-lg object-contain" />
                    </div>
                    <Button size="sm" variant="outline" onClick={() => void downloadAvatar(item.assets[0])}><Download size={13} />Télécharger</Button>
                  </>
                ) : null}
              </article>
            ))}
          </div>
        ) : <EmptyBox icon={<UserRound size={20} />} title="Aucun avatar généré" text="Vos avatars générés apparaîtront ici." />}
      </Panel>
    </div>
  )
}
