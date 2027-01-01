import assert from 'node:assert/strict'
import { brandPackPdf, descriptionDocx, descriptionPdf, descriptionText, zipStore } from '../backend/studio-documents.mjs'
import { readFileSync } from 'node:fs'

const profile = { companyName: 'Casa Mar', organizationName: 'Organisation Test', sector: 'Caf\u00e9' }
const fields = [
  ['shortDescription', 'Description courte'], ['longDescription', 'Description longue'], ['presentation', "Pr\u00e9sentation de l'entreprise"],
  ['mission', 'Mission'], ['vision', 'Vision'], ['values', 'Valeurs'], ['usp', 'Proposition de valeur unique'], ['commercialStrategy', 'Strat\u00e9gie commerciale'],
  ['marketingPositioning', 'Positionnement marketing'], ['audienceAnalysis', 'Analyse du public cible'], ['slogan', 'Slogan'], ['seoDescription', 'Description SEO'], ['socialBio', 'Biographie r\u00e9seaux sociaux'],
]
const descriptions = Object.fromEntries(fields.map(([key], index) => [key, `Contenu fran\u00e7ais ${index + 1} : caf\u00e9, strat\u00e9gie, \u0153uvre et \u2014.`]))

const readStoredEntry = (archive, wanted) => {
  let offset = 0
  while (offset + 30 <= archive.length && archive.readUInt32LE(offset) === 0x04034b50) {
    const method = archive.readUInt16LE(offset + 8); const size = archive.readUInt32LE(offset + 18); const nameSize = archive.readUInt16LE(offset + 26); const extraSize = archive.readUInt16LE(offset + 28)
    const name = archive.subarray(offset + 30, offset + 30 + nameSize).toString('utf8'); const start = offset + 30 + nameSize + extraSize
    if (name === wanted) { assert.equal(method, 0, `${wanted} doit être stocké sans compression inattendue`); return archive.subarray(start, start + size).toString('utf8') }
    offset = start + size
  }
  throw new Error(`Entrée ZIP absente: ${wanted}`)
}

const assertXml = (source, fileName) => {
  assert.ok(source.startsWith('<?xml'), `${fileName} doit être XML UTF-8`)
  const stack = []; const tags = source.replace(/<!--[\s\S]*?-->/g, '').match(/<[^>]+>/g) || []
  for (const tag of tags) {
    if (/^<\?/.test(tag) || /^<!/.test(tag) || /\/>$/.test(tag)) continue
    const closing = /^<\//.test(tag); const match = tag.match(/^<\/?([\w:.-]+)/); assert.ok(match, `${fileName}: balise XML invalide ${tag}`)
    if (closing) assert.equal(stack.pop(), match[1], `${fileName}: balises XML non équilibrées`)
    else stack.push(match[1])
  }
  assert.deepEqual(stack, [], `${fileName}: XML non fermé`)
}

const winAnsiMap = { '\u20ac': 0x80, '\u201a': 0x82, '\u0192': 0x83, '\u201e': 0x84, '\u2026': 0x85, '\u2020': 0x86, '\u2021': 0x87, '\u02c6': 0x88, '\u2030': 0x89, '\u0160': 0x8a, '\u2039': 0x8b, '\u0152': 0x8c, '\u017d': 0x8e, '\u2018': 0x91, '\u2019': 0x92, '\u201c': 0x93, '\u201d': 0x94, '\u2022': 0x95, '\u2013': 0x96, '\u2014': 0x97, '\u02dc': 0x98, '\u2122': 0x99, '\u0161': 0x9a, '\u203a': 0x9b, '\u0153': 0x9c, '\u017e': 0x9e, '\u0178': 0x9f }
const winAnsiHex = (text) => Buffer.from([...text].map((char) => char.codePointAt(0) <= 0xff ? char.codePointAt(0) : (winAnsiMap[char] ?? 0x20))).toString('hex').toUpperCase()

const text = descriptionText(profile, fields, descriptions)
const pdf = descriptionPdf(profile, fields, descriptions)
const docx = descriptionDocx(profile, fields, descriptions)
assert.equal(pdf.subarray(0, 8).toString(), '%PDF-1.4')
assert.ok(pdf.toString('ascii').endsWith('%%EOF\n'), 'Footer PDF/EOF invalide')
assert.ok(pdf.toString('ascii').includes('\nxref\n') && pdf.toString('ascii').includes('\ntrailer\n'), 'Structure PDF invalide')
const objectCount = Number(pdf.toString('ascii').match(/xref\n0 (\d+)\n/)?.[1] || 0)
assert.ok(objectCount >= 7, 'PDF sans objets/pages suffisants')
assert.ok(!pdf.toString('ascii').includes('?'), 'Le PDF ne doit pas contenir de ? parasite')
for (const [key, title] of fields) {
  assert.ok(pdf.toString('ascii').includes(`<${winAnsiHex(title)}> Tj`), `Titre PDF absent: ${title}`)
  assert.ok(pdf.toString('ascii').includes(`BT 1 1 1 rg /F2 10 Tf`), `Style de bandeau absent: ${title}`)
  assert.ok(pdf.toString('ascii').includes(`<${winAnsiHex(descriptions[key])}> Tj`), `Bloc PDF absent: ${title}`)
}
assert.ok(text.includes('caf\u00e9'))
const docXml = readStoredEntry(docx, 'word/document.xml')
const contentTypesXml = readStoredEntry(docx, '[Content_Types].xml')
const docText = docXml.replace(/&apos;/g, "'").replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"')
const visibleDocText = docText.replace(/<[^>]*>/g, '')
assertXml(docXml, 'word/document.xml')
assertXml(contentTypesXml, '[Content_Types].xml')
for (const [, title] of fields) assert.ok(docText.includes(title), `Titre DOCX absent: ${title}`)
assert.ok(docText.includes('caf\u00e9') && docText.includes('\u0153uvre'), 'Accents DOCX absents')
assert.ok(!visibleDocText.includes('?'), 'Le DOCX ne doit pas contenir de ? parasite')
const logoPng = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=', 'base64')
const brand = brandPackPdf(profile, { palette: { primary: '#203748', secondary: '#E2D8CC', accent: '#1A688A', background: '#F9F8F6', text: '#1A202C' }, typography: { heading: 'Inter', body: 'Inter', hierarchy: 'Titres > textes' } }, logoPng, 'image/png', 1, 1)
const brandLatin = brand.toString('latin1'); const brandXref = brandLatin.indexOf('xref\n'); const brandStart = Number(brandLatin.match(/startxref\n(\d+)/)?.[1] || 0); const brandSize = Number(brandLatin.slice(brandXref).match(/^xref\n0 (\d+)\n/)?.[1] || 0)
assert.equal(brand.subarray(0, 5).toString(), '%PDF-', 'Pack identité sans en-tête PDF')
assert.ok(brandLatin.endsWith('%%EOF\n') && brandLatin.includes('/Count 4') && (brandLatin.match(/\/Type \/Page \/Parent/g) || []).length === 4, 'Pack identité doit contenir 4 pages')
assert.ok(brandXref >= 0 && brandStart === brandXref && brandSize > 0, 'xref Pack identité invalide')
for (const hex of ['#203748', '#1A688A']) assert.ok(brandLatin.includes(`<${winAnsiHex(hex)}> Tj`), `Palette PDF absente: ${hex}`)
assert.ok(!brandLatin.includes(`<${winAnsiHex('#2D3748')}> Tj`) && !brandLatin.includes(`<${winAnsiHex('#1A6B8A')}> Tj`), 'Ancienne palette dans le PDF')
for (let index = 1; index < brandSize; index += 1) { const line = brandLatin.slice(brandXref).split('\n')[index + 2]; const offset = Number(line?.slice(0, 10)); assert.ok(line?.includes(' n ') && brandLatin.startsWith(`${index} 0 obj`, offset), `objet PDF Pack invalide: ${index}`) }
const zip = zipStore({ 'pack-identite/card-front.html': '<html lang="fr"></html>', 'pack-identite/manifest.txt': 'logo choisi; palette; typographie' })
assert.equal(zip.readUInt32LE(0), 0x04034b50)
const ratioCheck = readFileSync(new URL('../src/features/studio/ModelsModule.tsx', import.meta.url), 'utf8')
assert.ok(ratioCheck.includes('ratio') && ratioCheck.includes('2:1'))
console.log('Descriptions PDF/DOCX: ZIP/XML valides, 13 titres, UTF-8 et absence de ?: OK')
