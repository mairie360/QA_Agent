# Évolutions du seed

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
