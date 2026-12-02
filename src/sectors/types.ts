import type { LucideIcon } from 'lucide-react'
import type { Bilingual, SectorSlug } from '@/lib/sectors'

/**
 * Contenu propre à chaque secteur (page d'accueil personnalisée et questions « Faire le point gratuitement »).
 * Le contenu est séparé des composants : ajouter un secteur = ajouter un fichier de configuration.
 * Le français est la langue source affichée ; l'anglais est servi par `src/i18n/en.json`
 * (synchronisé par `npm run i18n:sectors`, vérifié par `npm run test:sectors`).
 *
 * Règle éditoriale : aucun chiffre inventé, aucun faux témoignage. Les « exemples » décrivent des situations types,
 * pas des clients réels.
 */
export type AssessmentChoice = { value: string; label: Bilingual }
export type AssessmentQuestion = {
  /** Identifiant stable, enregistré avec la réponse. */
  id: string
  kind: 'single' | 'multi'
  label: Bilingual
  help?: Bilingual
  options: AssessmentChoice[]
  required?: boolean
}

export type SectorExperience = {
  slug: SectorSlug
  /** Couleur d'accent de l'illustration du secteur. */
  accent: string
  hero: { eyebrow: Bilingual; title: Bilingual; highlight: Bilingual; lead: Bilingual }
  /** À qui s'adresse l'accompagnement (types de structures). */
  audience: Bilingual[]
  challenges: { title: Bilingual; items: { title: Bilingual; detail: Bilingual }[] }
  services: { title: Bilingual; lead: Bilingual; items: { icon: LucideIcon; title: Bilingual; detail: Bilingual }[] }
  benefits: { title: Bilingual; items: { title: Bilingual; detail: Bilingual }[] }
  /** Situations types (illustratives), jamais présentées comme des clients réels. */
  examples: { context: Bilingual; situation: Bilingual; approach: Bilingual }[]
  /** Question d'auto-évaluation propre au secteur pour chacun des 5 axes du diagnostic. */
  axes: [Bilingual, Bilingual, Bilingual, Bilingual, Bilingual]
  conversion: { title: Bilingual; lead: Bilingual }
  assessment: { intro: Bilingual; questions: AssessmentQuestion[] }
}

export const b = (fr: string, en: string): Bilingual => ({ fr, en })
export const opt = (value: string, fr: string, en: string): AssessmentChoice => ({ value, label: b(fr, en) })
