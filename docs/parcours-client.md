# Parcours client : inscription → Besoins

Une seule source de vérité : `backend/client-journey.mjs`. Il calcule l'étape et les droits à partir des
enregistrements réels ; le menu, les gardes de pages et les API utilisent ce même calcul.

## Données (aucune nouvelle table)

| Donnée | Enregistrement |
| --- | --- |
| Demande, créneau, équipe (`commercialId`, `crmUserId`), historique (`events`) | `registrations` |
| Diagnostic initial : brouillon (`status: brouillon`) puis `soumis` | `diagnostics` |
| Diagnostic approfondi (`advanced`) et rapport (`report`) | même ligne `diagnostics` |
| Offre activée et ses paiements (`payments`, ajout seul) | `offers` |
| Abonnement choisi et ses paiements (`payments`, ajout seul) | `needsSubscriptions` |
| Rendez-vous dans les agendas Commercial / CRM (`registrationId`) | `crmAppointments` |

## Étapes

1. Formulaire public → demande + créneau réservé → notification Admin et tous les Account Managers. Chacun voit toutes les demandes ; un dossier déjà suivi par un collègue est en lecture seule.
2. Création du compte : e-mail verrouillé, mot de passe, connexion. Pas de code : l'e-mail n'est vérifié que si la personne passe par son lien personnel.
3. Diagnostic 360° obligatoire : 20 questions du secteur, enregistré au fil de l'eau, envoyé seulement complet. Détail : [diagnostic-360.md](diagnostic-360.md).
4. Admin ou Account Manager affecte un Commercial et un Agent CRM (le premier Account Manager qui agit prend le dossier).
5. Commercial : diagnostic approfondi → rapport généré → modifié → validé. Ouvre « Rapport » et « Offres ».
6. Commercial : activation de l'offre et paiements. Ouvre « Missions » et « Abonnement ».
7. Client : choix de l'abonnement. Admin, Account Manager du dossier, Commercial affecté ou Agent CRM affecté : paiement, confirmation, activation. Ouvre « Besoins ».

Suite du parcours (missions, devis, livrables) : [poles-missions.md](poles-missions.md).

`org.journey` marque les entreprises créées par ce parcours : pour elles, la publication du rapport et
l'activation d'une offre ou d'un abonnement passent obligatoirement par ces étapes. Les clients plus anciens gardent leurs accès.

Anciens questionnaires à 40 questions : `npm run diagnostic:questions` régénère `backend/diagnostic-questions.mjs` depuis `src/features/health360`.
Test complet : `npm run test:journey`.
- Avant l'envoi du diagnostic initial, le serveur refuse toutes les routes client sauf compte, notifications et diagnostic (403 `DIAGNOSTIC_REQUIRED`).
