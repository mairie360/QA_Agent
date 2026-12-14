# ATP — E-learning (F53-F55)

**Persona**: `personas/testeur-recette.md`
**Objectif métier**: « Je déroule le plan de recette ATP du module E-learning, feature par feature, et je dis pour chacune si elle passe. »
**Comptes**: Un apprenant qui n'est pas Admin (Employee, Manager ou Mayor), le même pour F53-F55. Correspondances: `missions/atp/README.md`.

## Contexte
Partie du plan de recette ATP (`missions/atp/README.md`: règles communes, correspondance prod → dev, comptes, tableau de résultats).
Les features ci-dessous sont celles du fichier, dans son ordre et dans sa langue (anglais), libellés de l'interface compris.

**Si ce module est joué seul**, il dépend de: Un cours court de démonstration déjà présent dans le catalogue. S'il n'y en a aucun: F53-F55 sont « bloqué », ne crée pas de cours.

## Données à produire
Celles des features ci-dessous: chaque nom porte le marqueur de session à la place du suffixe d'équipe (`Community hall refurbishment [QA-xxxx]`).
Ne supprime que les objets que les features nomment (« Obsolete … », Support colleague, Service coordinator, Municipal coordination).

## Features
### F53 — E-learning: Start an existing demonstration course
- **Catégorie**: Critical feature · **statut de développement dans le plan**: In progress
- **Objectif**: Choose and start one short course already available in the catalog.
- **Prérequis**: Account: one Employee (Employé), Manager (Responsable) or Mayor (Maire). Keep the same learner for F53-F55. No course creation is required.
- **Étapes**:
  1. Open E-learning and choose one available short demonstration course.
  2. Start its first part and keep this course and account for the next two steps.
- **Résultat attendu**: The chosen non-Administrator learner can open and start the existing course.

### F54 — E-learning: Resume saved progress
- **Catégorie**: Critical feature · **statut de développement dans le plan**: In progress
- **Objectif**: Return to the same learner's progress.
- **Prérequis**: Account: the same learner as F53, with a role other than Administrator (Admin). Use the same demonstration course and do not repeat on other accounts.
- **Étapes**:
  1. Complete part of the course, then leave it.
  2. Reopen the same course and check the saved progress and resume point.
- **Résultat attendu**: Progress is retained for the chosen learner and the course resumes correctly.

### F55 — E-learning: Complete the existing course
- **Catégorie**: Critical feature · **statut de développement dans le plan**: In progress
- **Objectif**: Finish the chosen course, submit a rating and retain completion.
- **Prérequis**: Account: the same learner as F53-F54, with a role other than Administrator (Admin). Do not create, edit or delete any course.
- **Étapes**:
  1. Complete all required content of the same course and check 100% or Completed.
  2. Use the course rating control to select and submit your rating.
  3. Refresh and reopen the course. Check that completion and your rating are saved. Leave the existing course unchanged.
- **Résultat attendu**: The learner's completed progress and submitted course rating are saved and remain visible after reopening.

## Ce qui fait réussir la mission
Chaque feature a un statut dans le tableau « Résultats ATP » du rapport, avec une preuve; chaque échec est un bug au format « Signaler un bug ».
