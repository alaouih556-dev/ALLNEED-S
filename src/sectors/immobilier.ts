import { Building, CalendarCheck, KeyRound, Users } from 'lucide-react'
import { b, opt, type SectorExperience } from './types.ts'

export const IMMOBILIER: SectorExperience = {
  slug: 'immobilier',
  accent: '#0284c7',
  hero: {
    eyebrow: b('Immobilier · promoteurs, agences et syndics', 'Real estate · developers, agencies and property managers'),
    title: b('Des biens bien présentés, des prospects bien suivis.', 'Well-presented properties, well-followed prospects.'),
    highlight: b('Structurons votre activité.', 'Let’s structure your business.'),
    lead: b('Prospects, visites, mandats, commercialisation, copropriétés et encaissements : nous analysons le fonctionnement de votre activité immobilière pour définir trois priorités concrètes.', 'Prospects, viewings, mandates, sales, co-ownerships and collections: we analyse how your real estate business runs to set three concrete priorities.'),
  },
  audience: [b('Promoteurs immobiliers', 'Property developers'), b('Agences immobilières', 'Estate agencies'), b('Syndics de copropriété', 'Co-ownership managers'), b('Gestionnaires de biens et de locations', 'Property and rental managers')],
  challenges: {
    title: b('Les difficultés que nous entendons le plus souvent', 'The challenges we hear most often'),
    items: [
      { title: b('Des demandes qui restent sans réponse', 'Enquiries left unanswered'), detail: b('Portails, réseaux sociaux et appels arrivent de partout, sans suivi commun.', 'Portals, social media and calls come from everywhere, with no shared tracking.') },
      { title: b('Une commercialisation à piloter', 'Sales to manage'), detail: b('Prospects, visites et réservations sont suivis dans plusieurs outils.', 'Prospects, viewings and reservations are tracked in several tools.') },
      { title: b('Des charges difficiles à recouvrer', 'Charges that are hard to collect'), detail: b('Les appels de fonds et les relances de copropriété prennent du retard.', 'Calls for funds and co-ownership reminders fall behind.') },
      { title: b('Des mandats peu suivis', 'Mandates with little follow-up'), detail: b('Les propriétaires attendent des nouvelles de leur bien.', 'Owners wait for news about their property.') },
    ],
  },
  services: {
    title: b('Ce que nous structurons avec vous', 'What we structure with you'),
    lead: b('Des solutions concrètes pour la promotion, la transaction et la gestion de biens.', 'Concrete solutions for development, transactions and property management.'),
    items: [
      { icon: Users, title: b('Suivi des prospects', 'Prospect follow-up'), detail: b('Centralisation des demandes, délais de rappel et historique des échanges.', 'Centralised enquiries, call-back times and conversation history.') },
      { icon: CalendarCheck, title: b('Visites et réservations', 'Viewings and reservations'), detail: b('Planning des visites, comptes rendus et suivi jusqu’à la signature.', 'Viewing schedule, reports and follow-up until signing.') },
      { icon: Building, title: b('Commercialisation des programmes', 'Selling developments'), detail: b('Parcours prospect, présentation des lots et suivi des acquéreurs.', 'Prospect journey, presentation of units and buyer follow-up.') },
      { icon: KeyRound, title: b('Mandats et gestion de biens', 'Mandates and property management'), detail: b('Suivi des mandats, relances, charges et copropriétés.', 'Tracking mandates, follow-ups, charges and co-ownerships.') },
    ],
  },
  benefits: {
    title: b('Ce que vous y gagnez', 'What you gain'),
    items: [
      { title: b('Plus de prospects rappelés', 'More prospects called back'), detail: b('Chaque demande a un responsable et une date de rappel.', 'Every enquiry has an owner and a call-back date.') },
      { title: b('Des propriétaires mieux informés', 'Better-informed owners'), detail: b('Un compte rendu régulier sur chaque bien confié.', 'Regular updates on every property entrusted to you.') },
      { title: b('Des encaissements anticipés', 'Anticipated collections'), detail: b('Charges, loyers et acomptes sont suivis et relancés à temps.', 'Charges, rents and deposits are tracked and chased on time.') },
    ],
  },
  examples: [
    { context: b('Agence immobilière', 'Estate agency'), situation: b('Les demandes des portails et des réseaux sociaux ne sont pas toutes rappelées.', 'Enquiries from portals and social media are not all called back.'), approach: b('Centralisation des demandes, délais de rappel et suivi des visites.', 'Centralised enquiries, call-back times and viewing follow-up.') },
    { context: b('Syndic de copropriété', 'Co-ownership manager'), situation: b('Les appels de charges sont relancés à la main et les impayés s’accumulent.', 'Calls for charges are chased by hand and arrears pile up.'), approach: b('Calendrier des appels de fonds, relances planifiées et tableau des impayés.', 'Calendar of calls for funds, scheduled reminders and an arrears board.') },
  ],
  axes: [
    b('Chaque demande de prospect est rappelée et suivie jusqu’à la décision.', 'Every prospect enquiry is called back and followed until a decision.'),
    b('Mes biens et mes programmes sont bien présentés en ligne.', 'My properties and developments are well presented online.'),
    b('Mon équipe sait qui suit chaque mandat, visite ou copropriété.', 'My team knows who handles each mandate, viewing or co-ownership.'),
    b('Je connais la rentabilité de chaque mandat, programme ou immeuble géré.', 'I know the profitability of each mandate, development or managed building.'),
    b('Je connais les financements et dispositifs accessibles à mon activité.', 'I know the funding and schemes available to my business.'),
  ],
  conversion: {
    title: b('Faisons le point sur votre activité immobilière.', 'Let’s review your real estate business.'),
    lead: b('Quelques questions sur vos biens, vos prospects et votre équipe, puis un rendez-vous offert pour définir vos trois priorités.', 'A few questions about your properties, prospects and team, then a free meeting to set your three priorities.'),
  },
  assessment: {
    intro: b('Ces questions portent sur votre organisation : aucune donnée de client, de locataire ou de copropriétaire.', 'These questions cover your organisation: no customer, tenant or co-owner data.'),
    questions: [
      { id: 'activite', kind: 'single', required: true, label: b('Quelle est votre activité immobilière principale ?', 'What is your main real estate activity?'), options: [opt('promotion', 'Promotion immobilière', 'Property development'), opt('transaction', 'Transaction (vente / achat)', 'Sales transactions'), opt('location', 'Location et gestion locative', 'Lettings and rental management'), opt('syndic', 'Syndic / copropriété', 'Co-ownership management')] },
      { id: 'portefeuille', kind: 'single', required: true, label: b('Combien de biens, lots ou mandats gérez-vous ?', 'How many properties, units or mandates do you manage?'), options: [opt('moins-20', 'Moins de 20', 'Fewer than 20'), opt('20-100', '20 à 100', '20 to 100'), opt('100-500', '100 à 500', '100 to 500'), opt('plus-500', 'Plus de 500', 'More than 500')] },
      { id: 'demandes', kind: 'multi', required: true, label: b('D’où viennent vos demandes ?', 'Where do your enquiries come from?'), help: b('Plusieurs réponses possibles.', 'Several answers possible.'), options: [opt('portails', 'Portails immobiliers', 'Property portals'), opt('reseaux', 'Réseaux sociaux', 'Social media'), opt('vitrine', 'Agence / bureau de vente', 'Agency / sales office'), opt('recommandation', 'Recommandations de clients', 'Client referrals')] },
      { id: 'defis', kind: 'multi', required: true, label: b('Quels sont vos principaux défis ?', 'What are your main challenges?'), help: b('Plusieurs réponses possibles.', 'Several answers possible.'), options: [opt('rappels', 'Rappeler tous les prospects', 'Calling back every prospect'), opt('visites', 'Organiser les visites', 'Organising viewings'), opt('mandats', 'Rentrer des mandats', 'Winning mandates'), opt('impayes', 'Charges et loyers impayés', 'Unpaid charges and rents'), opt('equipe', 'Organisation de l’équipe', 'Team organisation')] },
      { id: 'outil', kind: 'single', label: b('Comment suivez-vous vos prospects et vos mandats ?', 'How do you track prospects and mandates?'), options: [opt('aucun', 'Pas de suivi formel', 'No formal tracking'), opt('excel', 'Excel ou cahier', 'Excel or notebook'), opt('logiciel', 'Logiciel ou CRM immobilier', 'Real estate software or CRM')] },
      { id: 'equipe-taille', kind: 'single', label: b('Combien de personnes compte votre structure ?', 'How many people work in your organisation?'), options: [opt('moins-5', 'Moins de 5', 'Fewer than 5'), opt('5-20', '5 à 20', '5 to 20'), opt('plus-20', 'Plus de 20', 'More than 20')] },
    ],
  },
}
