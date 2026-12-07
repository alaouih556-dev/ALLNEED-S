/*
 * Moteur de rendu contrôlé du Studio IA : le contenu (texte validé) est injecté dans des gabarits HTML/CSS de confiance.
 * Aucun script n'est jamais produit ; tout texte est échappé ; les liens externes sont filtrés (https, tel, mailto, wa.me).
 */
import { safeWebUrl } from './websites.mjs'

/** Polices Google Fonts sous licence libre (SIL Open Font License), seules autorisées. */
export const FONTS = ['Inter', 'Poppins', 'Montserrat', 'Playfair Display', 'Lora', 'Raleway', 'DM Sans', 'Merriweather', 'Nunito', 'Cormorant Garamond', 'Space Grotesk', 'Work Sans', 'Manrope', 'Libre Baskerville', 'Outfit']
export const SITE_STYLES = ['auto', 'premium', 'bold', 'dark', 'minimal', 'warm', 'corporate', 'custom']
export const SITE_LAYOUTS = ['split', 'centered', 'stacked', 'editorial']
const HEX = /^#[0-9a-f]{6}$/i

export const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch])
const para = (value) => String(value ?? '').split(/\n{2,}/).map((block) => block.trim()).filter(Boolean).map((block) => `<p>${esc(block).replace(/\n/g, '<br>')}</p>`).join('')
const color = (value, fallback) => (HEX.test(String(value || '')) ? String(value).toLowerCase() : fallback)
const font = (value, fallback) => (FONTS.includes(value) ? value : fallback)
const fontLink = (fonts) => `https://fonts.googleapis.com/css2?${[...new Set(fonts)].map((name) => `family=${encodeURIComponent(name).replace(/%20/g, '+')}:wght@400;600;700;800`).join('&')}&display=swap`

/** Lisibilité : texte sombre ou clair selon la luminance du fond. */
function readableOn(hex) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.45 ? '#111827' : '#ffffff'
}

const PRESETS = {
  premium: { primary: '#1c2541', secondary: '#3a506b', accent: '#c9a227', background: '#fbf8f1', text: '#1c1c1c', heading: 'Playfair Display', body: 'Lora', radius: 2 },
  bold: { primary: '#ff3d57', secondary: '#1b1b3a', accent: '#ffd23f', background: '#ffffff', text: '#14142b', heading: 'Space Grotesk', body: 'Inter', radius: 18 },
  dark: { primary: '#7c5cff', secondary: '#1f2937', accent: '#22d3ee', background: '#0b0f19', text: '#e5e7eb', heading: 'Outfit', body: 'Inter', radius: 14 },
  minimal: { primary: '#111111', secondary: '#555555', accent: '#2563eb', background: '#ffffff', text: '#1f2937', heading: 'Manrope', body: 'Manrope', radius: 6 },
  warm: { primary: '#c2410c', secondary: '#7c2d12', accent: '#f59e0b', background: '#fff8f1', text: '#3b2414', heading: 'Nunito', body: 'Nunito', radius: 20 },
  corporate: { primary: '#0b4f8a', secondary: '#123a5c', accent: '#16a34a', background: '#f7f9fc', text: '#1e293b', heading: 'Montserrat', body: 'Work Sans', radius: 8 },
}

/** Configuration visuelle finale, toujours validée : couleurs HEX, polices autorisées, gabarit connu. */
export function resolveDesign({ style, brand, hints = {}, variant = 0 }) {
  const preset = PRESETS[style]
  const fromBrand = !preset || style === 'auto' || style === 'custom'
  const base = fromBrand ? { ...PRESETS.corporate, ...(brand?.palette || {}), heading: brand?.typography?.heading, body: brand?.typography?.body } : preset
  const hinted = style === 'custom' || style === 'auto' ? hints.palette || {} : {}
  const background = color(hinted.background || base.background, '#ffffff')
  const layouts = SITE_LAYOUTS
  const start = Math.max(0, layouts.indexOf(hints.layout))
  return {
    style,
    layout: layouts[(start + variant) % layouts.length],
    cards: ['soft', 'outline', 'solid'][(variant + (hints.cards === 'outline' ? 1 : 0)) % 3],
    primary: color(hinted.primary || base.primary, '#0b4f8a'),
    secondary: color(hinted.secondary || base.secondary, '#123a5c'),
    accent: color(hinted.accent || base.accent, '#16a34a'),
    background,
    text: color(hinted.text || base.text, readableOn(background)),
    heading: font(hints.heading || base.heading, 'Montserrat'),
    body: font(hints.body || base.body, 'Inter'),
    radius: Number.isFinite(base.radius) ? base.radius : 10,
  }
}

function contactLinks(profile) {
  const phone = String(profile.phone || '').replace(/[^\d+]/g, '')
  const whatsappDigits = String(profile.whatsapp || profile.phone || '').replace(/\D/g, '')
  const email = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(profile.email || '') ? profile.email : ''
  return {
    tel: phone.length >= 6 ? `tel:${phone}` : '',
    mail: email ? `mailto:${email}` : '',
    whatsapp: whatsappDigits.length >= 8 ? `https://wa.me/${whatsappDigits}` : '',
    website: safeWebUrl(profile.websiteUrl || '') || '',
    socials: (profile.socialLinks || []).map((link) => safeWebUrl(link)).filter(Boolean).slice(0, 8),
  }
}
const socialLabel = (link) => { try { return new URL(link).hostname.replace(/^www\./, '').split('.')[0] } catch { return 'Lien' } }
const ext = (href, label, cls = '') => `<a class="${cls}" href="${esc(href)}" target="_blank" rel="noopener noreferrer">${label}</a>`

const csp = "default-src 'none'; style-src 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src data:; base-uri 'none'; form-action 'none'"

/** Site vitrine complet (une page, navigation par ancres, responsive, sans JavaScript). */
export function renderSite({ content, profile, design, images = {} }) {
  const d = design
  const c = content || {}
  const links = contactLinks(profile)
  const company = esc(profile.companyName)
  const sections = []
  const nav = []
  const add = (id, label, html) => { if (!html) return; nav.push([id, label]); sections.push(`<section id="${id}" class="sec sec-${id}">${html}</section>`) }
  const cards = (items, numbered = false) => `<div class="grid">${items.map((item, index) => `<article class="card">${numbered ? `<span class="num">${String(index + 1).padStart(2, '0')}</span>` : ''}<h3>${esc(item.title)}</h3>${para(item.description)}</article>`).join('')}</div>`
  const head = (kicker, title, intro) => `<header class="sec-head"><span class="kicker">${esc(kicker)}</span><h2>${esc(title)}</h2>${intro ? `<p class="lead">${esc(intro)}</p>` : ''}</header>`

  if (c.about?.text) add('presentation', 'Présentation', `<div class="wrap about">${images.about ? `<img class="about-img" src="${esc(images.about)}" alt="${company}">` : ''}<div>${head('À propos', c.about.title || `Découvrez ${profile.companyName}`)}${para(c.about.text)}</div></div>`)
  if (c.valueProposition?.points?.length) add('valeur', 'Notre valeur', `<div class="wrap">${head('Pourquoi nous', c.valueProposition.title || 'Ce qui nous distingue')}${cards(c.valueProposition.points, true)}</div>`)
  if (c.services?.length) add('services', 'Services', `<div class="wrap">${head('Services', c.servicesTitle || 'Nos services')}${cards(c.services)}</div>`)
  if (c.products?.length) add('produits', 'Produits', `<div class="wrap">${head('Produits', c.productsTitle || 'Nos produits')}${cards(c.products)}</div>`)
  if (images.gallery?.length) add('galerie', 'Galerie', `<div class="wrap">${head('Galerie', 'En images')}<div class="gallery">${images.gallery.map((src) => `<img src="${esc(src)}" alt="${company}" loading="lazy">`).join('')}</div></div>`)
  if (c.benefits?.length) add('avantages', 'Avantages', `<div class="wrap">${head('Avantages', c.benefitsTitle || 'Vos avantages')}${cards(c.benefits)}</div>`)
  if (profile.testimonials?.length) add('temoignages', 'Témoignages', `<div class="wrap">${head('Témoignages', 'Ils nous font confiance')}<div class="grid">${profile.testimonials.map((t) => `<figure class="card quote"><blockquote>${esc(t.text)}</blockquote><figcaption>${esc(t.author)}</figcaption></figure>`).join('')}</div></div>`)
  if (c.faq?.length) add('faq', 'FAQ', `<div class="wrap narrow">${head('FAQ', 'Questions fréquentes')}${c.faq.map((item) => `<details class="faq"><summary>${esc(item.question)}</summary>${para(item.answer)}</details>`).join('')}</div>`)
  const contactItems = [
    links.tel ? `<a class="contact-item" href="${esc(links.tel)}"><b>Téléphone</b><span>${esc(profile.phone)}</span></a>` : '',
    links.mail ? `<a class="contact-item" href="${esc(links.mail)}"><b>E-mail</b><span>${esc(profile.email)}</span></a>` : '',
    links.whatsapp ? ext(links.whatsapp, `<b>WhatsApp</b><span>Écrire sur WhatsApp</span>`, 'contact-item') : '',
    profile.address || profile.city ? `<div class="contact-item"><b>Adresse</b><span>${esc([profile.address, profile.city, profile.country].filter(Boolean).join(', '))}</span></div>` : '',
  ].filter(Boolean)
  if (contactItems.length) add('contact', 'Contact', `<div class="wrap">${head('Contact', c.contact?.title || 'Parlons de votre projet', c.contact?.text)}<div class="contact-grid">${contactItems.join('')}</div>${links.socials.length ? `<p class="socials">${links.socials.map((link) => ext(link, esc(socialLabel(link)))).join('')}</p>` : ''}</div>`)

  const logo = images.logo ? `<img class="logo" src="${esc(images.logo)}" alt="${company}">` : `<span class="logo-text">${company}</span>`
  const heroImg = images.hero ? `<img class="hero-img" src="${esc(images.hero)}" alt="${company}">` : ''
  const cta = links.whatsapp ? ext(links.whatsapp, esc(c.hero?.ctaLabel || 'Nous contacter'), 'btn') : contactItems.length ? `<a class="btn" href="#contact" target="_self">${esc(c.hero?.ctaLabel || 'Nous contacter')}</a>` : ''
  const onPrimary = readableOn(d.primary)
  const dark = readableOn(d.background) === '#ffffff'
  const surface = dark ? 'rgba(255,255,255,.06)' : '#ffffff'
  const line = dark ? 'rgba(255,255,255,.14)' : 'rgba(15,23,42,.1)'
  const cardStyle = { soft: `background:${surface};box-shadow:0 14px 40px -24px rgba(15,23,42,.35)`, outline: `background:transparent;border:1.5px solid ${line}`, solid: `background:${d.primary};color:${onPrimary}` }[d.cards]
  const heroCss = {
    split: '.hero-in{display:grid;grid-template-columns:1.05fr .95fr;gap:48px;align-items:center}.hero-img{width:100%;aspect-ratio:4/3;object-fit:cover;border-radius:var(--r)}',
    // Texte blanc sur photo : un voile sombre garantit la lisibilité, quelle que soit la photo ou la palette.
    centered: `.hero{position:relative;text-align:center;color:#fff;background:${d.secondary}}.hero-img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}.hero::after{content:'';position:absolute;inset:0;z-index:1;background:linear-gradient(180deg,rgba(8,12,22,.62),rgba(8,12,22,.74))}.hero-in{position:relative;z-index:2;max-width:820px}.hero h1,.hero p.sub{text-shadow:0 1px 18px rgba(0,0,0,.35)}.hero p.sub{margin-inline:auto;opacity:.94}.hero .kicker{color:#fff;opacity:.85}.hero .btns{justify-content:center}`,
    stacked: '.hero-in{display:flex;flex-direction:column;gap:36px}.hero-img{width:100%;max-height:520px;object-fit:cover;border-radius:var(--r)}.hero h1{max-width:16ch}',
    editorial: `.hero{border-bottom:1px solid ${line}}.hero-in{display:grid;grid-template-columns:1.4fr .6fr;gap:40px;align-items:end}.hero h1{font-size:clamp(2.6rem,6vw,5.2rem)}.hero-img{width:100%;aspect-ratio:3/4;object-fit:cover;border-radius:var(--r)}`,
  }[d.layout]

  return `<!doctype html>
<html lang="${esc(profile.language === 'en' ? 'en' : profile.language === 'ar' ? 'ar' : 'fr')}"${profile.language === 'ar' ? ' dir="rtl"' : ''}>
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="${csp}">
<meta name="referrer" content="no-referrer">
<title>${esc(c.seo?.title || profile.companyName)}</title>
<meta name="description" content="${esc(c.seo?.description || '')}">
<link rel="stylesheet" href="${esc(fontLink([d.heading, d.body]))}">
<style>
:root{--p:${d.primary};--s:${d.secondary};--a:${d.accent};--bg:${d.background};--t:${d.text};--r:${d.radius}px;--line:${line}}
*{box-sizing:border-box}html{scroll-behavior:smooth}body{margin:0;background:var(--bg);color:var(--t);font:16px/1.65 '${d.body}',system-ui,sans-serif}
h1,h2,h3{font-family:'${d.heading}',Georgia,serif;line-height:1.15;margin:0 0 .5em}img{max-width:100%;display:block}a{color:inherit}
.wrap,.hero-in,.nav-in,.foot-in{width:min(1140px,100% - 40px);margin-inline:auto}.narrow{max-width:820px}
.nav{position:sticky;top:0;z-index:5;background:color-mix(in srgb,var(--bg) 88%,transparent);backdrop-filter:blur(10px);border-bottom:1px solid var(--line)}
.nav-in{display:flex;align-items:center;gap:22px;min-height:70px}.logo{height:46px;width:auto;max-width:180px;object-fit:contain}.logo-text{font:800 1.2rem '${d.heading}',sans-serif}
.links{display:flex;gap:18px;margin-left:auto;overflow-x:auto;scrollbar-width:none}.links a{text-decoration:none;font-weight:600;font-size:.92rem;white-space:nowrap;opacity:.85}.links a:hover{opacity:1;color:var(--p)}
.hero{padding:clamp(56px,9vw,110px) 0;overflow:hidden}.hero h1{font-size:clamp(2.2rem,5vw,3.9rem)}.hero p.sub{font-size:1.15rem;max-width:58ch;opacity:.88}
.kicker{display:inline-block;font-size:.78rem;font-weight:800;letter-spacing:.12em;text-transform:uppercase;color:var(--a);margin-bottom:12px}
.btns{display:flex;flex-wrap:wrap;gap:12px;margin-top:26px}.btn{display:inline-flex;align-items:center;padding:14px 26px;border-radius:calc(var(--r) + 6px);background:var(--p);color:${onPrimary};font-weight:700;text-decoration:none}.btn.ghost{background:transparent;color:inherit;border:1.5px solid currentColor}
${heroCss}
.sec{padding:clamp(56px,8vw,96px) 0}.sec:nth-of-type(even){background:color-mix(in srgb,var(--p) ${dark ? 10 : 5}%,var(--bg))}
.sec-head{max-width:720px;margin-bottom:34px}.sec-head h2{font-size:clamp(1.8rem,3.4vw,2.6rem)}.lead{font-size:1.08rem;opacity:.85}
.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:20px}.card{padding:26px;border-radius:var(--r);${cardStyle}}.card h3{font-size:1.15rem}.card p{margin:.4em 0 0;opacity:.88}
.num{display:block;font:800 1.6rem '${d.heading}',sans-serif;color:var(--a);margin-bottom:8px}
.about{display:grid;grid-template-columns:${'${about}'};gap:44px;align-items:center}.about-img{width:100%;aspect-ratio:1;object-fit:cover;border-radius:var(--r)}
.gallery{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:14px}.gallery img{width:100%;aspect-ratio:4/3;object-fit:cover;border-radius:var(--r)}
.quote blockquote{margin:0 0 12px;font-size:1.05rem}.quote figcaption{font-weight:700;color:var(--a)}
.faq{border-bottom:1px solid var(--line);padding:16px 0}.faq summary{cursor:pointer;font-weight:700;font-size:1.05rem}.faq p{margin:.6em 0 0;opacity:.88}
.contact-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:14px}.contact-item{display:flex;flex-direction:column;gap:4px;padding:20px;border-radius:var(--r);border:1px solid var(--line);text-decoration:none;background:${surface}}.contact-item b{color:var(--p)}
.socials{display:flex;flex-wrap:wrap;gap:10px;margin-top:22px}.socials a{padding:8px 14px;border-radius:999px;border:1px solid var(--line);text-decoration:none;text-transform:capitalize;font-weight:600}
.foot{padding:36px 0;background:var(--s);color:${readableOn(d.secondary)};font-size:.92rem}.foot-in{display:flex;flex-wrap:wrap;gap:12px 28px;justify-content:space-between;align-items:center}.foot a{text-decoration:none;opacity:.85}
.wa{position:fixed;right:18px;bottom:18px;z-index:6;padding:13px 18px;border-radius:999px;background:#25d366;color:#06301a;font-weight:800;text-decoration:none;box-shadow:0 10px 26px -10px rgba(0,0,0,.45)}
@media(max-width:820px){.hero-in,.about{grid-template-columns:1fr!important}.nav-in{flex-wrap:wrap;padding:10px 0;gap:8px 18px}.links{width:100%;margin-left:0;padding-bottom:6px}.hero{text-align:left}}
</style>
</head>
<body>
<header class="nav"><div class="nav-in"><a href="#accueil" target="_self">${logo}</a><nav class="links" aria-label="Navigation">${nav.map(([id, label]) => `<a href="#${id}" target="_self">${esc(label)}</a>`).join('')}</nav></div></header>
<main>
<section id="accueil" class="hero"><div class="hero-in"><div><span class="kicker">${esc(c.hero?.kicker || profile.sector || '')}</span><h1>${esc(c.hero?.headline || profile.companyName)}</h1><p class="sub">${esc(c.hero?.subheadline || '')}</p><div class="btns">${cta}${nav.length ? `<a class="btn ghost" href="#${nav[0][0]}" target="_self">${esc(c.hero?.secondaryLabel || 'Découvrir')}</a>` : ''}</div></div>${d.layout === 'centered' ? '' : heroImg}</div>${d.layout === 'centered' ? heroImg : ''}</section>
${sections.join('\n')}
</main>
<footer class="foot"><div class="foot-in"><strong>${company}</strong><span>${esc(c.footer?.tagline || '')}</span><span>© ${new Date().getFullYear()} ${company}</span>${links.website ? ext(links.website, 'Site officiel') : ''}</div></footer>
${links.whatsapp ? ext(links.whatsapp, 'WhatsApp', 'wa') : ''}
</body>
</html>`.replace('${about}', images.about ? '.8fr 1.2fr' : '1fr')
}

/** E-mail responsive (tableaux, styles en ligne), compatible avec les principaux clients de messagerie. */
export function renderNewsletter({ content, profile, brand, logo }) {
  const c = content || {}
  const primary = color(brand?.palette?.primary, '#0b4f8a')
  const accent = color(brand?.palette?.accent, primary)
  const text = '#1f2937'
  const ctaUrl = safeWebUrl(c.ctaUrl || '') || ''
  const fontStack = `'${font(brand?.typography?.body, 'Inter')}',Arial,Helvetica,sans-serif`
  const sections = (c.sections || []).map((section) => `<tr><td style="padding:0 32px 24px"><h2 style="margin:0 0 8px;font:700 20px/1.3 ${fontStack};color:${primary}">${esc(section.title)}</h2><div style="font:15px/1.65 ${fontStack};color:${text}">${para(section.body).replace(/<p>/g, '<p style="margin:0 0 12px">')}</div></td></tr>`).join('')
  return `<!doctype html>
<html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta http-equiv="Content-Security-Policy" content="${csp}"><title>${esc(c.subject)}</title>
<style>@media(max-width:620px){.container{width:100%!important}.pad{padding-left:20px!important;padding-right:20px!important}}</style></head>
<body style="margin:0;background:#eef2f7">
<div style="display:none;max-height:0;overflow:hidden">${esc(c.previewText)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#eef2f7"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" class="container" width="600" cellpadding="0" cellspacing="0" style="width:600px;max-width:600px;background:#ffffff;border-radius:14px;overflow:hidden">
<tr><td style="background:${primary};padding:22px 32px" class="pad">${logo ? `<img src="${esc(logo)}" alt="${esc(profile.companyName)}" height="44" style="height:44px;width:auto;display:block;background:#fff;border-radius:8px;padding:4px">` : `<span style="font:800 20px ${fontStack};color:${readableOn(primary)}">${esc(profile.companyName)}</span>`}</td></tr>
<tr><td style="padding:32px 32px 12px" class="pad"><h1 style="margin:0 0 12px;font:800 26px/1.25 ${fontStack};color:#111827">${esc(c.heading)}</h1><div style="font:16px/1.65 ${fontStack};color:${text}">${para(c.intro).replace(/<p>/g, '<p style="margin:0 0 14px">')}</div></td></tr>
${sections}
${c.ctaLabel && ctaUrl ? `<tr><td style="padding:4px 32px 30px" class="pad"><a href="${esc(ctaUrl)}" style="display:inline-block;padding:14px 26px;border-radius:10px;background:${accent};color:${readableOn(accent)};font:700 15px ${fontStack};text-decoration:none">${esc(c.ctaLabel)}</a></td></tr>` : ''}
<tr><td style="padding:0 32px 28px;font:15px/1.6 ${fontStack};color:${text}" class="pad">${para(c.closing).replace(/<p>/g, '<p style="margin:0 0 10px">')}</td></tr>
<tr><td style="padding:18px 32px;background:#f3f4f6;font:12px/1.6 ${fontStack};color:#6b7280" class="pad">${esc(profile.companyName)}${profile.address || profile.city ? ` · ${esc([profile.address, profile.city, profile.country].filter(Boolean).join(', '))}` : ''}</td></tr>
</table></td></tr></table></body></html>`
}

/** Documents d'identité imprimables (HTML/CSS) : carte de visite, papier à en-tête, présentation de marque. */
export function renderBrandDocument({ kind, profile, brand, logo }) {
  const p = color(brand?.palette?.primary, '#0b4f8a'), s = color(brand?.palette?.secondary, '#123a5c'), a = color(brand?.palette?.accent, '#16a34a')
  const bg = color(brand?.palette?.background, '#ffffff'), t = color(brand?.palette?.text, '#1f2937')
  const hf = font(brand?.typography?.heading, 'Montserrat'), bf = font(brand?.typography?.body, 'Inter')
  const logoTag = (h) => (logo ? `<img src="${esc(logo)}" alt="${esc(profile.companyName)}" style="height:${h}px;width:auto;object-fit:contain">` : `<strong style="font:800 ${Math.round(h / 2)}px '${hf}'">${esc(profile.companyName)}</strong>`)
  const contact = [profile.contactName, profile.phone, profile.email, [profile.address, profile.city].filter(Boolean).join(', '), profile.websiteUrl].filter(Boolean).map(esc)
  const d = brand?.descriptions || {}
  const page = (body, size) => `<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta http-equiv="Content-Security-Policy" content="${csp}"><title>${esc(profile.companyName)}</title><link rel="stylesheet" href="${esc(fontLink([hf, bf]))}"><style>*{box-sizing:border-box}body{margin:0;padding:24px;background:#e5e7eb;font-family:'${bf}',sans-serif;color:${t}}h1,h2,h3{font-family:'${hf}',serif;margin:0}.sheet{margin:0 auto;background:${bg};box-shadow:0 20px 50px -30px rgba(0,0,0,.5)}@page{size:${size};margin:0}@media print{body{padding:0;background:none}.sheet{box-shadow:none}}</style></head><body>${body}</body></html>`
  if (kind === 'card-front') return page(`<div class="sheet" style="width:85mm;height:55mm;display:grid;place-items:center;background:${p};border-radius:3mm">${logo ? `<div style="background:#fff;padding:3mm 5mm;border-radius:2mm">${logoTag(52)}</div>` : `<strong style="font:800 22px '${hf}';color:${readableOn(p)}">${esc(profile.companyName)}</strong>`}</div>`, '85mm 55mm')
  if (kind === 'card-back') return page(`<div class="sheet" style="width:85mm;height:55mm;padding:6mm;display:flex;flex-direction:column;justify-content:space-between;border-radius:3mm;border-left:3mm solid ${a}"><div>${logoTag(26)}</div><div style="font-size:9.5px;line-height:1.55">${contact.map((line) => `<div>${line}</div>`).join('')}</div>${d.slogan ? `<div style="font:600 9px '${hf}';color:${p}">${esc(d.slogan)}</div>` : ''}</div>`, '85mm 55mm')
  if (kind === 'letterhead') return page(`<div class="sheet" style="width:210mm;min-height:297mm;padding:18mm 20mm;display:flex;flex-direction:column"><header style="display:flex;justify-content:space-between;align-items:center;border-bottom:2px solid ${p};padding-bottom:6mm">${logoTag(48)}<div style="text-align:right;font-size:11px;line-height:1.6">${contact.map((line) => `<div>${line}</div>`).join('')}</div></header><main style="flex:1;padding-top:14mm;font-size:12px;color:#9ca3af">Objet :<br><br>Madame, Monsieur,</main><footer style="border-top:1px solid #e5e7eb;padding-top:4mm;font-size:10px;display:flex;justify-content:space-between"><span>${esc(profile.companyName)}</span><span style="color:${a}">${esc(d.slogan || '')}</span></footer></div>`, 'A4')
  const swatch = (label, value) => `<div><div style="height:70px;border-radius:12px;background:${value};border:1px solid rgba(0,0,0,.08)"></div><b style="display:block;margin-top:8px">${label}</b><code>${value}</code></div>`
  const slide = (inner, dark = false) => `<section class="sheet" style="width:min(960px,100%);aspect-ratio:16/9;margin-bottom:24px;padding:56px;display:flex;flex-direction:column;justify-content:center;${dark ? `background:${p};color:${readableOn(p)}` : ''}">${inner}</section>`
  return page([
    slide(`<div style="margin-bottom:24px">${logo ? `<div style="display:inline-block;background:#fff;padding:12px 18px;border-radius:12px">${logoTag(64)}</div>` : ''}</div><h1 style="font-size:46px">${esc(profile.companyName)}</h1><p style="font-size:20px;opacity:.9">${esc(d.slogan || profile.sector || '')}</p>`, true),
    d.mission || d.vision ? slide(`<h2 style="font-size:30px;color:${p}">Mission & vision</h2><p style="font-size:17px">${esc(d.mission || '')}</p><p style="font-size:17px">${esc(d.vision || '')}</p>`) : '',
    d.values ? slide(`<h2 style="font-size:30px;color:${p}">Nos valeurs</h2><p style="font-size:17px;white-space:pre-line">${esc(d.values)}</p>`) : '',
    slide(`<h2 style="font-size:30px;color:${p};margin-bottom:24px">Palette</h2><div style="display:grid;grid-template-columns:repeat(5,1fr);gap:16px">${swatch('Principale', p)}${swatch('Secondaire', s)}${swatch('Accent', a)}${swatch('Fond', bg)}${swatch('Texte', t)}</div>`),
    slide(`<h2 style="font-size:30px;color:${p};margin-bottom:18px">Typographie</h2><p style="font:700 40px '${hf}';margin:0">${esc(hf)} — Titres</p><p style="font:18px '${bf}'">${esc(bf)} — Textes courants. Aa Bb Cc 0123456789</p>`),
    slide(`<h2 style="font-size:30px;margin-bottom:16px">Contact</h2>${contact.map((line) => `<p style="font-size:18px;margin:4px 0">${line}</p>`).join('')}`, true),
  ].join(''), '16in 9in')
}

/** En-têtes HTTP des aperçus : document isolé (origine opaque), aucun script, aucun accès aux cookies ni au stockage d'ALLNEEDS. */
export function previewHeaders(download, filename) {
  return {
    'content-type': 'text/html; charset=utf-8',
    'content-security-policy': `${csp}; frame-ancestors 'self'; sandbox allow-popups allow-popups-to-escape-sandbox allow-top-navigation-by-user-activation`,
    'x-content-type-options': 'nosniff',
    'referrer-policy': 'no-referrer',
    'cache-control': 'private, no-store',
    ...(download ? { 'content-disposition': `attachment; filename="${encodeURIComponent(filename)}"` } : {}),
  }
}
