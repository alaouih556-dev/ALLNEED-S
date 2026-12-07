import { CalendarCheck, ClipboardList, PhoneCall, Wallet } from 'lucide-react'
import { b, opt, type SectorExperience } from './types.ts'

export const SANTE: SectorExperience = {
  slug: 'sante',
  accent: '#0ea5a4',
  hero: {
    eyebrow: b('Santé · médical et paramédical', 'Healthcare · medical and paramedical'),
    title: b('Moins de temps perdu à l’accueil.', 'Less time lost at reception.'),
    highlight: b('Plus de temps pour vos patients.', 'More time for your patients.'),
    lead: b('Rendez-vous, annulations, relances, équipe et charges : nous analysons l’organisation de votre structure de santé pour faire émerger trois priorités concrètes, sans toucher à l’acte médical.', 'Appointments, cancellations, follow-ups, team and costs: we analyse how your healthcare facility is organised to bring out three concrete priorities, without touching medical practice.'),
  },
  audience: [b('Cabinets médicaux et dentaires', 'Medical and dental practices'), b('Centres de santé pluridisciplinaires', 'Multidisciplinary health centres'), b('Cliniques et centres de radiologie', 'Clinics and imaging centres'), b('Laboratoires d’analyses', 'Medical laboratories'), b('Cabinets paramédicaux : kinésithérapie, orthophonie, soins infirmiers', 'Paramedical practices: physiotherapy, speech therapy, nursing care')],
  challenges: {
    title: b('Les difficultés que nous entendons le plus souvent', 'The challenges we hear most often'),
    items: [
      { title: b('Un accueil saturé', 'Overloaded reception'), detail: b('Appels, rendez-vous et demandes de patients arrivent en même temps, toute la journée.', 'Calls, appointments and patient requests all arrive at once, all day long.') },
      { title: b('Des créneaux perdus', 'Lost time slots'), detail: b('Annulations tardives et absences laissent des trous dans le planning.', 'Late cancellations and no-shows leave gaps in the schedule.') },
      { title: b('Des rôles qui se chevauchent', 'Overlapping roles'), detail: b('Accueil, secrétariat et administratif reposent sur les mêmes personnes.', 'Reception, secretarial and admin work rest on the same people.') },
      { title: b('Des charges mal connues', 'Poorly known costs'), detail: b('Matériel, maintenance, logiciels et assurances sont rarement comparés.', 'Equipment, maintenance, software and insurance are rarely compared.') },
    ],
  },
  services: {
    title: b('Ce que nous structurons avec vous', 'What we structure with you'),
    lead: b('Des solutions d’organisation adaptées aux structures de santé, toujours dans le respect de la déontologie.', 'Organisational solutions suited to healthcare facilities, always respecting professional ethics.'),
    items: [
      { icon: CalendarCheck, title: b('Parcours patient et prise de rendez-vous', 'Patient journey and appointment booking'), detail: b('Canaux de prise de rendez-vous, rappels et gestion des annulations.', 'Booking channels, reminders and cancellation handling.') },
      { icon: PhoneCall, title: b('Organisation de l’accueil', 'Reception organisation'), detail: b('Répartition des appels, scripts d’accueil et procédures simples.', 'Call distribution, reception scripts and simple procedures.') },
      { icon: ClipboardList, title: b('Visibilité informative', 'Informative visibility'), detail: b('Fiche d’établissement, site et avis, dans le cadre des règles de votre profession.', 'Facility listing, website and reviews, within your profession’s rules.') },
      { icon: Wallet, title: b('Charges et équipements', 'Costs and equipment'), detail: b('Inventaire des contrats, maintenance et logiciels, puis comparaison.', 'Inventory of contracts, maintenance and software, then comparison.') },
    ],
  },
  benefits: {
    title: b('Ce que vous y gagnez', 'What you gain'),
    items: [
      { title: b('Un planning plus lisible', 'A clearer schedule'), detail: b('Vous savez où se perdent les créneaux et comment y remédier.', 'You know where slots are lost and how to fix it.') },
      { title: b('Une équipe soulagée', 'A relieved team'), detail: b('Chacun connaît son rôle, l’accueil est moins sous pression.', 'Everyone knows their role and reception is under less pressure.') },
      { title: b('Des décisions éclairées', 'Informed decisions'), detail: b('Trois priorités claires avant d’investir dans un nouvel outil.', 'Three clear priorities before investing in a new tool.') },
    ],
  },
  examples: [
    { context: b('Cabinet dentaire, 2 praticiens', 'Dental practice, 2 practitioners'), situation: b('Le téléphone sonne pendant les soins et les rappels de rendez-vous sont faits à la main.', 'The phone rings during treatment and appointment reminders are done by hand.'), approach: b('Cartographie des appels, rappels automatisés et règles d’annulation claires.', 'Call mapping, automated reminders and clear cancellation rules.') },
    { context: b('Centre de santé pluridisciplinaire', 'Multidisciplinary health centre'), situation: b('Chaque praticien gère son agenda à sa façon et l’accueil jongle entre plusieurs outils.', 'Each practitioner runs their diary their own way and reception juggles several tools.'), approach: b('Planning commun, procédures d’accueil partagées et suivi des créneaux vides.', 'Shared schedule, common reception procedures and tracking of empty slots.') },
  ],
  axes: [
    b('Mes créneaux sont remplis comme je le souhaite et les annulations sont suivies.', 'My slots are filled as I wish and cancellations are tracked.'),
    b('Les patients trouvent facilement des informations fiables sur ma structure.', 'Patients easily find reliable information about my facility.'),
    b('L’accueil et le secrétariat savent quoi faire sans me solliciter.', 'Reception and secretarial staff know what to do without asking me.'),
    b('Je connais le coût de mon matériel, de ma maintenance et de mes logiciels.', 'I know the cost of my equipment, maintenance and software.'),
    b('Je connais les programmes de financement accessibles à ma structure de santé.', 'I know the funding programmes available to my healthcare facility.'),
  ],
  conversion: {
    title: b('Faisons le point sur votre structure de santé.', 'Let’s review your healthcare facility.'),
    lead: b('Quelques questions sur votre établissement, puis un rendez-vous offert pour définir vos trois priorités.', 'A few questions about your facility, then a free meeting to set your three priorities.'),
  },
  assessment: {
    intro: b('Ces questions portent uniquement sur l’organisation : aucune donnée patient.', 'These questions only cover organisation: no patient data.'),
    questions: [
      { id: 'etablissement', kind: 'single', required: true, label: b('Quel type d’établissement de santé gérez-vous ?', 'What type of healthcare facility do you manage?'), options: [opt('cabinet-medical', 'Cabinet médical', 'Medical practice'), opt('cabinet-dentaire', 'Cabinet dentaire', 'Dental practice'), opt('centre-sante', 'Centre de santé / polyclinique', 'Health centre / polyclinic'), opt('clinique', 'Clinique', 'Clinic'), opt('laboratoire', 'Laboratoire / imagerie', 'Laboratory / imaging')] },
      { id: 'volume-patients', kind: 'single', required: true, label: b('Combien de patients recevez-vous par semaine ?', 'How many patients do you see per week?'), options: [opt('moins-50', 'Moins de 50', 'Fewer than 50'), opt('50-150', '50 à 150', '50 to 150'), opt('150-400', '150 à 400', '150 to 400'), opt('plus-400', 'Plus de 400', 'More than 400')] },
      { id: 'prise-rdv', kind: 'single', required: true, label: b('Comment vos patients prennent-ils rendez-vous ?', 'How do your patients book appointments?'), options: [opt('telephone', 'Surtout par téléphone', 'Mostly by phone'), opt('whatsapp', 'Téléphone et WhatsApp', 'Phone and WhatsApp'), opt('en-ligne', 'Une partie en ligne', 'Partly online'), opt('sans-rdv', 'Majoritairement sans rendez-vous', 'Mostly walk-ins')] },
      { id: 'defis', kind: 'multi', required: true, label: b('Quels sont vos principaux défis aujourd’hui ?', 'What are your main challenges today?'), help: b('Plusieurs réponses possibles.', 'Several answers possible.'), options: [opt('accueil', 'Accueil et téléphone saturés', 'Overloaded reception and phone'), opt('annulations', 'Annulations et absences', 'Cancellations and no-shows'), opt('equipe', 'Organisation de l’équipe', 'Team organisation'), opt('visibilite', 'Visibilité et avis en ligne', 'Online visibility and reviews'), opt('charges', 'Charges et équipements', 'Costs and equipment')] },
      { id: 'acquisition-rdv', kind: 'single', required: true, label: b('Avez-vous besoin d’aide pour remplir votre agenda ?', 'Do you need help filling your diary?'), options: [opt('oui-prioritaire', 'Oui, c’est prioritaire', 'Yes, it is a priority'), opt('oui-certaines-periodes', 'Oui, à certaines périodes', 'Yes, at certain times'), opt('non-complet', 'Non, mon agenda est complet', 'No, my diary is full')] },
      { id: 'equipe', kind: 'single', label: b('Combien de personnes travaillent dans votre structure ?', 'How many people work in your facility?'), options: [opt('1-3', '1 à 3', '1 to 3'), opt('4-10', '4 à 10', '4 to 10'), opt('11-30', '11 à 30', '11 to 30'), opt('plus-30', 'Plus de 30', 'More than 30')] },
    ],
  },
}
