# ATP — E-learning (F53-F55)

**Persona**: `personas/testeur-recette.md`
**Objectif métier**: « Je déroule le plan de recette ATP du module E-learning, feature par feature, et je dis pour chacune si elle passe. »
**Comptes**: Un apprenant qui n'est pas Admin (Employee, Manager ou Mayor), le même pour F53-F55: un des comptes `atp-apprenant-1` à `atp-apprenant-5` (rôle User, donc Employee), voir « Choisir l'apprenant ». Correspondances: `missions/atp/README.md`.

## Contexte
Partie du plan de recette ATP (`missions/atp/README.md`: règles communes, correspondance prod → dev, comptes, tableau de résultats).
Les features ci-dessous sont celles du fichier, dans son ordre et dans sa langue (anglais), libellés de l'interface compris.

**Cours de démonstration**: « [QA] Découvrir Mairie360 — cours de démonstration », créé par le seed. Apprenants inscrits: `atp-apprenant-1` à `atp-apprenant-5` (depuis la version 5 du seed), réservés à F53-F55, et `atp-employe`, `atp-responsable`, `atp-maire`. C'est le seul cours à utiliser pour F53-F55.

### Choisir l'apprenant
Chaque recette **consomme un apprenant**: celui qui a commencé ou terminé le cours le garde commencé ou terminé et ne peut plus servir pour F53-F55.
1. Connecte-toi avec `atp-admin`, ouvre E-learning, puis « Agents inscrits » sur le cours de démonstration: chaque apprenant y a son statut. **Lecture seule**: n'inscris, ne désinscris et ne modifie rien. (Le compte `atp-apprenant-1` s'y appelle « Apprenant 1 ATP », et ainsi de suite.)
2. Prends le plus petit numéro `atp-apprenant-N` encore « Non commencée » (0 %). `atp-employe`, `atp-responsable` ou `atp-maire` conviennent aussi si l'un d'eux ne l'a pas commencé.
3. Déconnecte-toi, connecte cet apprenant (`seed_account`) et vérifie que son catalogue affiche le cours « Non commencé ». Note dans le journal la clé choisie et son état de départ, et garde ce compte pour F53-F55.

Si la liste ne s'ouvre pas avec `atp-admin`, connecte les apprenants l'un après l'autre, dans l'ordre, et arrête-toi au premier dont le catalogue affiche « Non commencé ».

### Première connexion de l'apprenant
- Le mot de passe donné par `seed_account` ne sert qu'**une fois**: à la première connexion, Login impose d'en choisir un nouveau. Il faut 12 caractères au moins, ni mot de passe courant, ni celui du seed, ni prénom, nom ou adresse du compte. Garde-le pour la session, sans l'écrire dans le journal ni le rapport.
- Ensuite Login peut proposer une passkey (« Plus tard » suffit), ou exiger un second facteur si l'instance l'impose. Le tableau de bord ouvre la visite de bienvenue en cinq étapes, à passer ou à terminer.
- L'e-mail d'invitation reçu à la création du compte n'est pas nécessaire: n'utilise pas son lien.
- Si le mot de passe du seed est refusé, une session précédente l'a déjà changé, même si le cours est « Non commencé »: passe par « Mot de passe oublié ? » et `mail_wait`, ou prends l'apprenant suivant.

### Quand ça bloque
- L'apprenant figure dans « Agents inscrits », mais le cours manque à son catalogue: c'est un **bug d'accès au cours**, pas un seed manquant. F53 est « échoué », signale-le.
- Le cours n'existe pas, même pour `atp-admin`: le seed n'est pas appliqué. F53-F55 sont « bloqué ».
- Aucun inscrit n'est « Non commencé », ni `atp-apprenant-N` ni les trois autres comptes: F53-F55 sont « bloqué ». Si aucun `atp-apprenant-N` n'est inscrit, le Feedback demande d'appliquer le seed (version 5); sinon il demande de nouveaux apprenants. Un développeur les ajoute au seed (`atp-apprenant-6`…, voir « Faire évoluer » de `README.md`).

Dans tous les cas, ne crée ni cours ni compte, et ne désinscris personne pour remettre un apprenant à zéro.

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
