import { ClipboardCheck, Megaphone, School, Wallet } from 'lucide-react'
import { b, opt, type SectorExperience } from './types.ts'

export const ENSEIGNEMENT: SectorExperience = {
  slug: 'enseignement-prive',
  accent: '#6366f1',
  hero: {
    eyebrow: b('Enseignement privé · écoles, centres de formation et supérieur', 'Private education · schools, training centres and higher education'),
    title: b('Chaque famille mérite une réponse.', 'Every family deserves an answer.'),
    highlight: b('Structurons vos inscriptions.', 'Let’s structure your enrolment.'),
    lead: b('Admissions, relances des familles, équipe pédagogique et administrative, frais de scolarité : nous analysons le fonctionnement de votre établissement pour définir trois priorités concrètes.', 'Admissions, family follow-ups, teaching and admin staff, tuition fees: we analyse how your institution runs to set three concrete priorities.'),
  },
  audience: [b('Écoles maternelles et primaires privées', 'Private nursery and primary schools'), b('Collèges et lycées privés', 'Private middle and high schools'), b('Centres de formation et de langues', 'Training and language centres'), b('Établissements d’enseignement supérieur', 'Higher education institutions')],
  challenges: {
    title: b('Les difficultés que nous entendons le plus souvent', 'The challenges we hear most often'),
    items: [
      { title: b('Des demandes d’inscription perdues', 'Lost enrolment requests'), detail: b('Appels, messages et visites ne sont pas suivis jusqu’à la décision des familles.', 'Calls, messages and visits are not followed through to the family’s decision.') },
      { title: b('Une rentrée sous pression', 'A stressful start of year'), detail: b('Admissions, emplois du temps et recrutement se concentrent sur quelques semaines.', 'Admissions, timetables and hiring are squeezed into a few weeks.') },
      { title: b('Des impayés difficiles à relancer', 'Unpaid fees that are hard to chase'), detail: b('Le suivi des frais de scolarité repose sur la mémoire de l’équipe.', 'Tuition follow-up relies on the team’s memory.') },
      { title: b('Une image peu valorisée', 'An undervalued image'), detail: b('Le projet pédagogique est fort, mais peu visible en ligne.', 'The educational project is strong but barely visible online.') },
    ],
  },
  services: {
    title: b('Ce que nous structurons avec vous', 'What we structure with you'),
    lead: b('Des solutions d’organisation pensées pour les établissements d’enseignement privé.', 'Organisational solutions designed for private education institutions.'),
    items: [
      { icon: ClipboardCheck, title: b('Parcours d’admission', 'Admissions journey'), detail: b('Suivi de chaque demande, visites, relances et confirmation d’inscription.', 'Tracking every request, visits, follow-ups and enrolment confirmation.') },
      { icon: Megaphone, title: b('Attractivité et image', 'Appeal and image'), detail: b('Présentation du projet pédagogique, site, réseaux et journées portes ouvertes.', 'Presenting your educational project, website, social media and open days.') },
      { icon: School, title: b('Organisation de l’équipe', 'Team organisation'), detail: b('Rôles administratifs, procédures de rentrée et communication avec les familles.', 'Admin roles, start-of-year procedures and communication with families.') },
      { icon: Wallet, title: b('Scolarité et charges', 'Tuition and costs'), detail: b('Suivi des paiements, relances et maîtrise des charges de fonctionnement.', 'Payment tracking, reminders and control of running costs.') },
    ],
  },
  benefits: {
    title: b('Ce que vous y gagnez', 'What you gain'),
    items: [
      { title: b('Des inscriptions mieux suivies', 'Better-tracked enrolment'), detail: b('Aucune famille intéressée n’est oubliée.', 'No interested family is forgotten.') },
      { title: b('Une direction moins sollicitée', 'Less pressure on management'), detail: b('L’équipe sait qui fait quoi, de la demande à la rentrée.', 'The team knows who does what, from request to start of year.') },
      { title: b('Une trésorerie plus stable', 'More stable cash flow'), detail: b('Des frais de scolarité suivis et relancés régulièrement.', 'Tuition fees tracked and chased regularly.') },
    ],
  },
  examples: [
    { context: b('École primaire privée', 'Private primary school'), situation: b('Les demandes arrivent par téléphone et WhatsApp, sans suivi jusqu’à l’inscription.', 'Requests arrive by phone and WhatsApp with no follow-up through to enrolment.'), approach: b('Un tableau de suivi des familles, des relances planifiées et des visites organisées.', 'A family tracking board, scheduled follow-ups and organised visits.') },
    { context: b('Centre de formation professionnelle', 'Vocational training centre'), situation: b('Les sessions se remplissent de façon irrégulière et les règlements sont suivis à la main.', 'Sessions fill up unevenly and payments are tracked by hand.'), approach: b('Calendrier des sessions, parcours d’inscription en ligne et suivi des règlements.', 'Session calendar, online enrolment journey and payment tracking.') },
  ],
  axes: [
    b('Je sais combien de demandes d’inscription aboutissent, et pourquoi les autres échouent.', 'I know how many enrolment requests succeed, and why the others fail.'),
    b('Les familles trouvent facilement notre projet pédagogique en ligne.', 'Families easily find our educational project online.'),
    b('L’équipe administrative gère la rentrée sans tout faire remonter à la direction.', 'The admin team handles the start of year without escalating everything to management.'),
    b('Je connais mes charges de fonctionnement et le suivi des frais de scolarité.', 'I know my running costs and how tuition fees are tracked.'),
    b('Je connais les financements accessibles à mon établissement.', 'I know the funding available to my institution.'),
  ],
  conversion: {
    title: b('Faisons le point sur votre établissement.', 'Let’s review your institution.'),
    lead: b('Quelques questions sur vos inscriptions et votre équipe, puis un rendez-vous offert pour définir vos trois priorités.', 'A few questions about your enrolment and team, then a free meeting to set your three priorities.'),
  },
  assessment: {
    intro: b('Ces questions portent sur l’organisation de l’établissement : aucune donnée d’élève ou de famille.', 'These questions cover how the institution is organised: no student or family data.'),
    questions: [
      { id: 'etablissement', kind: 'single', required: true, label: b('Quel type d’établissement gérez-vous ?', 'What type of institution do you manage?'), options: [opt('maternelle-primaire', 'Maternelle / primaire', 'Nursery / primary'), opt('college-lycee', 'Collège / lycée', 'Middle / high school'), opt('groupe-scolaire', 'Groupe scolaire complet', 'Full school group'), opt('formation', 'Centre de formation ou de langues', 'Training or language centre'), opt('superieur', 'Enseignement supérieur', 'Higher education')] },
      { id: 'effectif', kind: 'single', required: true, label: b('Combien d’élèves ou d’apprenants accueillez-vous ?', 'How many students or learners do you have?'), options: [opt('moins-100', 'Moins de 100', 'Fewer than 100'), opt('100-300', '100 à 300', '100 to 300'), opt('300-800', '300 à 800', '300 to 800'), opt('plus-800', 'Plus de 800', 'More than 800')] },
      { id: 'recrutement', kind: 'multi', required: true, label: b('Comment attirez-vous de nouveaux élèves aujourd’hui ?', 'How do you attract new students today?'), help: b('Plusieurs réponses possibles.', 'Several answers possible.'), options: [opt('bouche-a-oreille', 'Bouche-à-oreille des familles', 'Word of mouth from families'), opt('reseaux', 'Réseaux sociaux', 'Social media'), opt('portes-ouvertes', 'Journées portes ouvertes', 'Open days'), opt('site', 'Site internet', 'Website'), opt('partenariats', 'Partenariats et entreprises', 'Partnerships and companies')] },
      { id: 'defis', kind: 'multi', required: true, label: b('Quels sont vos principaux défis de recrutement ?', 'What are your main recruitment challenges?'), help: b('Plusieurs réponses possibles.', 'Several answers possible.'), options: [opt('suivi-demandes', 'Suivre les demandes jusqu’à l’inscription', 'Following requests through to enrolment'), opt('visibilite', 'Visibilité de l’établissement', 'Visibility of the institution'), opt('concurrence', 'Concurrence locale', 'Local competition'), opt('impayes', 'Frais de scolarité impayés', 'Unpaid tuition fees'), opt('equipe', 'Recrutement des enseignants', 'Hiring teachers')] },
      { id: 'taux-remplissage', kind: 'single', label: b('Vos classes ou sessions sont-elles complètes ?', 'Are your classes or sessions full?'), options: [opt('completes', 'Oui, avec liste d’attente', 'Yes, with a waiting list'), opt('presque', 'Presque complètes', 'Almost full'), opt('places', 'Il reste des places', 'Some places remain'), opt('faible', 'Remplissage insuffisant', 'Not filled enough')] },
      { id: 'suivi-familles', kind: 'single', label: b('Comment suivez-vous les demandes des familles ?', 'How do you track family requests?'), options: [opt('aucun', 'Pas de suivi formel', 'No formal tracking'), opt('cahier', 'Cahier ou Excel', 'Notebook or Excel'), opt('logiciel', 'Logiciel de gestion scolaire', 'School management software')] },
    ],
  },
}
