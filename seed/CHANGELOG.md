# Évolutions du seed

## 5 — apprenants dédiés aux features ATP F53-F55
Cinq comptes, `atp-apprenant-1` à `atp-apprenant-5` (User), inscrits au cours de démonstration: F53-F55 demandent un apprenant qui ne l'a pas commencé, et chaque recette en consomme un. Choix de l'apprenant et marche à suivre quand ils sont tous consommés: `missions/atp/06-elearning.md`. Aucune clé existante n'est renommée ni retirée.
Chaque compte créé reçoit `QA_SEED_PASSWORD` et un e-mail d'invitation (dans la boîte de test). Le changement de mot de passe à la première connexion est toujours forcé, comme en version 1: le mot de passe commun ne vaut donc que jusqu'à cette première connexion, et le seed ne sait pas le remettre.
Les descriptions des contenus dans `courses.yaml` sont entre guillemets: sans eux, YAML coupait à la première virgule celle du contenu « Le tableau de bord ». **Cela ne corrige pas un cours déjà créé**: le seed ne modifie jamais un cours existant, donc une instance où la version 4 a été appliquée (dev) garde le texte coupé et reçoit seulement les nouvelles inscriptions. Seul un cours créé à partir de cette version a le texte complet.

## 4 — cours d'e-learning de démonstration
Un cours court, « [QA] Découvrir Mairie360 — cours de démonstration » (`seed/data/courses.yaml`, pilote `seed/drivers/courses.mjs`), créé par `POST /elearning/admin/courses` (deux chapitres, trois contenus `other` à marquer comme terminés, sans lien externe: l'agent ne sort pas de l'environnement), et l'inscription de `atp-employe`, `atp-responsable` et `atp-maire` (`POST /elearning/admin/courses/{id}/learners`): l'API ne montre un cours à un non-administrateur que s'il y est inscrit, et le plan ATP (F53-F55) demande un cours déjà au catalogue.
Clé naturelle: le titre exact. Un cours existant n'est jamais modifié ni supprimé, un apprenant jamais désinscrit: un apprenant qui a terminé et noté le cours le garde terminé (voir `missions/atp/06-elearning.md`).

## 3 — comptes du plan de recette ATP
Quatre comptes pour jouer le plan ATP sur dev (`missions/atp/`): `atp-employe` (User), `atp-responsable` (Responsable), `atp-maire` (Maire), `atp-admin` (Admin). Ce sont les équivalents des comptes de production employe@, responsable@, maire@ et admin@mairie360.fr, avec une adresse en alias de la boîte de test et le mot de passe du seed.

## 2 — un rôle par compte
La base n'accepte qu'un rôle par compte: `roles: [...]` devient `role: <nom>`. `rh-1` (Julien Moreau) a le rôle « Référent numérique » au lieu de `User` + « Référent numérique ».
Le seed remet le rôle du fichier à un compte dont le rôle a changé (une seule exception à « additif »: un rôle remplace l'autre, il n'y a rien à ajouter à côté).

## 1 — version initiale
Mairie fictive: 14 comptes (maire, DGS, 4 services avec responsables et agents, un stagiaire, un nouvel arrivant), 5 groupes, un rôle « Référent numérique ».
Les comptes ont tous le mot de passe commun `QA_SEED_PASSWORD` et le changement forcé à la première connexion.

## Comment faire évoluer
1. Modifier `seed/data/*.yaml` (ajouts d'abord: ne jamais supprimer ni renommer une clé existante).
2. Incrémenter `version` dans `seed/data/manifest.yaml` et décrire le changement ici.
3. `npm run seed:plan`, relire, puis `npm run seed:apply`.
4. Nouveau type d'objet (agenda, projets, messages): ajouter `seed/drivers/<type>.mjs` (mêmes fonctions `name` et `sync(ctx, items, {dryRun})`),
   `seed/data/<type>.yaml`, et le déclarer dans `DRIVERS` de `seed/seed.mjs`.
