import { CalendarClock, Package, PawPrint, Receipt } from 'lucide-react'
import { b, opt, type SectorExperience } from './types.ts'

export const ANIMALERIE: SectorExperience = {
  slug: 'animalerie-veterinaire',
  accent: '#8b5cf6',
  hero: {
    eyebrow: b('Animalerie & vétérinaire · cliniques, animaleries, toilettage et pensions', 'Pet shops & veterinary · clinics, pet shops, grooming and boarding'),
    title: b('Prendre soin des animaux, sans crouler sous l’organisation.', 'Caring for animals without drowning in organisation.'),
    highlight: b('Simplifions votre quotidien.', 'Let’s simplify your day-to-day.'),
    lead: b('Rendez-vous, urgences, stock, rappels de vaccins, caisse et équipe : nous analysons le fonctionnement de votre établissement pour définir trois priorités concrètes.', 'Appointments, emergencies, stock, vaccine reminders, till and team: we analyse how your business runs to set three concrete priorities.'),
  },
  audience: [b('Cabinets et cliniques vétérinaires', 'Veterinary practices and clinics'), b('Animaleries', 'Pet shops'), b('Salons de toilettage', 'Grooming salons'), b('Pensions et gardes d’animaux', 'Boarding and pet-sitting services')],
  challenges: {
    title: b('Les difficultés que nous entendons le plus souvent', 'The challenges we hear most often'),
    items: [
      { title: b('Un agenda bousculé par les urgences', 'A diary disrupted by emergencies'), detail: b('Consultations, urgences et appels des propriétaires se percutent.', 'Consultations, emergencies and owners’ calls collide.') },
      { title: b('Un stock difficile à suivre', 'Stock that is hard to track'), detail: b('Médicaments, alimentation et accessoires : ruptures et péremptions repérées tard.', 'Medicines, food and accessories: stock-outs and expiry dates spotted late.') },
      { title: b('Des rappels oubliés', 'Forgotten reminders'), detail: b('Vaccins, contrôles et rendez-vous de toilettage ne sont pas toujours relancés.', 'Vaccines, check-ups and grooming appointments are not always followed up.') },
      { title: b('Une clientèle à fidéliser', 'Customers to retain'), detail: b('Les propriétaires comparent et changent facilement d’établissement.', 'Owners compare and switch easily.') },
    ],
  },
  services: {
    title: b('Ce que nous structurons avec vous', 'What we structure with you'),
    lead: b('Des solutions concrètes pour les vétérinaires, animaleries et services aux animaux.', 'Concrete solutions for vets, pet shops and animal services.'),
    items: [
      { icon: CalendarClock, title: b('Rendez-vous et urgences', 'Appointments and emergencies'), detail: b('Prise de rendez-vous, créneaux d’urgence et rappels automatiques.', 'Booking, emergency slots and automatic reminders.') },
      { icon: Package, title: b('Stock et approvisionnement', 'Stock and purchasing'), detail: b('Suivi des médicaments, de l’alimentation et des accessoires, seuils de commande.', 'Tracking medicines, food and accessories, reorder thresholds.') },
      { icon: PawPrint, title: b('Suivi et fidélisation des propriétaires', 'Owner follow-up and loyalty'), detail: b('Rappels de vaccins et de soins, messages après visite, recommandations.', 'Vaccine and care reminders, post-visit messages, referrals.') },
      { icon: Receipt, title: b('Caisse, encaissements et charges', 'Till, payments and costs'), detail: b('Encaissements, marges par activité et charges suivies.', 'Payments, margins by activity and tracked costs.') },
    ],
  },
  benefits: {
    title: b('Ce que vous y gagnez', 'What you gain'),
    items: [
      { title: b('Un agenda plus serein', 'A calmer diary'), detail: b('Les urgences trouvent leur place sans désorganiser la journée.', 'Emergencies fit in without disrupting the day.') },
      { title: b('Moins de ruptures et de pertes', 'Fewer stock-outs and losses'), detail: b('Le stock est suivi avant qu’il manque ou se périme.', 'Stock is tracked before it runs out or expires.') },
      { title: b('Des clients qui reviennent', 'Customers who come back'), detail: b('Chaque animal suivi reçoit ses rappels à temps.', 'Every animal followed gets its reminders on time.') },
    ],
  },
  examples: [
    { context: b('Clinique vétérinaire', 'Veterinary clinic'), situation: b('Les urgences décalent toute la journée et les rappels de vaccins se font quand on y pense.', 'Emergencies push back the whole day and vaccine reminders happen only when someone remembers.'), approach: b('Créneaux réservés aux urgences, rappels planifiés et accueil téléphonique organisé.', 'Slots reserved for emergencies, scheduled reminders and organised phone reception.') },
    { context: b('Animalerie avec toilettage', 'Pet shop with grooming'), situation: b('Le stock d’alimentation est commandé au jugé et les rendez-vous de toilettage sont notés sur papier.', 'Food stock is ordered by guesswork and grooming appointments are noted on paper.'), approach: b('Seuils de réapprovisionnement, agenda de toilettage partagé et rappel avant chaque rendez-vous.', 'Reorder thresholds, a shared grooming diary and a reminder before each appointment.') },
  ],
  axes: [
    b('Mon agenda laisse de la place aux urgences sans désorganiser la journée.', 'My diary leaves room for emergencies without disrupting the day.'),
    b('On me trouve facilement en ligne et mes clients me recommandent.', 'People find me easily online and my clients recommend me.'),
    b('Mon équipe sait qui fait quoi, de l’accueil aux soins.', 'My team knows who does what, from reception to care.'),
    b('Je connais mon stock, mes marges et mes charges.', 'I know my stock, margins and costs.'),
    b('Je connais les aides et financements accessibles à mon établissement.', 'I know the support and funding available to my business.'),
  ],
  conversion: {
    title: b('Faisons le point sur votre clinique ou votre boutique.', 'Let’s review your clinic or shop.'),
    lead: b('Quelques questions sur votre activité et votre organisation, puis un rendez-vous offert pour définir vos trois priorités.', 'A few questions about your business and organisation, then a free meeting to set your three priorities.'),
  },
  assessment: {
    intro: b('Ces questions portent sur votre organisation : aucune donnée nominative de client.', 'These questions cover your organisation: no personal customer data.'),
    questions: [
      { id: 'activite', kind: 'single', required: true, label: b('Quelle est votre activité principale ?', 'What is your main activity?'), options: [opt('veterinaire', 'Cabinet ou clinique vétérinaire', 'Veterinary practice or clinic'), opt('animalerie', 'Animalerie', 'Pet shop'), opt('toilettage', 'Toilettage', 'Grooming'), opt('pension', 'Pension / garde', 'Boarding / pet-sitting')] },
      { id: 'animaux', kind: 'multi', required: true, label: b('Quels animaux accueillez-vous le plus ?', 'Which animals do you see most?'), help: b('Plusieurs réponses possibles.', 'Several answers possible.'), options: [opt('chiens-chats', 'Chiens et chats', 'Dogs and cats'), opt('nac', 'NAC (oiseaux, rongeurs, reptiles…)', 'Exotic pets (birds, rodents, reptiles…)'), opt('equides', 'Équidés', 'Horses'), opt('elevage', 'Animaux d’élevage', 'Farm animals')] },
      { id: 'organisation', kind: 'single', required: true, label: b('Comment sont pris vos rendez-vous ?', 'How are appointments booked?'), options: [opt('telephone', 'Par téléphone', 'By phone'), opt('sans-rdv', 'Surtout sans rendez-vous', 'Mostly walk-in'), opt('en-ligne', 'En ligne', 'Online'), opt('mixte', 'Un mélange', 'A mix')] },
      { id: 'defis', kind: 'multi', required: true, label: b('Quels sont vos principaux défis ?', 'What are your main challenges?'), help: b('Plusieurs réponses possibles.', 'Several answers possible.'), options: [opt('agenda', 'Agenda et urgences', 'Diary and emergencies'), opt('stock', 'Stock et péremptions', 'Stock and expiry dates'), opt('rappels', 'Rappels de vaccins et de soins', 'Vaccine and care reminders'), opt('fidelisation', 'Fidélisation des clients', 'Customer loyalty'), opt('equipe', 'Organisation de l’équipe', 'Team organisation')] },
      { id: 'outil', kind: 'single', label: b('Comment suivez-vous vos clients et leurs animaux ?', 'How do you keep track of customers and their animals?'), options: [opt('papier', 'Sur papier', 'On paper'), opt('excel', 'Sur Excel', 'In Excel'), opt('logiciel', 'Avec un logiciel', 'With software')] },
      { id: 'equipe-taille', kind: 'single', label: b('Combien de personnes travaillent avec vous ?', 'How many people work with you?'), options: [opt('seul', 'Je travaille seul', 'I work alone'), opt('2-5', '2 à 5', '2 to 5'), opt('6-15', '6 à 15', '6 to 15'), opt('plus-15', 'Plus de 15', 'More than 15')] },
    ],
  },
}
