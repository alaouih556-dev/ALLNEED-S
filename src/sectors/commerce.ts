import { BarChart3, Boxes, ShoppingBag, Users } from 'lucide-react'
import { b, opt, type SectorExperience } from './types.ts'

export const COMMERCE: SectorExperience = {
  slug: 'commerce-distribution',
  accent: '#f59e0b',
  hero: {
    eyebrow: b('Commerce & distribution · boutiques, réseaux et grossistes', 'Retail & distribution · shops, networks and wholesalers'),
    title: b('Vendez plus sereinement.', 'Sell with more peace of mind.'),
    highlight: b('Pilotez stock, ventes et clients.', 'Manage stock, sales and customers.'),
    lead: b('Clientèle, stock, caisse, équipe et canaux de vente : nous analysons le fonctionnement de votre commerce pour identifier trois priorités concrètes et utiles à vos ventes.', 'Customers, stock, tills, team and sales channels: we analyse how your business runs to identify three concrete priorities that help your sales.'),
  },
  audience: [b('Boutiques et magasins indépendants', 'Independent shops and stores'), b('Réseaux de points de vente et franchises', 'Store networks and franchises'), b('Grossistes et distributeurs', 'Wholesalers and distributors'), b('Commerçants qui vendent aussi en ligne', 'Retailers who also sell online')],
  challenges: {
    title: b('Les difficultés que nous entendons le plus souvent', 'The challenges we hear most often'),
    items: [
      { title: b('Un stock difficile à suivre', 'Stock that is hard to track'), detail: b('Ruptures sur les meilleures ventes, surstock sur le reste.', 'Best sellers run out while the rest is overstocked.') },
      { title: b('Des clients qui ne reviennent pas', 'Customers who do not come back'), detail: b('Peu de suivi après l’achat, pas de fichier client exploitable.', 'Little follow-up after purchase and no usable customer list.') },
      { title: b('Des canaux dispersés', 'Scattered channels'), detail: b('Magasin, WhatsApp, réseaux sociaux et site vivent chacun de leur côté.', 'Store, WhatsApp, social media and website each live their own life.') },
      { title: b('Des marges peu lisibles', 'Unclear margins'), detail: b('Prix d’achat, remises et charges ne sont pas rapprochés des ventes.', 'Purchase prices, discounts and costs are not matched against sales.') },
    ],
  },
  services: {
    title: b('Ce que nous structurons avec vous', 'What we structure with you'),
    lead: b('Des solutions concrètes pour le commerce de détail et la distribution.', 'Concrete solutions for retail and distribution.'),
    items: [
      { icon: Boxes, title: b('Stock et approvisionnement', 'Stock and purchasing'), detail: b('Inventaire, seuils de réapprovisionnement et suivi fournisseurs.', 'Inventory, reorder points and supplier tracking.') },
      { icon: Users, title: b('Fidélisation client', 'Customer loyalty'), detail: b('Fichier client, relances et offres pour faire revenir vos clients.', 'Customer list, follow-ups and offers to bring customers back.') },
      { icon: ShoppingBag, title: b('Canaux de vente', 'Sales channels'), detail: b('Articulation magasin, WhatsApp, réseaux sociaux et vente en ligne.', 'Linking store, WhatsApp, social media and online sales.') },
      { icon: BarChart3, title: b('Pilotage des ventes et des marges', 'Sales and margin tracking'), detail: b('Tableau de bord simple : ventes, marges, charges et caisse.', 'A simple dashboard: sales, margins, costs and till.') },
    ],
  },
  benefits: {
    title: b('Ce que vous y gagnez', 'What you gain'),
    items: [
      { title: b('Moins de ruptures', 'Fewer stock-outs'), detail: b('Vous savez quoi commander, et quand.', 'You know what to order, and when.') },
      { title: b('Des clients mieux suivis', 'Better-followed customers'), detail: b('Chaque achat peut devenir une relation.', 'Every purchase can become a relationship.') },
      { title: b('Une vision claire de vos marges', 'A clear view of your margins'), detail: b('Vous décidez de vos prix et promotions en connaissance de cause.', 'You set prices and promotions with full knowledge.') },
    ],
  },
  examples: [
    { context: b('Boutique de prêt-à-porter', 'Clothing store'), situation: b('Les ventes passent par le magasin et Instagram, sans suivi commun du stock.', 'Sales go through the store and Instagram with no shared stock tracking.'), approach: b('Un stock unique, des seuils d’alerte et une routine de commande simple.', 'A single stock, alert thresholds and a simple ordering routine.') },
    { context: b('Distributeur régional', 'Regional distributor'), situation: b('Commandes reçues par téléphone et WhatsApp, tournées organisées au jour le jour.', 'Orders received by phone and WhatsApp, delivery rounds planned day by day.'), approach: b('Centralisation des commandes, planning des tournées et suivi des encaissements.', 'Centralised orders, round planning and payment tracking.') },
  ],
  axes: [
    b('Mes clients reviennent et je sais comment les relancer.', 'My customers come back and I know how to follow up with them.'),
    b('Mes clients me trouvent facilement en magasin comme en ligne.', 'Customers easily find me in store and online.'),
    b('Mon équipe sait gérer la caisse, le stock et les commandes sans moi.', 'My team can handle the till, stock and orders without me.'),
    b('Je connais mes marges, mes charges et mes conditions fournisseurs.', 'I know my margins, costs and supplier terms.'),
    b('Je connais les financements accessibles à mon commerce.', 'I know the funding available to my business.'),
  ],
  conversion: {
    title: b('Faisons le point sur votre commerce.', 'Let’s review your business.'),
    lead: b('Quelques questions sur vos ventes et vos clients, puis un rendez-vous offert pour définir vos trois priorités.', 'A few questions about your sales and customers, then a free meeting to set your three priorities.'),
  },
  assessment: {
    intro: b('Ces questions portent sur votre activité commerciale : aucune donnée client nominative.', 'These questions cover your sales activity: no personal customer data.'),
    questions: [
      { id: 'produits', kind: 'single', required: true, label: b('Quel type de produits vendez-vous ?', 'What type of products do you sell?'), options: [opt('mode', 'Mode et accessoires', 'Fashion and accessories'), opt('alimentaire', 'Alimentaire', 'Food'), opt('maison-electronique', 'Maison, électroménager, électronique', 'Home, appliances, electronics'), opt('beaute-sante', 'Beauté, parapharmacie', 'Beauty, para-pharmacy'), opt('b2b', 'Produits pour professionnels', 'Products for businesses')] },
      { id: 'canaux', kind: 'single', required: true, label: b('Vendez-vous en ligne, en magasin ou les deux ?', 'Do you sell online, in store or both?'), options: [opt('magasin', 'En magasin uniquement', 'In store only'), opt('en-ligne', 'En ligne uniquement', 'Online only'), opt('les-deux', 'Les deux', 'Both'), opt('distribution', 'Vente à des revendeurs', 'Selling to resellers')] },
      { id: 'acquisition', kind: 'multi', required: true, label: b('Comment attirez-vous vos clients aujourd’hui ?', 'How do you attract customers today?'), help: b('Plusieurs réponses possibles.', 'Several answers possible.'), options: [opt('passage', 'Passage et emplacement', 'Foot traffic and location'), opt('reseaux', 'Réseaux sociaux', 'Social media'), opt('whatsapp', 'WhatsApp', 'WhatsApp'), opt('bouche-a-oreille', 'Bouche-à-oreille', 'Word of mouth'), opt('marketplaces', 'Site ou marketplaces', 'Website or marketplaces')] },
      { id: 'defis', kind: 'multi', required: true, label: b('Quels sont vos principaux défis commerciaux ?', 'What are your main sales challenges?'), help: b('Plusieurs réponses possibles.', 'Several answers possible.'), options: [opt('stock', 'Gestion du stock', 'Stock management'), opt('fidelisation', 'Faire revenir les clients', 'Bringing customers back'), opt('nouveaux-clients', 'Trouver de nouveaux clients', 'Finding new customers'), opt('marges', 'Marges et prix', 'Margins and pricing'), opt('equipe', 'Équipe de vente', 'Sales team')] },
      { id: 'points-vente', kind: 'single', label: b('Combien de points de vente avez-vous ?', 'How many outlets do you have?'), options: [opt('aucun', 'Aucun (vente en ligne)', 'None (online sales)'), opt('1', 'Un seul', 'One'), opt('2-5', '2 à 5', '2 to 5'), opt('plus-5', 'Plus de 5', 'More than 5')] },
      { id: 'outil-caisse', kind: 'single', label: b('Comment suivez-vous vos ventes ?', 'How do you track your sales?'), options: [opt('cahier', 'Cahier ou Excel', 'Notebook or Excel'), opt('caisse', 'Logiciel de caisse', 'Till software'), opt('erp', 'Logiciel de gestion complet', 'Full management software'), opt('pas-suivi', 'Pas de suivi régulier', 'No regular tracking')] },
    ],
  },
}
