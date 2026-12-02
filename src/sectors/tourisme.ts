import { BedDouble, Star, UtensilsCrossed, Wallet } from 'lucide-react'
import { b, opt, type SectorExperience } from './types.ts'

export const TOURISME: SectorExperience = {
  slug: 'tourisme-hotellerie-restauration',
  accent: '#ef4444',
  hero: {
    eyebrow: b('Tourisme, hôtellerie & restauration', 'Tourism, hospitality & food service'),
    title: b('Des clients satisfaits, une équipe sereine.', 'Happy guests, a calm team.'),
    highlight: b('Structurons votre accueil.', 'Let’s structure your hospitality.'),
    lead: b('Réservations, avis clients, équipe, stock et saisonnalité : nous analysons le fonctionnement de votre hôtel, riad, restaurant ou agence pour définir trois priorités concrètes.', 'Bookings, guest reviews, team, stock and seasonality: we analyse how your hotel, riad, restaurant or agency runs to set three concrete priorities.'),
  },
  audience: [b('Hôtels, riads et maisons d’hôtes', 'Hotels, riads and guest houses'), b('Restaurants, cafés et traiteurs', 'Restaurants, cafés and caterers'), b('Agences de voyage', 'Travel agencies'), b('Transport et activités touristiques', 'Tourist transport and activities')],
  challenges: {
    title: b('Les difficultés que nous entendons le plus souvent', 'The challenges we hear most often'),
    items: [
      { title: b('Une forte dépendance aux plateformes', 'Heavy reliance on platforms'), detail: b('Les commissions pèsent et les réservations directes restent faibles.', 'Commissions weigh heavily and direct bookings stay low.') },
      { title: b('Des avis difficiles à maîtriser', 'Reviews that are hard to manage'), detail: b('Un avis négatif sans réponse peut coûter plusieurs réservations.', 'An unanswered negative review can cost several bookings.') },
      { title: b('Une saisonnalité marquée', 'Strong seasonality'), detail: b('Équipe, stock et trésorerie doivent suivre les pics et les creux.', 'Team, stock and cash must follow peaks and troughs.') },
      { title: b('Un turnover de l’équipe', 'Staff turnover'), detail: b('Former rapidement chaque nouvel arrivant reste un défi.', 'Training every newcomer quickly remains a challenge.') },
    ],
  },
  services: {
    title: b('Ce que nous structurons avec vous', 'What we structure with you'),
    lead: b('Des solutions concrètes pour l’hébergement, la restauration et le voyage.', 'Concrete solutions for accommodation, food service and travel.'),
    items: [
      { icon: BedDouble, title: b('Réservations et canaux de vente', 'Bookings and sales channels'), detail: b('Équilibre entre plateformes et réservations directes, calendrier et tarifs.', 'Balance between platforms and direct bookings, calendar and rates.') },
      { icon: Star, title: b('Avis et expérience client', 'Reviews and guest experience'), detail: b('Parcours client, réponses aux avis et suivi de la satisfaction.', 'Guest journey, responses to reviews and satisfaction tracking.') },
      { icon: UtensilsCrossed, title: b('Organisation du service', 'Service organisation'), detail: b('Procédures, check-lists et intégration rapide des nouvelles recrues.', 'Procedures, checklists and fast onboarding of new staff.') },
      { icon: Wallet, title: b('Stock, achats et marges', 'Stock, purchasing and margins'), detail: b('Coût matière, fournisseurs et suivi des charges selon la saison.', 'Food cost, suppliers and cost tracking by season.') },
    ],
  },
  benefits: {
    title: b('Ce que vous y gagnez', 'What you gain'),
    items: [
      { title: b('Plus de réservations directes', 'More direct bookings'), detail: b('Moins de dépendance aux commissions des plateformes.', 'Less dependence on platform commissions.') },
      { title: b('Une réputation suivie', 'A monitored reputation'), detail: b('Chaque avis reçoit une réponse adaptée.', 'Every review gets a suitable response.') },
      { title: b('Une équipe opérationnelle plus vite', 'A team that is operational sooner'), detail: b('Des procédures claires pour chaque poste.', 'Clear procedures for every role.') },
    ],
  },
  examples: [
    { context: b('Riad de 10 chambres', '10-room riad'), situation: b('La quasi-totalité des réservations passe par des plateformes, les avis sont rarement traités.', 'Almost all bookings come through platforms and reviews are rarely handled.'), approach: b('Canal de réservation directe, réponses aux avis et parcours client avant l’arrivée.', 'A direct booking channel, review responses and a pre-arrival guest journey.') },
    { context: b('Restaurant de quartier', 'Neighbourhood restaurant'), situation: b('Le coût des ingrédients augmente et le stock est suivi de mémoire.', 'Ingredient costs are rising and stock is tracked from memory.'), approach: b('Fiches techniques, suivi du coût matière et commandes fournisseurs planifiées.', 'Recipe cards, food cost tracking and planned supplier orders.') },
  ],
  axes: [
    b('Je maîtrise mes réservations et la part de mes réservations directes.', 'I control my bookings and my share of direct bookings.'),
    b('Mes avis clients sont suivis et reçoivent une réponse.', 'My guest reviews are monitored and answered.'),
    b('Chaque membre de l’équipe connaît ses procédures, même en haute saison.', 'Every team member knows their procedures, even in high season.'),
    b('Je connais mon coût matière, mes charges et mes commissions.', 'I know my food cost, overheads and commissions.'),
    b('Je connais les financements accessibles à mon établissement touristique.', 'I know the funding available to my tourism business.'),
  ],
  conversion: {
    title: b('Faisons le point sur votre établissement touristique.', 'Let’s review your tourism business.'),
    lead: b('Quelques questions sur vos réservations et votre équipe, puis un rendez-vous offert pour définir vos trois priorités.', 'A few questions about your bookings and team, then a free meeting to set your three priorities.'),
  },
  assessment: {
    intro: b('Ces questions portent sur votre activité : aucune donnée nominative de client ou de voyageur.', 'These questions cover your business: no personal guest or traveller data.'),
    questions: [
      { id: 'etablissement', kind: 'single', required: true, label: b('Quel type d’établissement touristique gérez-vous ?', 'What type of tourism business do you manage?'), options: [opt('hotel', 'Hôtel', 'Hotel'), opt('riad', 'Riad / maison d’hôtes', 'Riad / guest house'), opt('restaurant', 'Restaurant / café', 'Restaurant / café'), opt('agence', 'Agence de voyage', 'Travel agency'), opt('activites', 'Transport ou activités touristiques', 'Tourist transport or activities')] },
      { id: 'capacite', kind: 'single', required: true, label: b('Quelle est votre capacité d’accueil ?', 'What is your capacity?'), help: b('Chambres, couverts ou voyageurs par jour selon votre activité.', 'Rooms, covers or travellers per day depending on your business.'), options: [opt('petite', 'Moins de 15', 'Fewer than 15'), opt('moyenne', '15 à 50', '15 to 50'), opt('grande', '50 à 150', '50 to 150'), opt('tres-grande', 'Plus de 150', 'More than 150')] },
      { id: 'reservations', kind: 'single', required: true, label: b('D’où viennent la plupart de vos réservations ?', 'Where do most of your bookings come from?'), options: [opt('plateformes', 'Plateformes en ligne', 'Online platforms'), opt('direct', 'Réservations directes', 'Direct bookings'), opt('agences', 'Agences et tour-opérateurs', 'Agencies and tour operators'), opt('passage', 'Clients de passage', 'Walk-in guests')] },
      { id: 'defis', kind: 'multi', required: true, label: b('Quels sont vos principaux défis ?', 'What are your main challenges?'), help: b('Plusieurs réponses possibles.', 'Several answers possible.'), options: [opt('commissions', 'Commissions des plateformes', 'Platform commissions'), opt('avis', 'Avis et réputation', 'Reviews and reputation'), opt('saisonnalite', 'Basse saison', 'Low season'), opt('equipe', 'Recrutement et formation', 'Hiring and training'), opt('couts', 'Coût matière et charges', 'Food cost and overheads')] },
      { id: 'saisonnalite', kind: 'single', label: b('Votre activité est-elle saisonnière ?', 'Is your business seasonal?'), options: [opt('forte', 'Très saisonnière', 'Highly seasonal'), opt('moderee', 'Quelques pics dans l’année', 'A few peaks a year'), opt('stable', 'Stable toute l’année', 'Steady all year')] },
      { id: 'avis', kind: 'single', label: b('Répondez-vous aux avis de vos clients ?', 'Do you respond to guest reviews?'), options: [opt('toujours', 'Toujours', 'Always'), opt('parfois', 'Parfois', 'Sometimes'), opt('jamais', 'Rarement ou jamais', 'Rarely or never')] },
    ],
  },
}
