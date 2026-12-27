# Pôles d'expertise, missions et livrables

Code : `backend/delivery/` (règles et API) et `src/features/delivery/` (écrans). Test complet : `npm run test:delivery`.

## Mise en service

1. Exécuter `database/migrations/2026-12-26-01-poles-missions.sql` dans Supabase (relançable, n'efface rien). Sans elle, `/api/delivery/*` répond 503 `MIGRATION_REQUIRED`.
2. Redémarrer le backend. Les cinq pôles et les missions des offres se créent au premier démarrage ; les missions existantes sont reprises.
3. « Pôles d'expertise » → « Ajouter une personne » pour créer responsables et experts. Chacun crée son mot de passe par un lien personnel de 48 heures.

## Qui fait quoi

| Rôle | Droits |
|---|---|
| Admin, Account Manager | Pôles, comptes d'experts, devis, paiements, affectations, publication au client. Un Account Manager ne modifie pas le dossier d'un collègue. |
| `responsable_pole` | Son pôle seulement : tâches, contrôle qualité, disponibilités de l'équipe. Aucun montant. |
| `employe_pole` | Ses missions seulement : tâches, propositions, livrables. Aucun montant. |
| Client `dirigeant` | Demande, devis, retours, choix, validation finale. Les autres comptes de l'entreprise lisent et commentent. |
| CRM affecté | Suivi et contenus publiés, en lecture. |
| Commercial affecté | Avancement des missions des offres, en lecture. |

## Étapes

- **Mission incluse** : offre activée → `a_planifier` → experts affectés → en cours.
- **Mission personnalisée** : demande → devis (versions, PDF) → accord du client → acompte enregistré puis confirmé → `a_planifier`. Sans acompte confirmé, l'exécution reste fermée.
- **Besoin d'un abonné** : couvert → mission sans devis ; non couvert → devis.
- **Exécution** : propositions A et B → contrôle du pôle → publication → choix ou corrections → livrables finaux → contrôle → publication → validation du client → `terminee`.
- `bloquee`, `suspendue`, `annulee` : possibles pendant l'exécution, la reprise revient à l'étape quittée.

Tous les changements passent par `backend/delivery/states.mjs`. Une version envoyée ne se modifie plus : on en crée une nouvelle.

## Fichiers

Stockage privé ; chaque lecture passe par `/api/delivery/files/:id`, qui vérifie les droits. Type vérifié sur le contenu.
Limite : 50 Mo sur un serveur classique, 4 Mo sur Vercel (au-delà, partager un lien).
