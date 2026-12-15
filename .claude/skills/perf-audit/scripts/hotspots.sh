#!/usr/bin/env bash
# Static performance hotspot finder for the Mairie 360 checkout. Greps each repo for patterns that
# are often slow (N+1 loops, OFFSET pages, leading-wildcard searches, blocking calls in async code,
# sequential upstream awaits, client-only pages, unbounded fan-out...) and prints CANDIDATES, not
# findings: every hit must be read in context before it goes in a report.
#
# Usage: hotspots.sh [--deep] <out_dir> <repo_dir>...
#   <repo_dir>  e.g. APIs/Project_API BFFs/BFF_Dashboard Fronts/Projects_Web_Service Devops/Database
#   --deep      adds the noisier rules (adjacent awaits, clone/collect churn, SELECT *)
# Writes <out_dir>/hotspots.tsv (layer, repo, rule, file:line, text) and prints a count per
# repo and rule, then the rule legend. Run from the EIP root.
set -uo pipefail

DEEP=0
if [ "${1:-}" = "--deep" ]; then DEEP=1; shift; fi
OUT="${1:?usage: hotspots.sh [--deep] <out_dir> <repo_dir>...}"; shift
[ $# -gt 0 ] || { echo "no repo given" >&2; exit 2; }
mkdir -p "$OUT"
TSV="$OUT/hotspots.tsv"
: > "$TSV"

EXCLUDES=(--exclude-dir=node_modules --exclude-dir=target --exclude-dir=.next --exclude-dir=dist
          --exclude-dir=coverage --exclude-dir=generated --exclude-dir=cicd-repo --exclude-dir=.git
          --exclude-dir=tests --exclude-dir=test --exclude-dir=__tests__ --exclude-dir=storybook-static)

# emit <layer> <repo> <rule> < grep -n output (file:line:text)
emit() {
    local layer="$1" repo="$2" rule="$3"
    while IFS= read -r hit; do
        local loc="${hit%%:*}"; local rest="${hit#*:}"
        local line="${rest%%:*}"; local text="${rest#*:}"
        text="$(echo "$text" | sed -E 's/^[[:space:]]+//' | cut -c1-160 | tr '\t' ' ')"
        printf '%s\t%s\t%s\t%s:%s\t%s\n' "$layer" "$repo" "$rule" "${loc#./}" "$line" "$text" >> "$TSV"
    done
}

# g <layer> <repo> <rule> <include-glob> <ERE> [dir]
g() {
    local layer="$1" repo="$2" rule="$3" inc="$4" re="$5" dir="${6:-src}"
    [ -d "$repo/$dir" ] || return 0
    (cd "$repo" && grep -rnE "${EXCLUDES[@]}" --include="$inc" -- "$re" "$dir" 2>/dev/null) \
        | grep -vE '^\S+:[0-9]+:\s*(//|///|\*|#|--)' | emit "$layer" "$repo" "$rule"
}

# loop_await <layer> <repo> <rule> <include-glob> <loop ERE> <call ERE> [window]
# A call matching <call ERE> within <window> lines after a loop header: N+1 candidates.
loop_await() {
    local layer="$1" repo="$2" rule="$3" inc="$4" loop_re="$5" call_re="$6" win="${7:-8}"
    [ -d "$repo/src" ] || return 0
    (cd "$repo" && find src -name "$inc" -not -path '*/tests/*' -not -path '*/node_modules/*' -print0 \
        | LOOP_RE="$loop_re" CALL_RE="$call_re" WIN="$win" xargs -0 -r awk '
            BEGIN { loop_re = ENVIRON["LOOP_RE"]; call_re = ENVIRON["CALL_RE"]; win = ENVIRON["WIN"] + 0 }
            FNR == 1 { last = -1000 }
            $0 ~ /^[[:space:]]*(\/\/|\*)/ { next }
            $0 ~ loop_re { last = FNR; header = $0; next }
            FNR - last <= win && $0 ~ call_re {
                sub(/^[[:space:]]+/, "", header)
                print FILENAME ":" last ":" header "  ->  line " FNR; last = -1000
            }') | emit "$layer" "$repo" "$rule"
}

api_rules() {
    local r="$1"
    loop_await api "$r" n-plus-one '*.rs' '^[[:space:]]*for .* in |\.for_each\(|while let ' \
        '\.(fetch_one|fetch_all|fetch_scalar|execute)\(|reqwest|\.send\(\)\.await'
    g api "$r" sql-offset '*.rs' '[^_]OFFSET[[:space:]]'
    g api "$r" sql-leading-wildcard '*.rs' "ILIKE[[:space:]]*'%|'%'[[:space:]]*\|\||format!\(\"%\{|LIKE[[:space:]]*'%"
    g api "$r" sql-unindexable-expr '*.rs' 'concat_ws|lower\([a-z_.]+\)[[:space:]]*(=|LIKE)|::text[[:space:]]*(=|ILIKE|LIKE)'
    g api "$r" sql-count-for-exists '*.rs' 'COUNT\(\*\)[^;]*>[[:space:]]*0|count\(\*\)[^;]*>[[:space:]]*0'
    g api "$r" blocking-in-async '*.rs' 'std::thread::sleep|std::fs::|reqwest::blocking|\.blocking_|std::sync::Mutex|block_on\('
    g api "$r" cpu-heavy-on-executor '*.rs' 'argon2|hash_password|verify_password|bcrypt|Argon2::'
    g api "$r" no-cache-key '*.rs' 'fn cache_key\(&self\)[^{]*\{[[:space:]]*None'
    g api "$r" sse-or-stream '*.rs' 'Sse|text/event-stream|interval\(|tokio::time::sleep'
    g api "$r" pool-or-workers '*.rs' 'workers\(|max_connections|DbPoolConfig|HttpServer::new'
    if [ "$DEEP" = 1 ]; then
        g api "$r" sql-select-star '*.rs' 'SELECT[[:space:]]+\*|\.\*[[:space:]]+FROM'
        g api "$r" clone-collect-churn '*.rs' '\.clone\(\)\.into_iter\(\)|\.collect::<Vec<_>>\(\)\.len\(\)|\.to_vec\(\)\.iter\(\)'
        g api "$r" sql-no-limit-list '*.rs' 'jsonb_agg|json_agg'
    fi
}

bff_rules() {
    local r="$1"
    g bff "$r" await-in-loop-disabled '*.ts' 'eslint-disable(-next-line)?[[:space:]]+no-await-in-loop'
    g bff "$r" async-foreach '*.ts' '\.forEach\(async'
    loop_await bff "$r" n-plus-one '*.ts' '^[[:space:]]*(for[[:space:]]*\(|while[[:space:]]*\()' 'await ' 6
    g bff "$r" unbounded-fanout '*.ts' 'Promise\.(all|allSettled)\([^)]*\.map\('
    g bff "$r" deep-clone '*.ts' 'JSON\.parse\(JSON\.stringify|structuredClone\('
    g bff "$r" sync-io '*.ts' 'readFileSync|writeFileSync|execSync|spawnSync|pbkdf2Sync|scryptSync'
    g bff "$r" no-timeout-fetch '*.ts' '(^|[^.a-zA-Z])fetch\('
    g bff "$r" memory-cache '*.ts' 'MemoryCache|new Map\(\)'
    g bff "$r" offset-paging '*.ts' 'readOffsetPages|offset[[:space:]]*[:=]'
    if [ "$DEEP" = 1 ]; then
        loop_await bff "$r" adjacent-awaits '*.ts' '^[[:space:]]*(const|let) [a-zA-Z_{}, ]+ = await ' \
            '^[[:space:]]*(const|let) [a-zA-Z_{}, ]+ = await ' 1
    fi
}

front_rules() {
    local r="$1"
    # A 'use client' at the top of a page/layout ships the whole route tree as client JS.
    (cd "$r" 2>/dev/null && find src -path '*/app/*' \( -name 'page.tsx' -o -name 'layout.tsx' \) -print0 2>/dev/null \
        | xargs -0 -r grep -nE "^[[:space:]]*['\"]use client['\"]") | emit front "$r" client-page-or-layout
    loop_await front "$r" fetch-in-effect '*.tsx' 'useEffect\(' '(^|[^a-zA-Z])fetch\(|axios|\.get\(' 12
    g front "$r" raw-img '*.tsx' '<img[[:space:]]'
    g front "$r" heavy-import '*.ts*' "from ['\"](lodash|moment|date-fns|@mui/icons-material|react-icons)['\"]|import \* as [A-Za-z]+ from ['\"](lodash|date-fns|lucide-react)"
    g front "$r" no-store-or-dynamic '*.ts*' "cache:[[:space:]]*['\"]no-store|dynamic[[:space:]]*=[[:space:]]*['\"]force-dynamic|revalidate[[:space:]]*=[[:space:]]*0"
    g front "$r" proxy-buffering '*.ts' '\.(arrayBuffer|text|json|blob)\(\)' src/lib
    g front "$r" polling '*.ts*' 'setInterval\(|refetchInterval'
    g front "$r" inline-big-list '*.tsx' '\.map\([^)]*=>[[:space:]]*<'
    if [ "$DEEP" = 1 ]; then
        g front "$r" missing-memo '*.tsx' 'useState\(\[\]\)|\.filter\([^)]*\)\.map\('
        g front "$r" inline-object-prop '*.tsx' '=\{\{[^}]*\}\}'
    fi
}

db_rules() {
    local r="$1"
    g db "$r" leading-wildcard '*.sql' "ILIKE[[:space:]]*'%|LIKE[[:space:]]*'%|'%'[[:space:]]*\|\|" liquibase
    g db "$r" offset '*.sql' '[^_]OFFSET[[:space:]]' liquibase
    g db "$r" plpgsql-loop-query '*.sql' 'FOR [a-z_]+ IN (SELECT|EXECUTE)' liquibase
    g db "$r" seq-scan-risk '*.sql' 'NOT IN[[:space:]]*\(SELECT|DISTINCT ON|ORDER BY random\(\)' liquibase
}

deploy_rules() {
    local r="$1"
    # Workloads rendered without CPU/memory requests: the scheduler cannot place them sensibly.
    (cd "$r" 2>/dev/null && grep -rlE 'kind:[[:space:]]*(Deployment|StatefulSet)' charts 2>/dev/null \
        | while read -r f; do grep -q 'resources' "$f" || echo "$f:1:workload template without resources"; done) \
        | emit deploy "$r" no-resources
    g deploy "$r" pool-sizing '*.yaml' 'DB_POOL_|max_connections|replicas:[[:space:]]*[0-9]' charts
}

for repo in "$@"; do
    repo="${repo%/}"
    [ -d "$repo" ] || { echo "skip $repo (not a directory)" >&2; continue; }
    case "$repo" in
        APIs/*) api_rules "$repo" ;;
        BFFs/*) bff_rules "$repo" ;;
        Fronts/*) front_rules "$repo" ;;
        Devops/Database*) db_rules "$repo" ;;
        Devops/Deploiment*) deploy_rules "$repo" ;;
        *) echo "skip $repo (no rule set for it)" >&2 ;;
    esac
done

echo "== hotspot candidates per repo and rule ($(wc -l < "$TSV") hits, $TSV)"
if [ -s "$TSV" ]; then
    cut -f2,3 "$TSV" | sort | uniq -c | sort -k2,2 -k1,1nr | awk '{ printf "  %5d  %-36s %s\n", $1, $2, $3 }'
fi
cat <<'EOF'

Rule legend (what to check in context, see references/checklist.md):
  n-plus-one            query / upstream call inside a loop: one round trip per item
  sql-offset            OFFSET paging: work grows with the page number
  sql-leading-wildcard  '%term%' needs a trigram index, else a sequential scan
  sql-unindexable-expr  expression the index cannot serve (concat_ws, lower(col) without expr index, ::text)
  blocking-in-async     blocks a tokio worker thread
  cpu-heavy-on-executor password hashing on the async executor (should be spawn_blocking)
  no-cache-key          read view without cache: is it a hot, stable read?
  await-in-loop-disabled each disable must be a real sequential need (retries, has_more, ordered writes)
  unbounded-fanout      Promise.all over a list: no bound on calls in flight (mapWithConcurrency)
  no-timeout-fetch      raw fetch without AbortSignal / UPSTREAM_TIMEOUT_MS
  client-page-or-layout whole route rendered client-side, bigger JS, data waterfall
  fetch-in-effect       data fetched after hydration: request waterfall
  proxy-buffering       proxy reads the whole upstream body before answering (no streaming)
EOF
