# Diagnostic 360° : 20 questions par secteur

Neuf secteurs, 20 questions chacun, soit 180 au total. Un client ne reçoit que les 20 de son secteur.
Chaque secteur suit le même plan : 4 domaines, et dans chacun 3 questions internes, 1 opportunité et 1 menace.

## Où se trouve quoi

| Élément | Fichier |
| --- | --- |
| Questions, réponses, questions du Commercial, variantes par activité | `backend/diagnostic/content/<secteur>.mjs` |
| Traductions anglaises | `backend/diagnostic/content/en/<secteur>.mjs` |
| Assemblage et contrôle des questionnaires | `backend/diagnostic/build.mjs` |
| Versions (active, conservée, brouillon) | `backend/diagnostic/registry.mjs` |
| Notes, SWOT, recommandations, rapport | `backend/diagnostic/engine.mjs` |
| Services et pôles associés | `backend/diagnostic/services.mjs` |
| Déroulé client et Commercial | `backend/diagnostic/session.mjs`, routes dans `backend/client-journey.mjs` |
| PDF | `backend/diagnostic/pdf.mjs` |
| Écrans | `src/features/diagnostic/` |

## Calculs

- Note en pourcentage : `((somme − n) / (4 × n)) × 100`. Uniquement sur les questions notées.
- « Je ne sais pas » ne compte pas et ne crée aucun constat. Le rapport signale l'évaluation partielle.
- Trois mesures séparées, jamais additionnées : maturité interne, potentiel des opportunités, gravité des menaces.
- Note retenue : celle du Commercial si elle existe, sinon celle du client. Un changement exige une justification ; la réponse du client n'est jamais modifiée.

## SWOT

| Nature | 1–2 | 3 | 4–5 |
| --- | --- | --- | --- |
| Interne | Faiblesse | Axe d'amélioration | Force |
| Opportunité | non retenue | à surveiller | Opportunité |
| Menace | non retenue | à surveiller | Menace |

Une recommandation part toujours d'un constat. Elle ne crée ni offre, ni mission, ni affectation.

## Versions

- Un diagnostic garde la version avec laquelle il a commencé, son questionnaire et son rapport.
- Les questionnaires à 40 questions (version 1) restent lisibles ; leurs notes ne sont pas recalculées.
- L'Admin crée une version dans « Questionnaires » : copie, modification, activation. Une version activée est verrouillée.
- La migration `2026-12-27-01-diagnostic-questionnaires.sql` sert à enregistrer les versions créées par l'Admin.
- Un changement de secteur demande un nouveau diagnostic. L'ancien rapport reste lisible.

Test : `node scripts/test-diagnostic-v2.mjs`.
