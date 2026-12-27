/* Devis en PDF, sans dépendance : police Helvetica standard, texte accentué (WinAnsi). */
const W = '278 278 355 556 556 889 667 191 333 333 389 584 278 333 278 278 556 556 556 556 556 556 556 556 556 556 278 278 584 584 584 556 1015 667 667 722 722 667 611 778 722 278 500 667 556 833 722 778 667 778 722 667 611 722 667 944 667 667 611 278 278 278 469 556 333 556 556 500 556 556 278 556 556 222 222 500 222 833 556 556 556 556 333 500 278 556 500 722 500 500 500 334 260 334 584'.split(' ').map(Number)
const SPECIAL = { '’': 0x92, '‘': 0x91, '“': 0x93, '”': 0x94, '–': 0x96, '—': 0x97, '•': 0x95, '…': 0x85, '€': 0x80, 'œ': 0x9c, 'Œ': 0x8c, '\u202f': 0x20, '\u00a0': 0x20 }
const clean = (text) => [...String(text ?? '')].map((c) => (SPECIAL[c] ? String.fromCharCode(SPECIAL[c]) : c.charCodeAt(0) < 256 ? c : '?')).join('')
const widthOf = (text, size, bold) => [...text].reduce((n, c) => { const base = c.normalize('NFD').charCodeAt(0); return n + (W[base - 32] ?? 556) }, 0) * size / 1000 * (bold ? 1.06 : 1)
const escape = (text) => text.replace(/[\\()]/g, '\\$&')

function wrap(text, width, size, bold) {
  const lines = []
  for (const paragraph of clean(text).split(/\r?\n/)) {
    let line = ''
    for (let word of paragraph.split(/\s+/)) {
      while (widthOf(word, size, bold) > width) { let cut = word.length - 1; while (cut > 1 && widthOf(word.slice(0, cut), size, bold) > width) cut--; if (line) { lines.push(line); line = '' } lines.push(word.slice(0, cut)); word = word.slice(cut) }
      const next = line ? `${line} ${word}` : word
      if (widthOf(next, size, bold) > width) { lines.push(line); line = word } else line = next
    }
    lines.push(line)
  }
  return lines
}

const money = (n) => `${Number(n || 0).toLocaleString('fr-FR', { minimumFractionDigits: Number.isInteger(Number(n)) ? 0 : 2, maximumFractionDigits: 2 })}${Number(n) ? ' MAD' : ''}`
export const longDate = (v) => (v ? new Date(`${String(v).slice(0, 10)}T12:00:00Z`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }) : '')

export function quotePdf({ quote, client, contact }) {
  const pages = [], left = 50, right = 545
  let ops, y
  const page = () => { ops = []; pages.push(ops); y = 790 }
  const room = (h) => { if (y - h < 60) page() }
  const put = (text, x, size = 10, { bold = false, color = '0.15 0.18 0.25', align = 'left' } = {}) => {
    const value = clean(text), at = align === 'right' ? x - widthOf(value, size, bold) : x
    ops.push(`BT /${bold ? 'F2' : 'F1'} ${size} Tf ${color} rg ${at.toFixed(2)} ${y.toFixed(2)} Td (${escape(value)}) Tj ET`)
  }
  const rule = (color = '0.85 0.87 0.9') => ops.push(`${color} RG 0.7 w ${left} ${y} m ${right} ${y} l S`)
  const block = (title, text) => {
    const lines = (Array.isArray(text) ? text.map((t) => `• ${t}`) : [text]).filter((t) => String(t || '').trim()).flatMap((t) => wrap(t, right - left, 10))
    if (!lines.length) return
    room(46); y -= 22; put(title, left, 11, { bold: true, color: '0.45 0.09 0.16' })
    for (const line of lines) { room(15); y -= 14; put(line, left) }
  }
  page()
  put('ALLNEEDS', left, 20, { bold: true, color: '0.45 0.09 0.16' }); put('DEVIS', right, 16, { bold: true, align: 'right' })
  y -= 18; put(`${quote.reference} – version ${quote.version}`, right, 10, { align: 'right' })
  y -= 14; put(`Émis le ${longDate(quote.sentAt || quote.createdAt)}`, right, 10, { align: 'right' })
  if (quote.validUntil) { y -= 14; put(`Valable jusqu’au ${longDate(quote.validUntil)}`, right, 10, { align: 'right' }) }
  y -= 10; rule(); y -= 20; put('Client', left, 9, { color: '0.45 0.48 0.55' }); y -= 15; put(client, left, 12, { bold: true }); if (contact) { y -= 14; put(contact, left) }
  for (const line of wrap(quote.title, right - left, 14, true)) { room(24); y -= 24; put(line, left, 14, { bold: true }) }
  block('Description', quote.description); block('Périmètre des travaux', quote.scope); block('Services inclus', quote.services); block('Livrables attendus', quote.deliverables)
  room(70); y -= 30; put('Désignation', left, 9, { bold: true }); put('Quantité', 370, 9, { bold: true, align: 'right' }); put('Prix unitaire', 455, 9, { bold: true, align: 'right' }); put('Montant', right, 9, { bold: true, align: 'right' }); y -= 6; rule()
  for (const item of quote.items) {
    const lines = wrap(item.label, 260, 10); room(16 * lines.length + 8); y -= 15
    put(String(item.quantity).replace('.', ','), 370, 10, { align: 'right' }); put(money(item.unitPrice), 455, 10, { align: 'right' }); put(money(item.quantity * item.unitPrice), right, 10, { align: 'right' })
    lines.forEach((line, i) => { if (i) y -= 13; put(line, left) }); y -= 6; rule('0.93 0.94 0.95')
  }
  const total = (label, value, bold) => { room(18); y -= 16; put(label, 455, bold ? 11 : 10, { bold, align: 'right' }); put(value, right, bold ? 11 : 10, { bold, align: 'right' }) }
  total('Sous-total', money(quote.subtotal))
  if (quote.discount) total('Remise', `- ${money(quote.discount)}`)
  if (quote.taxRate) total(`Taxes (${String(quote.taxRate).replace('.', ',')} %)`, money(quote.taxAmount))
  total('Total', money(quote.total), true); total('Acompte demandé', money(quote.depositAmount)); total('Solde', money(quote.total - quote.depositAmount))
  block('Délais', [quote.durationDays ? `Durée estimée : ${quote.durationDays} jours` : '', quote.deliveryDate ? `Livraison estimée : ${longDate(quote.deliveryDate)}` : ''].filter(Boolean))
  block('Conditions de paiement', quote.paymentConditions); block('Conditions complémentaires', quote.terms)
  if (quote.acceptedAt) block('Acceptation', `Devis accepté en ligne par ${quote.acceptedByName} le ${longDate(quote.acceptedAt)}.`)

  const objects = ['<< /Type /Catalog /Pages 2 0 R >>', `<< /Type /Pages /Kids [${pages.map((_, i) => `${5 + i * 2} 0 R`).join(' ')}] /Count ${pages.length} >>`, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>', '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>']
  pages.forEach((content, i) => {
    y = 32; ops = content; put(`${quote.reference} – page ${i + 1} sur ${pages.length}`, right, 8, { align: 'right', color: '0.5 0.53 0.6' })
    const stream = content.join('\n')
    objects.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${6 + i * 2} 0 R >>`, `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`)
  })
  let out = '%PDF-1.4\n%\xE2\xE3\xCF\xD3\n'
  const offsets = objects.map((body, i) => { const at = out.length; out += `${i + 1} 0 obj\n${body}\nendobj\n`; return at })
  const xref = out.length
  out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`
  return Buffer.from(out, 'latin1')
}
