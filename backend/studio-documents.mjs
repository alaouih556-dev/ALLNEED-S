import { deflateSync, inflateSync } from 'node:zlib'

const xml = (value) => String(value ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;')
const safe = (value) => String(value ?? '').replace(/[\\/:*?"<>|]+/g, '-').slice(0, 100) || 'studio'
const crc32 = (buffer) => { let crc = 0xffffffff; for (const byte of buffer) { crc ^= byte; for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1)) } return (crc ^ 0xffffffff) >>> 0 }

// Normalize values that arrived after an accidental UTF-8 -> Windows-1252 decode.
const repairUtf8 = (value) => {
  let text = String(value ?? '')
  for (let attempt = 0; attempt < 2 && /[\u00c3\u00c2\u00e2\u00f0]/.test(text); attempt += 1) {
    const repaired = Buffer.from(text, 'latin1').toString('utf8')
    if (repaired === text || repaired.includes('\ufffd')) break
    text = repaired
  }
  return text
}

const SECTION_NAMES = {
  shortDescription: 'Description courte',
  longDescription: 'Description longue',
  presentation: "Présentation de l'entreprise",
  mission: 'Mission',
  vision: 'Vision',
  values: 'Valeurs',
  usp: 'Proposition de valeur unique',
  commercialStrategy: 'Stratégie commerciale',
  marketingPositioning: 'Positionnement marketing',
  audienceAnalysis: 'Analyse du public cible',
  slogan: 'Slogan',
  seoDescription: 'Description SEO',
  socialBio: 'Biographie réseaux sociaux',
}
const colors = ['1769AA', 'C9962C', '719B78', '243B64', 'E16B55', '6C5B7B', '087F8C', 'A34A4A', '4E7D5A', '8A5A2B', '3B5B92', 'B05A3C', '5C6F82']
const sections = (fields, descriptions) => fields
  .filter(([key]) => String(descriptions?.[key] ?? '').trim())
  .map(([key], index) => ({ key, label: SECTION_NAMES[key] || repairUtf8(fields.find(([candidate]) => candidate === key)?.[1] || key), value: repairUtf8(descriptions[key]), color: colors[index % colors.length] }))

export function descriptionText(profile, fields, descriptions) {
  const company = repairUtf8(profile.companyName || '\u2014')
  const organisation = repairUtf8(profile.organizationName || profile.companyName || '\u2014')
  const sector = repairUtf8(profile.sector || '\u2014')
  return [`ALLNEEDS \u00b7 Descriptions IA`, `Organisation : ${organisation}`, `Entreprise : ${company}`, `Secteur : ${sector}`, '', ...sections(fields, descriptions).map(({ label, value }) => `${label}\n${value}`)].join('\n\n')
}

// PDF Type1 WinAnsi covers French accents and typographic punctuation. Unsupported
// symbols (for example emoji) are omitted as spaces, never replaced by a question mark.
const winAnsiMap = new Map(Object.entries({
  '\u20ac': 0x80, '\u201a': 0x82, '\u0192': 0x83, '\u201e': 0x84, '\u2026': 0x85, '\u2020': 0x86, '\u2021': 0x87, '\u02c6': 0x88, '\u2030': 0x89, '\u0160': 0x8a, '\u2039': 0x8b, '\u0152': 0x8c, '\u017d': 0x8e,
  '\u2018': 0x91, '\u2019': 0x92, '\u201c': 0x93, '\u201d': 0x94, '\u2022': 0x95, '\u2013': 0x96, '\u2014': 0x97, '\u02dc': 0x98, '\u2122': 0x99, '\u0161': 0x9a, '\u203a': 0x9b, '\u0153': 0x9c, '\u017e': 0x9e, '\u0178': 0x9f,
}))
const winAnsiBytes = (value) => [...repairUtf8(value)].map((char) => { const code = char.codePointAt(0); return code <= 0xff ? code : (winAnsiMap.get(char) ?? 0x20) })
const winAnsi = (value) => Buffer.from(winAnsiBytes(value)).toString('hex').toUpperCase()
const pdfText = (value, font = 'F1', size = 9) => `/${font} ${size} Tf <${winAnsi(value)}> Tj`
const pdfTextAt = (value, x, y, { font = 'F1', size = 9, color = '0.15 0.18 0.22' } = {}) => {
  let text = repairUtf8(value).replace(/[�]/g, '').replace(/\s+/g, ' ').trim()
  if (/boulevard/i.test(text)) text = text.replace(/\s*·\s*/g, ', ').replace(/\b(De|La|Du|Le|Des|Et)\b/g, (word) => word.toLowerCase())
  return `BT ${color} rg /${font} ${size} Tf ${x} ${y} Td <${winAnsi(text)}> Tj ET`
}
const assemblePdf = (objects) => {
  const chunks = [Buffer.from('%PDF-1.4\n')]; const offsets = [0]; let length = chunks[0].length
  objects.forEach((object, index) => { const head = Buffer.from(`${index + 1} 0 obj\n`); const body = Buffer.isBuffer(object) ? object : Buffer.from(object); offsets[index + 1] = length; const tail = Buffer.from('\nendobj\n'); chunks.push(head, body, tail); length += head.length + body.length + tail.length })
  const xref = Buffer.from(`xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.slice(1).map((offset) => `${String(offset).padStart(10, '0')} 00000 n `).join('\n')}\ntrailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${length}\n%%EOF\n`)
  return Buffer.concat([...chunks, xref])
}
const wrap = (value, max) => repairUtf8(value).split(/\r?\n/).flatMap((line) => { const words = line.split(/\s+/).filter(Boolean); const result = []; let current = ''; for (const word of words) { const next = current ? `${current} ${word}` : word; if (next.length > max && current) { result.push(current); current = word } else current = next } if (current || !result.length) result.push(current); return result })

export function descriptionPdf(profile, fields, descriptions) {
  const cards = sections(fields, descriptions); const pages = []; let commands; let y; let pageNumber = 1
  const startPage = () => {
    commands = ['q', '0.94 0.96 0.98 rg', '0 0 595 842 re', 'f', 'Q', '0.118 0.165 0.471 rg', '0 800 595 42 re', 'f', pdfTextAt('ALLNEEDS \u00b7 Descriptions IA', 50, 813, { font: 'F2', size: 18, color: '1 1 1' }), pdfTextAt(`Organisation : ${profile.organizationName || profile.companyName || '\u2014'}`, 50, 780), pdfTextAt(`Entreprise : ${profile.companyName || '\u2014'}`, 50, 766), pdfTextAt(`Secteur : ${profile.sector || '\u2014'}`, 50, 752)]
    y = 725
  }
  const finishPage = () => { commands.push(pdfTextAt(`Page ${pageNumber}`, 500, 25, { size: 8, color: '0.35 0.39 0.45' })); pages.push(commands.join('\n')); pageNumber += 1 }
  startPage()
  for (const card of cards) {
    const body = wrap(card.value, 86); const height = 34 + body.length * 13
    if (y - height < 45) { finishPage(); startPage() }
    commands.push('q', '0.96 0.97 0.98 rg', `50 ${y - height} 495 ${height} re`, 'f', `${parseInt(card.color.slice(0, 2), 16) / 255} ${parseInt(card.color.slice(2, 4), 16) / 255} ${parseInt(card.color.slice(4, 6), 16) / 255} rg`, `50 ${y - 26} 495 26 re`, 'f', 'Q', pdfTextAt(card.label, 62, y - 18, { font: 'F2', size: 10, color: '1 1 1' }))
    let bodyY = y - 45
    for (const line of body) { commands.push(pdfTextAt(line, 62, bodyY)); bodyY -= 13 }
    y -= height + 12
  }
  finishPage()
  const objects = ['<< /Type /Catalog /Pages 2 0 R >>', `<< /Type /Pages /Kids [${pages.map((_, i) => `${5 + i * 2} 0 R`).join(' ')}] /Count ${pages.length} >>`, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>', '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>']
  for (const page of pages) { const content = Buffer.from(page, 'ascii'); const contentNumber = objects.length + 2; objects.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${contentNumber} 0 R >>`); objects.push(Buffer.concat([Buffer.from(`<< /Length ${content.length} >>\nstream\n`), content, Buffer.from('\nendstream')])) }
  return assemblePdf(objects)
}

const pngLogo = (buffer) => {
  if (!buffer || buffer.subarray(0, 8).compare(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])) !== 0) return null
  let offset = 8; let width = 0; let height = 0; let type = 0; const chunks = []; let palette = null
  while (offset + 8 <= buffer.length) { const size = buffer.readUInt32BE(offset); const name = buffer.toString('ascii', offset + 4, offset + 8); const data = buffer.subarray(offset + 8, offset + 8 + size); offset += 12 + size; if (name === 'IHDR') { width = data.readUInt32BE(0); height = data.readUInt32BE(4); type = data[9] } else if (name === 'IDAT') chunks.push(data); else if (name === 'PLTE') palette = data; else if (name === 'IEND') break }
  if (!width || !height || ![2, 3, 4, 6].includes(type)) return null
  const channels = type === 6 ? 4 : type === 2 ? 3 : type === 4 ? 2 : 1; const stride = width * channels; const raw = inflateSync(Buffer.concat(chunks)); const pixels = Buffer.alloc(width * height * 3); let sourceOffset = 0; let previous = Buffer.alloc(stride)
  const paeth = (a, b, c) => { const p = a + b - c; const pa = Math.abs(p - a); const pb = Math.abs(p - b); const pc = Math.abs(p - c); return pa <= pb && pa <= pc ? a : pb <= pc ? b : c }
  for (let row = 0; row < height; row += 1) { const filter = raw[sourceOffset++]; const current = Buffer.alloc(stride); for (let x = 0; x < stride; x += 1) { const left = x >= channels ? current[x - channels] : 0; const up = previous[x] || 0; const upperLeft = x >= channels ? previous[x - channels] || 0 : 0; const value = raw[sourceOffset++]; current[x] = (value + (filter === 1 ? left : filter === 2 ? up : filter === 3 ? Math.floor((left + up) / 2) : filter === 4 ? paeth(left, up, upperLeft) : 0)) & 255 } for (let x = 0; x < width; x += 1) { const source = x * channels; const target = (row * width + x) * 3; if (type === 3 && palette) { const color = current[source] * 3; pixels[target] = palette[color] || 0; pixels[target + 1] = palette[color + 1] || 0; pixels[target + 2] = palette[color + 2] || 0 } else if (type === 4) { pixels[target] = current[source]; pixels[target + 1] = current[source]; pixels[target + 2] = current[source] } else { pixels[target] = current[source]; pixels[target + 1] = current[source + 1]; pixels[target + 2] = current[source + 2] } } previous = current }
  return { width, height, data: deflateSync(pixels), filter: 'FlateDecode' }
}

const jpegLogo = (buffer, mime, width, height) => mime === 'image/jpeg' && buffer ? { width: width || 1024, height: height || 1024, data: buffer, filter: 'DCTDecode' } : null
const brandImage = (buffer, mime, width, height) => pngLogo(buffer) || jpegLogo(buffer, mime, width, height)

export function brandPdf(profile, brand, logoBuffer = null, logoMime = null, logoWidth = null, logoHeight = null) {
  const palette = brand?.palette || {}; const typography = brand?.typography || {}; const logo = brandImage(logoBuffer, logoMime, logoWidth, logoHeight)
  const commands = ['q', '0.95 0.96 0.98 rg', '0 0 595 842 re', 'f', 'Q', '0.118 0.165 0.471 rg', '0 790 595 52 re', 'f', pdfTextAt('ALLNEEDS · Charte graphique', 42, 812, { font: 'F2', size: 20, color: '1 1 1' }), pdfTextAt(repairUtf8(profile.companyName || 'Entreprise'), 42, 768, { font: 'F2', size: 15, color: '0.118 0.165 0.471' }), pdfTextAt(`Secteur : ${repairUtf8(profile.sector || '—')}`, 42, 746), 'q', '1 1 1 rg', '42 555 180 160 re', 'f', '0.85 0.87 0.91 RG', '42 555 180 160 re', 'S', 'Q']
  if (logo) commands.push('q', '150 0 0 130 57 570 cm', '/Im1 Do', 'Q')
  else commands.push(pdfTextAt('Logo officiel', 82, 632, { font: 'F2', size: 12, color: '0.35 0.39 0.45' }), pdfTextAt('non disponible', 78, 612, { size: 9, color: '0.35 0.39 0.45' }))
  const swatches = [['Principale', palette.primary], ['Secondaire', palette.secondary], ['Accent', palette.accent], ['Fond', palette.background], ['Texte', palette.text]]
  swatches.forEach(([label, value], index) => { const x = 260 + (index % 3) * 105; const y = 650 - Math.floor(index / 3) * 105; const hex = String(value || '#000000').toUpperCase(); const color = hex.replace('#', '').match(/../g).map((part) => (parseInt(part, 16) / 255).toFixed(3)).join(' '); commands.push(`${color} rg`, `${x} ${y} 76 58 re`, 'f', pdfTextAt(label, x, y - 14, { font: 'F2', size: 8, color: '0.12 0.14 0.22' }), pdfTextAt(hex, x, y - 30, { size: 8, color: '0.12 0.14 0.22' })) })
  commands.push(pdfTextAt('Typographie', 42, 520, { font: 'F2', size: 14, color: '0.118 0.165 0.471' }), pdfTextAt(`Titres : ${repairUtf8(typography.heading || '—')}`, 42, 494, { font: 'F2', size: 10 }), pdfTextAt(`Textes : ${repairUtf8(typography.body || '—')}`, 42, 474), pdfTextAt('Hiérarchie typographique', 42, 438, { font: 'F2', size: 12, color: '0.118 0.165 0.471' }))
  wrap(typography.hierarchy || 'Hiérarchie non renseignée', 88).forEach((line, index) => commands.push(pdfTextAt(line, 42, 414 - index * 14)))
  commands.push('q', '1 1 1 rg', '42 120 511 220 re', 'f', '0.82 0.84 0.9 RG', '42 120 511 220 re', 'S', 'Q', pdfTextAt('Aperçu de marque', 62, 316, { font: 'F2', size: 13, color: '0.118 0.165 0.471' }), pdfTextAt(profile.companyName || 'Votre entreprise', 62, 270, { font: 'F2', size: 22, color: '0.118 0.165 0.471' }), pdfTextAt(profile.descriptions?.slogan || profile.descriptions?.shortDescription || 'Votre message de marque', 62, 238, { size: 11, color: '0.15 0.18 0.22' }), pdfTextAt('Palette, typographies et ton réunis dans une même identité.', 62, 190, { size: 9, color: '0.35 0.39 0.45' }), pdfTextAt('Page 1', 505, 28, { size: 8, color: '0.35 0.39 0.45' }))
  const objects = ['<< /Type /Catalog /Pages 2 0 R >>', '<< /Type /Pages /Kids [5 0 R] /Count 1 >>', '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>', '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>']
  if (logo) objects.push(Buffer.concat([Buffer.from(`<< /Type /XObject /Subtype /Image /Width ${logo.width} /Height ${logo.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /${logo.filter} /Length ${logo.data.length} >>\nstream\n`), logo.data, Buffer.from('\nendstream')]))
  const imageRef = logo ? 5 : null; const pageRef = logo ? 6 : 5; const contentRef = logo ? 7 : 6
  objects.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R /F2 4 0 R >>${logo ? ` /XObject << /Im1 ${imageRef} 0 R >>` : ''} >> /Contents ${contentRef} 0 R >>`)
  const stream = Buffer.from(commands.join('\n'), 'ascii'); objects.push(Buffer.concat([Buffer.from(`<< /Length ${stream.length} >>\nstream\n`), stream, Buffer.from('\nendstream')]))
  return assemblePdf(objects)
}

const titleCase = (value) => repairUtf8(value).trim().replace(/\s+/g, ' ').toLocaleLowerCase('fr-FR').replace(/(^|[\s'’-])\p{L}/gu, (match) => match.toUpperCase())
const cleanPresentation = (value, fallback) => repairUtf8(value || fallback).replace(/[�]/g, '').replace(/\s+/g, ' ').trim()
const pdfPageHeader = (title, subtitle) => ['q', '0.118 0.165 0.471 rg', '0 790 595 52 re', 'f', pdfTextAt(String(title).replace(/^ALLNEEDS\s*[·.]?\s*/i, ''), 42, 812, { font: 'F2', size: 19, color: '1 1 1' }), pdfTextAt(subtitle, 42, 768, { font: 'F2', size: 14, color: '0.118 0.165 0.471' })]

export function brandPackPdf(profile, brand, logoBuffer = null, logoMime = null, logoWidth = null, logoHeight = null) {
  const palette = brand?.palette || {}; const typography = brand?.typography || {}; const logo = brandImage(logoBuffer, logoMime, logoWidth, logoHeight)
  const company = repairUtf8(profile.companyName || 'Entreprise'); const sector = repairUtf8(profile.sector || '—'); const city = titleCase(profile.city || ''); const address = titleCase(profile.address || ''); const contact = titleCase(profile.contactName || '')
  const swatches = [['Principale', palette.primary], ['Secondaire', palette.secondary], ['Accent', palette.accent], ['Fond', palette.background], ['Texte', palette.text]]
  const logoCommands = (x, y, size = 120) => logo ? ['q', `${size} 0 0 ${size} ${x} ${y} cm`, '/Im1 Do', 'Q'] : [pdfTextAt('Logo officiel', x + 18, y + size / 2, { font: 'F2', size: 11, color: '0.35 0.39 0.45' })]
  const pageOne = [...pdfPageHeader('ALLNEEDS · Charte graphique', company), pdfTextAt(`Secteur : ${sector}`, 42, 746), 'q', '1 1 1 rg', '42 555 180 160 re', 'f', '0.85 0.87 0.91 RG', '42 555 180 160 re', 'S', 'Q', ...logoCommands(72, 575, 120)]
  swatches.forEach(([label, value], index) => { const x = 260 + (index % 3) * 105; const y = 650 - Math.floor(index / 3) * 105; const hex = String(value || '#000000').toUpperCase(); const color = hex.replace('#', '').match(/../g).map((part) => (parseInt(part, 16) / 255).toFixed(3)).join(' '); pageOne.push(`${color} rg`, `${x} ${y} 76 58 re`, 'f', pdfTextAt(label, x, y - 14, { font: 'F2', size: 8 }), pdfTextAt(hex, x, y - 30, { size: 8 })) })
  pageOne.push(pdfTextAt('Typographie', 42, 520, { font: 'F2', size: 14, color: '0.118 0.165 0.471' }), pdfTextAt(`Titres : ${repairUtf8(typography.heading || '—')}`, 42, 494, { font: 'F2', size: 10 }), pdfTextAt(`Textes : ${repairUtf8(typography.body || '—')}`, 42, 474), pdfTextAt('Hiérarchie typographique', 42, 438, { font: 'F2', size: 12, color: '0.118 0.165 0.471' })); wrap(typography.hierarchy || 'Hiérarchie non renseignée', 88).forEach((line, index) => pageOne.push(pdfTextAt(line, 42, 414 - index * 14))); pageOne.push('q', '1 1 1 rg', '42 120 511 220 re', 'f', '0.82 0.84 0.9 RG', '42 120 511 220 re', 'S', 'Q', pdfTextAt('Aperçu de marque', 62, 316, { font: 'F2', size: 13, color: '0.118 0.165 0.471' }), pdfTextAt(company, 62, 270, { font: 'F2', size: 22, color: '0.118 0.165 0.471' }), pdfTextAt(profile.descriptions?.slogan || profile.descriptions?.shortDescription || 'Votre message de marque', 62, 238), pdfTextAt('Palette, typographies et ton réunis dans une même identité.', 62, 190, { size: 9, color: '0.35 0.39 0.45' }))
  const pageTwo = [...pdfPageHeader('Carte de visite · recto + verso', company), 'q', '1 1 1 rg', '42 470 511 230 re', 'f', '0.82 0.84 0.9 RG', '42 470 511 230 re', 'S', 'Q', ...logoCommands(65, 525, 110), pdfTextAt(company, 205, 632, { font: 'F2', size: 22, color: '0.118 0.165 0.471' }), pdfTextAt(sector, 205, 606), 'q', '0.118 0.165 0.471 rg', '42 180 511 230 re', 'f', 'Q', pdfTextAt('VERSO', 65, 370, { font: 'F2', size: 10, color: '1 1 1' }), pdfTextAt(contact || company, 65, 330, { font: 'F2', size: 16, color: '1 1 1' }), pdfTextAt([address, city, profile.phone, profile.email].filter(Boolean).join(' · '), 65, 300, { color: '1 1 1' })]
  const pageThree = [...pdfPageHeader('Papier à en-tête', company), ...logoCommands(48, 625, 95), pdfTextAt(company, 165, 690, { font: 'F2', size: 22, color: '0.118 0.165 0.471' }), pdfTextAt([address, city, profile.phone, profile.email, profile.websiteUrl].filter(Boolean).join(' · '), 165, 660, { size: 9 }), '0.82 0.84 0.9 RG', '42 610 m', '553 610 l', 'S', pdfTextAt('Titre du document', 62, 545, { font: 'F2', size: 18, color: '0.118 0.165 0.471' }), pdfTextAt('Votre contenu commence ici, avec une hiérarchie claire et les codes de votre identité.', 62, 510), pdfTextAt('Date · Référence · Contact', 62, 150, { size: 9, color: '0.35 0.39 0.45' })]
  const pageFour = [...pdfPageHeader('Présentation de l’entreprise', company), ...logoCommands(410, 570, 100), pdfTextAt(`Secteur : ${sector}`, 42, 720, { font: 'F2', size: 11, color: '0.118 0.165 0.471' }), pdfTextAt(profile.descriptions?.shortDescription || 'Description courte de votre entreprise.', 42, 660, { font: 'F2', size: 15, color: '0.15 0.18 0.22' })]
  const presentation = cleanPresentation(profile.descriptions?.longDescription || profile.description, 'Présentation de votre activité, de votre mission et de votre proposition de valeur.')
  const presentationLines = wrap(presentation, 82); presentationLines.forEach((line, index) => pageFour.push(pdfTextAt(line, 42, 620 - index * 15)))
  const missionY = Math.max(180, 620 - presentationLines.length * 15 - 25); pageFour.push(pdfTextAt('Mission · Vision · Valeurs', 42, missionY, { font: 'F2', size: 13, color: '0.118 0.165 0.471' }), pdfTextAt(cleanPresentation(profile.descriptions?.mission, 'Une mission claire au service de vos clients.'), 42, missionY - 30), pdfTextAt(cleanPresentation(profile.descriptions?.slogan, ''), 42, Math.max(80, missionY - 120), { font: 'F2', size: 18, color: '0.118 0.165 0.471' }))
  const pages = [pageOne, pageTwo, pageThree, pageFour]; const objects = ['<< /Type /Catalog /Pages 2 0 R >>', `<< /Type /Pages /Kids [${pages.map((_, index) => `${logo ? 6 + index * 2 : 5 + index * 2} 0 R`).join(' ')}] /Count ${pages.length} >>`, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>', '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>']
  if (logo) objects.push(Buffer.concat([Buffer.from(`<< /Type /XObject /Subtype /Image /Width ${logo.width} /Height ${logo.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /${logo.filter} /Length ${logo.data.length} >>\nstream\n`), logo.data, Buffer.from('\nendstream')]))
  pages.forEach((page, index) => { const pageRef = logo ? 6 + index * 2 : 5 + index * 2; const contentRef = pageRef + 1; const stream = Buffer.from([...page, ...(logo ? ['q', '1 0 0 1 0 0 cm', 'Q'] : [])].join('\n'), 'ascii'); objects.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R /F2 4 0 R >>${logo ? ' /XObject << /Im1 5 0 R >>' : ''} >> /Contents ${contentRef} 0 R >>`); objects.push(Buffer.concat([Buffer.from(`<< /Length ${stream.length} >>\nstream\n`), stream, Buffer.from('\nendstream')])) })
  return assemblePdf(objects)
}

const docxSection = ({ label, value, color }) => `<w:tbl><w:tblPr><w:tblBorders><w:top w:val="single" w:sz="4" w:color="${color}"/><w:bottom w:val="single" w:sz="4" w:color="${color}"/><w:left w:val="single" w:sz="4" w:color="${color}"/><w:right w:val="single" w:sz="4" w:color="${color}"/></w:tblBorders></w:tblPr><w:tr><w:tc><w:tcPr><w:shd w:fill="${color}"/></w:tcPr><w:p><w:r><w:rPr><w:b/><w:color w:val="FFFFFF"/></w:rPr><w:t>${xml(label)}</w:t></w:r></w:p></w:tc></w:tr><w:tr><w:tc><w:tcPr><w:shd w:fill="F7F9FB"/></w:tcPr>${value.split(/\r?\n/).map((line) => `<w:p><w:r><w:t xml:space="preserve">${xml(line || ' ')}</w:t></w:r></w:p>`).join('')}</w:tc></w:tr></w:tbl><w:p/>`

export function descriptionDocx(profile, fields, descriptions) {
  const body = sections(fields, descriptions).map(docxSection).join('')
  const files = {
    '[Content_Types].xml': '<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/header1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.header+xml"/><Override PartName="/word/footer1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml"/><Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/></Types>',
    '_rels/.rels': '<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/></Relationships>',
    'word/document.xml': `<?xml version="1.0" encoding="UTF-8"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><w:body><w:p><w:r><w:rPr><w:b/><w:sz w:val="34"/><w:color w:val="1E2A78"/></w:rPr><w:t>ALLNEEDS \u00b7 Descriptions IA</w:t></w:r></w:p><w:p><w:r><w:t>${xml(`Organisation : ${repairUtf8(profile.organizationName || profile.companyName || '\u2014')} \u00b7 Entreprise : ${repairUtf8(profile.companyName || '\u2014')} \u00b7 Secteur : ${repairUtf8(profile.sector || '\u2014')}`)}</w:t></w:r></w:p>${body}<w:sectPr><w:headerReference w:type="default" r:id="rIdHeader"/><w:footerReference w:type="default" r:id="rIdFooter"/><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134"/></w:sectPr></w:body></w:document>`,
    'word/_rels/document.xml.rels': '<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rIdHeader" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/header" Target="header1.xml"/><Relationship Id="rIdFooter" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/footer" Target="footer1.xml"/></Relationships>',
    'word/header1.xml': '<?xml version="1.0" encoding="UTF-8"?><w:hdr xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:p><w:r><w:rPr><w:b/><w:color w:val="1E2A78"/></w:rPr><w:t>ALLNEEDS \u00b7 Studio IA</w:t></w:r></w:p></w:hdr>',
    'word/footer1.xml': '<?xml version="1.0" encoding="UTF-8"?><w:ftr xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:p><w:pPr><w:jc w:val="center"/></w:pPr><w:r><w:fldSimple w:instr="PAGE"><w:r><w:t>Page</w:t></w:r></w:fldSimple></w:r></w:p></w:ftr>',
    'docProps/core.xml': `<?xml version="1.0" encoding="UTF-8"?><cp:coreProperties xmlns:cp="http://purl.org/dc/elements/1.1/" xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title>${xml(`Descriptions IA - ${repairUtf8(profile.companyName || '')}`)}</dc:title><dc:creator>ALLNEEDS Studio IA</dc:creator><dc:subject>Descriptions d'entreprise</dc:subject></cp:coreProperties>`,
  }
  return zipStore(files)
}

export function zipStore(files) {
  const chunks = []; const central = []; let offset = 0
  for (const [name, value] of Object.entries(files)) { const data = Buffer.isBuffer(value) ? value : Buffer.from(value); const nameBuffer = Buffer.from(name); const header = Buffer.alloc(30 + nameBuffer.length); header.writeUInt32LE(0x04034b50, 0); header.writeUInt16LE(20, 4); header.writeUInt32LE(crc32(data), 14); header.writeUInt32LE(data.length, 18); header.writeUInt32LE(data.length, 22); header.writeUInt16LE(nameBuffer.length, 26); nameBuffer.copy(header, 30); chunks.push(header, data); const entry = Buffer.alloc(46 + nameBuffer.length); entry.writeUInt32LE(0x02014b50, 0); entry.writeUInt16LE(20, 4); entry.writeUInt16LE(20, 6); entry.writeUInt32LE(crc32(data), 16); entry.writeUInt32LE(data.length, 20); entry.writeUInt32LE(data.length, 24); entry.writeUInt16LE(nameBuffer.length, 28); nameBuffer.copy(entry, 46); entry.writeUInt32LE(offset, 42); central.push(entry); offset += header.length + data.length }
  const centralBuffer = Buffer.concat(central); const end = Buffer.alloc(22); end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(central.length, 8); end.writeUInt16LE(central.length, 10); end.writeUInt32LE(centralBuffer.length, 12); end.writeUInt32LE(offset, 16); return Buffer.concat([...chunks, centralBuffer, end])
}

export const documentFileName = (company, extension) => `${safe(company)}-descriptions.${extension}`
export const brandFileName = (company) => `${safe(company)}-charte-graphique.pdf`
