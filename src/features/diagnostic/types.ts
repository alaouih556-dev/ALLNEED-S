/* Diagnostic 360° en 20 questions : mêmes noms que backend/diagnostic. */
export type Kind = 'internal' | 'opportunity' | 'threat'
export type FindingType = 'strength' | 'weakness' | 'improvement' | 'opportunity' | 'threat' | 'watch'
export type Priority = 'critique' | 'haute' | 'moyenne' | 'faible'
type Tone = 'neutral' | 'brand' | 'success' | 'warning' | 'danger' | 'info'

export interface ClientQuestion { id: string; number: number; question: string; help: string; options: string[] }
export interface ClientStep { id: number; title: string; questions: ClientQuestion[] }
export type Choices = Record<string, { choice: number; comment: string; completed: boolean }>
export interface ClientDiagnostic {
  legacy: boolean; sector: string; canAnswer: boolean; reportReady: boolean; submittedAt: string | null; savedAt: string | null
  questionnaire: { steps: ClientStep[]; total: number } | null; answers: Choices; i18n: Record<string, string>
}

export interface Measure { pct: number | null; level: string; answered: number; total: number }
export interface DomainScore { id: number; title: string; maturity: Measure; opportunity: Measure; threat: Measure }
export interface Scores { maturity: Measure; opportunity: Measure; threat: Measure; domains: DomainScore[]; answered: number; total: number; complete: boolean }
export interface Results { self: Scores; final: Scores | null; stage: 'none' | 'draft' | 'validated' }

interface Named { id: string; name: string }
export interface Finding { key: string; type: FindingType; kind: Kind; domain: number; title: string; score: number; level: string; evidence: string; impact: string; action: string; departments: Named[] }
export interface Recommendation {
  key: string; title: string; type: FindingType; domain: number; finding: string; problem: string; priority: Priority; focus: boolean; benefit: string; description: string
  departments: Named[]; services: { poleId: string; name: string }[]; missions: { id: string; title: string }[]; durationDays: number | null; top: boolean
}
export interface ReportV2 {
  version: 2; status: 'draft' | 'validated'; questionnaireVersion: number
  info: { company: string; client: string; sector: string; date: string; assessedAt: string; commercial: string }
  overall: Scores & { index: number | null; level: string; unknown: { key: string; domain: number; title: string }[]; summary: string }
  domains: DomainScore[]; findings: Finding[]; recommendations: Recommendation[]; removed?: Recommendation[]
  offers: { code: string; name: string; summary: string; departments: Named[]; covers: number; needed: number }[]
  conclusion: string; validatedAt?: string; validatedByName?: string
}

export interface AssessedAnswer { answer: string; metrics: string; observation: string; focus: boolean; score: number | null; justification: string; scoredByName?: string; scoredAt?: string }
export interface ScoreChange { question: string; client: number; from: number; to: number; justification: string; byName: string; at: string }
export interface Evidence { id: string; question: string; name: string; kind: string; mime: string; size: number; uploadedByName: string; createdAt: string }

export const FINDING: Record<FindingType, { label: string; plural: string; tone: Tone }> = {
  strength: { label: 'Force', plural: 'Forces', tone: 'success' },
  weakness: { label: 'Faiblesse', plural: 'Faiblesses', tone: 'danger' },
  improvement: { label: 'Axe d’amélioration', plural: 'Axes d’amélioration', tone: 'warning' },
  opportunity: { label: 'Opportunité', plural: 'Opportunités', tone: 'info' },
  threat: { label: 'Menace', plural: 'Menaces', tone: 'warning' },
  watch: { label: 'Point à surveiller', plural: 'Points à surveiller', tone: 'neutral' },
}
export const PRIORITY: Record<Priority, { label: string; tone: Tone }> = {
  critique: { label: 'Critique', tone: 'danger' }, haute: { label: 'Haute', tone: 'warning' }, moyenne: { label: 'Moyenne', tone: 'brand' }, faible: { label: 'Faible', tone: 'neutral' },
}
export const KIND_LABEL: Record<Kind, string> = { internal: 'Fonctionnement interne', opportunity: 'Opportunité externe', threat: 'Menace externe' }
export const percent = (m: Measure | undefined) => (!m || m.pct === null ? '—' : `${m.pct} %`)
export const DONT_KNOW = 'Je ne sais pas'
