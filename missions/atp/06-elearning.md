# ATP — E-learning (F53-F57)

**Persona**: `personas/testeur-recette.md`
**Objectif métier**: « Je déroule le plan de recette ATP du module E-learning, feature par feature, et je dis pour chacune si elle passe. »
**Comptes**: Un apprenant qui n'est pas Admin (Employee, Manager ou Mayor), le même pour F53-F55. Administrator puis Employee pour F56-F57, plus Reception colleague (F6) pour le contrôle d'accès de F57. Correspondances: `missions/atp/README.md`.

## Contexte
Partie du plan de recette ATP (`missions/atp/README.md`: règles communes, correspondance prod → dev, comptes, tableau de résultats).
F53 à F55 sont celles du fichier, dans son ordre et dans sa langue (anglais), libellés de l'interface compris. F56 et F57 sont des ajouts du QA (voir « Écarts avec le plan » du README): le plan ne couvre pas la création d'une formation.

**Cours de démonstration**: « [QA] Découvrir Mairie360 — cours de démonstration », créé par le seed (version 4) avec les apprenants `atp-employe`, `atp-responsable` et `atp-maire`. C'est le cours à utiliser pour F53-F55. Ses contenus sont des textes, sans fichier: les marquer comme terminés doit fonctionner comme pour une vidéo ou un PDF.
Choisis parmi ces trois comptes un apprenant pour qui ce cours est encore « Non commencé » (un apprenant qui l'a déjà terminé lors d'une recette précédente le garde terminé: il ne peut plus servir pour F53-F54). Note dans le journal lequel tu prends et son état de départ.
S'il manque au catalogue de ces comptes: F53-F55 sont « bloqué » (le seed n'est pas appliqué).
S'il est présent mais qu'aucun des trois ne l'a plus « Non commencé »: joue F56 d'abord, puis F53-F55 sur le contenu texte de ce cours-là, en même temps que F57, et dis-le dans le Feedback.

**Fichiers de F56** (chemins depuis la racine du dépôt): `missions/fichiers/visite-mairie360.mp4` (vidéo) et `missions/fichiers/support-mairie360.pdf` (PDF de 6 pages). Envoie ces vrais fichiers, jamais un « Lien » de remplacement.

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
  1. Complete part of the course, check that the progress is confirmed without any error message, then leave it.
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

### F56 — E-learning: Create a course with a real video and PDF
- **Catégorie**: Critical feature · **statut de développement dans le plan**: hors plan (ajout du QA)
- **Objectif**: Publish a usable course with uploaded files and enrol a learner.
- **Prérequis**: Account: Administrator (Admin) only. Use the two files named in the mission context and add the session marker to the course title. Do not touch any other course.
- **Étapes**:
  1. Open E-learning and create a course with three chapters: one with the MP4 uploaded as a video, one with the PDF uploaded as a PDF, one with a content that has no file. Enter a duration for each content. Check that the form asks for no chapter duration and no total duration, then save.
  2. Refresh and reopen the course for editing. Check that the title, chapters, both files and the content durations are retained, then close without changes. Check that the chapter and course durations displayed are the sums of the content durations.
  3. Enrol Employee (Employé) and check that the learner list shows them as not started. Keep the course.
- **Résultat attendu**: Both files upload without error. The course appears once in the catalog with its chapters, files and calculated durations, and the chosen learner is enrolled.

### F57 — E-learning: Follow the created course to the end
- **Catégorie**: Critical feature · **statut de développement dans le plan**: hors plan (ajout du QA)
- **Objectif**: Read real course files, finish the course and rate it.
- **Prérequis**: Account: Employee (Employé), enrolled in F56. Reception colleague from F6 is not enrolled and only checks access.
- **Étapes**:
  1. As Employee, open the course and play the video. Check that the playback time advances and note the two times read.
  2. Open the PDF and check that its content is displayed.
  3. Complete the first chapter, leave the course, reopen it and check the saved progress. Complete the other chapters, including the content without a file, and check 100% or Completed.
  4. Submit a rating, refresh and reopen the course. Check that completion and the rating are retained.
  5. As Reception colleague, check that the course is not offered in the catalog.
- **Résultat attendu**: The enrolled learner can watch the video, read the PDF, complete every type of content and keep progress, completion and rating. An agent who is not enrolled has no access to the course.

## Ce qui fait réussir la mission
Chaque feature a un statut dans le tableau « Résultats ATP » du rapport, avec une preuve; chaque échec est un bug au format « Signaler un bug ».
