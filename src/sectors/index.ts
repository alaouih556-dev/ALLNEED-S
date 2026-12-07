/**
 * Configuration centrale de l'expérience par secteur.
 * - `src/lib/sectors.ts` : identité des secteurs (slug, clé en base, libellé, icône, types d'établissement).
 * - `src/sectors/<secteur>.ts` : contenu de la page d'accueil personnalisée et questions « Faire le point gratuitement ».
 * Ajouter un secteur : le déclarer dans `lib/sectors.ts` et `backend/sectors.mjs`, puis créer son fichier ici et l'ajouter à EXPERIENCES.
 */
import { SECTORS_CONFIG, getSector, type Bilingual, type SectorConfig, type SectorSlug } from '../lib/sectors.ts'
import { ANIMALERIE } from './animalerie.ts'
import { BTP } from './btp.ts'
import { COMMERCE } from './commerce.ts'
import { ENSEIGNEMENT } from './enseignement.ts'
import { IMMOBILIER } from './immobilier.ts'
import { INDUSTRIE } from './industrie.ts'
import { SANTE } from './sante.ts'
import { SERVICES } from './services.ts'
import { TOURISME } from './tourisme.ts'
import { b, type AssessmentQuestion, type SectorExperience } from './types.ts'

export type { AssessmentChoice, AssessmentQuestion, SectorExperience } from './types.ts'

export const EXPERIENCES: Record<SectorSlug, SectorExperience> = {
  sante: SANTE,
  'commerce-distribution': COMMERCE,
  'enseignement-prive': ENSEIGNEMENT,
  'tourisme-hotellerie-restauration': TOURISME,
  'industrie-production': INDUSTRIE,
  'btp-immobilier': BTP,
  immobilier: IMMOBILIER,
  'services-artisanat': SERVICES,
  'animalerie-veterinaire': ANIMALERIE,
}

/** Secteur + contenu, à partir d'un slug ou d'une clé stockée. */
export function getExperience(value: unknown): { sector: SectorConfig; experience: SectorExperience } | null {
  const sector = getSector(value)
  return sector ? { sector, experience: EXPERIENCES[sector.slug] } : null
}

export const assessmentFor = (value: unknown): AssessmentQuestion[] => getExperience(value)?.experience.assessment.questions ?? []

/** Textes communs de l'expérience secteur (écran de choix, sélecteur, inscription). */
export const SECTOR_UI = {
  gate: {
    eyebrow: b('Bienvenue chez ALLNEEDS', 'Welcome to ALLNEEDS'),
    title: b('Dans quel secteur exercez-vous ?', 'Which sector do you work in?'),
    lead: b('Choisissez votre secteur pour découvrir des services, des exemples et des questions pensés pour votre métier. Vous pourrez en changer à tout moment.', 'Choose your sector to discover services, examples and questions designed for your line of work. You can change it at any time.'),
    confirm: b('Continuer', 'Continue'),
    all: b('Voir tous les secteurs', 'See all sectors'),
    hint: b('Votre choix est mémorisé sur cet appareil.', 'Your choice is remembered on this device.'),
  },
  switcher: {
    label: b('Votre secteur', 'Your sector'),
    choose: b('Choisir mon secteur', 'Choose my sector'),
    allSectors: b('Tous les secteurs', 'All sectors'),
  },
  home: {
    audience: b('Pour qui', 'Who it’s for'),
    challenges: b('Vos défis', 'Your challenges'),
    services: b('Nos solutions', 'Our solutions'),
    benefits: b('Vos bénéfices', 'Your benefits'),
    examples: b('Exemples de situations', 'Example situations'),
    examplesLead: b('Des situations types que nous rencontrons dans votre secteur. Elles illustrent la démarche, elles ne décrivent pas des clients réels.', 'Typical situations we encounter in your sector. They illustrate our approach; they do not describe real clients.'),
    situation: b('Situation', 'Situation'),
    approach: b('Ce que nous travaillons', 'What we work on'),
    axes: b('Faites un premier point', 'Take a first look'),
    axesTitle: b('Cinq questions pour votre structure.', 'Five questions for your organisation.'),
    axesLead: b('Les cinq axes du diagnostic, formulés pour votre métier. Ils sont examinés ensemble lors du rendez-vous.', 'The five diagnostic axes, phrased for your line of work. We review them together during the meeting.'),
    cta: b('Faire le point gratuitement', 'Get a free review'),
    secondary: b('Comment le diagnostic se déroule', 'How the diagnostic works'),
    change: b('Changer de secteur', 'Change sector'),
  },
  assessment: {
    step: b('Questions sur votre activité', 'About your business'),
    title: b('Quelques questions sur votre activité', 'A few questions about your business'),
    required: b('Répondez aux questions marquées d’un astérisque.', 'Please answer the questions marked with an asterisk.'),
    recap: b('Réponses sur votre activité', 'Answers about your business'),
  },
}

/** Toutes les paires FR/EN de l'expérience secteur (synchronisées dans en.json, vérifiées par les tests). */
export function sectorExperiencePairs(): [string, string][] {
  const pairs: [string, string][] = []
  const walk = (value: unknown) => {
    if (!value || typeof value !== 'object') return
    const item = value as Partial<Bilingual>
    if (typeof item.fr === 'string' && typeof item.en === 'string') { pairs.push([item.fr, item.en]); return }
    for (const child of Object.values(value as Record<string, unknown>)) if (child && typeof child === 'object') walk(child)
  }
  for (const experience of Object.values(EXPERIENCES)) {
    const { services, ...rest } = experience
    walk(rest)
    walk({ title: services.title, lead: services.lead, items: services.items.map(({ title, detail }) => ({ title, detail })) })
  }
  walk(SECTOR_UI)
  return pairs
}

export const SECTOR_ORDER: SectorSlug[] = SECTORS_CONFIG.map((sector) => sector.slug)
