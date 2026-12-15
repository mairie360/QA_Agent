# Passage de nuit: l'agent teste dev tout seul

Un serveur sonde les dépôts toutes les 10 minutes. Quand du nouveau arrive sur `main`, il attend que ce soit déployé sur dev, lance **une session** de l'agent (changements + parcours de non-régression), vérifie le résultat qu'il a rendu et le garde. Chaque nuit à 3 h il joue aussi le parcours de non-régression, même sans nouveauté.

```
 systemd (toutes les 10 min, et 3 h)          nightly/run.mjs
   └─────────────────────────────────►   1. HEAD de main des 6 services (git ls-remote)   ── identiques au dernier passage ? rien à faire
                                         2. commits depuis le dernier passage (tickets MAIR, PR); l'agent lit ensuite chaque ticket dans Jira (lecture seule)
                                         3. dernier commit < 20 min ? on attend le déploiement
                                         4. doctor + seed (si sa version a changé)
                                         5. claude -p  ──►  Playwright (sans fenêtre) + qa-observer  ──►  dev
                                         6. nightly_result valide le résultat; le pilote calcule ok / attention / bloqué
                                         7. le point de référence avance; résultat dans reports/nightly/AAAA-MM-JJ-HHhMM.json
```

**Ce qui est testé** (`nightly/services.json`): `Auth_API`, `Mairie360_API`, `Mairie360_BFF`, `Login_Web_Service`, `Mairie360_Web_Service`, `Database`. L'agent trie lui-même ce qu'un utilisateur peut voir (un commit de CI ou de dépendances sort en « non testable »).
**Ce qui est joué toujours** (smoke, `nightly/prompt.md`): F1 connexion, F18 tableau de bord, F21 création de projet, F38 création d'événement, F46 message direct, F53 démarrage du cours.

## Ce qu'il faut

- Un **serveur Linux qui reste allumé** (pas celui de dev: 4 Go sans marge, et il faut une seule session à la fois). 2 Go de RAM libres suffisent (Chromium + Node), pas de GPU, pas de Docker.
- Node 22, git, Claude Code (`npm i -g @anthropic-ai/claude-code`), connecté à ton **abonnement** (`claude`, puis la connexion) sous l'utilisateur qui lance le service.
- Le **connecteur Atlassian de ton compte claude.ai**, visible dans `claude mcp list` une fois connecté: l'agent y lit les tickets (spécification de ce qu'il teste), en lecture seule. S'il n'y est pas, le passage continue avec les titres des commits et le dit (« tickets non lus »); sinon un jeton Jira en lecture seule serait l'alternative. Les noms d'outils Jira autorisés (`mcp__claude_ai_Atlassian_Rovo__getJiraIssue`…) sont ceux de `QA_NIGHTLY_JIRA_TOOLS` ou, à défaut, les valeurs par défaut du pilote: `node nightly/run.mjs --force --dry-run` n'en montre que cette liste configurée, il ne contacte pas le connecteur. Les outils réellement exposés se vérifient dans la session de `claude` (`/mcp`); si les noms diffèrent, corrige `QA_NIGHTLY_JIRA_TOOLS`.
- Sorties réseau vers: `github.com` (dépôts publics, `git ls-remote` et clone partiel), `*.dev.mairie360-eip.fr`, le domaine de Resend (boîte de test), les serveurs d'Anthropic.
- Les secrets de dev dans `.env.dev` (jamais commités): voir `docs/setup-dev.md` § 3: `QA_ADMIN_EMAIL`, `QA_ADMIN_PASSWORD`, `QA_SEED_PASSWORD`, et dans `.env` `QA_MAILBOX` + `RESEND_API_KEY` (accès complet). `QA_DB_PASSWORD` et `QA_REDIS_PASSWORD` sont facultatifs (il faut alors un `kubectl port-forward` permanent: sans eux l'agent dit « non vérifié en base »).

## Installer

```bash
sudo useradd -m -s /bin/bash qa
sudo git clone https://github.com/mairie360/QA_Agent /opt/qa_agent && sudo chown -R qa: /opt/qa_agent
sudo -iu qa bash -c 'cd /opt/qa_agent && npm ci && npx playwright install --with-deps chromium'   # --with-deps demande root: le faire en sudo une fois
sudo -iu qa claude          # connexion à l'abonnement, une fois
sudo -iu qa claude mcp list # le connecteur Atlassian doit apparaître (et, pour la suite, celui des artefacts)
sudo -iu qa nano /opt/qa_agent/.env.dev   # secrets (voir ci-dessus), chmod 600
sudo -iu qa bash -c 'cd /opt/qa_agent && node mcp/selftest.mjs && node tests/nightly.test.mjs && npm run doctor -- --env dev'   # sans Docker
# avec la CLI docker installée, `npm test` lance en plus le test de la stack locale
```

Premier lancement **à la main**, sous surveillance (ce dépôt n'a encore jamais joué une vraie session, voir `README.md` « Ce qui est vérifié »):

```bash
sudo -iu qa bash -c 'cd /opt/qa_agent && node nightly/run.mjs --baseline'        # point de référence = ce qui est sur main maintenant
sudo -iu qa bash -c 'cd /opt/qa_agent && node nightly/run.mjs --force --dry-run' # relire les consignes construites
sudo -iu qa bash -c 'cd /opt/qa_agent && node nightly/run.mjs --force'           # un smoke complet; lire reports/<date>-dev-<id>/rapport.md
```

Puis seulement, l'automatique:

```bash
sudo cp /opt/qa_agent/nightly/systemd/qa-nightly-*.{service,timer} /etc/systemd/system/
sudo systemctl daemon-reload && sudo systemctl enable --now qa-nightly-poll.timer qa-nightly-night.timer
```

## Au quotidien

| Je veux… | Commande |
|---|---|
| lancer un passage tout de suite | `node nightly/run.mjs --force` (`sudo systemctl start qa-nightly-poll.service` ne fait qu'une détection: sans nouveauté, il ne joue rien) |
| voir ce qui est en attente | `npm run nightly:detect` |
| voir où il en est | `journalctl -u qa-nightly-poll -u qa-nightly-night -e` et `.state/nightly.json` |
| lire le dernier résultat | `reports/nightly/*.json` (le plus récent) et, pour le détail, `reports/<date>-dev-<id>/rapport.md` |
| mettre en pause | `sudo systemctl stop qa-nightly-poll.timer qa-nightly-night.timer` |
| repartir de zéro | `rm .state/nightly.json` puis `node nightly/run.mjs --baseline` |

Réglages (variables d'environnement du service): `QA_NIGHTLY_MODEL` (Sonnet 5.5 par défaut), `QA_NIGHTLY_SETTLE_MIN` (20: délai entre le dernier commit et le test), `QA_NIGHTLY_MAX_ACTIONS` (120), `QA_NIGHTLY_TIMEOUT_MIN` (90), `QA_NIGHTLY_MAX_RUNS_PER_DAY` (8: au-delà, les changements s'accumulent pour le passage suivant), `QA_NIGHTLY_MAX_ATTEMPTS` (3: après 3 échecs techniques de suite sur les mêmes commits, le passage est marqué « bloqué » et le point de référence avance).

## Ce que dit le résultat

`reports/nightly/*.json`: `overall` (calculé par le pilote, pas par l'agent) vaut `ok` (tout passe, aucun bug), `attention` (un changement qui ne marche pas, une réserve, un bug, une fonction pas encore déployée) ou `bloque` (rien n'a pu être jugé: dev en panne, ou l'agent n'a pas rendu de résultat valide). `summary` est le texte à lire le matin; `changes` donne un verdict par changement (avec les tickets MAIR); `smoke` un statut par feature; `bugs` les bugs rejouables (étapes, attendu, observé, rapport).

**Publier ailleurs** (artefact « Mairie360 – Planning et audit », ticket Jira…): `QA_PUBLISH_CMD` désigne une commande qui reçoit le chemin du résultat en argument et est appelée après chaque passage terminé. Rien n'est branché par défaut.

## Garde-fous

- Dev uniquement: le pilote refuse `QA_ENV`/`--env` autres, et le code de l'agent refuse tout domaine hors `staging.`, `dev.`, `*.localtest.me`.
- L'agent n'a ni shell, ni écriture de fichier, ni web, ni `browser_evaluate` (`--disallowedTools`): « interface web uniquement » devient un verrou technique, plus seulement une consigne. En mode non interactif tout outil hors de la liste autorisée est refusé: les connecteurs de ton compte (Gmail, Drive, Resend…) sont joignables mais inutilisables, et seuls deux outils Jira de lecture passent.
- Une seule session à la fois (verrou `.state/nightly.lock`), plafond de passages par jour, durée maximale.
- Les secrets du serveur: `.env.dev` en `chmod 600`, jamais dans le dépôt. `chmod 600` ne les isole pas de l'agent, qui tourne sous le même utilisateur: il reçoit les mots de passe de connexion par `seed_account` et peut lire (`Read`) depuis la racine du dépôt. `nightly_result` refuse tout résultat qui contient une valeur secrète connue et `report_write` en retire des rapports, mais seulement les valeurs de six caractères ou plus que l'environnement connaît: ne pas y compter pour un secret inventé ou plus court.
- **Pas de runner GitHub auto-hébergé sur ce dépôt**: il est public, et les journaux d'un workflow le seraient aussi. Le service systemd n'expose rien.

## Limites à connaître

- Ce mode n'a **pas encore joué de vraie session**: les tests (`npm test`) couvrent la détection, le verrou, la validation, la logique du pilote avec un faux `claude`, mais pas la conduite réelle du navigateur ni le comportement du modèle. Le premier passage doit être regardé.
- Les tags du repo `Deploiment` (`values.yaml`) ne reflètent pas ce qui tourne sur dev: ce sont les HEAD de `main` des dépôts qui servent de référence, avec un délai d'attente. La seule version visible sur dev est celle du front de connexion (page de connexion: `dev-<sha>`); pour les autres services, une fonction absente donne « introuvable ou non déployée », jamais « échec ».
- Une session de test n'est pas une preuve d'absence de défauts (voir `README.md`).
