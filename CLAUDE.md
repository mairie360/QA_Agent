@AGENTS.md

# Spécifique à Claude Code

- Les serveurs MCP du projet (`.mcp.json`: deux navigateurs Playwright isolés, `playwright` et `playwright-2`, + `qa-observer`) demandent une approbation à la première utilisation.
- Lance la session depuis la racine de ce dépôt. Exemple de demande: « Joue la mission `missions/creer-un-compte-agent.md` avec la persona `personas/administrateur.md`. »
- Pour vérifier une fonctionnalité, décris-la simplement: « Teste sur dev: les responsables peuvent maintenant … » (voir `docs/verifier-une-fonctionnalite.md`).
- Pour introduire de la variété: ajoute un comportement (« tu es pressé et tu lis peu »).
- Choix de l'environnement: dis « sur dev », « sur staging » ou « en local » dans la demande (paramètre `env` de `run_start`); sans précision l'agent le demande.
- Si `qa-observer` indique `CONNECTION_CLOSED`, c'est presque toujours que `npm install` n'a pas été lancé (pas de `node_modules/`). Lance-le puis relance la session.
- **Volet métier du portail « rien de cassé » du board Jira REC** (`A tester → Staging → Prêt → En prod`) : une session sur **staging** (jamais dev/local) qui se termine avec un verdict **« fonctionne »** (aucun bug, aucune régression) est le volet métier/fonctionnel de ce portail à trois volets : métier (cette session), performance (`perf-audit` étape 3bis), sécurité (`pentest` sur staging). Une fois le rapport écrit, demande à l'utilisateur si les deux autres volets sont aussi confirmés propres en ce moment sur staging ; si oui, fais passer à **« Prêt »** chaque ticket actuellement en statut **« Staging »** sur le board REC (liste `project = REC AND status = "Staging"` d'abord, montre la liste avant de rien bouger). Un bug ou une régression trouvée ferme le portail : ne fais rien passer, dis-le à la place.

# Développer sur ce dépôt (par opposition à jouer l'agent testeur)

Ce dépôt est du Node ≥ 20 en ESM pur (`.mjs`, pas de build, pas de TypeScript, pas de linter). Deux usages distincts: **jouer** l'agent (voir `AGENTS.md`) ou **modifier** son outillage (cette section). Quand tu modifies le code, tu n'es pas l'agent testeur: les règles « interface web uniquement » ne s'appliquent pas à toi.

## Commandes

```bash
npm install && npx playwright install chromium
npm test                          # tout, sans réseau: selftest MCP + fronts + ATP + seed + Mailpit + `docker compose config` (le dernier a besoin de la CLI docker)
npm run check                     # `node --check` de chaque module (seule vérification de syntaxe)
node mcp/selftest.mjs             # un seul fichier de test (idem tests/fronts.test.mjs, tests/seed.test.mjs, tests/mail-local.test.mjs, bash tests/local-compose.test.sh)
npm run doctor [-- --env dev]     # vérifie fronts, boîte mail, base, Redis de l'environnement visé
npm run seed:plan|seed:apply|seed:status [-- --env dev]
npm run local:init|local:sync-tags|local:up|local:down|local:reset|local:seed|local:qa-role   # stack docker compose locale
```

Il n'y a pas de runner de test: chaque `tests/*.test.mjs` est un script autonome qui se termine en code non nul à l'échec; pour un seul cas, édite le script ou lance-le seul.

## Architecture

- `mcp/server.mjs` (serveur MCP `qa-observer`, lancé via `.mcp.json` à côté de Playwright MCP) expose les outils dont `AGENTS.md` parle: `run_start`, `journal`, `snapshot*`, `db_*`, `redis_read`, `mail_wait`, `seed_account`, `report_write`… Renommer ou changer le comportement d'un outil impose de mettre à jour `AGENTS.md`, les missions/personas et `mcp/selftest.mjs`.
- `harness/` est la bibliothèque partagée par le serveur MCP, le seed et `doctor`:
  - `config.mjs`: **point unique de sélection d'environnement** (`PROFILES` = staging | dev | local, jamais la production) et de lecture des secrets. Ordre de résolution d'une variable: shell > `.env.<env>` > `.env` > défauts du profil (local seulement); `QA_DOTENV_DIR` change le dossier des `.env` (les tests hors réseau pointent un dossier vide pour ne pas dépendre des secrets du poste). Le garde-fou de domaine (`staging.`, `dev.`, `*.localtest.me`) vit ici, ainsi que `FRONTS` (`login` + `app`, le front unique de la plateforme fusionnée) et `foreignRedirect` (un front qui redirige vers un autre hôte est un ancien front: `doctor` le met en échec).
  - `run.mjs`: état d'une session (journal, marqueur `[QA-xxxx]`, budget d'actions `QA_MAX_ACTIONS`, pointeur `.state/current.json`) et listes de sections obligatoires du rapport (`MISSION_SECTIONS` / `FEATURE_SECTIONS`), plus les champs exigés pour chaque bug (`BUG_FIELDS`: compte, URL de départ, étapes pour reproduire, attendu, observé, captures `.png`, vérification dans le code; contrôlés par `bugProblems`). `report_write` refuse un rapport auquel il manque une section ou un champ de bug, et à l'enregistrement retire les secrets de l'environnement (`config.mjs` `secretValues`, `scrub.mjs`) des fichiers texte de `reports/captures/` et du dossier de la session: garder ces listes synchrones avec `AGENTS.md` (« Signaler un bug »), `templates/rapport*.md` et `rubric.md`. `run_start` donne aussi `sourceDir` (`config.mjs`: `QA_SOURCE_DIR`, sinon le checkout EIP `../..`), le code de l'app que l'agent lit en fin de session pour vérifier ses bugs.
  - `db.mjs` / `redis.mjs` / `mail.mjs`: observateurs **en lecture seule** (SELECT seul dans une transaction `READ ONLY`, quatre commandes Redis, Resend ou Mailpit selon le profil). Ne jamais y ajouter d'écriture.
  - `seedapi.mjs` + `seed/`: seul code qui *agit* sur l'app, toujours hors agent: connexion sur `login.` (`/api/auth/login`), puis routes d'administration de `Mairie360_BFF` (`/admin/users`, `/admin/roles`, `/admin/groups`, et pour le cours de démonstration `/elearning/catalog`, `/elearning/admin/courses`, `/elearning/admin/courses/{id}/learners`) à travers le relais du front unique `app.`, avec le cookie `accessToken` (le relais ignore `Authorization`). Le contrat de ces routes est `contracts/openapi.json` de `Mairie360_BFF`: le relire avant de toucher un driver (le mot de passe ne se pose qu'à la création, 12 caractères minimum). Le seed est additif et idempotent; pour l'étendre, suivre la procédure de `README.md` (« Faire évoluer »): ne jamais renommer une clé de `seed/data/*.yaml`, incrémenter `manifest.yaml`, noter dans `seed/CHANGELOG.md`, ajouter un pilote dans `seed/drivers/` et le déclarer dans `DRIVERS`.
- `missions/atp/` est le plan de recette ATP (F1-F55, une mission par module, texte du fichier `.xlsx` en anglais) joué sur dev avec les comptes `atp-*` du seed; `tests/atp.test.mjs` vérifie qu'il est complet et qu'aucun mot de passe de production n'y est recopié. Le regénérer depuis l'onglet « Test Plan » quand le plan change (procédure dans `missions/atp/README.md`).
- `local/` est une stack docker compose complète de Mairie360 (HTTPS via traefik, Mailpit). **Elle décrit encore l'ancienne plateforme** (8 fronts, 7 BFF), comme `docs/setup-local.md` le signale: `doctor` et le seed ne la prennent pas en charge tant qu'elle n'est pas migrée. Toujours passer par `local/scripts/compose.sh` (il ajoute `images.env`, `.env` et l'éventuel override); les tags d'images viennent de `sync-tags.mjs`.
- Les messages, journaux, noms de sections et docs sont en **français** dans ce dépôt (contrairement aux autres repos Mairie360, voir `../../CLAUDE.md`): reste cohérent avec le français existant et mets à jour `docs/` en conséquence.
- La plateforme visée est la plateforme fusionnée, déployée sur dev **et désormais sur staging aussi** (confirmé le 2026-12-15 : `app.staging.mairie360-eip.fr` répond comme `app.dev`, `dashboard.staging` redirige vers lui). `docs/setup-staging.md` reste à revalider avec `npm run doctor -- --env staging` et un `seed:plan` avant de s'y fier pleinement. La production est refusée par le code.
- Aucune session réelle de l'agent n'a encore été jouée (voir « Ce qui est vérifié » dans `README.md`): les noms de tables et les écrans décrits par les missions sont des hypothèses.
