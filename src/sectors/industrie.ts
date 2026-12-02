import { Cog, PackageCheck, ShieldCheck, TrendingDown } from 'lucide-react'
import { b, opt, type SectorExperience } from './types.ts'

export const INDUSTRIE: SectorExperience = {
  slug: 'industrie-production',
  accent: '#64748b',
  hero: {
    eyebrow: b('Industrie & production · ateliers, usines et agroalimentaire', 'Industry & manufacturing · workshops, factories and food processing'),
    title: b('Produire mieux, livrer à temps.', 'Produce better, deliver on time.'),
    highlight: b('Structurons votre production.', 'Let’s structure your production.'),
    lead: b('Commandes, planification, maintenance, qualité, achats et coûts : nous analysons le fonctionnement de votre unité de production pour définir trois priorités concrètes.', 'Orders, planning, maintenance, quality, purchasing and costs: we analyse how your production unit runs to set three concrete priorities.'),
  },
  audience: [b('Ateliers et PME industrielles', 'Workshops and industrial SMEs'), b('Usines et unités de production', 'Factories and production units'), b('Entreprises agroalimentaires', 'Food processing companies'), b('Sous-traitants industriels', 'Industrial subcontractors')],
  challenges: {
    title: b('Les difficultés que nous entendons le plus souvent', 'The challenges we hear most often'),
    items: [
      { title: b('Des délais qui glissent', 'Slipping deadlines'), detail: b('Les commandes urgentes bousculent un planning peu formalisé.', 'Urgent orders upset a loosely formalised schedule.') },
      { title: b('Des arrêts imprévus', 'Unplanned stoppages'), detail: b('La maintenance est surtout curative et les pannes coûtent cher.', 'Maintenance is mostly reactive and breakdowns are costly.') },
      { title: b('Une qualité irrégulière', 'Uneven quality'), detail: b('Les contrôles dépendent des personnes plutôt que des procédures.', 'Checks depend on people rather than procedures.') },
      { title: b('Des coûts de revient flous', 'Unclear cost prices'), detail: b('Matières, énergie et main-d’œuvre ne sont pas rapprochées des prix de vente.', 'Materials, energy and labour are not matched against selling prices.') },
    ],
  },
  services: {
    title: b('Ce que nous structurons avec vous', 'What we structure with you'),
    lead: b('Des solutions concrètes pour les ateliers et unités de production.', 'Concrete solutions for workshops and production units.'),
    items: [
      { icon: PackageCheck, title: b('Commandes et planification', 'Orders and planning'), detail: b('Suivi des commandes, charge des postes et engagements de délai.', 'Order tracking, workstation load and delivery commitments.') },
      { icon: Cog, title: b('Maintenance et équipements', 'Maintenance and equipment'), detail: b('Plan de maintenance préventive et suivi des équipements critiques.', 'Preventive maintenance plan and tracking of critical equipment.') },
      { icon: ShieldCheck, title: b('Qualité, hygiène et sécurité', 'Quality, hygiene and safety'), detail: b('Procédures, contrôles et traçabilité adaptés à votre activité.', 'Procedures, checks and traceability suited to your activity.') },
      { icon: TrendingDown, title: b('Achats et coûts de revient', 'Purchasing and cost prices'), detail: b('Fournisseurs, consommations et calcul du coût réel par produit.', 'Suppliers, consumption and the real cost per product.') },
    ],
  },
  benefits: {
    title: b('Ce que vous y gagnez', 'What you gain'),
    items: [
      { title: b('Des délais mieux tenus', 'Better-kept deadlines'), detail: b('Un planning réaliste et partagé par l’équipe.', 'A realistic schedule shared by the team.') },
      { title: b('Moins d’arrêts subis', 'Fewer forced stoppages'), detail: b('La maintenance devient planifiée plutôt que subie.', 'Maintenance becomes planned rather than endured.') },
      { title: b('Des prix fondés sur vos vrais coûts', 'Prices based on your real costs'), detail: b('Vous savez ce que chaque produit vous coûte.', 'You know what each product costs you.') },
    ],
  },
  examples: [
    { context: b('Atelier de fabrication métallique', 'Metal fabrication workshop'), situation: b('Les urgences clients passent avant tout et les délais annoncés sont rarement tenus.', 'Customer emergencies come first and quoted lead times are rarely met.'), approach: b('Planning de charge par poste, règles de priorisation et suivi des délais.', 'Workstation load planning, prioritisation rules and lead-time tracking.') },
    { context: b('PME agroalimentaire', 'Food processing SME'), situation: b('Traçabilité et contrôles hygiène sont tenus sur papier, difficilement exploitables.', 'Traceability and hygiene checks are kept on paper and hard to use.'), approach: b('Procédures de contrôle, traçabilité des lots et tableau de bord qualité.', 'Control procedures, batch traceability and a quality dashboard.') },
  ],
  axes: [
    b('Je tiens les délais que j’annonce à mes clients.', 'I meet the lead times I quote to customers.'),
    b('Mes clients et prospects connaissent clairement mon savoir-faire.', 'Customers and prospects clearly know my expertise.'),
    b('Mes équipes suivent des procédures de production et de qualité écrites.', 'My teams follow written production and quality procedures.'),
    b('Je connais mon coût de revient, mes consommations et mes contrats de maintenance.', 'I know my cost price, consumption and maintenance contracts.'),
    b('Je connais les programmes de financement industriels accessibles.', 'I know the industrial funding programmes available.'),
  ],
  conversion: {
    title: b('Faisons le point sur votre production.', 'Let’s review your production.'),
    lead: b('Quelques questions sur vos commandes et votre outil de production, puis un rendez-vous offert pour définir vos trois priorités.', 'A few questions about your orders and production facilities, then a free meeting to set your three priorities.'),
  },
  assessment: {
    intro: b('Ces questions portent sur votre organisation de production : aucune donnée nominative.', 'These questions cover how your production is organised: no personal data.'),
    questions: [
      { id: 'activite', kind: 'single', required: true, label: b('Quel est votre type de production ?', 'What type of production do you run?'), options: [opt('mecanique-metal', 'Mécanique / métallurgie', 'Mechanical / metalworking'), opt('agroalimentaire', 'Agroalimentaire', 'Food processing'), opt('textile', 'Textile / cuir', 'Textile / leather'), opt('plasturgie-chimie', 'Plasturgie / chimie', 'Plastics / chemicals'), opt('autre', 'Autre production', 'Other production')] },
      { id: 'mode-production', kind: 'single', required: true, label: b('Comment produisez-vous ?', 'How do you produce?'), options: [opt('commande', 'À la commande', 'Made to order'), opt('series', 'En séries répétitives', 'Repetitive batches'), opt('sous-traitance', 'En sous-traitance pour d’autres industriels', 'As a subcontractor for other manufacturers'), opt('mixte', 'Mixte', 'Mixed')] },
      { id: 'effectif', kind: 'single', required: true, label: b('Combien de personnes travaillent en production ?', 'How many people work in production?'), options: [opt('moins-10', 'Moins de 10', 'Fewer than 10'), opt('10-50', '10 à 50', '10 to 50'), opt('50-200', '50 à 200', '50 to 200'), opt('plus-200', 'Plus de 200', 'More than 200')] },
      { id: 'defis', kind: 'multi', required: true, label: b('Quels sont vos principaux défis de production ?', 'What are your main production challenges?'), help: b('Plusieurs réponses possibles.', 'Several answers possible.'), options: [opt('delais', 'Respect des délais', 'Meeting deadlines'), opt('pannes', 'Pannes et maintenance', 'Breakdowns and maintenance'), opt('qualite', 'Qualité et non-conformités', 'Quality and non-conformities'), opt('couts', 'Coûts matières et énergie', 'Material and energy costs'), opt('main-oeuvre', 'Recrutement et compétences', 'Hiring and skills')] },
      { id: 'maintenance', kind: 'single', label: b('Comment est organisée votre maintenance ?', 'How is your maintenance organised?'), options: [opt('curative', 'Surtout après les pannes', 'Mostly after breakdowns'), opt('mixte', 'En partie planifiée', 'Partly planned'), opt('preventive', 'Plan préventif suivi', 'A followed preventive plan')] },
      { id: 'clients', kind: 'single', label: b('Qui sont vos principaux clients ?', 'Who are your main customers?'), options: [opt('industriels', 'D’autres industriels', 'Other manufacturers'), opt('distributeurs', 'Distributeurs et grossistes', 'Distributors and wholesalers'), opt('export', 'Clients à l’export', 'Export customers'), opt('publics', 'Marchés publics', 'Public contracts')] },
    ],
  },
}
