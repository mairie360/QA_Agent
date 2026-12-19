# ATP — Administration et connexion (F1-F17)

**Persona**: `personas/testeur-recette.md`
**Objectif métier**: « Je déroule le plan de recette ATP du module Administration et connexion, feature par feature, et je dis pour chacune si elle passe. »
**Comptes**: Administrator (Admin) dans la session principale; Manager créé en F2 pour F3-F5. Correspondances: `missions/atp/README.md`.

## Contexte
Partie du plan de recette ATP (`missions/atp/README.md`: règles communes, correspondance prod → dev, comptes, tableau de résultats).
Les features ci-dessous sont celles du fichier, dans son ordre et dans sa langue (anglais), libellés de l'interface compris.

**Si ce module est joué seul**, il dépend de: Aucun: ce module prépare tout le reste (compte Manager, Reception colleague, groupes Technical services et Administrative services).

## Données à produire
Celles des features ci-dessous: chaque nom porte le marqueur de session à la place du suffixe d'équipe (`Community hall refurbishment [QA-xxxx]`).
Ne supprime que les objets que les features nomment (« Obsolete … », Support colleague, Service coordinator, Municipal coordination).

## Features
### F1 — Login: Sign in
- **Catégorie**: Critical feature · **statut de développement dans le plan**: Done
- **Objectif**: Open Mairie360 with the supplied Administrator account.
- **Prérequis**: Use only the supplied Administrator (Admin) account in Info & Access. Start in the main browser on the sign-in page.
- **Étapes**:
  1. Enter the Administrator email with an incorrect password and check that access is refused.
  2. Enter the correct password and select Sign in.
  3. Check the account identity and open Administration. Keep this account signed in in the main browser until F17.
- **Résultat attendu**: Incorrect credentials are refused. Correct credentials open the Administrator account and its permitted console.

### F2 — Administration: Create your Manager account
- **Catégorie**: Critical feature · **statut de développement dans le plan**: In progress
- **Objectif**: Prepare your personal account for the linked work.
- **Prérequis**: Account: Administrator (Admin) only, in the main browser. Use an unused work email with access to its mailbox. Keep Administrator signed in until F17.
- **Étapes**:
  1. Open Administration > Users > New user. Enter your details and an initial password, select the Responsable (Manager) role directly in this form, then save. Check the confirmation: the window closes and no conflict message appears.
  2. Open New user again and check that the form is empty, then close it. Refresh, reopen the new user and check its saved role without editing it.
  3. Keep the credentials privately. Continue to F3 in the other browser.
- **Résultat attendu**: The account is created with its role in a single step: it appears once with the saved details and the Responsable role, with a confirmation and no false conflict message. It is ready for first sign-in in F3.

### F3 — Login: Complete your first sign-in
- **Catégorie**: Critical feature · **statut de développement dans le plan**: Done
- **Objectif**: Activate your personal Manager account before the welcome tour.
- **Prérequis**: Use only the new Manager (Responsable) account from F2. Keep Administrator (Admin) signed in in the main browser. Open the other browser or private window for Manager.
- **Étapes**:
  1. In the other browser, sign in with the new Manager email and initial password from F2.
  2. If asked to change the password, enter the same valid private password twice and save. Keep it privately.
  3. Check the Manager identity and continue directly to the welcome tour in F4 without closing it.
- **Résultat attendu**: The new Manager account can sign in. Any required password change is completed before onboarding.

### F4 — Onboarding: Discover the five-slide welcome tour
- **Catégorie**: User interface · **statut de développement dans le plan**: In progress
- **Objectif**: Understand the tool and its main modules immediately after first sign-in.
- **Prérequis**: Use the same new Manager (Responsable) account and browser as F3. Administrator (Admin) remains signed in in the main browser.
- **Étapes**:
  1. Check that the welcome tour opens automatically. Read slide 1, the Mairie360 project, and slide 2, Dashboard.
  2. Read slide 3, Projects and Calendar, slide 4, Messaging, and slide 5, E-learning. Use Back and Next and check the counter out of five.
  3. Select Get started and check that Dashboard opens. Sign out and back in as Manager and check that the completed tour does not reopen. Continue to F5.
- **Résultat attendu**: The five slides appear in the expected order. Navigation and Get started work. Tour completion is saved for this account.

### F5 — Login: Recover a forgotten password
- **Catégorie**: Critical feature · **statut de développement dans le plan**: In progress
- **Objectif**: Regain access to your Manager account using its recovery email.
- **Prérequis**: Use your Manager (Responsable) account from F2 and its mailbox after F3-F4. Keep Administrator (Admin) signed in in the main browser. If recovery fails, record it in Feedback and continue with the last password that still works.
- **Étapes**:
  1. Sign out of Manager. On the sign-in page, choose Forgot password, enter this account's email and send the request.
  2. Open the recovery email, follow the link and choose a new private password using the displayed rules.
  3. Sign in with the new password. Sign out and check that the previous password is refused. Sign in again with the new password. Return to Administrator in the main browser for F6.
- **Résultat attendu**: The recovery email allows a new password to be saved. The new password grants access and the previous one is refused. Keep the replacement privately for the later Manager tasks.

### F6 — Administration: Create the outside-group account
- **Catégorie**: Critical feature · **statut de développement dans le plan**: In progress
- **Objectif**: Prepare an account for the later access comparisons.
- **Prérequis**: Account: Administrator (Admin) only. Have another unused controlled email ready. Employee (Employé) and Mayor (Maire) accounts are supplied in Info & Access.
- **Étapes**:
  1. Create Reception colleague with the other controlled email and an initial password, selecting the Guest role in the creation form. Check the confirmation: the window closes and no conflict message appears.
  2. Reopen the user, change its role to Employé (Employee), save and check the result.
  3. Keep its credentials privately. Retain this account for the later group and access checks.
- **Résultat attendu**: The Guest account is created once without a false conflict message. After the edit, Reception colleague has the Employé role and remains available for Administrative services and the later outside-group access checks.

### F7 — Administration: Find and filter users
- **Catégorie**: Critical feature · **statut de développement dans le plan**: In progress
- **Objectif**: Find the working accounts without changing them.
- **Prérequis**: Account: Administrator (Admin) only. Use the accounts created in F2-F6.
- **Étapes**:
  1. In Users, search for your Manager account and Reception colleague by name.
  2. Apply role and status filters separately and together. Clear them and check that the full list returns.
- **Résultat attendu**: Search and filters return the expected accounts and clearing them restores the list.

### F8 — Administration: Edit a colleague account
- **Catégorie**: Critical feature · **statut de développement dans le plan**: In progress
- **Objectif**: Save changes to a separate account reserved for removal.
- **Prérequis**: Account: Administrator (Admin) only. Use a further controlled email for Support colleague, separate from the working accounts.
- **Étapes**:
  1. Create Support colleague in Users with the Employee role.
  2. Reopen it, change its details and role, save and refresh. Keep this account for F9-F10.
- **Résultat attendu**: The selected account retains its changes without affecting the working accounts.

### F9 — Administration: Deactivate and reactivate a user
- **Catégorie**: Critical feature · **statut de développement dans le plan**: In progress
- **Objectif**: Check that account status controls access.
- **Prérequis**: Administrator (Admin) changes Support colleague. Use only that account in the other browser to check sign-in.
- **Étapes**:
  1. Deactivate Support colleague and check that its sign-in is refused.
  2. Reactivate it and check that access returns. Keep the account for the next check.
- **Résultat attendu**: Deactivation refuses access and reactivation restores it for the selected account.

### F10 — Administration: Delete a separate user
- **Catégorie**: Critical feature · **statut de développement dans le plan**: In progress
- **Objectif**: Remove an unused account without affecting working users.
- **Prérequis**: Account: Administrator (Admin) only. Delete only Support colleague from F8.
- **Étapes**:
  1. Select Delete for Support colleague, cancel and check that it remains.
  2. Repeat and confirm, then refresh. Check that Manager, Employee, Mayor and Reception colleague still exist.
- **Résultat attendu**: Cancellation preserves the account. Confirmation removes only Support colleague.

### F11 — Administration: Create a role
- **Catégorie**: Critical feature · **statut de développement dans le plan**: Done
- **Objectif**: Create an independent role that can be safely removed later.
- **Prérequis**: Account: Administrator (Admin) only. Add your team suffix to Service coordinator, e.g. Service coordinator [SP01]. Keep this new role unassigned and use its full name in F12-F13.
- **Étapes**:
  1. In Administration > Roles, create Service coordinator with a description and allow deletion.
  2. Refresh and read its details. Leave the role unassigned for F12-F13.
- **Résultat attendu**: The new unassigned role appears once with its saved details.

### F12 — Administration: Edit a role and check required fields
- **Catégorie**: Critical feature · **statut de développement dans le plan**: Done
- **Objectif**: Save valid role changes and reject an incomplete name.
- **Prérequis**: Account: Administrator (Admin) only. Use Service coordinator from F11.
- **Étapes**:
  1. Edit the Service coordinator description, select Enregistrer (Save), then reopen the role to check the change.
  2. Clear the name and try to save. Check that the change is refused and the last valid details remain.
- **Résultat attendu**: Valid updates persist. Invalid changes leave the last valid role intact.

### F13 — Administration: Delete a role and preserve protected roles
- **Catégorie**: Critical feature · **statut de développement dans le plan**: Done
- **Objectif**: Remove only the separate deletable role.
- **Prérequis**: Account: Administrator (Admin) only. Keep Administrator, Manager (Responsable), Employee (Employé) and Mayor (Maire) unchanged.
- **Étapes**:
  1. Delete Service coordinator. Cancel once, then confirm and refresh.
  2. Check that a protected role cannot be deleted and all working roles remain.
- **Résultat attendu**: Cancellation preserves the role and confirmed deletion affects only the deletable unassigned role.

### F14 — Administration: Prepare the two working groups
- **Catégorie**: Critical feature · **statut de développement dans le plan**: Done
- **Objectif**: Prepare group membership for project access and shared calendar work.
- **Prérequis**: Account: Administrator (Admin) only. Use Manager (Responsable) from F2, Reception colleague from F6 and the supplied Employee (Employé).
- **Étapes**:
  1. Create or open Technical services and Administrative services in Administration > Groups.
  2. Add Manager and Employee to Technical services, and Reception colleague to Administrative services only. Refresh and check the memberships.
- **Résultat attendu**: Manager and Employee share Technical services. Reception colleague stays outside it. Keep both groups through F57.

### F15 — Administration: Create and edit a separate group
- **Catégorie**: Critical feature · **statut de développement dans le plan**: Done
- **Objectif**: Maintain group details without changing the working groups.
- **Prérequis**: Account: Administrator (Admin) only. Add your team suffix to Municipal coordination. Use the group’s full name in F16-F17.
- **Étapes**:
  1. Create Municipal coordination with a description.
  2. Edit its description, save and refresh. Keep the group for F16-F17.
- **Résultat attendu**: The separate group retains its saved details.

### F16 — Administration: Add and remove group members
- **Catégorie**: Critical feature · **statut de développement dans le plan**: Done
- **Objectif**: Change membership without deleting user accounts.
- **Prérequis**: Account: Administrator (Admin) only. Use Municipal coordination from F15.
- **Étapes**:
  1. Add Manager and Employee to Municipal coordination and check that each appears once.
  2. Remove Employee from this group. Cancel once, then confirm. Check that the Employee account and its Technical services membership remain.
- **Résultat attendu**: Only the chosen group membership changes. Accounts and working-group access remain intact.

### F17 — Administration: Delete a separate group
- **Catégorie**: Critical feature · **statut de développement dans le plan**: Done
- **Objectif**: Remove only the group reserved for this check.
- **Prérequis**: Account: Administrator (Admin) only. Use Municipal coordination. Keep both service groups.
- **Étapes**:
  1. Select Delete for Municipal coordination, cancel and check that it remains.
  2. Repeat and confirm. Check that both service groups and all working accounts remain. Sign out of Administrator in the main browser and sign in as Manager using the current valid password, set in F3 or after a successful reset in F5. Continue to Dashboard in F18.
- **Résultat attendu**: Only Municipal coordination is removed. The accounts and groups needed for the rest of the journey remain available.

## Ce qui fait réussir la mission
Chaque feature a un statut dans le tableau « Résultats ATP » du rapport, avec une preuve; chaque échec est un bug au format « Signaler un bug ».
