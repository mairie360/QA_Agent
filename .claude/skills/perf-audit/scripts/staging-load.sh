#!/bin/bash
# Ramp-and-stop load test against a real environment (see staging-load.js). Deliberately requires
# two separate opt-ins before it sends a single request:
#   1. QA_LOAD_CONFIRMED=yes (this file) — the main session sets it only after the user said yes
#      in the AskUserQuestion of perf-audit/SKILL.md step 3bis, in THIS run.
#   2. The explicit target/account arguments below — nothing defaults to a real domain.
#
# Usage: QA_LOAD_CONFIRMED=yes ./staging-load.sh <login_base> <app_base> <email> <password> [max_vus]
# e.g.   QA_LOAD_CONFIRMED=yes ./staging-load.sh https://login.staging.mairie360-eip.fr \
#          https://app.staging.mairie360-eip.fr qa+load@example.com '...' 40
set -euo pipefail
cd "$(dirname "$0")"

if [ "${QA_LOAD_CONFIRMED:-}" != "yes" ]; then
  echo "Refus: QA_LOAD_CONFIRMED=yes n'est pas posé. Ce script charge un vrai environnement" >&2
  echo "partagé par l'équipe; il ne se lance qu'après le oui explicite demandé par perf-audit/SKILL.md." >&2
  exit 1
fi

LOGIN_BASE="${1:?login base URL required, e.g. https://login.staging.mairie360-eip.fr}"
APP_BASE="${2:?app base URL required, e.g. https://app.staging.mairie360-eip.fr}"
LOAD_EMAIL="${3:?test account email required}"
LOAD_PASSWORD="${4:?test account password required}"
MAX_VUS="${5:-40}"

case "$LOGIN_BASE$APP_BASE" in
  *prod*|*mairie360-eip.fr*production*) echo "Refus: cible qui ressemble à la production." >&2; exit 1 ;;
esac
if [[ "$LOGIN_BASE" != https://login.* || "$APP_BASE" != https://app.* ]]; then
  echo "Refus: les deux URL doivent être des hôtes login./app. (staging ou dev), jamais autre chose." >&2
  exit 1
fi

if ! command -v k6 >/dev/null 2>&1; then
  echo "k6 n'est pas installé localement; essai via Docker (grafana/k6)." >&2
  exec docker run --rm -i \
    -e LOGIN_BASE="$LOGIN_BASE" -e APP_BASE="$APP_BASE" \
    -e LOAD_EMAIL="$LOAD_EMAIL" -e LOAD_PASSWORD="$LOAD_PASSWORD" -e MAX_VUS="$MAX_VUS" \
    -v "$(pwd)/staging-load.js:/staging-load.js:ro" \
    grafana/k6 run /staging-load.js
fi

LOGIN_BASE="$LOGIN_BASE" APP_BASE="$APP_BASE" LOAD_EMAIL="$LOAD_EMAIL" LOAD_PASSWORD="$LOAD_PASSWORD" MAX_VUS="$MAX_VUS" \
  k6 run staging-load.js
