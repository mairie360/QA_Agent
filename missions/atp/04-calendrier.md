# ATP — Calendrier (F38-F45)

**Persona**: `personas/testeur-recette.md`
**Objectif métier**: « Je déroule le plan de recette ATP du module Calendrier, feature par feature, et je dis pour chacune si elle passe. »
**Comptes**: Employee (Employé) et Manager (Responsable). Correspondances: `missions/atp/README.md`.

## Contexte
Partie du plan de recette ATP (`missions/atp/README.md`: règles communes, correspondance prod → dev, comptes, tableau de résultats).
Les features ci-dessous sont celles du fichier, dans son ordre et dans sa langue (anglais), libellés de l'interface compris.

**Si ce module est joué seul**, il dépend de: Groupe Technical services partagé par Manager et Employee (F14). Sinon: prépare-le d'abord comme en F14.

## Données à produire
Celles des features ci-dessous: chaque nom porte le marqueur de session à la place du suffixe d'équipe (`Community hall refurbishment [QA-xxxx]`).
Ne supprime que les objets que les features nomment (« Obsolete … », Support colleague, Service coordinator, Municipal coordination).

## Features
### F38 — Calendar: Create the working events
- **Catégorie**: Critical feature · **statut de développement dans le plan**: In progress
- **Objectif**: Prepare four events and their invitations for the later calendar checks.
- **Prérequis**: Accounts: Employee (Employé) and Manager (Responsable), sharing Technical services from F14. Use future dates and Catégorie = Réunion for all four events so Ma participation is available. Record the briefing dates for F43.
- **Étapes**:
  1. As Employee, select Calendrier > Créer. Create public Community hall briefing across two days. Set Catégorie to Réunion, choose times and a location, add Manager to Participants, then Enregistrer.
  2. Repeat for public Access review meeting and private Internal planning meeting. Keep type Réunion and invite Manager to both.
  3. As Manager, create Obsolete meeting as Réunion and invite Employee. Keep all four events until F45.
- **Résultat attendu**: Four distinct events retain their dates, type, visibility and invitees. Manager is invited to the three Employee events. Employee is invited to Obsolete meeting.

### F39 — Calendar: Edit an event
- **Catégorie**: Critical feature · **statut de développement dans le plan**: In progress
- **Objectif**: Update an event’s details without creating a duplicate or losing its invitees.
- **Prérequis**: Account: Employee (Employé) only. Use Community hall briefing from F38 and keep Manager (Responsable) invited.
- **Étapes**:
  1. Change the briefing’s time or location and save.
  2. Refresh and reopen it. Check the saved details and participant list. Keep the same event for F40-F43.
- **Résultat attendu**: The same event retains the saved changes and invitees without duplication.

### F40 — Calendar: Accept and decline invitations
- **Catégorie**: Critical feature · **statut de développement dans le plan**: Done
- **Objectif**: Record each invited participant’s own attendance response.
- **Prérequis**: Use the invitees prepared in F38-F39. Manager (Responsable) responds to the three Employee (Employé) events. Employee responds only to Obsolete meeting.
- **Étapes**:
  1. As Manager, open Community hall briefing and Internal planning meeting. In Ma participation, choose Je participe.
  2. Open Access review meeting and choose Je décline. Refresh and check each saved response.
  3. As Employee, open Obsolete meeting, choose Je participe and refresh. Keep all events.
- **Résultat attendu**: Each invited account can save its own participation response, including Employee. The response remains attached to the correct participant and event after refresh.

### F41 — Calendar: Check a rescheduled event
- **Catégorie**: Critical feature · **statut de développement dans le plan**: Done
- **Objectif**: Check updated event details and a participant’s own response after a schedule change.
- **Prérequis**: Employee (Employé) edits Community hall briefing. Manager (Responsable) remains an invited participant. Keep the event from F38-F40.
- **Étapes**:
  1. As Employee, change the briefing’s time or location and save.
  2. As Manager, refresh and open the same event. Check the updated details and your participation response.
  3. In Ma participation, choose Je décline, then Je participe. Refresh and check the final response. Keep the event.
- **Résultat attendu**: The changed event details are saved. Manager can update their own response and the final participation choice persists.

### F42 — Calendar: Navigate views and dates
- **Catégorie**: User interface · **statut de développement dans le plan**: In progress
- **Objectif**: Read the same events across calendar views.
- **Prérequis**: Account: Manager (Responsable) only. Use the briefing and private invitation retained from F38-F41.
- **Étapes**:
  1. Use Mois, Semaine and Jour, then the previous and next period buttons to reach the briefing dates. If a day shows +N autres rendez-vous, open it to see the other events in Jour.
  2. Open Community hall briefing and compare its dates, time and details between views. Keep all events.
- **Résultat attendu**: Views and date navigation show consistent authorized event information.

### F43 — Calendar: Filter events by date and type
- **Catégorie**: User interface · **statut de développement dans le plan**: In progress
- **Objectif**: Find the prepared event with combined criteria.
- **Prérequis**: Account: Manager (Responsable) only. Use the dates and event type recorded for Community hall briefing in F38.
- **Étapes**:
  1. In Calendrier, use the filters above the calendar. Set Du and Au to the briefing’s two dates, then choose Réunion in Type.
  2. Check that the briefing appears and that displayed events match both criteria. Select Effacer les filtres to restore all permitted events.
- **Résultat attendu**: Only matching permitted events appear and clearing the filters restores the list.

### F44 — Calendar: Schedule a recurring meeting
- **Catégorie**: Secondary function · **statut de développement dans le plan**: In progress
- **Objectif**: Create and change a weekly series with a clear end date.
- **Prérequis**: Account: Manager (Responsable) only. Use Weekly service meeting with your team suffix. Choose a future first date, the same weekday for three consecutive weeks and a last occurrence date.
- **Étapes**:
  1. Select Créer. Enter the title, times and location, set Catégorie to Réunion and Récurrence to Chaque semaine. Set Intervalle to 1, select the weekday and enter Fin de récurrence. Save.
  2. Check the three weekly occurrences. Open the second one, select Modifier and change the series time or location. Save and refresh. Check all three and confirm none appears after the end date. Keep the series.
  3. Open the first, second and last occurrences in turn. Check that the details of each one show its own date. Check that the series still starts on its original date, although it was edited from the second occurrence.
- **Résultat attendu**: The series follows the saved recurrence rule and edits without duplicates or out-of-range dates. The details of each occurrence show the date of that occurrence, not the first date of the series.

### F45 — Calendar: Delete an obsolete event
- **Catégorie**: Secondary function · **statut de développement dans le plan**: In progress
- **Objectif**: Remove only the event reserved for deletion.
- **Prérequis**: Account: Manager (Responsable) only. Delete Obsolete meeting from F38. Keep the briefing, private meeting and weekly series.
- **Étapes**:
  1. Select Delete for Obsolete meeting, cancel and check that it remains.
  2. Repeat and confirm, then refresh. Keep all main events. If F18-F20 were left pending, complete them now using the prepared work, then continue to Messaging in F46.
- **Résultat attendu**: Only the confirmed obsolete event is removed.

## Ce qui fait réussir la mission
Chaque feature a un statut dans le tableau « Résultats ATP » du rapport, avec une preuve; chaque échec est un bug au format « Signaler un bug ».
