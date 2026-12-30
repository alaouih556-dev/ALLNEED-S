/*
 * Traductions anglaises, dans le même ordre que le contenu français. Une ligne par question :
 * titre|question|réponse 1|…|réponse 5|question du commercial|impact|action
 * Une ligne « >activité|q=…|c=…|o=…;… » traduit la formulation propre à cette activité.
 */
import sante from './sante.mjs'
import commerce from './commerce.mjs'
import enseignement from './enseignement.mjs'
import tourisme from './tourisme.mjs'
import industrie from './industrie.mjs'
import btp from './btp.mjs'
import immobilier from './immobilier.mjs'
import artisanat from './artisanat.mjs'
import animalerie from './animalerie.mjs'

function parse(text) {
  const out = []
  for (const line of text.trim().split('\n')) {
    const cells = line.split('|')
    if (!line.startsWith('>')) { out.push([cells[0], cells[1], cells.slice(2, 7), cells[7], cells[8], cells[9], {}]); continue }
    out.at(-1)[6][cells[0].slice(1)] = Object.fromEntries(cells.slice(1).map((c) => [c[0], c[0] === 'o' ? c.slice(2).split(';') : c.slice(2)]))
  }
  return out
}
export default Object.fromEntries(Object.entries({ sante, 'commerce-distribution': commerce, enseignement, tourisme, 'industrie-production': industrie, 'btp-immobilier': btp, immobilier, 'services-artisanat': artisanat, 'animalerie-veterinaire': animalerie }).map(([sector, text]) => [sector, parse(text)]))
