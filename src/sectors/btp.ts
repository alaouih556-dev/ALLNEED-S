import { Building, FileText, HardHat, KeyRound } from 'lucide-react'
import { b, opt, type SectorExperience } from './types.ts'

export const BTP: SectorExperience = {
  slug: 'btp-immobilier',
  accent: '#d97706',
  hero: {
    eyebrow: b('BTP & immobilier · entreprises, promoteurs et agences', 'Construction & real estate · contractors, developers and agencies'),
    title: b('Des chantiers maîtrisés, des projets rentables.', 'Controlled sites, profitable projects.'),
    highlight: b('Structurons votre activité.', 'Let’s structure your business.'),
    lead: b('Devis, chantiers, sous-traitants, commercialisation, mandats et trésorerie : nous analysons le fonctionnement de votre entreprise de construction ou d’immobilier pour définir trois priorités concrètes.', 'Quotes, sites, subcontractors, sales, mandates and cash flow: we analyse how your construction or real estate business runs to set three concrete priorities.'),
  },
  audience: [b('Entreprises de BTP et de second œuvre', 'Construction and finishing contractors'), b('Promoteurs immobiliers', 'Property developers'), b('Agences immobilières', 'Estate agencies'), b('Syndics et gestionnaires de biens', 'Property managers and co-ownership managers')],
  challenges: {
    title: b('Les difficultés que nous entendons le plus souvent', 'The challenges we hear most often'),
    items: [
      { title: b('Des chantiers qui débordent', 'Sites that overrun'), detail: b('Retards, imprévus et coordination des sous-traitants pèsent sur les marges.', 'Delays, surprises and subcontractor coordination eat into margins.') },
      { title: b('Une trésorerie tendue', 'Tight cash flow'), detail: b('Situations de travaux, acomptes et paiements arrivent en décalé.', 'Progress billing, deposits and payments arrive out of step.') },
      { title: b('Des devis difficiles à suivre', 'Quotes that are hard to track'), detail: b('Beaucoup de devis envoyés, peu de relances structurées.', 'Many quotes sent, few structured follow-ups.') },
      { title: b('Une commercialisation à piloter', 'Sales to manage'), detail: b('Prospects, visites et réservations sont suivis dans plusieurs outils.', 'Prospects, viewings and reservations are tracked in several tools.') },
    ],
  },
  services: {
    title: b('Ce que nous structurons avec vous', 'What we structure with you'),
    lead: b('Des solutions concrètes pour la construction, la promotion et l’immobilier.', 'Concrete solutions for construction, development and real estate.'),
    items: [
      { icon: HardHat, title: b('Suivi de chantier', 'Site management'), detail: b('Planning, coordination des équipes et sous-traitants, comptes rendus.', 'Schedules, coordination of crews and subcontractors, reports.') },
      { icon: FileText, title: b('Devis et relances commerciales', 'Quotes and sales follow-ups'), detail: b('Modèles de devis, suivi des relances et taux de transformation.', 'Quote templates, follow-up tracking and conversion rate.') },
      { icon: Building, title: b('Commercialisation des programmes', 'Selling developments'), detail: b('Parcours prospect, visites, réservations et suivi des acquéreurs.', 'Prospect journey, viewings, reservations and buyer follow-up.') },
      { icon: KeyRound, title: b('Mandats et gestion de biens', 'Mandates and property management'), detail: b('Suivi des mandats, relances, charges et copropriétés.', 'Tracking mandates, follow-ups, charges and co-ownerships.') },
    ],
  },
  benefits: {
    title: b('Ce que vous y gagnez', 'What you gain'),
    items: [
      { title: b('Des marges protégées', 'Protected margins'), detail: b('Les écarts de chantier sont repérés avant qu’il soit trop tard.', 'Site variances are spotted before it is too late.') },
      { title: b('Une trésorerie anticipée', 'Anticipated cash flow'), detail: b('Vous savez quand l’argent entre et sort.', 'You know when money comes in and goes out.') },
      { title: b('Plus de devis signés', 'More signed quotes'), detail: b('Chaque devis est suivi jusqu’à la réponse du client.', 'Every quote is followed up until the customer answers.') },
    ],
  },
  examples: [
    { context: b('Entreprise de second œuvre', 'Finishing contractor'), situation: b('Les chantiers se chevauchent et les situations de travaux sont facturées en retard.', 'Sites overlap and progress bills are issued late.'), approach: b('Planning multi-chantiers, compte rendu hebdomadaire et facturation à l’avancement.', 'Multi-site planning, weekly reports and progress-based invoicing.') },
    { context: b('Agence immobilière', 'Estate agency'), situation: b('Les demandes des portails et des réseaux sociaux ne sont pas toutes rappelées.', 'Enquiries from portals and social media are not all called back.'), approach: b('Centralisation des demandes, délais de rappel et suivi des visites.', 'Centralised enquiries, call-back times and viewing follow-up.') },
  ],
  axes: [
    b('Je suis chacun de mes devis et prospects jusqu’à la décision.', 'I follow every quote and prospect until a decision is made.'),
    b('Mes réalisations et mes biens sont bien présentés en ligne.', 'My projects and properties are well presented online.'),
    b('Mes équipes et sous-traitants savent qui fait quoi sur chaque chantier.', 'My crews and subcontractors know who does what on each site.'),
    b('Je connais la marge réelle de chaque chantier ou opération.', 'I know the real margin of each site or operation.'),
    b('Je connais les financements et garanties accessibles à mon entreprise.', 'I know the funding and guarantees available to my company.'),
  ],
  conversion: {
    title: b('Faisons le point sur votre entreprise.', 'Let’s review your company.'),
    lead: b('Quelques questions sur vos chantiers ou vos programmes, puis un rendez-vous offert pour définir vos trois priorités.', 'A few questions about your sites or developments, then a free meeting to set your three priorities.'),
  },
  assessment: {
    intro: b('Ces questions portent sur votre organisation : aucune donnée de client, de locataire ou de copropriétaire.', 'These questions cover your organisation: no customer, tenant or co-owner data.'),
    questions: [
      { id: 'activite', kind: 'single', required: true, label: b('Quelle est votre activité principale ?', 'What is your main activity?'), options: [opt('gros-oeuvre', 'Gros œuvre / construction', 'Structural work / construction'), opt('second-oeuvre', 'Second œuvre / rénovation', 'Finishing work / renovation'), opt('promotion', 'Promotion immobilière', 'Property development'), opt('agence', 'Agence immobilière', 'Estate agency'), opt('syndic', 'Syndic / gestion de biens', 'Co-ownership / property management')] },
      { id: 'volume', kind: 'single', required: true, label: b('Combien de chantiers, programmes ou mandats gérez-vous en même temps ?', 'How many sites, developments or mandates do you run at once?'), options: [opt('1-3', '1 à 3', '1 to 3'), opt('4-10', '4 à 10', '4 to 10'), opt('11-30', '11 à 30', '11 to 30'), opt('plus-30', 'Plus de 30', 'More than 30')] },
      { id: 'clients', kind: 'single', required: true, label: b('Qui sont vos principaux clients ?', 'Who are your main customers?'), options: [opt('particuliers', 'Particuliers', 'Private individuals'), opt('entreprises', 'Entreprises et promoteurs', 'Companies and developers'), opt('publics', 'Marchés publics', 'Public contracts'), opt('mixte', 'Mixte', 'Mixed')] },
      { id: 'defis', kind: 'multi', required: true, label: b('Quels sont vos principaux défis ?', 'What are your main challenges?'), help: b('Plusieurs réponses possibles.', 'Several answers possible.'), options: [opt('delais', 'Délais de chantier', 'Site deadlines'), opt('tresorerie', 'Trésorerie et encaissements', 'Cash flow and collections'), opt('sous-traitants', 'Coordination des sous-traitants', 'Subcontractor coordination'), opt('devis', 'Transformation des devis', 'Converting quotes'), opt('commercialisation', 'Commercialisation et prospects', 'Sales and prospects')] },
      { id: 'devis', kind: 'single', label: b('Comment suivez-vous vos devis ou vos prospects ?', 'How do you track quotes or prospects?'), options: [opt('aucun', 'Pas de suivi formel', 'No formal tracking'), opt('excel', 'Excel ou cahier', 'Excel or notebook'), opt('logiciel', 'Logiciel ou CRM', 'Software or CRM')] },
      { id: 'equipe', kind: 'single', label: b('Combien de personnes compte votre entreprise ?', 'How many people does your company employ?'), options: [opt('moins-10', 'Moins de 10', 'Fewer than 10'), opt('10-50', '10 à 50', '10 to 50'), opt('50-200', '50 à 200', '50 to 200'), opt('plus-200', 'Plus de 200', 'More than 200')] },
    ],
  },
}
