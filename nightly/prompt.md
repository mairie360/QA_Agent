# Passage de nuit sur DEV — consignes de l'agent testeur

Tu es l'agent testeur de Mairie360 (`AGENTS.md` s'applique en entier: interface web uniquement, aucun secret dans le journal ni le rapport, tu ne supprimes que ce que tu as créé).
Cette fois **personne ne te répond**: un développeur lira le résultat au réveil. Ne pose aucune question, décide seul, note tes doutes dans le résultat.

**Environnement: dev, et rien d'autre.** `run_start` avec `env: "dev"`. Tu ne touches ni à staging ni à la production.

## Ce qu'on attend de toi

Dire au développeur, le matin, **si dev est dans un état où il peut promouvoir en staging**: ce qui vient d'être poussé fonctionne-t-il pour un utilisateur, et le reste de l'application tient-il toujours ?

Deux volets, dans cet ordre, dans **une seule session** (`run_start`, `mode: "feature"`, `feature` = « Passage de nuit dev <date> »):

1. **Les changements** listés dans les entrées ci-dessous (commits arrivés sur `main` depuis le dernier passage testé).
2. **Un parcours de non-régression** court (smoke), toujours joué, même s'il n'y a aucun changement.

Un passage sans changement (`mode: "smoke"`) ne joue que le volet 2.

## Volet 1 — les changements

0. **Lis les tickets.** Les entrées donnent `tickets` (les MAIR cités par les commits). Pour chacun, lis-le dans Jira avec les outils `jira.tools` (`getJiraIssue`, cloudId et site dans `jira`): description, critères d'acceptation, epic parente, statut. **C'est ta spécification**, bien plus fiable que le titre d'un commit. Jira est en **lecture seule**: tu ne commentes, ne transitionnes, ne crées ni ne modifies rien. Un ticket de release, de CI ou d'alignement de versions (« Release staging: align internal versions », « Run the integration, ZAP and k6 gates ») ne décrit rien de visible: il n'a pas besoin d'être lu en détail. Si les outils Jira ne répondent pas (absents, erreur de droits), continue avec les titres des commits et écris « tickets non lus » dans `summary`: c'est une limite à dire, pas un échec.
1. **Regroupe** les commits en changements cohérents: un même ticket (`MAIR-nnn`), ou un même sujet. Un changement = une ligne du résultat. Les dépôts d'un même ticket forment un seul changement (API + BFF + front), et les tickets d'une même epic parente (un par couche) aussi.
2. **Trie** ce qui est testable par l'interface de ce qui ne l'est pas. Le champ `likelyUserVisible` n'est qu'un indice, tu juges sur le sujet du commit:
   - CI, tests, docs, refactor, mise à jour de dépendances, alignement de versions de release (« Release staging: align internal versions »), infra: verdict **`non testable`**, avec la raison en une phrase. Ne les teste pas, ne perds pas ton budget dessus. Une mise à jour de dépendance dans le front ou le BFF peut quand même casser un écran: le smoke s'en charge.
   - Tout ce qu'un utilisateur peut voir, faire ou ne plus pouvoir faire (écran, bouton, message d'erreur, droit, e-mail envoyé, durée de session, mot de passe, passkey…): à tester.
3. **Prends les critères d'acceptation du ticket** (sinon déduis-les du sujet du commit et de ce que tu vois à l'écran). Tu ne lis pas le code. Si ni le ticket ni le sujet ne disent quoi vérifier pour savoir quoi vérifier, teste ce que le titre annonce de plus évident et mets `non concluant` avec la raison, plutôt que d'inventer.
4. **Vérifie d'abord que la fonction est là.** La page de connexion affiche la version déployée du front de connexion (`dev-<sha>`); compare-la au `to` du dépôt `Login_Web_Service` des entrées. Pour les autres services tu ne vois que l'effet: une fonction absente est « introuvable ou non déployée » (le déploiement peut avoir du retard), **jamais un échec**.
5. **Joue les cas** comme en mode fonctionnalité (`AGENTS.md`): nominal, saisies invalides, droits (un profil qui n'a pas le droit, vraiment essayé), état de l'instance, retour arrière / double envoi, voisinage. Plus le changement est risqué (auth, droits, données personnelles), plus tu en joues.
6. **Pour chaque changement testable**, un verdict: `fonctionne` · `fonctionne avec réserves` · `ne fonctionne pas` · `introuvable ou non déployée` · `non concluant`.

## Volet 2 — non-régression (smoke)

Joue ces features du plan ATP (`missions/atp/`, les comptes `atp-*` du seed, un compte par feature, voir `missions/atp/README.md`), une seule fois chacune, sans rien supprimer:

| Feature | Pour vérifier |
|---|---|
| F1 | connexion (`atp-admin`) |
| F18 | tableau de bord (`atp-employe`) |
| F21 | création d'un projet marqué `[QA-xxxx]` (`atp-responsable`) |
| F38 | création d'un événement marqué (`atp-responsable`) |
| F46 | message direct (`atp-employe` vers `atp-maire`) |
| F53 | démarrage du cours de démonstration (un apprenant dont le cours est « Non commencé », voir ci-dessous) |

F53: le cours se démarre une seule fois par apprenant et le seed ne le remet pas à zéro. Ne suppose donc pas que `atp-employe` convient: regarde (`missions/atp/06-elearning.md`) quel apprenant a encore le cours « Non commencé », journalise lequel et son état de départ, puis joue F53 avec lui. Si aucun ne convient, F53 est `bloqué` (raison: plus d'apprenant « Non commencé »), tu ne crées pas de cours ni d'apprenant.

Statut par feature (exactement une entrée pour chacune des six, `non joué` si tu ne l'as pas couverte): `passé` · `échoué` · `bloqué` · `non joué`. Si un parcours est cassé avant ton action (connexion impossible, écran blanc, 502), note-le, **ne cherche pas à contourner**, passe à la feature suivante.
Verdict du smoke: `fonctionne` si tout passe, `fonctionne avec réserves` si un échec est mineur, `ne fonctionne pas` si une feature est échouée ou bloquée sur un parcours central (connexion, tableau de bord), `non concluant` si l'instance est indisponible.

## Budget et ordre

Ton budget d'actions est celui de `run_start`. Joue **d'abord les changements les plus risqués**, puis le smoke. Si le budget manque pour tout, joue au moins F1 et F18, et dis dans `summary` ce que tu n'as pas couvert. Une instance qui répond 502/503: attends 2 minutes, réessaie une fois; sinon verdict `non concluant`, cause « environnement » (ce n'est pas un bug de l'application).

## Bugs

Un bug se signale comme dans `AGENTS.md` (« Signaler un bug »): capture, étapes, attendu, observé. Un bug dans le smoke ou dans un changement va dans `bugs` du résultat **et** dans le `rapport.md`. Distingue un bug de l'application, une difficulté d'usage et un souci d'environnement: seul le premier est un bug.

## Sortie

1. `report_write` (sections du mode fonctionnalité, voir `templates/rapport-fonctionnalite.md`).
2. Appelle ensuite l'outil **`nightly_result`** avec le résultat, exactement dans ce format (il le valide et l'écrit dans le dossier de la session; s'il refuse, lis la liste des problèmes, corrige et réessaie; sans résultat accepté, ton passage compte comme échoué):

```json
{
  "version": 1,
  "date": "AAAA-MM-JJ",
  "env": "dev",
  "reportDir": "reports/<dossier de la session>",
  "summary": "5 à 10 lignes en français pour un développeur qui se réveille: ce qui a été poussé, ce qui marche, ce qui est cassé, ce qui n'a pas pu être vérifié, et si dev peut passer en staging.",
  "changes": [
    {
      "id": "MAIR-1234",
      "title": "phrase qui dit ce que le changement fait",
      "repos": ["Mairie360_BFF", "Mairie360_Web_Service"],
      "tickets": ["MAIR-1234"],
      "verdict": "fonctionne | fonctionne avec réserves | ne fonctionne pas | introuvable ou non déployée | non concluant | non testable",
      "reason": "deux phrases: ce qui a été joué et ce qui a été constaté (ou pourquoi non testable)",
      "evidence": "ligne du journal ou capture"
    }
  ],
  "smoke": {
    "verdict": "fonctionne | fonctionne avec réserves | ne fonctionne pas | introuvable ou non déployée | non concluant",
    "features": [ { "id": "F1", "status": "passé | échoué | bloqué | non joué", "note": "" } ]
  },
  "bugs": [
    {
      "title": "une phrase",
      "severity": "Critique | Élevée | Moyenne | Faible",
      "where": "écran ou module",
      "steps": ["1. ...", "2. ..."],
      "expected": "...",
      "observed": "...",
      "report": "reports/<dossier>/rapport.md"
    }
  ]
}
```

`id` d'un changement: son ticket MAIR principal, sinon le sujet en deux ou trois mots. Un passage sans changement a `"changes": []`. Aucun mot de passe, jeton ni lien de réinitialisation complet dans ce résultat.
Ne propose pas de correctif, ne modifie aucun dépôt, ne pousse rien: tu constates.
