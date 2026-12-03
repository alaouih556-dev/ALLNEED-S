import { Link } from '@tanstack/react-router'
import { AlertTriangle, ArrowRight, Check, CheckCircle2, Sparkles } from 'lucide-react'
import { CtaBand, FaqList } from '@/components/marketing'
import { SignupLink, SectorSwitcher, signupSearch } from '@/components/SectorExperience'
import { SECTOR_PAGES } from '@/data/sector-pages'
import { SECTORS_CONFIG, type SectorConfig } from '@/lib/sectors'
import { SECTOR_UI, type SectorExperience } from '@/sectors'

/* Repères factuels de l'offre (identiques pour tous les secteurs, aucun chiffre inventé). */
const CHECKS = ['Gratuit', '30 min', 'Sur rendez-vous', 'Sans engagement']
const FACTS = [
  { value: '0 DH', label: 'Gratuit', detail: 'Le diagnostic complet est offert lors d’un rendez-vous dédié.' },
  { value: '30 min', label: 'Un rendez-vous', detail: 'Le temps d’analyser les enjeux d’organisation de votre structure.' },
  { value: '3', label: 'Priorités', detail: 'Vous repartez avec trois priorités et des pistes d’action adaptées.' },
  { value: '0', label: 'Engagement', detail: 'Vous décidez librement de poursuivre ou non après le diagnostic.' },
]
const STEPS = [
  { title: 'Prendre rendez-vous', detail: 'Choisissez un créneau pour votre diagnostic gratuit.' },
  { title: 'Faire le diagnostic', detail: 'Pendant 30 min, nous analysons les enjeux d’organisation de votre structure.' },
  { title: 'Recevoir vos priorités', detail: 'Vous repartez avec trois priorités et des pistes d’action adaptées.' },
]
const AXIS_TITLES = ['Clients et développement', 'Visibilité et confiance', 'Équipe et organisation', 'Charges et équipements', 'Accompagnement et financement']

/** Illustration du secteur : icône, services et publics, aux couleurs du secteur. */
function SectorIllustration({ sector, experience }: { sector: SectorConfig; experience: SectorExperience }) {
  const Icon = sector.icon
  return (
    <aside className="sh-visual" style={{ ['--sh-accent' as string]: experience.accent }} aria-label={sector.label.fr}>
      <div className="sh-visual-head">
        <span className="sh-visual-ic"><Icon /></span>
        <div>
          <strong>{sector.label.fr}</strong>
          <small>{SECTOR_UI.home.audience.fr}</small>
        </div>
      </div>
      <ul className="sh-audience">
        {experience.audience.map((item) => <li key={item.fr}><Check /> {item.fr}</li>)}
      </ul>
      <div className="sh-orbit">
        {experience.services.items.map(({ icon: ServiceIcon, title }) => (
          <span key={title.fr} className="sh-chip"><ServiceIcon /> {title.fr}</span>
        ))}
      </div>
    </aside>
  )
}

/** Page d'accueil personnalisée : tout le contenu vient de la configuration du secteur. */
export function SectorHome({ sector, experience }: { sector: SectorConfig; experience: SectorExperience }) {
  const page = SECTOR_PAGES[sector.slug]
  const Icon = sector.icon
  const others = SECTORS_CONFIG.filter((item) => item.slug !== sector.slug)

  return (
    <div className="mk sh-root" style={{ ['--sh-accent' as string]: experience.accent }}>
      {/* Hero */}
      <section className="mk-hero mk-bg-ink">
        <div className="mk-wrap mk-hero-grid">
          <div className="mk-hero-copy">
            <span className="mk-pill"><Icon /> {experience.hero.eyebrow.fr}</span>
            <h1 className="mk-h1">{experience.hero.title.fr} <span className="mk-hl">{experience.hero.highlight.fr}</span></h1>
            <p className="mk-lead" style={{ maxWidth: 580 }}>{experience.hero.lead.fr}</p>
            <div className="mk-cta-row">
              <SignupLink className="mk-btn mk-btn-cyan">{SECTOR_UI.home.cta.fr} <ArrowRight /></SignupLink>
              <Link to="/diagnostic" className="mk-btn mk-btn-line-light">{SECTOR_UI.home.secondary.fr}</Link>
            </div>
            <ul className="mk-checks">{CHECKS.map((item) => <li key={item}><Check /> {item}</li>)}</ul>
          </div>
          <SectorIllustration sector={sector} experience={experience} />
        </div>
      </section>

      {/* Défis */}
      <section className="mk-sec mk-bg-white">
        <div className="mk-wrap">
          <div className="mk-head">
            <p className="mk-eyebrow">{SECTOR_UI.home.challenges.fr}</p>
            <h2 className="mk-h2">{experience.challenges.title.fr}</h2>
            <p className="mk-lead">{page.tension}</p>
          </div>
          <div className="mk-grid-4 sh-cards" style={{ marginTop: 40 }}>
            {experience.challenges.items.map((item) => (
              <div key={item.title.fr} className="mk-card sh-card">
                <span className="sh-card-ic"><AlertTriangle /></span>
                <h3 className="mk-h4">{item.title.fr}</h3>
                <p className="mk-body">{item.detail.fr}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Solutions */}
      <section className="mk-sec mk-bg-cool">
        <div className="mk-wrap">
          <div className="mk-head">
            <p className="mk-eyebrow">{SECTOR_UI.home.services.fr}</p>
            <h2 className="mk-h2">{experience.services.title.fr}</h2>
            <p className="mk-lead">{experience.services.lead.fr}</p>
          </div>
          <div className="mk-grid-2 sh-cards" style={{ marginTop: 40 }}>
            {experience.services.items.map(({ icon: ServiceIcon, title, detail }) => (
              <div key={title.fr} className="mk-card sh-card sh-service">
                <span className="sh-card-ic is-solid"><ServiceIcon /></span>
                <div style={{ display: 'grid', gap: 6 }}>
                  <h3 className="mk-h4">{title.fr}</h3>
                  <p className="mk-body">{detail.fr}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Bénéfices + repères */}
      <section className="mk-sec mk-bg-dark">
        <div className="mk-wrap">
          <div className="mk-head">
            <p className="mk-eyebrow">{SECTOR_UI.home.benefits.fr}</p>
            <h2 className="mk-h2">{experience.benefits.title.fr}</h2>
          </div>
          <div className="mk-steps">
            {experience.benefits.items.map((item, index) => (
              <div key={item.title.fr} className="mk-step">
                <span className="n">0{index + 1}</span>
                <h3 className="mk-h3">{item.title.fr}</h3>
                <p className="mk-body">{item.detail.fr}</p>
              </div>
            ))}
          </div>
          <div className="mk-stats sh-facts" style={{ marginTop: 48 }}>
            {FACTS.map((fact) => (
              <div key={fact.label} className="mk-stat">
                <strong>{fact.value}</strong>
                <span className="mk-h4">{fact.label}</span>
                <p className="mk-small">{fact.detail}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Exemples de situations */}
      <section className="mk-sec mk-bg-warm">
        <div className="mk-wrap">
          <div className="mk-head">
            <p className="mk-eyebrow">{SECTOR_UI.home.examples.fr}</p>
            <h2 className="mk-h2">{page.question}</h2>
            <p className="mk-lead">{SECTOR_UI.home.examplesLead.fr}</p>
          </div>
          <div className="mk-grid-2" style={{ marginTop: 40 }}>
            {experience.examples.map((example) => (
              <article key={example.context.fr} className="mk-card sh-example">
                <span className="sh-example-tag"><Icon /> {example.context.fr}</span>
                <div><small>{SECTOR_UI.home.situation.fr}</small><p className="mk-body">{example.situation.fr}</p></div>
                <div><small>{SECTOR_UI.home.approach.fr}</small><p className="mk-body">{example.approach.fr}</p></div>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* Les 5 axes, formulés pour le secteur */}
      <section className="mk-sec mk-bg-white">
        <div className="mk-wrap mk-split">
          <div className="mk-sticky">
            <p className="mk-eyebrow"><Sparkles className="h-4 w-4" /> {SECTOR_UI.home.axes.fr}</p>
            <h2 className="mk-h2">{SECTOR_UI.home.axesTitle.fr}</h2>
            <p className="mk-lead">{SECTOR_UI.home.axesLead.fr}</p>
            <SignupLink className="mk-btn mk-btn-dark">{SECTOR_UI.home.cta.fr} <ArrowRight /></SignupLink>
          </div>
          <ol className="sh-axes">
            {experience.axes.map((question, index) => (
              <li key={question.fr}>
                <span className="num">0{index + 1}</span>
                <div><small>{AXIS_TITLES[index]}</small><p>{question.fr}</p></div>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* Parcours */}
      <section className="mk-sec mk-bg-dark">
        <div className="mk-wrap">
          <div className="mk-head">
            <p className="mk-eyebrow">Parcours simple</p>
            <h2 className="mk-h2">Comment le diagnostic se déroule.</h2>
          </div>
          <div className="mk-steps">
            {STEPS.map((step, index) => (
              <div key={step.title} className="mk-step">
                <span className="n">0{index + 1}</span>
                <h3 className="mk-h3">{step.title}</h3>
                <p className="mk-body">{step.detail}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* FAQ du secteur + garde-fou */}
      <section className="mk-sec mk-bg-cool">
        <div className="mk-wrap mk-split">
          <div className="mk-sticky">
            <p className="mk-eyebrow">Questions fréquentes · <span>{sector.label.fr}</span></p>
            <h2 className="mk-h2">Ce qu’il faut savoir avant de réserver.</h2>
            <p className="mk-lead"><CheckCircle2 className="inline h-5 w-5" /> {page.guardrail}</p>
          </div>
          <FaqList items={page.faq} />
        </div>
      </section>

      <CtaBand
        eyebrow={sector.label.fr}
        title={experience.conversion.title.fr}
        description={experience.conversion.lead.fr}
        primary={{ label: SECTOR_UI.home.cta.fr, to: '/inscription', search: signupSearch(sector.slug) }}
        secondary={{ label: 'Nous contacter', to: '/contact' }}
        showOffer={false}
      />

      {/* Changer de secteur */}
      <section className="mk-sec-sm mk-bg-white">
        <div className="mk-wrap sh-switch">
          <div>
            <p className="mk-eyebrow">{SECTOR_UI.home.change.fr}</p>
            <p className="mk-body">{others.map((item) => item.label.fr).join(' · ')}</p>
          </div>
          <SectorSwitcher className="is-light" />
        </div>
      </section>
    </div>
  )
}
