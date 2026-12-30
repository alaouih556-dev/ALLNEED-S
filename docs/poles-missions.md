# Pôles d'expertise, missions et livrables

Code : `backend/delivery/` (règles et API) et `src/features/delivery/` (écrans). Test complet : `npm run test:delivery`.

## Mise en service

1. Exécuter `database/migrations/2026-12-26-01-poles-missions.sql` dans Supabase (relançable, n'efface rien). Sans elle, `/api/delivery/*` répond 503 `MIGRATION_REQUIRED`.
2. Redémarrer le backend. Les cinq pôles et les missions des offres se créent au premier démarrage ; les missions existantes sont reprises.
3. « Pôles d'expertise » → « Ajouter une personne » pour créer responsables et experts. Chacun crée son mot de passe par un lien personnel de 48 heures.

## Qui fait quoi

| Rôle | Droits |
|---|---|
| Admin, Account Manager | Pôles, comptes d'experts, devis, paiements, suivi. Peuvent aussi démarrer une mission ou changer son équipe, et contrôlent à la place d'un pôle sans responsable. Un Account Manager ne modifie pas le dossier d'un collègue. |
| `responsable_pole` | Son pôle seulement : démarre les missions avec ses experts, tâches, contrôle qualité et publication au client, disponibilités de l'équipe. Aucun montant. |
| `employe_pole` | Ses missions seulement : tâches, propositions, livrables. Aucun montant. |
| Client `dirigeant` | Demande, devis, retours, choix, validation finale. Les autres comptes de l'entreprise lisent et commentent. |
| CRM affecté | Suivi et contenus publiés, en lecture. |
| Commercial affecté | Avancement des missions des offres, en lecture. |

## Étapes

Tout le monde voit quatre étapes (`missionStep`) : **Préparer → Travailler → Client → Terminé**, avec la personne qui doit agir.

1. L'offre est activée : les missions se créent avec leurs tâches et arrivent chez chaque responsable de pôle.
2. Le responsable clique sur **Démarrer la mission** (`POST /missions/:id/start`) : expert, échéance, tâches. Un seul geste, vérifié en entier avant la première écriture.
3. L'expert fait les tâches, dépose les livrables et les envoie au responsable.
4. Le responsable approuve : le travail est publié au client et l'Account Manager est prévenu.
5. Le client valide (`terminee`) ou demande une correction.

- **Mission personnalisée** : demande → devis (versions, PDF) → accord du client → acompte enregistré puis confirmé → `a_planifier`. Sans acompte confirmé, l'exécution reste fermée.
- **Besoin d'un abonné** : couvert → mission sans devis ; non couvert → devis.
- **Choix A/B** (`needsChoice`) : pour les missions créatives (pôle Marketing par défaut), le client choisit d'abord entre deux propositions, puis reçoit les livrables finaux si `finalizationRequired`. Réglable dans « Missions des offres » et au démarrage.
- **Relecture par la direction** (`secondCheck`, « Modifier la mission ») : facultative, elle ajoute l'étape `attente_publication` avant le client.
- **Tâches** : l'expert les termine lui-même. « Le responsable valide cette tâche » (`needsReview`) ajoute un contrôle sur une tâche précise.
- **Tâches de départ** : tirées des services de chaque pôle, dans `catalog.mjs`, marquées « Contenu à préciser » tant que la direction ne les a pas relues. Un modèle déjà enregistré n'est jamais modifié.
- **Missions déjà ouvertes** : celles qui ont des propositions gardent le choix A/B ; les autres suivent leur modèle.
- `bloquee`, `suspendue`, `annulee` : possibles pendant l'exécution, la reprise revient à l'étape quittée.

Tous les changements passent par `backend/delivery/states.mjs`. Une version envoyée ne se modifie plus : on en crée une nouvelle.

## Fichiers

Stockage privé ; chaque lecture passe par `/api/delivery/files/:id`, qui vérifie les droits. Type vérifié sur le contenu.
Limite : 50 Mo sur un serveur classique, 4 Mo sur Vercel (au-delà, partager un lien).
