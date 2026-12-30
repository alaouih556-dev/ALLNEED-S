import { createPdf, longDate } from '../delivery/pdf.mjs'

const BRAND = '0.03 0.37 0.84', MUTED = '0.42 0.45 0.52', TRACK = '0.91 0.92 0.94', INK = '0.15 0.18 0.25'
const QUADRANTS = [['strength', 'Forces', '0.05 0.45 0.32'], ['weakness', 'Faiblesses', '0.70 0.15 0.12'], ['opportunity', 'Opportunités', '0.10 0.35 0.65'], ['threat', 'Menaces', '0.65 0.38 0.02']]
const BENEFIT = { threat: 'Ce que cela protège', opportunity: 'Ce que cela développe' }
export const PRIORITY_LABEL = { critique: 'Critique', haute: 'Haute', moyenne: 'Moyenne', faible: 'Faible' }
const pct = (m) => (m.pct === null ? 'Non évalué' : `${m.pct} % – ${m.level}`)

/** Rapport validé en PDF : exactement les données affichées dans l'application. */
export function reportPdf(report) {
  const doc = createPdf(), { left, right } = doc, info = report.info
  const heading = (text) => { doc.room(70); doc.y -= 32; doc.put(text, left, 14, { bold: true, color: BRAND }); doc.y -= 7; doc.rule(); doc.y -= 4 }
  const para = (text, { x = left, size = 10, bold = false, color = INK, gap = 14 } = {}) => { for (const line of doc.wrap(text, right - x, size, bold)) { doc.room(gap); doc.y -= gap; doc.put(line, x, size, { bold, color }) } }
  const bar = (label, m) => {
    doc.room(20); doc.y -= 18; doc.put(label, left + 10, 9, { color: MUTED }); doc.put(pct(m), right, 9, { align: 'right' })
    doc.box(left + 150, doc.y, 210, 6, TRACK); if (m.pct) doc.box(left + 150, doc.y, 2.1 * m.pct, 6, BRAND)
  }
  doc.page()
  doc.put('ALLNEEDS', left, 20, { bold: true, color: BRAND }); doc.put('RAPPORT DE DIAGNOSTIC 360°', right, 13, { bold: true, align: 'right' })
  doc.y -= 12; doc.rule(); doc.y -= 6
  for (const [k, v] of [['Entreprise', info.company], ['Client', info.client], ['Secteur', info.sector], ['Diagnostic du client', longDate(info.date)], ['Évaluation approfondie', longDate(info.assessedAt)], ['Rapport validé le', longDate(report.validatedAt)], ['Commercial', info.commercial], ['Version du questionnaire', `Version ${report.questionnaireVersion}, ${report.overall.total} questions`]]) {
    if (!v) continue
    doc.y -= 15; doc.put(k, left, 9, { color: MUTED }); doc.put(doc.wrap(v, right - left - 150)[0], left + 150, 10, { bold: k === 'Entreprise' })
  }

  heading('Synthèse globale')
  if (!report.overall.complete) para(`Résultat partiel : ${report.overall.answered} questions évaluées sur ${report.overall.total}. Informations manquantes : ${report.overall.unknown.map((u) => u.title).join(', ')}.`, { bold: true, color: '0.65 0.38 0.02' })
  bar('Maturité interne', report.overall.maturity); bar('Potentiel des opportunités', report.overall.opportunity); bar('Gravité des menaces', report.overall.threat)
  doc.y -= 6; para(report.overall.summary)

  heading('Résultats par domaine')
  // Radar : un axe par domaine, maturité interne validée.
  if (report.domains.every((d) => d.maturity.pct !== null)) {
    doc.room(190); const cx = (left + right) / 2, cy = doc.y - 95, R = 62, dir = [[0, 1], [1, 0], [0, -1], [-1, 0]], at = (k) => dir.map(([x, y]) => [cx + x * R * k, cy + y * R * k])
    for (const k of [0.25, 0.5, 0.75, 1]) doc.lines(at(k), '0.85 0.87 0.9')
    doc.lines(dir.map(([x, y], i) => { const k = report.domains[i].maturity.pct / 100; return [cx + x * R * k, cy + y * R * k] }), BRAND, { fill: '0.88 0.93 0.99', width: 1.6 })
    const label = (d, x, y, align) => { doc.y = y; doc.put(d.title, x, 8, { align, color: MUTED }); doc.y = y - 10; doc.put(`${d.maturity.pct} %`, x, 9, { align, bold: true }) }
    const [a, b, c, d] = report.domains
    label(a, cx, cy + R + 17, 'center'); label(b, cx + R + 8, cy + 3, 'left'); label(c, cx, cy - R - 12, 'center'); label(d, cx - R - 8, cy + 3, 'right')
    doc.y = cy - R - 28
  }
  for (const d of report.domains) {
    doc.room(86); doc.y -= 22; doc.put(d.title, left, 11, { bold: true })
    bar('Maturité interne', d.maturity); bar('Opportunité', d.opportunity); bar('Menace', d.threat)
    const named = (type) => report.findings.filter((f) => f.domain === d.id && f.type === type).map((f) => f.title).join(', ')
    for (const [type, label] of [['strength', 'Forces'], ['weakness', 'Faiblesses'], ['improvement', 'Axes d’amélioration']]) if (named(type)) para(`${label} : ${named(type)}`, { x: left + 10, size: 9, gap: 13 })
    for (const r of report.recommendations.filter((x) => x.domain === d.id).slice(0, 3)) para(`Action : ${r.title}`, { x: left + 10, size: 9, gap: 13 })
  }

  heading('Analyse SWOT')
  const finding = (f) => { doc.room(44); doc.y -= 4; para(`${f.title} (${f.level})`, { x: left + 10, bold: true }); para(f.evidence, { x: left + 10, gap: 13 }); para(`Impact : ${f.impact}`, { x: left + 10, size: 9, gap: 12, color: MUTED }); para(`Action : ${f.action}`, { x: left + 10, size: 9, gap: 12, color: MUTED }); if (f.type !== 'strength' && f.departments.length) para(`Pôle : ${f.departments.map((x) => x.name).join(', ')}`, { x: left + 10, size: 9, gap: 12, color: MUTED }) }
  const section = (title, color, list, empty) => { doc.room(60); doc.y -= 24; doc.box(left, doc.y - 2, 4, 13, color); doc.put(title, left + 10, 12, { bold: true, color }); if (list.length) list.forEach(finding); else para(empty, { x: left + 10, color: MUTED }) }
  for (const [type, title, color] of QUADRANTS) section(title, color, report.findings.filter((f) => f.type === type), 'Aucun constat sur ce point.')
  const improvements = report.findings.filter((f) => f.type === 'improvement'), watch = report.findings.filter((f) => f.type === 'watch')
  if (improvements.length) section('Axes d’amélioration', MUTED, improvements)
  if (watch.length) section('Points de surveillance', MUTED, watch)

  const names = (r) => r.departments.map((x) => x.name).join(', '), domain = (id) => report.domains.find((d) => d.id === id).title
  heading('Vos priorités')
  const top = report.recommendations.filter((r) => r.top)
  top.forEach((r, i) => { doc.room(40); doc.y -= 4; para(`${i + 1}. ${r.title}`, { bold: true }); para(`Priorité ${PRIORITY_LABEL[r.priority].toLowerCase()}, domaine ${domain(r.domain)}${names(r) === domain(r.domain) ? '' : `, pôle ${names(r)}`}`, { x: left + 14, size: 9, gap: 13, color: MUTED }) })
  if (!top.length) para('Aucune action prioritaire.')

  heading('Recommandations')
  for (const r of report.recommendations) {
    doc.room(80); doc.y -= 8; para(r.title, { size: 11, bold: true, gap: 15 })
    const rows = [['Priorité', PRIORITY_LABEL[r.priority]], ['Constat', `${r.finding} : ${r.problem}`], ['Description', r.description], [BENEFIT[r.type] || 'Ce que cela améliore', r.benefit], ['Domaine', domain(r.domain)], ['Pôle', names(r)], ['Service', r.services.map((s) => s.name).join(', ')], ['Mission suggérée', r.missions.map((m) => m.title).join(', ')], ['Durée estimée', r.durationDays ? `${r.durationDays} jours` : '']]
    for (const [k, v] of rows) if (v) doc.wrap(v, right - left - 130, 9).forEach((line, i) => { doc.room(13); doc.y -= 13; if (!i) doc.put(k, left + 10, 9, { color: MUTED }); doc.put(line, left + 130, 9) })
  }
  if (!report.recommendations.length) para('Aucune recommandation : les réponses ne montrent pas de point à corriger.')

  if (report.offers.length) {
    heading('Accompagnements qui répondent à ces besoins')
    for (const o of report.offers) { para(`Offre ${o.name} : ${o.covers} des ${o.needed} pôles recommandés`, { bold: true }); para(o.departments.map((d) => d.name).join(', '), { x: left + 10, size: 9, gap: 13, color: MUTED }) }
  }
  heading('Conclusion'); para(report.conclusion)
  return doc.finish(`Diagnostic 360° – ${info.company}`)
}
