# ATP — Messagerie (F46-F52)

**Persona**: `personas/testeur-recette.md`
**Objectif métier**: « Je déroule le plan de recette ATP du module Messagerie, feature par feature, et je dis pour chacune si elle passe. »
**Comptes**: Manager (Responsable), Employee (Employé), Mayor (Maire), Reception colleague. Correspondances: `missions/atp/README.md`.

## Contexte
Partie du plan de recette ATP (`missions/atp/README.md`: règles communes, correspondance prod → dev, comptes, tableau de résultats).
Les features ci-dessous sont celles du fichier, dans son ordre et dans sa langue (anglais), libellés de l'interface compris.

**Si ce module est joué seul**, il dépend de: Projet Community hall refurbishment et tâche non terminée Prepare contractor briefing (F21, F27), compte Reception colleague hors groupe (F6). Sinon: prépare-les d'abord comme dans ces features.

## Données à produire
Celles des features ci-dessous: chaque nom porte le marqueur de session à la place du suffixe d'équipe (`Community hall refurbishment [QA-xxxx]`).
Ne supprime que les objets que les features nomment (« Obsolete … », Support colleague, Service coordinator, Municipal coordination).

## Features
### F46 — Messaging: Find a colleague and send a direct message
- **Catégorie**: Critical feature · **statut de développement dans le plan**: In progress
- **Objectif**: Use one direct conversation for the later exchanges.
- **Prérequis**: Manager (Responsable) sends to Employee (Employé). Open their existing conversation or create it once in this step. No other account needs to act here.
- **Étapes**:
  1. As Manager, find Employee in Messaging and open their existing conversation, or start it once.
  2. Send a short coordination update. Keep the conversation for F47-F52.
- **Résultat attendu**: The message appears once under the correct sender in the intended direct conversation.

### F47 — Messaging: Reply, read history and clear unread notices
- **Catégorie**: Critical feature · **statut de développement dans le plan**: In progress
- **Objectif**: Keep a persistent, readable exchange between two colleagues.
- **Prérequis**: Accounts: Manager (Responsable) and Employee (Employé) only, one per independent browser or window. Use the conversation from F46.
- **Étapes**:
  1. As Employee, open the direct conversation. If shown, select nouveaux messages to reach the latest exchange and check that the unread notice clears.
  2. Select Manager’s message to reveal Répondre. Send your reply and check its quoted text before refreshing.
  3. Refresh both views and check the same ordered messages, authors, quote and unread notice, without duplicates.
- **Résultat attendu**: Both participants retain the complete ordered exchange. The reply shows the correct quoted message immediately and after refresh. Reading the latest messages clears that conversation’s unread notice.

### F48 — Messaging: Create a discussion group
- **Catégorie**: Critical feature · **statut de développement dans le plan**: Done
- **Objectif**: Select the intended members for a shared conversation.
- **Prérequis**: Manager (Responsable) creates Community hall coordination with your team suffix. Employee (Employé) and Mayor (Maire) are selected as members and do not need to act in this step.
- **Étapes**:
  1. Create Community hall coordination with Employee and Mayor.
  2. Check the three members including yourself, send an opening message and keep the group for F49.
- **Résultat attendu**: One group is created with the intended members and initial message.

### F49 — Messaging: Read and reply in a discussion group
- **Catégorie**: Critical feature · **statut de développement dans le plan**: Done
- **Objectif**: Exchange messages within the prepared discussion group.
- **Prérequis**: Accounts: Manager (Responsable) and Employee (Employé) only. Use Community hall coordination from F48. Mayor (Maire) is a member but has no action here.
- **Étapes**:
  1. As Employee, reply in the group from F48.
  2. As Manager, refresh and check the reply, author and message order. Keep the group for the following steps.
- **Résultat attendu**: Both participants see the same ordered conversation. Replies persist after refresh with the correct authors.

### F50 — Messaging: Send a contextual project message
- **Catégorie**: Critical feature · **statut de développement dans le plan**: In progress
- **Objectif**: Start a message while retaining its project context.
- **Prérequis**: Account: Manager (Responsable) only. Community hall refurbishment from F21 and the Employee (Employé) conversation from F46 remain available.
- **Étapes**:
  1. Open Community hall refurbishment. Select Plus d’actions > Envoyer un message, then choose Employee as Destinataire.
  2. Enter and send a short update. Check its project reference in the direct conversation. Keep the project and message.
- **Résultat attendu**: The sent message retains an identifiable reference to the correct project.

### F51 — Messaging: Mention a colleague with @
- **Catégorie**: Critical feature · **statut de développement dans le plan**: In progress
- **Objectif**: Notify the intended colleague through a user mention.
- **Prérequis**: Manager (Responsable) sends. Employee (Employé) checks the mention alert in the other browser. Use the same direct conversation.
- **Étapes**:
  1. As Manager, type @, select Employee from the suggestions and send the message.
  2. As Employee, open the mention alert and check that it reaches the correct conversation without duplicate alerts.
- **Résultat attendu**: @ identifies the selected user and the mention alert opens the intended conversation.

### F52 — Messaging: Link a project or task with #
- **Catégorie**: Critical feature · **statut de développement dans le plan**: In progress
- **Objectif**: Open the retained work directly from a message.
- **Prérequis**: Manager (Responsable) sends, Employee (Employé) follows every link. Reception colleague checks only the restricted project link. Keep Community hall refurbishment and the unfinished Prepare contractor briefing task from F21 and F27.
- **Étapes**:
  1. As Manager, type # or select Lier un élément. Choose the full suffixed Community hall refurbishment name and send. Repeat for Prepare contractor briefing, checking its parent project in the suggestions. Repeat for an event kept from F38 that Employee can see.
  2. As Employee, click each # reference. Check that the exact project opens, that the task details open in its own project, and that the event opens on its own day.
  3. As Reception colleague, open only the restricted project link and check that access is refused. Restore Employee and keep all working data.
- **Résultat attendu**: # inserts clickable references to the selected project, task and event. Each one opens the exact item, without granting an unauthorized account access.

## Ce qui fait réussir la mission
Chaque feature a un statut dans le tableau « Résultats ATP » du rapport, avec une preuve; chaque échec est un bug au format « Signaler un bug ».
