// Vérifie la configuration des 9 secteurs : alignement API, traductions, pages et données de l'univers.
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { SECTOR_CATALOG } from '../backend/sectors.mjs'
import { BUILT } from '../backend/diagnostic/registry.mjs'
import { SECTORS_CONFIG, SECTOR_SLUGS, getSector } from '../src/lib/sectors.ts'
import { SECTOR_PAGES, SECTOR_PAGE_TRANSLATIONS } from '../src/data/sector-pages.ts'
import { UNIVERS_COMPANIES } from '../src/data/univers.ts'
import { EXPERIENCES, assessmentFor, sectorExperiencePairs } from '../src/sectors/index.ts'

const { phrases } = JSON.parse(readFileSync(new URL('../src/i18n/en.json', import.meta.url), 'utf8'))

assert.equal(SECTORS_CONFIG.length, 9)
assert.deepEqual(SECTOR_CATALOG.map(({ slug, key, label }) => ({ slug, key, label })), SECTORS_CONFIG.map((s) => ({ slug: s.slug, key: s.key, label: s.label.fr })), 'API et frontend doivent déclarer les mêmes secteurs')
assert.equal(getSector('tourisme')?.slug, 'tourisme-hotellerie-restauration')
assert.equal(getSector('enseignement')?.slug, 'enseignement-prive')
assert.equal(getSector('inconnu'), null)
assert.deepEqual(SECTORS_CONFIG.map((s) => s.key).filter((k) => BUILT[k]?.length !== 20), [], 'chaque secteur a son questionnaire de 20 questions')
// Anciennes valeurs stockées : la clé « btp-immobilier » reste le secteur BTP, « services-artisanat » l'artisanat.
assert.equal(getSector('btp-immobilier')?.label.fr, 'BTP (aménagement / décoration / tapisserie)')
assert.equal(getSector('services-artisanat')?.label.fr, 'Artisanat & professions libérales')
assert.equal(getSector('immobilier')?.slug, 'immobilier')
assert.equal(getSector('animalerie-veterinaire')?.label.fr, 'Animalerie & vétérinaire')
assert.equal(getSector('sante')?.label.fr, 'Santé (médical / paramédical)')

const pairs = []
const collect = (value) => {
  if (!value || typeof value !== 'object') return
  if (typeof value.fr === 'string' && typeof value.en === 'string') { pairs.push([value.fr, value.en]); return }
  for (const item of Object.values(value)) if (typeof item === 'object') collect(item)
}
for (const sector of SECTORS_CONFIG) {
  assert.equal(sector.establishmentTypes.length, 3, sector.slug)
  assert.equal(new Set(sector.establishmentTypes.map((t) => t.value)).size, 3, sector.slug)
  const { icon: _icon, ...text } = sector
  collect(text)
  const page = SECTOR_PAGES[sector.slug]
  assert.ok(page?.headline && page.symptoms.length >= 3 && page.faq.length >= 2, `page ${sector.slug}`)
}
for (const [fr, en] of [...pairs, ...SECTOR_PAGE_TRANSLATIONS]) assert.equal(phrases[fr], en, `traduction manquante : ${fr}`)
for (const page of Object.values(SECTOR_PAGES)) {
  for (const text of [page.subtitle, page.question, page.signal, page.headline, page.tension, page.guardrail, ...page.symptoms, ...page.faq.flatMap((f) => [f.q, f.a])]) {
    assert.ok(phrases[text], `traduction manquante : ${text.slice(0, 60)}`)
  }
}

assert.equal(new Set(UNIVERS_COMPANIES.map((c) => c.id)).size, UNIVERS_COMPANIES.length)
for (const company of UNIVERS_COMPANIES) {
  assert.ok(SECTOR_SLUGS.includes(company.sector), company.id)
  assert.ok(company.description_fr && company.description_en, company.id)
  assert.ok(existsSync(new URL(`../public${company.logo}`, import.meta.url)), `logo manquant : ${company.logo}`)
}

/* Expérience par secteur : contenu propre à chaque secteur, questions spécifiques, traductions */
const ID = /^[a-z0-9][a-z0-9-]{0,39}$/
const questionSets = []
for (const sector of SECTORS_CONFIG) {
  const experience = EXPERIENCES[sector.slug]
  assert.ok(experience, `expérience manquante : ${sector.slug}`)
  assert.equal(experience.slug, sector.slug)
  assert.ok(experience.challenges.items.length >= 3 && experience.services.items.length >= 3 && experience.benefits.items.length >= 3 && experience.examples.length >= 2, `contenu incomplet : ${sector.slug}`)
  assert.equal(experience.axes.length, 5, sector.slug)
  const questions = assessmentFor(sector.key)
  assert.ok(questions.length >= 4, `questions insuffisantes : ${sector.slug}`)
  assert.ok(questions.filter((q) => q.required).length >= 3, `questions obligatoires : ${sector.slug}`)
  assert.equal(new Set(questions.map((q) => q.id)).size, questions.length, `identifiants en double : ${sector.slug}`)
  for (const question of questions) {
    assert.ok(ID.test(question.id), `${sector.slug}.${question.id}`)
    assert.ok(question.options.length >= 2 && question.options.length <= 10, `${sector.slug}.${question.id} options`)
    assert.equal(new Set(question.options.map((o) => o.value)).size, question.options.length, `${sector.slug}.${question.id} options en double`)
    assert.ok(question.options.every((o) => ID.test(o.value)), `${sector.slug}.${question.id} valeurs`)
  }
  questionSets.push(questions.map((q) => q.label.fr).join('|'))
}
assert.equal(new Set(questionSets).size, SECTORS_CONFIG.length, 'chaque secteur doit avoir ses propres questions')
assert.equal(new Set(Object.values(EXPERIENCES).map((e) => e.hero.title.fr)).size, SECTORS_CONFIG.length, 'chaque secteur doit avoir son propre message principal')
for (const [fr, en] of sectorExperiencePairs()) assert.equal(phrases[fr], en, `traduction manquante ou différente : ${fr}`)

console.log('OK secteurs: 9 secteurs · API alignée · pages · traductions · univers · expérience par secteur')
