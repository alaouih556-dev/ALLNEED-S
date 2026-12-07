import { FileText, HardHat, PaintRoller, Sofa } from 'lucide-react'
import { b, opt, type SectorExperience } from './types.ts'

// Slug historique conservé ; l'immobilier (promotion, agences, syndics) a son propre secteur : ./immobilier.ts
export const BTP: SectorExperience = {
  slug: 'btp-immobilier',
  accent: '#d97706',
  hero: {
    eyebrow: b('BTP · construction, aménagement, décoration et tapisserie', 'Construction · building, fit-out, decoration and upholstery'),
    title: b('Des chantiers maîtrisés, des projets rentables.', 'Controlled sites, profitable projects.'),
    highlight: b('Structurons votre activité.', 'Let’s structure your business.'),
    lead: b('Devis, chantiers, poses, fournisseurs, sous-traitants et trésorerie : nous analysons le fonctionnement de votre entreprise pour définir trois priorités concrètes.', 'Quotes, sites, installations, suppliers, subcontractors and cash flow: we analyse how your business runs to set three concrete priorities.'),
  },
  audience: [b('Entreprises de BTP et de gros œuvre', 'Construction and structural work contractors'), b('Entreprises de second œuvre et de rénovation', 'Finishing and renovation contractors'), b('Aménagement intérieur et décoration', 'Interior fit-out and decoration'), b('Tapissiers et ateliers d’ameublement', 'Upholsterers and furnishing workshops')],
  challenges: {
    title: b('Les difficultés que nous entendons le plus souvent', 'The challenges we hear most often'),
    items: [
      { title: b('Des chantiers qui débordent', 'Sites that overrun'), detail: b('Retards, imprévus et coordination des sous-traitants pèsent sur les marges.', 'Delays, surprises and subcontractor coordination eat into margins.') },
      { title: b('Une trésorerie tendue', 'Tight cash flow'), detail: b('Situations de travaux, acomptes et paiements arrivent en décalé.', 'Progress billing, deposits and payments arrive out of step.') },
      { title: b('Des devis difficiles à suivre', 'Quotes that are hard to track'), detail: b('Beaucoup de devis envoyés, peu de relances structurées.', 'Many quotes sent, few structured follow-ups.') },
      { title: b('Des fournitures qui retardent la pose', 'Supplies that delay installation'), detail: b('Tissus, matériaux et éléments sur mesure arrivent sans planning commun.', 'Fabrics, materials and made-to-measure items arrive without a shared schedule.') },
    ],
  },
  services: {
    title: b('Ce que nous structurons avec vous', 'What we structure with you'),
    lead: b('Des solutions concrètes pour la construction, l’aménagement et la décoration.', 'Concrete solutions for construction, fit-out and decoration.'),
    items: [
      { icon: HardHat, title: b('Suivi de chantier', 'Site management'), detail: b('Planning, coordination des équipes et sous-traitants, comptes rendus.', 'Schedules, coordination of crews and subcontractors, reports.') },
      { icon: FileText, title: b('Devis et relances commerciales', 'Quotes and sales follow-ups'), detail: b('Modèles de devis, suivi des relances et taux de transformation.', 'Quote templates, follow-up tracking and conversion rate.') },
      { icon: PaintRoller, title: b('Projets d’aménagement et de décoration', 'Fit-out and decoration projects'), detail: b('Brief client, choix validés, commandes fournisseurs et calendrier de pose.', 'Client brief, approved choices, supplier orders and installation schedule.') },
      { icon: Sofa, title: b('Atelier de tapisserie et sur-mesure', 'Upholstery and made-to-measure workshop'), detail: b('Suivi des commandes, des tissus et matières, et des délais de livraison.', 'Tracking orders, fabrics and materials, and delivery times.') },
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
    { context: b('Atelier de tapisserie et décoration', 'Upholstery and decoration workshop'), situation: b('Les commandes de tissus partent tard et les dates de pose sont repoussées.', 'Fabric orders go out late and installation dates are pushed back.'), approach: b('Validation des choix avec acompte, commande fournisseur immédiate et planning de pose partagé.', 'Choices approved with a deposit, immediate supplier order and a shared installation schedule.') },
  ],
  axes: [
    b('Je suis chacun de mes devis jusqu’à la décision du client.', 'I follow every quote until the customer decides.'),
    b('Mes réalisations sont bien présentées en ligne.', 'My work is well presented online.'),
    b('Mes équipes et sous-traitants savent qui fait quoi sur chaque chantier.', 'My crews and subcontractors know who does what on each site.'),
    b('Je connais la marge réelle de chaque chantier ou projet.', 'I know the real margin of each site or project.'),
    b('Je connais les financements et garanties accessibles à mon entreprise.', 'I know the funding and guarantees available to my company.'),
  ],
  conversion: {
    title: b('Faisons le point sur votre entreprise.', 'Let’s review your company.'),
    lead: b('Quelques questions sur vos chantiers et vos projets, puis un rendez-vous offert pour définir vos trois priorités.', 'A few questions about your sites and projects, then a free meeting to set your three priorities.'),
  },
  assessment: {
    intro: b('Ces questions portent sur votre organisation : aucune donnée client nominative.', 'These questions cover your organisation: no personal customer data.'),
    questions: [
      { id: 'activite', kind: 'single', required: true, label: b('Quelle est votre activité principale ?', 'What is your main activity?'), options: [opt('gros-oeuvre', 'Gros œuvre / construction', 'Structural work / construction'), opt('second-oeuvre', 'Second œuvre / rénovation', 'Finishing work / renovation'), opt('amenagement', 'Aménagement intérieur', 'Interior fit-out'), opt('decoration', 'Décoration', 'Decoration'), opt('tapisserie', 'Tapisserie / ameublement', 'Upholstery / furnishing')] },
      { id: 'volume', kind: 'single', required: true, label: b('Combien de chantiers ou projets menez-vous en même temps ?', 'How many sites or projects do you run at once?'), options: [opt('1-3', '1 à 3', '1 to 3'), opt('4-10', '4 à 10', '4 to 10'), opt('11-30', '11 à 30', '11 to 30'), opt('plus-30', 'Plus de 30', 'More than 30')] },
      { id: 'clients', kind: 'single', required: true, label: b('Qui sont vos principaux clients ?', 'Who are your main customers?'), options: [opt('particuliers', 'Particuliers', 'Private individuals'), opt('entreprises', 'Entreprises et promoteurs', 'Companies and developers'), opt('publics', 'Marchés publics', 'Public contracts'), opt('mixte', 'Mixte', 'Mixed')] },
      { id: 'defis', kind: 'multi', required: true, label: b('Quels sont vos principaux défis ?', 'What are your main challenges?'), help: b('Plusieurs réponses possibles.', 'Several answers possible.'), options: [opt('delais', 'Délais de chantier ou de pose', 'Site or installation deadlines'), opt('tresorerie', 'Trésorerie et encaissements', 'Cash flow and collections'), opt('sous-traitants', 'Coordination des sous-traitants', 'Subcontractor coordination'), opt('devis', 'Transformation des devis', 'Converting quotes'), opt('fournisseurs', 'Fournisseurs et matières', 'Suppliers and materials')] },
      { id: 'devis', kind: 'single', label: b('Comment suivez-vous vos devis ?', 'How do you track your quotes?'), options: [opt('aucun', 'Pas de suivi formel', 'No formal tracking'), opt('excel', 'Excel ou cahier', 'Excel or notebook'), opt('logiciel', 'Logiciel ou CRM', 'Software or CRM')] },
      { id: 'equipe', kind: 'single', label: b('Combien de personnes compte votre entreprise ?', 'How many people does your company employ?'), options: [opt('moins-10', 'Moins de 10', 'Fewer than 10'), opt('10-50', '10 à 50', '10 to 50'), opt('50-200', '50 à 200', '50 to 200'), opt('plus-200', 'Plus de 200', 'More than 200')] },
    ],
  },
}
