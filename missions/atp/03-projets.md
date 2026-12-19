# ATP — Projets et tâches (F21-F37)

**Persona**: `personas/testeur-recette.md`
**Objectif métier**: « Je déroule le plan de recette ATP du module Projets et tâches, feature par feature, et je dis pour chacune si elle passe. »
**Comptes**: Manager (Responsable), Employee (Employé), Mayor (Maire). Correspondances: `missions/atp/README.md`.

## Contexte
Partie du plan de recette ATP (`missions/atp/README.md`: règles communes, correspondance prod → dev, comptes, tableau de résultats).
Les features ci-dessous sont celles du fichier, dans son ordre et dans sa langue (anglais), libellés de l'interface compris.

**Si ce module est joué seul**, il dépend de: Compte Manager (F2) et groupes Technical services / Administrative services (F14). S'ils n'existent pas pour ta session: crée-les d'abord comme en F2 et F14, et note-le (kind `data`).

## Données à produire
Celles des features ci-dessous: chaque nom porte le marqueur de session à la place du suffixe d'équipe (`Community hall refurbishment [QA-xxxx]`).
Ne supprime que les objets que les features nomment (« Obsolete … », Support colleague, Service coordinator, Municipal coordination).

## Features
### F21 — Projects: Create the working projects
- **Catégorie**: Critical feature · **statut de développement dans le plan**: In progress
- **Objectif**: Prepare the projects reused throughout the journey.
- **Prérequis**: Manager (Responsable) creates the three Technical services projects. Mayor (Maire) creates the Administrative services project. Use the groups from F14 and your team suffix. Choose different priorities and future project deadlines later than their task deadlines in F27.
- **Étapes**:
  1. As Manager, select Nouveau projet. Enter the title, description, Technical services and deadline. Select Suivant, choose yourself as Responsable and a priority. Skip optional tasks with Passer au récapitulatif, then select Créer le projet. Repeat for Community hall refurbishment, Completed works and Obsolete works.
  2. As Mayor, use the same process for Reception desk planning in Administrative services, assigned to Reception colleague. Keep its link for F23.
  3. Return to Manager. Refresh and keep all four projects. Note a word from the main description for F25.
- **Résultat attendu**: All four projects retain their entered details and group context. The main project must remain through F57.

### F22 — Projects: Maintain direct project assignments
- **Catégorie**: Critical feature · **statut de développement dans le plan**: In progress
- **Objectif**: Add and remove a colleague while preserving the principal assignee.
- **Prérequis**: Account: Manager (Responsable) only. Use Community hall refurbishment from F21 and the supplied Employee (Employé).
- **Étapes**:
  1. Add Employee to the main project, save and refresh. Check that Manager remains the principal assignee.
  2. Remove Employee, then add Employee again and refresh. Keep the restored assignment for the later task work.
- **Résultat attendu**: Direct assignments persist without replacing the principal assignee or affecting other members.

### F23 — Projects: Compare role-based visibility
- **Catégorie**: Critical feature · **statut de développement dans le plan**: In progress
- **Objectif**: Check the employee, team and municipality-wide views.
- **Prérequis**: Accounts: Employee (Employé), Manager (Responsable) and Mayor (Maire) only, for the comparisons below. Use the four projects from F21.
- **Étapes**:
  1. As Employee, open Community hall refurbishment and Completed works. Check that Reception desk planning and its saved direct link are refused.
  2. As Manager, check the Technical services projects. As Mayor, check all four projects. Keep the projects unchanged.
- **Résultat attendu**: Each account sees its permitted scope and the out-of-scope link does not expose its project.

### F25 — Projects: Search by name and description
- **Catégorie**: User interface · **statut de développement dans le plan**: Done
- **Objectif**: Locate the saved project without changing its data.
- **Prérequis**: Account: Manager (Responsable) only. Use the projects from F21. No repeat on other accounts is needed.
- **Étapes**:
  1. Search using the full suffixed name of Community hall refurbishment, then a word from its description saved in F21.
  2. Search for a name with no match, then clear the search. Keep all projects.
- **Résultat attendu**: Search matches names and descriptions accurately, shows a clear empty result and restores the list.

### F26 — Projects: Combine project filters
- **Catégorie**: User interface · **statut de développement dans le plan**: Done
- **Objectif**: Narrow the project list using its saved information.
- **Prérequis**: Account: Manager (Responsable) only. Use the different dates and priorities prepared in F21.
- **Étapes**:
  1. Apply status, priority and date filters separately, then together.
  2. Compare the results with the saved project details and clear every filter.
- **Résultat attendu**: Only matching authorized projects appear. Clearing the filters restores the full permitted list.

### F27 — Projects: Create the working tasks
- **Catégorie**: Critical feature · **statut de développement dans le plan**: In progress
- **Objectif**: Prepare separate tasks for progress, search and safe deletion.
- **Prérequis**: Account: Manager (Responsable) only. Use your Community hall refurbishment project from F21. Employee (Employé) is the assignee for the main-project tasks. Append your team suffix to every task name, including Review scope in both separate projects.
- **Étapes**:
  1. In Community hall refurbishment, select Nouvelle tâche. Enter Prepare contractor briefing, a description and a future deadline within the project period. Select Suivant, choose Employee and a priority, then Suivant and Ajouter la tâche.
  2. Repeat for Check site access and Obsolete briefing, using different dates and priorities. Keep Employee assigned to all three.
  3. In Completed works and Obsolete works, add one Review scope task each, assigned to yourself. Keep all five tasks.
- **Résultat attendu**: Tasks belong to the intended projects and retain their fields. Only the items named Obsolete may be deleted later.

### F28 — Projects: Edit a task and its assignment
- **Catégorie**: Critical feature · **statut de développement dans le plan**: In progress
- **Objectif**: Update task content without changing another task.
- **Prérequis**: Account: Manager (Responsable) only. Use Prepare contractor briefing from F27.
- **Étapes**:
  1. Change its description, due date and priority, temporarily assign yourself, then save and reopen.
  2. Restore Employee as assignee and refresh. Keep Employee assigned before F29-F31.
- **Résultat attendu**: The selected task retains valid changes and the restored Employee assignment. Other tasks remain unchanged.

### F29 — Projects: Update assigned work
- **Catégorie**: Critical feature · **statut de développement dans le plan**: Done
- **Objectif**: Report progress on an assigned task.
- **Prérequis**: Employee (Employé) changes the task. Manager (Responsable) checks the result only. Use Prepare contractor briefing from F27-F28.
- **Étapes**:
  1. As Employee, open the main project and the assigned task. Move it from To do to In progress.
  2. As Manager, refresh the same task and check the saved status and project progress.
- **Résultat attendu**: The status is saved once and reflected in the project without changing another task.

### F30 — Projects: Comment on a task
- **Catégorie**: Critical feature · **statut de développement dans le plan**: Done
- **Objectif**: Share a dated progress update with the project manager.
- **Prérequis**: Employee (Employé) writes the comment. Manager (Responsable) reads it. Use the task from F29.
- **Étapes**:
  1. As Employee, add a short progress comment and refresh.
  2. As Manager, open the same task and check the comment, author and date. Keep the comment and task.
- **Résultat attendu**: The comment persists once with the correct attribution and is visible to authorized participants.

### F31 — Projects: Read task history
- **Catégorie**: Critical feature · **statut de développement dans le plan**: Done
- **Objectif**: Check the trace of the changes already performed.
- **Prérequis**: Account: Manager (Responsable) only. Use Prepare contractor briefing after F28-F30.
- **Étapes**:
  1. Open the task's change history.
  2. Compare the order, authors, dates and details with the saved edits, status update and comment. Do not remove the task.
- **Résultat attendu**: History is readable and consistent with the actual preceding actions.

### F32 — Projects: Move work between existing columns
- **Catégorie**: Critical feature · **statut de développement dans le plan**: In progress
- **Objectif**: Update a task's stage using the existing board columns.
- **Prérequis**: Account: Manager (Responsable) only. Use Check site access from F27 in Community hall refurbishment. Use the existing To do and In progress columns.
- **Étapes**:
  1. Open the project board. For Check site access, open Actions, select Changer l’état, then En cours (In progress).
  2. Refresh and reopen the task. Check its saved status, unchanged Employee assignee and details. Keep all tasks for F33.
- **Résultat attendu**: The task remains in In progress after refresh. Its project, assignee and details are unchanged, and no other task moves.

### F33 — Projects: Search and filter tasks
- **Catégorie**: Critical feature · **statut de développement dans le plan**: In progress
- **Objectif**: Find a task by text and planning criteria.
- **Prérequis**: Account: Manager (Responsable) only. Use the main project's three tasks from F27, with the different stages from F32.
- **Étapes**:
  1. In the main project’s Tâches tab, search for the full suffixed Prepare contractor briefing name. Combine Statut, Priorité and an Échéance category that matches its saved deadline.
  2. Compare the result with its details, then clear the search and filters. Keep all tasks.
- **Résultat attendu**: Search and combined filters return only matching tasks and reset restores the full list.

### F34 — Projects: Complete a task and read its saved details
- **Catégorie**: Secondary function · **statut de développement dans le plan**: In progress
- **Objectif**: Finish work while keeping the completed task readable and its history intact.
- **Prérequis**: Account: Manager (Responsable) only. Use Check site access from F27. Keep Prepare contractor briefing unfinished for the message links in F50-F52.
- **Étapes**:
  1. Complete Check site access and check the task count and project progress.
  2. Refresh, find it with the completed-task filter and check that no message says that no task matches. Open it and check its assignment, details and history. Keep Prepare contractor briefing unfinished for F50-F52.
- **Résultat attendu**: The completed-task filter lists the task without a contradictory empty message. The completed task remains readable with the same identity, assignment and history. Project progress updates once. The other working task remains open.

### F35 — Projects: Delete an obsolete task
- **Catégorie**: Secondary function · **statut de développement dans le plan**: Done
- **Objectif**: Remove only the task reserved for deletion.
- **Prérequis**: Account: Manager (Responsable) only. Delete Obsolete briefing from F27. Keep Prepare contractor briefing and Check site access.
- **Étapes**:
  1. Select Delete for Obsolete briefing, cancel and check that it remains.
  2. Repeat and confirm, then refresh. Check that the project and both working tasks remain.
- **Résultat attendu**: Cancellation preserves the task. Confirmation removes only Obsolete briefing.

### F36 — Projects: Close a completed project
- **Catégorie**: Critical feature · **statut de développement dans le plan**: In progress
- **Objectif**: Close finished work while preserving its content.
- **Prérequis**: Account: Manager (Responsable) only. Use Completed works and its Review scope task from F21 and F27.
- **Étapes**:
  1. Finish its Review scope task, then close Completed works.
  2. Refresh and check the saved status, retained content and history, and the actions still permitted. Check that no comment field is offered and that the history shows the closure with its date and author. Keep this project.
- **Résultat attendu**: The closed project remains readable with its content and history, which includes its closure. It no longer offers a comment field. Other projects are unaffected.

### F37 — Projects: Delete a separate project
- **Catégorie**: Critical feature · **statut de développement dans le plan**: In progress
- **Objectif**: Remove only the project reserved for deletion.
- **Prérequis**: Account: Manager (Responsable) only. Delete Obsolete works, keeping the main project and Reception desk planning.
- **Étapes**:
  1. Select Delete for Obsolete works, cancel and check that it remains.
  2. Repeat and confirm, then check that its old link is refused and all other projects remain.
- **Résultat attendu**: Only the confirmed obsolete project and its contents are removed.

## Ce qui fait réussir la mission
Chaque feature a un statut dans le tableau « Résultats ATP » du rapport, avec une preuve; chaque échec est un bug au format « Signaler un bug ».
