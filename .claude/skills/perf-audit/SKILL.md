---
name: perf-audit
description: Performance audit of the Mairie 360 platform (whole platform, one layer — Database, APIs, BFFs, Fronts, Deploiment — or one repo), run entirely in the main session without sub-agents. It asks for a normal mode (hot paths, measurements only to confirm the serious findings) or a deep mode ("poussé": every category on every repo, one measurement per testable finding, a refutation pass on each finding), scans the code for hotspots (N+1 queries, sequential scans, OFFSET pages, leading-wildcard searches, upstream waterfalls, unbounded fan-out, blocking or CPU-heavy work on async executors, client-only pages, proxy buffering, pool sizing), follows the main screens end to end front → BFF → API → SQL, confirms candidates with EXPLAIN ANALYZE / pgbench on a seeded database, curl timings on local stacks and k6, reports in French by impact with file:line, measurement and fix, offers Jira tickets, then applies the fixes the user picks with non-regression tests and before/after numbers. As a separate, explicit opt-in (step 3bis, never offered by default) it can also ramp real load against staging (never dev or prod) to find where it starts to degrade, stopping automatically at the first sign of trouble rather than pushing to a full outage. Use whenever the user runs `/perf-audit`, asks for an "audit de performance", "audit perf", "pourquoi c'est lent", "trouve les problèmes de perf", "optimiser l'app / une requête / un endpoint / une page", "la page projets met 3 secondes", "requête lente", "N+1", "goulot d'étranglement", "est-ce que ça tiendra la charge", "bombarder staging de requêtes", "jusqu'où staging tient la charge", "trouve le point de rupture", a k6 or bench threshold that fails, or wants to know where the platform wastes time, even without saying "audit". Not for simply running the existing perf stacks and reporting their numbers (that is run-tests) nor for the health of a deployed environment (audit-env).
---

# Performance audit

`/perf-audit [scope]`, e.g. `/perf-audit`, `/perf-audit BFFs`, `/perf-audit APIs/Project_API`,
`/perf-audit la page projets est lente`.

Talk to the user in **French**. Finding titles, code, fixes, commits and anything written to a
repo stay in English (repo rule); Jira text is in French with identifiers left as-is.

**This copy lives in `QA_Agent` for self-sufficiency, but only step 3bis (load test dev/staging up
to its breaking point) is meant to run from here alone.** The full audit (steps 1–7: static
hotspot scan, SQL `EXPLAIN`/pgbench on a seeded database, repo-by-repo fixes) needs the EIP
monorepo checked out alongside this repo — `scripts/hotspots.sh`, `scripts/pg-explain.sh` and the
checklist all assume `APIs/`, `BFFs/`, `Fronts/`, `Devops/Database` exist as siblings. Run the full
audit from inside the EIP checkout; run step 3bis from `QA_Agent` alone.

**Why this shape.** Everything runs in this session, on purpose: no sub-agents. That means the
context is the scarce resource, so read code by excerpts (`grep -n`, then `sed -n a,bp`) rather
than whole files, and keep a running notes file `<run_dir>/findings.md` (one block per finding:
title, where, why, evidence, status) so nothing depends on remembering a file read an hour ago.
The expensive problems in this platform sit **between** layers (a front calling three BFF routes
that each re-check the session, a BFF looping over an API that runs one query per item), so the
audit follows requests across repos instead of reviewing repos one by one. And a performance
claim without a number is a guess: every finding kept as Critique/Élevé needs either a
measurement or a reasoning that multiplies something concrete (calls per page × items).

Paths are relative to the EIP root `/home/qtennerel/epitech/EIP`; skill files are in
`.claude/skills/perf-audit/`. The catalogue of what to look for, how to measure it and which test
locks the fix is `references/checklist.md`: read its section for each layer in scope before
reviewing that layer.

## Hard rules

- **Read-only until step 7.** No edits, commits or branches during the audit itself.
- **Never load-test dev, staging or prod in the normal flow**, even if asked in passing:
  measurements only run on local stacks started for that purpose. **Dev and staging are a
  deliberate, separate opt-in** (step 3bis), never prod, and only after its own `AskUserQuestion`.
  Even then the run never aims at a full outage: `staging-load.js`'s `abortOnFail` thresholds stop
  the whole run at the first sign of degradation (error rate or p95 latency past budget), so the
  breaking point is found without staying past it. If the user wants to push an environment all
  the way to a real outage, that needs a team-coordinated maintenance window and a restore plan,
  not this step — say so and stop. **Dev's machine is smaller (4 Go, no headroom) and single-session
  by convention** (`QA_Agent/docs/setup-dev.md`): start its ramp lower (e.g. `MAX_VUS` 15–20, not
  40) and refuse to run it if another session's stack is already up there.
- **One stack at a time on this host.** Before any Docker measurement, check `docker ps` and
  `uptime`: other Claude sessions share the machine, concurrent stacks skew every number and
  collide on fixed names/ports. If a foreign stack is running, ask the user rather than stopping
  it. Tear down (`down -v`) every stack you started.
- Tickets, issues, branches and PRs follow the root `CLAUDE.md` flow and need the user's
  agreement on the text first.

## Step 0: ask the mode and the scope

One `AskUserQuestion` call; skip any question the invocation already answers:

1. **Mode** — "Audit normal" or "Audit poussé". Normal = the `[N]` items of the checklist on the
   hot paths (login, shell session check, dashboard, list screens, messages), measurements only
   for the Critique/Élevé candidates. Poussé = every `[N]` and `[P]` item on every repo of the
   scope, the `--deep` scanner rules, a measurement for every finding that can be measured
   locally, and a refutation pass on each finding (step 4). Poussé takes several times longer.
2. **Périmètre** — toute la plateforme / une couche / un repo / un écran ou une route précise
   ("la page projets", `GET /projects-page`). A symptom ("la page X est lente") is a scope: start
   from that screen and trace it end to end (step 2b) before anything else.
3. **Mesures** — oui (Docker stacks: seeded Postgres, API/BFF dev stacks, k6) / non (static
   analysis only) / demander au moment voulu. Mention Docker, `NODE_AUTH_TOKEN` and GHCR access
   are needed and that the seeded database takes a few minutes to build.

## Step 1: resolve the scope

```bash
cd /home/qtennerel/epitech/EIP
for r in APIs/* BFFs/* Fronts/* Devops/*; do
  [ -e "$r/.git" ] && printf '%-40s %s (%s dirty)\n' "$r" "$(git -C "$r" rev-parse --abbrev-ref HEAD)" "$(git -C "$r" status --porcelain | wc -l)"
done
```

- Exclude the `*-mair-<n>` worktrees, `Devops/poc_n8n`, `Devops/thresholds.old` and the
  templates (`API_template`, `Bff_Template_Repo`) unless named: copies and scaffolds duplicate
  findings. A pattern found in an API or BFF that comes from the template is reported once, with
  the template listed in the fix.
- Audit each checkout **as it is**; if a repo is not on `main` or is dirty, say so in one line and
  go on (findings describe that branch). Do not switch branches.
- Keep the libs with their layer (`API_lib` with APIs, `bffs_lib` with BFFs, `lib-components`
  with fronts) and the schema with the APIs: SQL lives in API views, indexes in `Devops/Database`.
  A one-repo scope may still *read* neighbours to follow a request; findings outside the scope
  go to a short "à vérifier hors périmètre" list.

Create `perf-audit-<date>/` in the session's scratchpad directory as `<run_dir>`.

## Step 2: static analysis

### 2a. Hotspot scan

```bash
.claude/skills/perf-audit/scripts/hotspots.sh [--deep] <run_dir>/scan <repo>...
```

`--deep` in poussé mode. It writes `<run_dir>/scan/hotspots.tsv` (layer, repo, rule, file:line,
text) and prints counts per repo and rule. These are **candidates**: read each one in context
(a `concat_ws` in a `SELECT` list is harmless, in a `WHERE` it kills the index; a loop over a
fixed 3-item list is not an N+1). Triage by rule, most promising first: n-plus-one,
sql-leading-wildcard / unindexable-expr / offset, cpu-heavy / blocking, unbounded-fanout,
await-in-loop-disabled, client-page-or-layout, proxy-buffering.

### 2b. Trace the main request paths

The scanner cannot see multiplication across layers, so trace by hand. In normal mode, the
screens of the scope that are hot paths (checklist § 5); in poussé mode, every screen whose front
or BFF is in scope. For each: front page → which BFF routes it calls (proxy, `contracts/`) → for
each route, which API calls and in how many waves → for each API endpoint, which SQL (the
`query_sql` of its views) and whether it is cached. Write the counts in `findings.md`
(e.g. "dashboard: 1 page → 4 BFF routes → 11 API calls in 3 waves → ~25 SQL statements").

### 2c. Checklist review

Go through the checklist section of each layer in scope (`[N]` items in normal mode, all in
poussé). Known debts (the tolerated lines of `Devops/Database/bench/thresholds.conf`, open
MAIR tickets) are cited as such, not reported as new.

For each finding, record in `findings.md`: English title, severity (checklist § 8), where
(`repo/path:line`, every repo for a template pattern), the mechanism (what gets multiplied by
what), evidence so far, what to measure and how, and the fix with its non-regression test.

## Step 3: measurements (if the user said yes)

Which findings: normal → Critique/Élevé candidates that can be measured locally; poussé → every
measurable finding, plus the hot-path queries of the scope even without a finding (a baseline
catches what reading missed). Tools (details in checklist § 7):

- **SQL** — the seeded database:
  ```bash
  .claude/skills/perf-audit/scripts/pg-explain.sh up [--scale 2]   # a few minutes, prints READY
  .claude/skills/perf-audit/scripts/pg-explain.sh explain "<query with literal ids>"
  .claude/skills/perf-audit/scripts/pg-explain.sh bench <script.sql> [clients] [seconds]
  .claude/skills/perf-audit/scripts/pg-explain.sh sql "CREATE INDEX …; ANALYZE;"   # try a fix
  .claude/skills/perf-audit/scripts/pg-explain.sh down
  ```
  Same schema, seed and settings as `Devops/Database/bench` (scale 1 ≈ 20k users, 2M messages,
  200k events), its own project and port (5435), so it never collides with a bench or run-tests
  stack. `DB_REPO=Devops/Database-mair-<n>` measures a worktree's schema. Take the SQL from the
  API view, replace `$n` with real ids read with `sql`, and compare scale 1 vs scale 2 to see
  growth. For a rewritten query, write a pgbench script in the style of
  `bench/scripts/*.sql` and compare `blocks/txn` before/after: blocks do not depend on the
  machine, milliseconds do.
- **One API route** — `api-live-test` scripts: `.claude/skills/api-live-test/scripts/up.sh
  <api_dir>`, `req.sh <session_dir> GET /path` (prints the duration), `down.sh`. Count SQL per
  request by enabling statement logging or reading `pg_stat_statements` of that stack.
- **One BFF route** — `.claude/skills/test-bff/scripts/bff-stack.sh up <BFF>`, `call`, `logs`
  (upstream calls per request), `down`.
- **Under load** — one repo's `./performance_test.sh` (`K6_PROFILE=stress` for the breaking
  point), or the `run-tests` skill for several. These take minutes each; announce the duration.
- **Front** — `npm run build` route table (First Load JS); page timings through the `test-front`
  stack and Claude in Chrome when a screen is the scope.

For each measurement, write in `findings.md`: command, data volume, value. A finding becomes
`mesuré` (with the number), `non reproduit` (with the reason: index exists, cache hit, list is
bounded) or stays `estimé` (reasoned, not measured). Never upgrade a severity on a guess.

## Step 3bis: load test on dev or staging up to its breaking point (opt-in, separate from the audit)

Only when the user explicitly asks to find where an environment breaks under load ("jusqu'où ça
tient", "test de charge sur staging/dev") — never offered as part of the normal mode/scope question,
never against prod. This answers a different question than steps 2–3 (where real capacity sits
today) and does not need a finding to justify it. **Which target, and what it's for, differ:**

- **Dev**: pre-empts `promote-staging`'s own k6 gate (`ci` profile, local stack) before that gate
  ever runs — exceeding its budget here is exactly the useful catch, not an anomaly. Smaller
  machine, single-session (see the hard rule above): lower `max_vus`, and check no other session's
  stack is already up.
- **Staging**: the image already passed `promote-staging`'s k6 gate to get there — exceeding its
  budget on staging now is an anomaly (say why the local-stack CI run may have missed it: seeded
  data volume, a cold cache, staging's own resource limits), and this run's main question is the
  breaking point itself, for the staging leg of the REC gate (item 6 below, staging only — a dev run
  does not feed that gate). Also check
  `clusters/mairie360/instances/prod/values.yaml` for a different resource/replica count before
  assuming a staging measurement carries over to prod unchanged.

1. **Ask first**, in one `AskUserQuestion`, even if the user already said yes earlier in the
   conversation: the target is shared with the team (`CarolinHugo`, `LAURETbenjamin`, `MathTek` may
   be using it — on dev, confirm no one else's session is up at all), so confirm (a) they are
   informed or it is an agreed window, and (b) the run stops automatically at the first sign of
   degradation rather than pushing to a full outage — say this explicitly, since "jusqu'à la casse"
   in the request usually means "find the limit", not "take it down for everyone"; if the user
   insists on a real, full outage, stop and say that needs a coordinated maintenance window and a
   restore plan first, not this step.
2. **Get a test account.** A normal (non-admin) account on the target, created for this purpose
   (seed one if needed, never a real municipality's account). Never the admin account: a load test
   has no reason to hold elevated rights, and losing it mid-run would need a password reset.
2bis. **Read the CI k6 gate's own budgets first** (`pentest/references/ci-gate-alignment.md`): each
   repo's `k6/common.js` (or equivalent) `ci` profile has p95 latency budgets (`READ_BUDGET_MS`,
   `WRITE_BUDGET_MS`, `EXPORT_BUDGET_MS`…) — read before the run, interpreted per target as above.
3. **Run it**:
   ```bash
   QA_LOAD_CONFIRMED=yes .claude/skills/perf-audit/scripts/staging-load.sh \
     https://login.<env>.mairie360-eip.fr https://app.<env>.mairie360-eip.fr \
     <email> <password> [max_vus, default 40 — use 15-20 on dev]
   ```
   (the script is generic despite its name: pass dev's or staging's hosts). It logs in for real (no
   forged token: it only ever has that account's rights), then ramps GET load on read-only screens
   (`/`, `/projets`, `/calendrier`, `/messagerie`, `/e-learning`, `/parametres`) over a few minutes.
   k6's `abortOnFail` thresholds (error rate ≥ 5%, or p95 latency ≥ 1.5s, sustained 10s) stop the
   whole run the moment the target degrades — that stop is the measurement, not a step towards a
   bigger one. Announce the duration (up to ~8 minutes) before running it, and that it may interrupt
   other people's sessions while it runs.
4. **Read the result**: k6 prints the stage (VU count reached) and the metric that tripped. If it
   reaches `MAX_VUS` with nothing tripped, staging held past that load and the finding is "no
   breaking point found at N VUs", not a confirmed limit — raise `max_vus` only if the user wants a
   second run.
5. **Report** a short, separate section (not mixed into the audit's findings table): target,
   account used, VU stage and wall-clock time of the trip, the metric and its value, and whether
   anything looked stuck afterward (`npm run doctor -- --env staging` once load stops). Offer a
   Jira ticket the same way as step 6 if the limit found is below what the platform should hold.
6. **The performance leg of the staging QA gate (board REC).** A run with **no breaking point found
   below `max_vus`, and nothing left stuck after** is the performance leg of the three-leg "nothing
   broken" gate on board REC (`A tester → Staging → Prêt → En prod`): performance (this), security
   (`pentest` on staging), business/functional (`QA_Agent`). Ask the user whether the other two legs
   are also currently confirmed clean on staging; if yes, move every ticket currently in status
   `Staging` on board REC to `Prêt` (`transitionJiraIssue`, `targetStatus: {"name":"Prêt"}`, list
   `project = REC AND status = "Staging"` first and show it before moving anything). If a breaking
   point was found below what the platform should hold, say so instead and do not move anything.

## Step 4: consolidate (and refute, in poussé mode)

Deduplicate: one root cause seen from two layers is one finding with both locations; a pattern
repeated in every sibling (all BFFs, all fronts, all APIs) is one finding listing the repos plus
the template.

Poussé mode: for each Critique/Élevé/Moyen finding, argue the other side before keeping it —
look for the cache that absorbs it, the index a later migration adds, the size bound that keeps
the loop at 3 items, the path being cold (admin-only, once a day). Re-read the code for that
purpose, not to confirm. Downgrade or drop what does not hold and say so in one line.
Normal mode: re-read the cited code yourself for every Critique/Élevé finding before keeping it.

## Step 5: report in the terminal

```
## Audit de performance — <périmètre> — <date>   Mode : normal | poussé   Mesures : oui | non
Branches auditées : <repos pas sur main ou modifiés, sinon "tous sur main, propres">
Parcours tracés : <écran → n routes BFF → n appels API (n vagues) → ~n requêtes SQL>, one line each

| Impact | Nombre |
|---|---|
| Critique | n | … Info | n |

### Problèmes
1. **[Critique] <English title>** — <repos>
   - Où : `repo/path:line`
   - Mécanisme : <what is multiplied by what, on which path>
   - Mesure : <value, volume, command> | estimé : <reasoning>
   - Correctif : <change, where; template too if shared>
   - Test de non-régression : <bench line / pgTAP plan test / upstream-mock test / k6 budget>

### Mesures de référence
<the baseline numbers taken (query blocks, route durations, k6 p95), useful for later comparison>

### Points vérifiés sans problème
<short list: shows what the audit covered>

### Non vérifié
<repos/areas skipped, measurements not run and why, findings left `estimé`>
```

Order by impact, then by effort of the fix (cheap wins first within a level). Low/Info one line
each. Save the report as `<run_dir>/report.md` too.

## Step 6: offer Jira tickets

For Critique/Élevé/Moyen findings, offer tickets: one per root cause, not per repo; Faible/Info
grouped into one "optimisations mineures" ticket if wanted. Draft each in French in the
conversation and create nothing before the user agrees:

- title: what is slow and why, short (`Liste des projets : un appel API par tâche (N+1)`);
- description: Contexte (audit de performance du <date>, mode), Constat (mécanisme + mesure),
  Impact (which screens, how it grows), Correction proposée (files), Critères de validation (the
  non-regression test that fails before and passes after, and the before/after measurement).

Once agreed, create it in project MAIR: type `Tâche`, field **Domaine** `customfield_10062` for
the layer (APIs `10152`, BFFs `10153`, Fronts `10154`, Database `10059`, CICD `10057`,
Déploiment `10119`), Sprint `customfield_10020` = the open sprint (JQL
`project = MAIR AND sprint in openSprints()`), assignee the user — except front-only tickets,
which go to Hugo (`712020:14b78620-9615-4a8b-a5a8-fcac4577391a`); a finding spanning fronts and
other repos becomes two tickets linked with "Blocks".

## Step 7: apply the fixes the user picks

Ask which findings to fix (multi-select, cheapest/highest impact first). For each one, in order:

1. **Ticket flow** (root `CLAUDE.md`): Jira ticket (step 6), GitHub issue `MAIR-XXX <name>` in
   each repo touched, added to Project 3, branch from the issue renamed `mair-<jira-n>-<slug>`.
   Work in a `git worktree` (`<repo>-mair-<n>`) when the checkout is dirty or on another branch,
   so the user's work is not touched. Fixes spanning layers follow the artifact chain (DB image
   → lib → API → contract package → BFF → front): say which part lands first and that consumers
   only see it after a release and a bump.
2. **Test first**: write the non-regression test the finding named and show it fails (or
   crosses its threshold) on the current code: a `bench/scripts` + `thresholds.conf` line and/or
   pgTAP plan test for SQL, an upstream-mock test with `delayMs` / call counts for a BFF
   waterfall or N+1, an API integration test for behaviour plus a bench script for the new query,
   a front test where the cost is observable. Tests at the lowest layer that sees the problem.
3. **Fix**, then the repo's own gates (`cargo lint_check`/`check_code`/`test`, `npm run lint`/
   `test`/`contracts:check`, `./test.sh` for the DB) and the same measurement as step 3: report
   before → after.
4. **Commit and PR** only after showing the diff and the numbers and getting a yes: Conventional
   Commit (`perf: …`), PR title `perf: MAIR-XXX <ticket name>`, reviewers `CarolinHugo,
   LAURETbenjamin,MathTek`, description with the measurement before/after and the test. Port a
   template-level fix to the template and siblings, or say in the PR which follow-ups remain.

Report at the end: what was fixed (with numbers), what is waiting for a release/bump to reach
consumers, and the remaining findings.
