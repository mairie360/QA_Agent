#!/usr/bin/env bash
# A migrated, seeded Postgres to measure the SQL the APIs send, built from the Devops/Database
# bench stack (same image, Liquibase migrations, bench/seed.sql, pg_stat_statements +
# auto_explain) under its own compose project and port, so it never collides with
# `bench/run.sh` or a run-tests stack.
#
#   pg-explain.sh up [--scale N]          migrate + seed (scale 1 ≈ 20k users, 2M messages, 200k events; a few minutes)
#   pg-explain.sh explain <file.sql|SQL>  EXPLAIN (ANALYZE, BUFFERS) of each statement, plan to stdout
#   pg-explain.sh sql <file.sql|SQL>      run SQL as is (create a candidate index, ANALYZE, read ids...)
#   pg-explain.sh bench <file.sql> [clients] [seconds]
#                                         pgbench on a script (pgbench syntax, `\set` and :vars like
#                                         bench/scripts/*.sql), prints tps, avg ms and blocks/txn
#   pg-explain.sh top [N]                 top N statements of pg_stat_statements by total time
#   pg-explain.sh down                    remove the stack and its volume
#
# Env: DB_REPO (default Devops/Database; a Database-mair-<n> worktree to measure its schema),
#      PERF_DB_PORT (default 5435), PERF_DB_PROJECT (default perf-audit-db).
# Literal values only in `explain`: replace $1/$2 of an API view with real ids (`sql` can read some).
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/../../../.." && pwd)"
DB_REPO="${DB_REPO:-Devops/Database}"
case "$DB_REPO" in /*) ;; *) DB_REPO="$ROOT/$DB_REPO" ;; esac
BENCH="$DB_REPO/bench"
[ -f "$BENCH/docker-compose-bench.yml" ] || { echo "no bench stack in $BENCH" >&2; exit 1; }
PORT="${PERF_DB_PORT:-5435}"
PROJECT="${PERF_DB_PROJECT:-perf-audit-db}"
STATE="${TMPDIR:-/tmp}/perf-audit-db"
mkdir -p "$STATE"

OVERRIDE="$STATE/port.override.yml"
cat > "$OVERRIDE" <<EOF
services:
  database:
    ports: !override
      - "127.0.0.1:$PORT:5432"
EOF

DC=(docker compose -p "$PROJECT" -f "$BENCH/docker-compose-bench.yml" -f "$OVERRIDE")
PSQL=("${DC[@]}" exec -T database psql -U postgres -d core -v ON_ERROR_STOP=1 -P pager=off)

# SQL argument: a readable file, or the text itself.
sql_arg() { if [ -f "$1" ]; then cat "$1"; else printf '%s\n' "$1"; fi; }

cmd="${1:-}"; shift || true
case "$cmd" in
    up)
        scale=1
        [ "${1:-}" = "--scale" ] && scale="${2:?--scale N}"
        "${DC[@]}" down -v --remove-orphans >/dev/null 2>&1 || true
        "${DC[@]}" up -d --wait database
        "${DC[@]}" run --rm --build migrate >"$STATE/migrate.log" 2>&1 \
            || { echo "migration failed, see $STATE/migrate.log" >&2; exit 1; }
        "${PSQL[@]}" -qc 'CREATE EXTENSION IF NOT EXISTS pg_stat_statements;'
        echo "==> seeding scale $scale (bench/seed.sql)..."
        "${PSQL[@]}" -v scale="$scale" < "$BENCH/seed.sql" >"$STATE/seed.log" 2>&1 \
            || { echo "seed failed, see $STATE/seed.log" >&2; exit 1; }
        "${PSQL[@]}" -qc 'ANALYZE;'
        "${DC[@]}" cp "$BENCH/scripts" database:/bench-scripts >/dev/null
        echo "READY project=$PROJECT port=127.0.0.1:$PORT db=core user=postgres password=password scale=$scale"
        echo "schema from $(git -C "$DB_REPO" rev-parse --abbrev-ref HEAD)@$(git -C "$DB_REPO" rev-parse --short HEAD)"
        ;;
    explain)
        sql="$(sql_arg "${1:?explain <file.sql|SQL>}")"
        # One EXPLAIN per statement (split on ';' at end of line).
        printf '%s\n' "$sql" | awk 'BEGIN{RS=";[[:space:]]*\n"} NF { gsub(/^[[:space:]]+|[[:space:]]+$/, ""); print "EXPLAIN (ANALYZE, BUFFERS, SETTINGS) " $0 ";" }' \
            | "${PSQL[@]}"
        ;;
    sql)
        sql_arg "${1:?sql <file.sql|SQL>}" | "${PSQL[@]}"
        ;;
    bench)
        file="${1:?bench <file.sql> [clients] [seconds]}"; clients="${2:-8}"; secs="${3:-10}"
        "${DC[@]}" cp "$file" database:/tmp/perf-audit-bench.sql >/dev/null
        "${PSQL[@]}" -qAtc 'SELECT pg_stat_statements_reset();' >/dev/null
        out=$("${DC[@]}" exec -T database pgbench -U postgres -d core -n -M prepared -D scale=1 \
              -c "$clients" -j 4 -T "$secs" -f /tmp/perf-audit-bench.sql 2>&1) || true
        txns=$(echo "$out" | sed -n 's/^number of transactions actually processed: \([0-9]*\).*/\1/p')
        blocks="?"
        if [ -n "$txns" ] && [ "$txns" -gt 0 ]; then
            blocks=$("${PSQL[@]}" -qAt -c "
                SELECT round(sum(shared_blks_hit + shared_blks_read + local_blks_hit + local_blks_read
                                 + temp_blks_read + temp_blks_written) / $txns::numeric, 1)
                FROM pg_stat_statements
                WHERE toplevel AND dbid = (SELECT oid FROM pg_database WHERE datname = 'core')
                  AND query NOT ILIKE '%pg_stat_statements%'")
        fi
        echo "$out" | grep -E '^(number of (transactions|failed)|latency average|tps)' || echo "$out" | tail -20
        echo "blocks/txn = $blocks"
        ;;
    top)
        n="${1:-15}"
        "${PSQL[@]}" -c "SELECT calls, round(total_exec_time::numeric, 1) AS total_ms,
                round(mean_exec_time::numeric, 2) AS mean_ms,
                round((shared_blks_hit + shared_blks_read)::numeric / GREATEST(calls, 1), 1) AS blocks_per_call,
                left(regexp_replace(query, '\s+', ' ', 'g'), 140) AS query
            FROM pg_stat_statements WHERE query NOT ILIKE '%pg_stat_statements%'
            ORDER BY total_exec_time DESC LIMIT $n;"
        ;;
    down)
        "${DC[@]}" down -v --remove-orphans
        ;;
    *)
        sed -n '2,20p' "$0" | sed 's/^# \{0,1\}//'
        exit 2
        ;;
esac
