// Ajoute à src/i18n/en.json les traductions de l'expérience par secteur (src/sectors). N'écrase jamais une traduction existante :
// un conflit est signalé et doit être corrigé dans la configuration du secteur.
import { readFileSync, writeFileSync } from 'node:fs'
import { sectorExperiencePairs } from '../src/sectors/index.ts'

const file = new URL('../src/i18n/en.json', import.meta.url)
const data = JSON.parse(readFileSync(file, 'utf8'))
let added = 0
const conflicts = []
for (const [fr, en] of sectorExperiencePairs()) {
  if (data.phrases[fr] === undefined) { data.phrases[fr] = en; added++ }
  else if (data.phrases[fr] !== en) conflicts.push(`${fr}\n   existant : ${data.phrases[fr]}\n   secteur  : ${en}`)
}
writeFileSync(file, `${JSON.stringify(data, null, 1)}\n`)
console.log(`${added} traduction(s) ajoutée(s).`)
if (conflicts.length) { console.log(`${conflicts.length} conflit(s) :\n${conflicts.join('\n')}`); process.exit(1) }
