# Plan de recette ATP — jouer la recette sur dev

Les missions de ce dossier reprennent le plan de recette ATP de Mairie360 (fichier `Mairie360_ATP_corrige.xlsx`, onglet « Test Plan »), feature par feature, dans son ordre et dans sa langue (anglais).
Ce plan est écrit pour la **production** et ses comptes ATP: l'agent ne va jamais en production, il le joue **sur dev** (ou staging / local) avec les correspondances ci-dessous.

| Mission | Features | Module |
|---|---|---|
| `01-administration.md` | F1-F17 | Connexion, accueil, administration (comptes, rôles, groupes) |
| `02-dashboard.md` | F18-F20 | Tableau de bord |
| `03-projets.md` | F21-F37 | Projets et tâches |
| `04-calendrier.md` | F38-F45 | Calendrier |
| `05-messagerie.md` | F46-F52 | Messagerie |
| `06-elearning.md` | F53-F57 | E-learning (F56-F57: ajouts du QA) |

(F24 n'existe pas dans le plan.)

## Écarts avec le plan

Le comportement attendu ci-dessous a été décidé par l'équipe après la recette du 19/12/2026 et **prime sur le fichier `.xlsx`**. Tant que le ticket n'est pas déployé sur l'environnement testé, la feature échoue: c'est un échec normal, cite le ticket dans le Feedback.

| Feature | Attendu | Ticket |
|---|---|---|
| F2, F6 | Le rôle se choisit à la création du compte, en une seule étape, sans faux message de conflit (Guest compris) | MAIR-1497 |
| F19 | « Voir les tâches » ouvre une liste des tâches en attente de tous les projets | MAIR-1495 |
| F34, F36 | Le filtre « Terminé » n'affiche pas « aucune tâche » à côté de la tâche trouvée ; un projet clôturé ne propose plus de commenter et son historique montre la clôture | MAIR-1501 |
| F44 | Le détail d'une occurrence affiche sa propre date | MAIR-1498 |
| F52 | Les références « # » à une tâche et à un événement sont cliquables, comme celle à un projet | MAIR-1499 |
| F54, F55 | Un contenu sans fichier peut être marqué terminé | MAIR-1496 |
| F56, F57 | Créer une formation avec une vraie vidéo et un vrai PDF, la suivre jusqu'au bout (absent du plan). Les durées de chapitre et de formation ne se saisissent plus, elles sont calculées | MAIR-1500 |

## Lancer

- **Toute la recette** (par défaut), une seule session, les six missions dans l'ordre:
  > Joue l'ATP sur dev.
- **Un module**:
  > Joue l'ATP sur dev, module Projets.

  L'agent prépare d'abord ce dont le module dépend (indiqué en tête de chaque mission) s'il ne l'a pas déjà dans la session.
- Budget: une recette complète demande de l'ordre de **400 actions** (`QA_MAX_ACTIONS`); un module, 40 à 120. Une session complète dure plus d'une heure.

`run_start`: mode mission, persona `testeur-recette`, mission `ATP` (ou `ATP — <module>`).

## Correspondances production → dev

| Dans le plan | Pour l'agent |
|---|---|
| `https://login.mairie360-eip.fr/`, `https://app.mairie360-eip.fr/` | les URL `login` et `app` données par `run_start` |
| Team suffix (`[SP01]`) | le marqueur de la session (`[QA-xxxx]`), ajouté à chaque nom de projet, tâche, événement, rôle, groupe |
| « unused work email with access to its mailbox », « controlled email » | une adresse `run_alias` par compte créé (`manager`, `reception-colleague`, `support-colleague`); les e-mails se lisent avec `mail_wait` |
| Two browsers / a private window | **le second navigateur** (`playwright-2`, isolé du principal) quand l'autre compte doit être connecté **au moment** de l'action: réception en direct (F47), alerte de mention (F51). Ailleurs, **connexions successives** dans le navigateur principal suffisent: déconnecte-toi, connecte l'autre compte, fais l'action, puis reviens. Note chaque changement de compte et de navigateur dans le journal |
| « record it in Feedback » | la colonne « Feedback » du tableau « Résultats ATP » du rapport |

## Comptes

| Compte du plan | Sur dev |
|---|---|
| Administrator (Admin), `admin@…` | `seed_account` clé `atp-admin` |
| Employee (Employé), `employe@…` | `seed_account` clé `atp-employe` |
| Mayor (Maire), `maire@…` | `seed_account` clé `atp-maire` |
| Manager (Responsable), `responsable@…` | le compte **Manager créé en F2** (adresse `run_alias`). Module joué seul sans F2: `seed_account` clé `atp-responsable` |
| Reception colleague (F6), Support colleague (F8) | créés par l'agent, adresses `run_alias` |

Les mots de passe du plan (ceux de la production) ne servent jamais ici et ne sont pas dans ce dépôt: les comptes `atp-*` ont le mot de passe du seed.
Un compte dont le mot de passe a changé se récupère par « Mot de passe oublié ? » (voir `AGENTS.md`).

## Préparation (onglet « Info & Access » du plan)

- **Ordre**: suivre les features dans l'ordre du tableau. Administrator crée le Manager en F2; Manager fait sa première connexion (F3), la visite en cinq étapes (F4) et la récupération du mot de passe (F5). Finir l'administration, puis Dashboard, Projets, Calendrier, Messagerie, E-learning.
- **Un compte par feature**: chaque feature se joue une fois, avec les seuls comptes qu'elle nomme. Ne pas la répéter avec chaque rôle. Garder le même compte sur toutes les étapes Dashboard ou E-learning.
- **Garder les données de travail** jusqu'à F57: projets principaux, tâches de travail, conversations, événements, cours de démonstration. Ne supprimer que les éléments nommés « Obsolete … », Support colleague, Service coordinator (non attribué) et Municipal coordination.
- **Projets**: F21 crée quatre projets; garder le principal (Community hall refurbishment) jusqu'à F57; F36 ne clôt que Completed works, F37 ne supprime qu'Obsolete works. Tâches: F27 crée trois tâches du projet principal et deux Review scope; F34 termine Check site access; garder Prepare contractor briefing non terminée pour F50-F52; ne supprimer qu'Obsolete briefing.
- **Calendrier**: F38 crée quatre événements de type Réunion avec des invités nommés; F45 ne supprime qu'Obsolete meeting. Après F45, terminer les vérifications Dashboard reportées (F18-F20), puis continuer à F46.
- **Dashboard**: n'importe quel compte qui a déjà du travail. S'il n'y en a aucun, laisser F18-F20 en attente et les jouer après F45.
- **E-learning**: le cours « [QA] Découvrir Mairie360 — cours de démonstration » créé par le seed (apprenants inscrits: `atp-employe`, `atp-responsable`, `atp-maire`); un même apprenant non Admin, pour qui le cours est encore « Non commencé », le commence, le reprend, le termine et le note. F56 crée une seule formation, marquée, avec les fichiers de `missions/fichiers/`; F57 la fait suivre par Employee. Ne modifier ni supprimer aucun autre cours.
- **Messagerie**: garder la conversation directe de F46; en F48, créer Community hall coordination (avec le marqueur) avec Employee et Mayor; Reception colleague ne vérifie que le lien de projet restreint en F52.
- **Action impossible**: si un contrôle ou un prérequis manque, le noter dans « Feedback » et continuer là où les données sont prêtes. Attendre la fin des chargements, fermer une notification qui cache un bouton. Ne jamais marquer « passé » une action bloquée.

## Rapport

En plus des sections habituelles, une section **`## Résultats ATP`** juste après « Verdict »: une ligne par feature jouée ou prévue.

| Feature | Statut | Feedback | Preuve |
|---|---|---|---|
| F1 — Login: Sign in | passé / échoué / bloqué / non joué | ce qui diffère du résultat attendu, ou « — » | ligne du journal, capture |

Le « statut de développement » du plan (`Done` / `In progress`) est rappelé dans chaque feature: un échec sur une feature `In progress` reste un échec, mais le dire dans le Feedback.
Chaque feature « échoué » est aussi un bug au format « Signaler un bug » de `AGENTS.md` (URL de départ, étapes, captures, vérification dans le code).

## Mettre à jour depuis le fichier

Les missions sont une copie du fichier (version « corrigé »). Quand le plan change, regénérer les blocs de features depuis l'onglet « Test Plan » en reportant les « Écarts avec le plan » et en gardant F56-F57 (mêmes champs: Feature ID, Feature Name, Category, Objective, Prerequisites, Steps, Expected results, Development status) sans y recopier l'onglet « Info & Access » et ses mots de passe.
