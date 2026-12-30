/* Pôles d'expertise : contenu de départ, entièrement modifiable ensuite depuis l'application. */
import { CLOSED, PREPARATION } from './states.mjs'

/** Tables Supabase du module (voir database/migrations/2026-12-26-01-poles-missions.sql). */
export const DELIVERY_TABLES = {
  poles: 'v46_poles', missionTemplates: 'v46_mission_templates', missionTasks: 'v46_mission_tasks', missionProposals: 'v46_mission_proposals',
  missionDeliverables: 'v46_mission_deliverables', missionQuotes: 'v46_mission_quotes', missionPayments: 'v46_mission_payments', missionFeedback: 'v46_mission_feedback',
  missionEvents: 'v46_mission_events', missionComments: 'v46_mission_comments', missionFiles: 'v46_mission_files',
}

export const POLE_MANAGER = 'responsable_pole'
export const POLE_EXPERT = 'employe_pole'
export const POLE_ROLES = new Set([POLE_MANAGER, POLE_EXPERT])

export const DEFAULT_POLES = [
  {
    id: 'pole-commercial', name: 'Développement commercial & Force de vente', managerTitle: 'Responsable Développement commercial & Force de vente',
    description: 'Stratégie commerciale, prospection, outils CRM et performance des équipes de vente.',
    mission: 'Développer le chiffre d’affaires des entreprises en structurant leur stratégie commerciale, en optimisant leurs processus de vente et en améliorant la performance de leurs équipes.',
    services: [{ name: 'Services et domaines d’intervention', items: ['Réaliser des audits commerciaux et analyser les performances de vente', 'Élaborer les stratégies commerciales et les plans de développement', 'Définir les objectifs commerciaux et les KPI', 'Structurer les processus de prospection et d’acquisition de clients', 'Mettre en place et optimiser les outils CRM', 'Organiser et accompagner les équipes de vente', 'Développer les techniques de vente et de négociation', 'Développer les stratégies de fidélisation', 'Mettre en place des tableaux de bord commerciaux', 'Identifier de nouveaux marchés et opportunités de croissance', 'Suivre les résultats et proposer des actions correctives'] }],
    specializations: ['Consultant commercial', 'Business Developer', 'Chargé de prospection', 'Analyste commercial', 'Spécialiste CRM', 'Consultant en stratégie commerciale', 'Formateur en techniques de vente'],
  },
  {
    id: 'pole-marketing', name: 'Visibilité, Marketing & Communication', managerTitle: 'Responsable Visibilité, Marketing & Communication',
    description: 'Identité de marque, présence digitale, contenus et acquisition.',
    mission: 'Développer la visibilité, la notoriété et l’attractivité des entreprises à travers leur identité de marque, leur présence digitale, leurs supports de communication et leurs stratégies marketing.',
    services: [
      { name: 'Stratégie marketing et positionnement', items: ['Audits marketing et analyse des marchés', 'Positionnement et proposition de valeur', 'Stratégies marketing', 'Plans de communication', 'Identification des cibles', 'Stratégies d’acquisition'] },
      { name: 'Identité de marque et branding', items: ['Création et refonte d’identités visuelles', 'Création de logos', 'Chartes graphiques', 'Univers de marque', 'Territoires de communication', 'Harmonisation de l’image de marque'] },
      { name: 'Création digitale et développement web', items: ['Sites web vitrines', 'Sites institutionnels', 'Sites e-commerce', 'Landing pages', 'Pages de conversion', 'UX/UI Design', 'Gestion et optimisation des contenus web', 'Référencement naturel SEO'] },
      { name: 'Création de contenus et communication', items: ['Contenus rédactionnels et commerciaux', 'Création graphique', 'Photographie', 'Production vidéo', 'Catalogues', 'Brochures', 'Présentations', 'Supports publicitaires', 'Contenus pour les réseaux sociaux', 'Communication institutionnelle et commerciale'] },
      { name: 'Marketing digital et acquisition', items: ['Gestion des réseaux sociaux', 'Calendriers éditoriaux', 'Campagnes publicitaires digitales', 'SEO et SEA', 'Email marketing', 'Campagnes SMS', 'Génération de leads', 'Acquisition de prospects', 'Analyse et optimisation des campagnes'] },
      { name: 'Communication et visibilité physique', items: ['Supports imprimés', 'Signalétique', 'Supports événementiels', 'Supports promotionnels', 'Relations publiques', 'Partenariats de visibilité'] },
    ],
    specializations: ['Développeur Frontend', 'Développeur Backend', 'Développeur Full-Stack', 'UX/UI Designer', 'Graphic Designer', 'Brand Designer', 'Community Manager', 'Content Creator', 'Copywriter', 'SEO Specialist', 'SEA Specialist', 'Digital Marketing Specialist', 'Photographe', 'Vidéaste', 'Monteur vidéo', 'Traffic Manager'],
  },
  {
    id: 'pole-rh', name: 'Ressources humaines & Organisation', managerTitle: 'Responsable Ressources humaines & Organisation',
    description: 'Organisation interne, recrutement, compétences et management.',
    mission: 'Structurer l’organisation interne, optimiser la gestion des ressources humaines et développer les compétences afin d’améliorer l’efficacité et la performance collective.',
    services: [{ name: 'Services et domaines d’intervention', items: ['Audits RH et organisationnels', 'Création d’organigrammes', 'Définition des responsabilités', 'Élaboration des fiches de poste', 'Référentiels de compétences', 'Identification des besoins en recrutement', 'Recrutement et intégration', 'Structuration des procédures et méthodes de travail', 'Définition des objectifs individuels et collectifs', 'Accompagnement des managers', 'Plans de formation', 'Développement des compétences', 'Évaluation des performances', 'Gestion du changement', 'Transformation organisationnelle'] }],
    specializations: ['Consultant RH', 'Chargé de recrutement', 'Consultant en organisation', 'Chargé de formation', 'Analyste RH', 'Consultant en management', 'Spécialiste en développement des compétences'],
  },
  {
    id: 'pole-operations', name: 'Accompagnement & Performance opérationnelle', managerTitle: 'Responsable Accompagnement & Performance opérationnelle',
    description: 'Processus, coûts, productivité et outils de pilotage.',
    mission: 'Accompagner les entreprises dans l’amélioration de leur fonctionnement, l’optimisation de leurs ressources, la maîtrise de leurs coûts et la performance de leurs opérations.',
    services: [{ name: 'Services et domaines d’intervention', items: ['Audits opérationnels', 'Analyse des processus internes', 'Identification des dysfonctionnements', 'Identification des points de blocage', 'Analyse des charges et des coûts', 'Identification des dépenses inutiles', 'Optimisation des ressources', 'Optimisation des processus', 'Optimisation des circuits de décision', 'Amélioration de la productivité', 'Formalisation des procédures internes', 'Outils de suivi et de pilotage', 'Plans d’amélioration continue', 'Projets de transformation et de réorganisation', 'Suivi des indicateurs de performance'] }],
    specializations: ['Consultant opérationnel', 'Business Analyst', 'Process Analyst', 'Consultant en optimisation des coûts', 'Consultant en organisation', 'Data Analyst', 'Chef de projet', 'Consultant en amélioration continue', 'Spécialiste en automatisation des processus'],
  },
  {
    id: 'pole-financement', name: 'Financement & Programmes d’accompagnement', managerTitle: 'Responsable Financement & Programmes d’accompagnement',
    description: 'Financements, subventions, business plans et dossiers de candidature.',
    mission: 'Accompagner les entreprises dans la structuration de leurs projets de développement, l’identification des opportunités de financement et l’accès aux dispositifs publics et privés de soutien aux entreprises.',
    services: [{ name: 'Services et domaines d’intervention', items: ['Identification des programmes de financement', 'Identification des programmes d’accompagnement', 'Recherche de subventions et aides publiques', 'Recherche de dispositifs sectoriels', 'Identification des mécanismes de financement', 'Évaluation de l’éligibilité des entreprises', 'Structuration des projets de développement', 'Élaboration des business plans', 'Élaboration des plans de financement', 'Préparation des dossiers de candidature', 'Constitution des dossiers de financement', 'Accompagnement auprès des organismes financeurs', 'Suivi administratif des demandes', 'Suivi des programmes obtenus', 'Identification des partenaires institutionnels, financiers et techniques'] }],
    specializations: ['Consultant en financement', 'Analyste financier', 'Business Plan Specialist', 'Chargé de dossiers de financement', 'Chargé de programmes d’accompagnement', 'Consultant en développement de projets', 'Chargé des relations institutionnelles'],
  },
]

/** Les cinq axes déjà vendus dans les offres : chacun devient un modèle de mission rattaché à son pôle. */
export const AXIS_POLE = { commercial: 'pole-commercial', marketing: 'pole-marketing', rh: 'pole-rh', juridique: 'pole-operations', financement: 'pole-financement' }

/** Pôles créatifs : le client y choisit d'abord entre deux propositions. Ailleurs, l'expert remet directement les livrables. */
const CREATIVE_POLES = new Set(['pole-marketing'])
export const isCreative = (poleId) => CREATIVE_POLES.has(poleId)
/** Fixe le parcours d'une mission : avec choix A/B, ou livrables directs. */
export function setChoice(m, needsChoice) { m.needsChoice = Boolean(needsChoice); m.phase = m.needsChoice ? 'propositions' : 'final' }

/** Tâches de départ, tirées des services de chaque pôle. À relire par la direction : « contentStatus » reste « a_valider ». */
const DEFAULT_TASKS = {
  commercial: ['Réaliser l’audit commercial', 'Définir les objectifs commerciaux et les KPI', 'Élaborer la stratégie commerciale', 'Structurer les processus de prospection'],
  marketing: ['Réaliser l’audit marketing', 'Définir le positionnement et les cibles', 'Préparer le plan de communication', 'Créer les supports de communication'],
  rh: ['Réaliser l’audit RH et organisationnel', 'Créer l’organigramme', 'Rédiger les fiches de poste', 'Structurer les procédures de travail'],
  juridique: ['Analyser les charges et les coûts', 'Identifier les dépenses inutiles', 'Formaliser les procédures internes', 'Rédiger le plan d’amélioration'],
  financement: ['Identifier les programmes de financement', 'Évaluer l’éligibilité de l’entreprise', 'Élaborer le plan de financement', 'Préparer le dossier de candidature'],
}
const defaultTasks = (axisKey) => (DEFAULT_TASKS[axisKey] || []).map((title) => ({ title, description: '', poleId: AXIS_POLE[axisKey], estimateHours: null, weight: 1, dependsOn: [] }))

const DEFAULT_TEMPLATES = [
  ['commercial', 'Commercial & force de vente', 'Structurer la démarche commerciale et renforcer la performance de vente.', ['BASIQUE', 'PRO', 'PERFORMANCE']],
  ['marketing', 'Visibilité, marketing & communication', 'Développer la visibilité et coordonner les actions marketing et de communication.', ['BASIQUE', 'PRO', 'PERFORMANCE']],
  ['rh', 'RH & organisation', 'Faire progresser l’organisation, les rôles et les pratiques RH.', ['PRO', 'PERFORMANCE']],
  ['juridique', 'Réduction des charges & juridique', 'Identifier les leviers de maîtrise des charges et sécuriser les sujets juridiques.', ['PRO', 'PERFORMANCE']],
  ['financement', 'Accompagnement & programmes de financement', 'Identifier et piloter les accompagnements et financements adaptés.', ['PERFORMANCE']],
].map(([axisKey, title, description, offerCodes], order) => ({
  id: `tpl-${axisKey}`, axisKey, title, description, offerCodes, poleId: AXIS_POLE[axisKey], objectives: '', expertise: [], deliverables: [], durationDays: null, priority: 'normale',
  validation: '', tasks: defaultTasks(axisKey), weight: 1, needsChoice: isCreative(AXIS_POLE[axisKey]), finalizationRequired: true, order, active: true, contentStatus: 'a_valider',
}))

/** Départ d'une base neuve et reprise des missions créées avant ce module. Sans effet la fois suivante. */
export function prepareDelivery(db) {
  // Un par un : sur Vercel, seul le pôle modifié est enregistré, les autres doivent rester. Rien ne se supprime ici, un pôle se désactive.
  const missing = (rows, defaults) => structuredClone(defaults).filter((x) => !rows.some((row) => row.id === x.id))
  db.poles.push(...missing(db.poles, DEFAULT_POLES.map((pole, order) => ({ ...pole, order, managerId: null, active: true, history: [] }))))
  db.missionTemplates.push(...missing(db.missionTemplates, DEFAULT_TEMPLATES))
  for (const t of db.missionTemplates) {
    t.needsChoice ??= isCreative(t.poleId)
    // Un modèle jamais relu et sans tâche reçoit les tâches de départ ; un modèle enregistré par la direction ne bouge plus.
    if (t.contentStatus === 'a_valider' && !t.tasks?.length && t.id === `tpl-${t.axisKey}`) t.tasks = defaultTasks(t.axisKey).map((x) => ({ ...x, poleId: t.poleId }))
  }
  for (const m of db.missions) {
    if (m.state || m.outOfPlan || !m.axisKey) continue
    // Un ancien axe jamais compris dans l'offre reste enregistré mais n'est pas une mission du client.
    const code = String(db.offers.find((o) => o.id === m.offerRecordId)?.offerCode || m.offerCode || '').toUpperCase().replace('STARTER', 'BASIQUE')
    const known = DEFAULT_TEMPLATES.find((t) => t.axisKey === m.axisKey)
    if (known && !known.offerCodes.includes(code)) { m.outOfPlan = true; continue }
    const done = ['terminee', 'validee_client'].includes(m.status)
    Object.assign(m, {
      source: 'OFFER', templateId: `tpl-${m.axisKey}`, poleId: AXIS_POLE[m.axisKey] || null, collaboratingPoleIds: [], team: { expertIds: [], primaryExpertId: null }, assignments: [],
      objectives: m.objectives || '', weight: m.weight || 1, finalizationRequired: true, phase: 'propositions',
      state: done ? 'terminee' : 'a_planifier', status: done ? 'terminee' : 'a_faire', completedAt: done ? m.completedAt || m.clientValidatedAt || m.updatedAt || null : null, legacy: true,
    })
  }
  // Missions d'avant le parcours court : celles qui ont déjà des propositions gardent le choix A/B, les autres suivent leur modèle.
  for (const m of db.missions) {
    if (!m.state || m.needsChoice !== undefined || PREPARATION.has(m.state) || !m.poleId) continue
    if (CLOSED.has(m.state) || m.phase === 'final' || db.missionProposals.some((p) => p.missionId === m.id)) m.needsChoice = true
    else setChoice(m, db.missionTemplates.find((t) => t.id === m.templateId)?.needsChoice ?? isCreative(m.poleId))
  }
}
