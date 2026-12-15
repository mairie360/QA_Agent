# Performance checklist, layer by layer

Each entry: **what to look for** → why it costs here → **how to measure it** → **the test that
locks the fix** (the root rule: every fix ships a non-regression test at the lowest layer that
can observe the problem). `[N]` = checked in normal mode, `[P]` = poussé only.

Contents: 1 Database · 2 APIs (Rust) · 3 BFFs · 4 Fronts · 5 Cross-layer request paths ·
6 Deployment · 7 Measurement tools · 8 Severity

The tooling that already exists, so findings point to it instead of inventing new harnesses:

| Layer | Existing guard | Where |
|---|---|---|
| DB | pgbench per hot query, `blocks/txn` + growth (scale 2/scale 1) + ms thresholds; schema lint | `Devops/Database/bench/` (`run.sh`, `scripts/*.sql`, `thresholds.conf`, `lint.sql`), pgTAP plan tests `tests/3x_*` |
| API | k6 per API, every OpenAPI operation, p95 budgets (reads 200 ms, writes 500 ms, login rush 1 s), profiles `ci`/`stress`, `init-perf.sql` volume | `APIs/<X>/load-test.js`, `performance_test.sh` (4 CPUs pinned) |
| BFF | k6 stack; upstream-mock tests with `delayMs` / `maxInFlight` (single wave, constant call count) | `load-test.js`, `tests/*.upstream-mocks.test.ts`, `contract-mock-server.ts` |
| Front | k6 on page + proxy routes; Lighthouse only for `lib-components` Storybook | `load-test.js`, `lib-components/lighthouserc.cjs` |

Known debts already written down (do not report as new, cite them): the "tolerated" lines at
the bottom of `Devops/Database/bench/thresholds.conf` (e.g. `calendar_range`,
`project_list_responsable`, projects visible to a standard user scanning `projects`).

---

## 1. Database (`Devops/Database`, the SQL inside API views)

- **[N] Sequential scans on hot paths.** A `WHERE` / `JOIN` / `ORDER BY` column without a
  matching index, or wrapped in an expression the index does not cover (`lower(col)`,
  `col::text`, `concat_ws(...)`, `COALESCE(col, …) = `). `concat_ws` is not IMMUTABLE and
  cannot be indexed: full names must be built with `||` (MAIR-477). An expression only in the
  `SELECT` list is harmless: check it is in `WHERE`/`ORDER BY` before reporting.
  Measure: `pg-explain.sh explain` → `Seq Scan` on a big table, `Rows Removed by Filter` ≫ rows
  returned, `Buffers: shared hit/read` high. Test: a bench script + `thresholds.conf` line
  (strict blocks, growth ≤ 1.3), and a pgTAP plan test like `tests/33_*` / `35_*`.
- **[N] Leading-wildcard search** (`ILIKE '%' || $1 || '%'`): needs a `pg_trgm` GIN index on
  exactly the searched expression; one unindexed branch of an `OR` brings back the scan.
- **[N] `OFFSET` paging.** Work grows with the page number. Acceptable for the admin list
  (numbered pages, index-ordered, growth 1.48 accepted); for feeds, messages, infinite lists
  prefer keyset (the lib has `pagination/cursor.rs`). Measure: explain page 1 vs a deep page.
- **[N] Visibility/ACL predicates evaluated per row** (`EXISTS` chains with `OR`): an `OR` of
  `EXISTS` usually defeats every index; rewrite as `UNION` of indexed branches or precompute the
  visible id set in a CTE. Measure growth at scale 2 (`pg-explain.sh up --scale 2`).
- **[N] Foreign keys without an index on the referencing column** (deletes and joins scan the
  child). `bench/lint.sql` reports them; run it with `pg-explain.sh sql Devops/Database/bench/lint.sql`.
- **[P] Triggers doing work per row** (audit, soft-delete cascades, `updated_at`, ACL checks):
  cost multiplies on bulk updates; look for queries inside `FOR EACH ROW` functions and
  duplicate triggers on the same event.
- **[P] PL/pgSQL loops issuing one query per row** (`FOR r IN SELECT … LOOP … UPDATE`): replace
  with one set-based statement.
- **[P] Redundant or unused indexes** (write cost, bloat): lint rules in
  `tests/30_schema_lint_test.sql`; unused ones show `idx_scan = 0` in `pg_stat_user_indexes`
  after a k6 or bench run.
- **[P] `COUNT(*)` to test existence, `SELECT *` into JSON aggregates, missing `LIMIT` on lists
  built with `jsonb_agg`** (whole set materialised, then paged in the BFF or front).
- **[P] Locks:** long transactions holding row locks across network calls; `SELECT … FOR UPDATE`
  on hot rows (message acks, counters). Measure: pgbench with `-c 16` and watch `ms` vs `tps`.

## 2. APIs (Rust, actix, `mairie360_api_lib`)

Read `APIs/API_lib/src/smart_db/` and `database/db_interface.rs` first: every query goes through
`SmartDatabase` (Postgres + Redis cache-aside) via `ApiRequestDto` (`query_sql`, `cache_key`,
`cache_ttl`, `invalidated_read_caches`). Pool sizing: `database/pool_config.rs`
(`DB_POOL_MAX_CONNECTIONS`, default 10 per process).

- **[N] N+1 queries:** `for … in …` with a `fetch_*`/`execute` per item (members, tasks, ACL
  checks). One query with `= ANY($1)` or a join instead; in a transaction, a batch insert
  (`unnest`). Measure: count statements per request in `pg-explain.sh top` after a k6 run, or the
  API's request log. Test: an integration test asserting the number of statements is constant
  in the item count is rarely practical; prefer a bench script for the new single query and an
  integration test on the behaviour.
- **[N] Per-request overhead every route pays:** the middleware chain (JWT decode, session
  revocation check, `is_user_active`, role lookup). Each is a round trip to Redis or Postgres
  on *every* request; check it is cached (TTL) and not done twice (middleware + handler).
- **[N] CPU-heavy work on the async executor:** argon2 hashing/verification outside
  `web::block` / `spawn_blocking` (Core_API `passwords.rs` wraps it; check every call site,
  including dummy verifies against timing attacks), big JSON (de)serialisation, image/PDF work.
  Measure: the `login_rush` k6 scenario p95 while reads run.
- **[N] Blocking calls in async code:** `std::fs`, `std::thread::sleep`, `reqwest::blocking`,
  a `std::sync::Mutex` held across an `.await` or contended on every request (rate limiter).
- **[N] Cache misuse:** hot, stable reads without `cache_key`; writes not listed in
  `invalidated_read_caches` (stale data, so someone will disable the cache); keys that include
  volatile parts (timestamps) so they never hit; TTL `None` on data that changes.
- **[P] Pool exhaustion:** a transaction kept open across an upstream HTTP call or an S3 call;
  `max_connections` × replicas × APIs vs Postgres `max_connections` (see Deployment).
- **[P] Over-fetching:** endpoints returning whole aggregates (project + all tasks + all
  members) when the BFF uses a few fields; responses without pagination.
- **[P] SSE / long-lived streams** (Message_API): one DB poll per connected client per tick
  instead of a shared broadcast (`tokio::sync::broadcast`), no backpressure, no idle timeout.
- **[P] Allocation churn on hot paths:** `.clone()` of large vectors/strings per request,
  `format!` building SQL at runtime (also defeats prepared statement caching), `to_string` of
  big JSON twice.
- **[P] actix workers / runtime:** worker count vs the CPU limit of the pod.

## 3. BFFs (Express 5, `bffs_lib`)

Rules of MAIR-525 (`BFFs/CLAUDE.md`): independent calls start together; lists through
`mapWithConcurrency` (default 5 in flight); `readOffsetPages` for paged lists; `no-await-in-loop`
is an ESLint error, disabled only with a reason. Short `MemoryCache` allowed for stable reads.

- **[N] Waterfalls:** two independent `await` in a row (`const a = await …; const b = await …`
  where `b` does not use `a`). The page then costs the sum of upstream latencies. Measure:
  `bff-stack.sh call` duration vs the slowest upstream; test: upstream-mock test with `delayMs`
  asserting total time ≈ one delay (single wave).
- **[N] N+1 upstream calls:** one call per item of a list (per task, per member, per
  conversation) where the API has or could have a batch endpoint. Even with
  `mapWithConcurrency`, 200 items = 40 waves. Test: upstream-mock test asserting a constant
  number of calls whatever the volume.
- **[N] Each `eslint-disable no-await-in-loop`:** is the sequential need real (retry, `has_more`
  paging, ordered writes)? Writes in a loop (create project then N tasks) are a latency and a
  partial-failure problem: one batch endpoint on the API is the fix.
- **[N] Unbounded fan-out:** `Promise.all(list.map(call))` on a user-sized list floods the API
  pool (10 connections) and Postgres.
- **[N] Paging the whole collection to answer one page** (`readOffsetPages` reading every page
  to filter or sort in the BFF): push the filter/sort into the API.
- **[P] Timeouts:** upstream calls without `UPSTREAM_TIMEOUT_MS` / `AbortSignal`; a slow API
  then holds every BFF request open.
- **[P] Caches:** `MemoryCache` without a size bound or TTL (memory leak per user), keys not
  scoped by `callerKey` (wrong data AND low hit rate), writes that forget to clear.
- **[P] Event-loop blocking:** `*Sync` fs/crypto calls, big `JSON.parse(JSON.stringify())`
  clones, zod parsing of huge arrays on every request.
- **[P] Keep-alive:** axios/fetch agents without keep-alive to the APIs (a TCP + TLS handshake per
  call inside the cluster).

## 4. Fronts (Next.js 15, App Router, standalone)

- **[N] Client-only routes:** `'use client'` at the top of `app/**/page.tsx` or `layout.tsx` ships
  the whole tree as JS and fetches after hydration. Library components have no `'use client'`,
  so a client boundary is needed, but it should be as low as possible.
- **[N] Request waterfalls in the browser:** `useEffect` → fetch A → then fetch B, or one
  fetch per item; ideally one BFF "page" endpoint (`/projects-page`) per screen.
- **[N] Proxy cost** (`src/lib/bff-proxy.ts`, every API call of the browser goes through it):
  buffering the whole body (`await res.text()` / `arrayBuffer()`) before answering instead of
  streaming `res.body`; re-reading `contracts/openapi.json` or recompiling path regexes per
  request instead of once at module load; no keep-alive to the BFF.
- **[P] Bundle weight:** `npm run build` prints the First Load JS per route; flag routes above
  ~250 kB. Heavy imports (`lodash`, `moment`, whole icon packs, `date-fns` namespace import),
  big components not `next/dynamic`-loaded (calendar, editor, charts).
- **[P] Images and fonts:** `<img>` instead of `next/image`, fonts not via `next/font`.
- **[P] Re-renders:** context providers holding fast-changing state at the root, big lists
  without keys/virtualisation, polling intervals (`setInterval`) that refetch everything.
- **[P] Middleware** (`src/middleware.ts`, runs on every request including assets if the matcher
  is broad): CSP nonce generation is fine, but no fetch or JWT verification there.
- **[P] Caching headers:** static assets get immutable caching from Next; check nginx/ingress
  does not override it; API proxy answers must stay `no-store`.

## 5. Cross-layer request paths

The most expensive problems sit between layers, so for the main screens follow one request
end to end: front page → proxy → BFF route → API endpoints → SQL. Count, for one page load:
browser requests, BFF→API calls (and how many waves), SQL statements, rows read. Typical
multipliers: the front calls 3 BFF routes, each calls Core `/user/me` again, each API route
checks the session and the user again. Screens worth tracing first: dashboard
(`BFF_Dashboard`, fans out to Core/Project/Calendar), project page with tasks, messages
(SSE + list), calendar month view, admin user list.

## 6. Deployment (`Devops/Deploiment`)

- **[N]** Connection budget: `DB_POOL_MAX_CONNECTIONS` × replicas × APIs (+ Liquibase, + admin)
  must stay under Postgres `max_connections`; otherwise requests wait or fail under load.
- **[P]** CPU/memory requests and limits per workload (a CPU limit throttles argon2 and Next SSR;
  no request means bad scheduling), replicas, HPA, readiness probes that hit the DB on every tick.
- **[P]** Redis: maxmemory/eviction policy for the cache-aside keys.

## 7. Measurement tools

Always check `docker ps` and `uptime` first: other Claude sessions share this host, concurrent
stacks skew every number and collide on stack names. One stack at a time, `down -v` after.

| Question | Tool |
|---|---|
| Plan, buffers of one query | `scripts/pg-explain.sh up` then `explain "<SQL with literal ids>"` |
| Does it scale with data | `pg-explain.sh up --scale 2`, compare buffers; or the bench growth |
| Throughput / blocks of a query, before vs after | `pg-explain.sh bench <script.sql>` (pgbench syntax, copy a `bench/scripts/*.sql`) |
| Candidate index | `pg-explain.sh sql "CREATE INDEX …; ANALYZE …;"` then explain again |
| Latency of one API route | `api-live-test` scripts: `up.sh <api_dir>`, `req.sh … GET /path` (prints duration), `down.sh` |
| Latency of one BFF route, upstream calls | `test-bff`: `bff-stack.sh up <BFF>`, `call`, `logs` (count upstream lines), `down` |
| p95 of every route under load | `run-tests` (`--types performance`), or one repo's `./performance_test.sh` (`K6_PROFILE=stress` for the breaking point) |
| Front bundle per route | `npm run build` in the front (needs `NODE_AUTH_TOKEN`), read the route table |
| Front page timings | `test-front` stack + Claude in Chrome (`read_network_requests`, Performance API via `javascript_tool`) |

Record every measurement: command, data volume, value, and for a fix the before/after.

## 8. Severity

| Level | Meaning |
|---|---|
| Critique | Breaks under realistic municipal load or data growth: timeouts, pool exhaustion, a k6/bench threshold crossed, a scan whose cost doubles with the data on a hot path |
| Élevé | Hot path (every request, every page load, login) with a measured or clearly multiplied cost: N+1, waterfall of 3+ calls, per-request middleware round trips, argon2 on the executor |
| Moyen | Real cost on a less frequent path, or a hot path with a bounded cost (deep OFFSET pages, missing cache on a stable read, bundle > 250 kB) |
| Faible | Hygiene: an unused index, a clone, a missing `next/image` |
| Info | Accepted by design or already tracked (cite the ticket / thresholds line) |

Hot path in this product: login, the shell session check every front makes, dashboard, the list
screens (projects, tasks, messages, calendar, admin users), message send/receive.
