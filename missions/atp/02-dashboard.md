# ATP — Tableau de bord (F18-F20)

**Persona**: `personas/testeur-recette.md`
**Objectif métier**: « Je déroule le plan de recette ATP du module Tableau de bord, feature par feature, et je dis pour chacune si elle passe. »
**Comptes**: Un seul compte avec du travail existant (Manager de préférence). Correspondances: `missions/atp/README.md`.

## Contexte
Partie du plan de recette ATP (`missions/atp/README.md`: règles communes, correspondance prod → dev, comptes, tableau de résultats).
Les features ci-dessous sont celles du fichier, dans son ordre et dans sa langue (anglais), libellés de l'interface compris.

**Si ce module est joué seul**, il dépend de: Des projets, tâches et événements existants. Sinon: jouer d'abord Projets et Calendrier (F21-F45), puis revenir ici (règle de report de F18).

## Données à produire
Celles des features ci-dessous: chaque nom porte le marqueur de session à la place du suffixe d'équipe (`Community hall refurbishment [QA-xxxx]`).
Ne supprime que les objets que les features nomment (« Obsolete … », Support colleague, Service coordinator, Municipal coordination).

## Features
### F18 — Dashboard: Open your work summary
- **Catégorie**: Critical feature · **statut de développement dans le plan**: In progress
- **Objectif**: Read a dashboard for the chosen account.
- **Prérequis**: Any role can be used. Choose one account with existing projects, tasks and upcoming events for F18-F20. If none has this data, leave these checks pending, complete F21-F45, then return here as Manager (Responsable) before F46.
- **Étapes**:
  1. Open Dashboard with the chosen account and check its identity.
  2. Read recent projects, pending tasks and upcoming events for its permitted scope. Do not repeat with every role. Keep the same account for F19-F20.
- **Résultat attendu**: The chosen account sees its own permitted work with the correct identity.

### F19 — Dashboard: Open summary items and full lists
- **Catégorie**: Critical feature · **statut de développement dans le plan**: In progress
- **Objectif**: Reach the prepared work from its summary.
- **Prérequis**: Use the same account and existing work as F18. Any role is eligible. If these items are not yet available, complete F21-F45 before returning to F18-F20.
- **Étapes**:
  1. Open an available project, task and event from the summary and compare their details.
  2. Return and open the corresponding full lists. Check that each link reaches the intended permitted content.
  3. With pending tasks in at least two projects, select Voir les tâches. Check that the list shows the pending tasks of all these projects, including every task summarized on the dashboard, then open one and check that its details open in its own project.
- **Résultat attendu**: Item and full-list links reach the correct destinations for the chosen role. Voir les tâches opens one list of the account's pending tasks across all its projects, not the tasks of a single project.

### F20 — Dashboard: Compare project and event indicators
- **Catégorie**: Secondary function · **statut de développement dans le plan**: In progress
- **Objectif**: Compare displayed figures with the account's source lists.
- **Prérequis**: Use the same chosen account and existing data as F18-F19. Compare its project and calendar lists for the displayed period. Follow the deferral rule in F18 if the data is not ready.
- **Étapes**:
  1. Compare the displayed project and event indicators with the lists for the same scope and period.
  2. Record the displayed values and period in Feedback, then refresh and check that they remain consistent with the source lists. Do not create or delete data here.
- **Résultat attendu**: Displayed figures match their source lists for the chosen scope and period and remain consistent after refresh.

## Ce qui fait réussir la mission
Chaque feature a un statut dans le tableau « Résultats ATP » du rapport, avec une preuve; chaque échec est un bug au format « Signaler un bug ».
