import { CalendarClock, Hammer, Receipt, Sparkles } from 'lucide-react'
import { b, opt, type SectorExperience } from './types.ts'

export const SERVICES: SectorExperience = {
  slug: 'services-artisanat',
  accent: '#10b981',
  hero: {
    eyebrow: b('Artisanat & professions libérales · artisans, ateliers et cabinets', 'Crafts & independent professions · craftspeople, workshops and firms'),
    title: b('Votre savoir-faire mérite une organisation à sa hauteur.', 'Your expertise deserves an organisation to match.'),
    highlight: b('Gagnons du temps ensemble.', 'Let’s save time together.'),
    lead: b('Demandes clients, devis, planning, facturation et visibilité : nous analysons le fonctionnement de votre activité pour définir trois priorités concrètes et libérer du temps pour votre métier.', 'Customer requests, quotes, scheduling, invoicing and visibility: we analyse how your business runs to set three concrete priorities and free up time for your craft.'),
  },
  audience: [b('Artisans et ateliers', 'Craftspeople and workshops'), b('Professions libérales : avocats, architectes, experts-comptables, consultants', 'Independent professionals: lawyers, architects, accountants, consultants'), b('Cabinets et sociétés de services', 'Firms and service companies'), b('Services à domicile', 'Home services')],
  challenges: {
    title: b('Les difficultés que nous entendons le plus souvent', 'The challenges we hear most often'),
    items: [
      { title: b('Trop de temps sur l’administratif', 'Too much time on admin'), detail: b('Devis, factures et relances se font le soir, après le travail.', 'Quotes, invoices and reminders are done in the evening, after work.') },
      { title: b('Un agenda difficile à tenir', 'A diary that is hard to keep'), detail: b('Rendez-vous, interventions et urgences se percutent.', 'Appointments, jobs and emergencies collide.') },
      { title: b('Des paiements en retard', 'Late payments'), detail: b('Les factures impayées sont relancées tard, ou pas du tout.', 'Unpaid invoices are chased late, or not at all.') },
      { title: b('Une activité peu visible', 'Low visibility'), detail: b('Le travail est reconnu par vos clients, mais peu connu au-delà.', 'Your work is valued by your clients but little known beyond them.') },
    ],
  },
  services: {
    title: b('Ce que nous structurons avec vous', 'What we structure with you'),
    lead: b('Des solutions simples pour les artisans et les professions libérales.', 'Simple solutions for craftspeople and independent professionals.'),
    items: [
      { icon: CalendarClock, title: b('Planning et interventions', 'Scheduling and jobs'), detail: b('Prise de rendez-vous, organisation des interventions et des déplacements.', 'Booking, organising jobs and travel.') },
      { icon: Receipt, title: b('Devis, facturation et relances', 'Quotes, invoicing and reminders'), detail: b('Modèles de devis, facturation rapide et suivi des paiements.', 'Quote templates, fast invoicing and payment tracking.') },
      { icon: Sparkles, title: b('Visibilité et recommandations', 'Visibility and referrals'), detail: b('Fiche en ligne, réalisations, avis et bouche-à-oreille organisé.', 'Online listing, portfolio, reviews and organised word of mouth.') },
      { icon: Hammer, title: b('Achats et charges', 'Purchasing and costs'), detail: b('Fournisseurs, matières, assurances et outils comparés.', 'Suppliers, materials, insurance and tools compared.') },
    ],
  },
  benefits: {
    title: b('Ce que vous y gagnez', 'What you gain'),
    items: [
      { title: b('Du temps pour votre métier', 'Time for your craft'), detail: b('Moins d’heures perdues sur l’administratif.', 'Fewer hours lost on admin.') },
      { title: b('Des paiements plus réguliers', 'More regular payments'), detail: b('Chaque facture est suivie jusqu’à son règlement.', 'Every invoice is followed until it is paid.') },
      { title: b('De nouveaux clients', 'New customers'), detail: b('Votre savoir-faire devient visible et recommandable.', 'Your expertise becomes visible and easy to recommend.') },
    ],
  },
  examples: [
    { context: b('Artisan plombier-chauffagiste', 'Plumbing and heating craftsman'), situation: b('Les devis sont faits tard le soir et une partie n’est jamais relancée.', 'Quotes are written late at night and some are never followed up.'), approach: b('Modèles de devis, relances planifiées et facturation dès la fin de l’intervention.', 'Quote templates, scheduled follow-ups and invoicing as soon as the job ends.') },
    { context: b('Cabinet de conseil', 'Consulting firm'), situation: b('Les missions s’enchaînent sans suivi du temps passé ni des paiements.', 'Assignments follow one another with no tracking of time or payments.'), approach: b('Suivi du temps par mission, facturation régulière et tableau de trésorerie.', 'Time tracking per assignment, regular invoicing and a cash-flow board.') },
  ],
  axes: [
    b('Mon agenda est rempli comme je le souhaite, sans courir après les clients.', 'My diary is as full as I want, without chasing customers.'),
    b('On me trouve facilement en ligne et mes clients me recommandent.', 'People find me easily online and my clients recommend me.'),
    b('Les tâches administratives ne me prennent pas mes soirées.', 'Admin tasks do not take up my evenings.'),
    b('Je connais mes charges, mes marges et mes délais de paiement.', 'I know my costs, margins and payment times.'),
    b('Je connais les aides accessibles aux artisans et prestataires.', 'I know the support available to craftspeople and service providers.'),
  ],
  conversion: {
    title: b('Faisons le point sur votre activité.', 'Let’s review your business.'),
    lead: b('Quelques questions sur vos clients et votre organisation, puis un rendez-vous offert pour définir vos trois priorités.', 'A few questions about your customers and organisation, then a free meeting to set your three priorities.'),
  },
  assessment: {
    intro: b('Ces questions portent sur votre organisation : aucune donnée client nominative.', 'These questions cover your organisation: no personal customer data.'),
    questions: [
      { id: 'activite', kind: 'single', required: true, label: b('Quelle est votre activité ?', 'What is your business?'), options: [opt('services-entreprises', 'Services aux entreprises', 'Business services'), opt('artisan-batiment', 'Artisan du bâtiment', 'Building craftsperson'), opt('artisan-art', 'Artisanat d’art / atelier', 'Arts and crafts / workshop'), opt('liberale', 'Profession libérale', 'Independent profession'), opt('domicile', 'Services à domicile', 'Home services')] },
      { id: 'clients', kind: 'single', required: true, label: b('Qui sont vos clients ?', 'Who are your customers?'), options: [opt('particuliers', 'Des particuliers', 'Private individuals'), opt('entreprises', 'Des entreprises', 'Businesses'), opt('mixte', 'Les deux', 'Both')] },
      { id: 'acquisition', kind: 'multi', required: true, label: b('Comment trouvez-vous vos clients ?', 'How do you find customers?'), help: b('Plusieurs réponses possibles.', 'Several answers possible.'), options: [opt('recommandation', 'Recommandations de clients', 'Client referrals'), opt('reseaux', 'Réseaux sociaux', 'Social media'), opt('annuaires', 'Annuaires et plateformes', 'Directories and platforms'), opt('prospection', 'Prospection directe', 'Direct prospecting'), opt('site', 'Site internet', 'Website')] },
      { id: 'defis', kind: 'multi', required: true, label: b('Quels sont vos principaux défis ?', 'What are your main challenges?'), help: b('Plusieurs réponses possibles.', 'Several answers possible.'), options: [opt('administratif', 'Temps passé sur l’administratif', 'Time spent on admin'), opt('paiements', 'Retards de paiement', 'Late payments'), opt('nouveaux-clients', 'Trouver de nouveaux clients', 'Finding new customers'), opt('planning', 'Organisation du planning', 'Scheduling'), opt('prix', 'Fixer le bon prix', 'Setting the right price')] },
      { id: 'taille', kind: 'single', label: b('Travaillez-vous seul ou en équipe ?', 'Do you work alone or with a team?'), options: [opt('seul', 'Seul', 'Alone'), opt('2-5', '2 à 5 personnes', '2 to 5 people'), opt('6-20', '6 à 20 personnes', '6 to 20 people'), opt('plus-20', 'Plus de 20 personnes', 'More than 20 people')] },
      { id: 'facturation', kind: 'single', label: b('Comment établissez-vous vos devis et factures ?', 'How do you produce quotes and invoices?'), options: [opt('main', 'À la main ou sur Word', 'By hand or in Word'), opt('excel', 'Sur Excel', 'In Excel'), opt('logiciel', 'Avec un logiciel', 'With software')] },
    ],
  },
}
