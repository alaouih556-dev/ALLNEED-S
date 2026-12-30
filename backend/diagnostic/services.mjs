/*
 * Services proposés par une recommandation : code → pôle et service du catalogue des pôles (backend/delivery/catalog.mjs).
 * Un code pointe toujours vers un service existant : le test `test-diagnostic-v2` le vérifie.
 */
const POLE = { C: 'pole-commercial', M: 'pole-marketing', R: 'pole-rh', O: 'pole-operations', F: 'pole-financement' }
const NAMES = {
  'C:kpi': 'Définir les objectifs commerciaux et les KPI', 'C:crm': 'Mettre en place et optimiser les outils CRM', 'C:fidel': 'Développer les stratégies de fidélisation',
  'C:marche': 'Identifier de nouveaux marchés et opportunités de croissance', 'C:strat': 'Élaborer les stratégies commerciales et les plans de développement', 'C:tdb': 'Mettre en place des tableaux de bord commerciaux',
  'C:prosp': 'Structurer les processus de prospection et d’acquisition de clients', 'C:vente': 'Développer les techniques de vente et de négociation', 'C:audit': 'Réaliser des audits commerciaux et analyser les performances de vente',
  'M:seo': 'Référencement naturel SEO', 'M:site': 'Sites web vitrines', 'M:ecom': 'Sites e-commerce', 'M:id': 'Création et refonte d’identités visuelles', 'M:part': 'Partenariats de visibilité', 'M:reseaux': 'Gestion des réseaux sociaux',
  'M:plan': 'Plans de communication', 'M:camp': 'Campagnes publicitaires digitales', 'M:photo': 'Photographie', 'M:cata': 'Catalogues', 'M:b2b': 'Stratégies d’acquisition', 'M:pos': 'Positionnement et proposition de valeur', 'M:lead': 'Génération de leads',
  'R:resp': 'Définition des responsabilités', 'R:orga': 'Création d’organigrammes', 'R:fiche': 'Élaboration des fiches de poste', 'R:proc': 'Structuration des procédures et méthodes de travail', 'R:form': 'Plans de formation',
  'R:recr': 'Recrutement et intégration', 'R:bes': 'Identification des besoins en recrutement', 'R:comp': 'Développement des compétences',
  'O:couts': 'Analyse des charges et des coûts', 'O:pilot': 'Outils de suivi et de pilotage', 'O:kpi': 'Suivi des indicateurs de performance', 'O:ress': 'Optimisation des ressources', 'O:proc': 'Formalisation des procédures internes',
  'O:dep': 'Identification des dépenses inutiles', 'O:prod': 'Amélioration de la productivité',
  'F:eli': 'Évaluation de l’éligibilité des entreprises', 'F:plan': 'Élaboration des plans de financement', 'F:sect': 'Recherche de dispositifs sectoriels', 'F:acc': 'Identification des programmes d’accompagnement', 'F:prog': 'Identification des mécanismes de financement',
}
export const SERVICES = Object.fromEntries(Object.entries(NAMES).map(([code, name]) => [code, { code, poleId: POLE[code[0]], name }]))
