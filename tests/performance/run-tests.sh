#!/usr/bin/env bash
# Runs the whole performance test sequence against the LOCAL backend:
#   smoke -> baseline -> load -> stress -> recovery
# Every step saves: the console output (results/*.txt), the k6 summary (results/*.json),
# the start/end time (results/*.meta.json) and CPU/memory samples (results/*-resources.csv).
#
# Usage (from the project root):
#   ADMIN_PASSWORD='your-local-admin-password' bash tests/performance/run-tests.sh
# Optional: BASE_URL (default http://localhost:4000), LOAD_VUS (10), STRESS_VUS (20),
#           DURATION (60s), PAUSE (30 = seconds to rest between steps),
#           STEPS (default "smoke baseline load stress recovery"),
#           PREFIX (e.g. "retest-" for the after-improvement run; also makes results/retest-results.txt).
set -u

HERE="$(cd "$(dirname "$0")" && pwd)"
RESULTS="$HERE/results"
SCRIPT="$HERE/performance-test.js"
BASE_URL="${BASE_URL:-http://localhost:4000}"
DURATION="${DURATION:-60s}"
LOAD_VUS="${LOAD_VUS:-10}"
STRESS_VUS="${STRESS_VUS:-20}"
PAUSE="${PAUSE:-30}"
PREFIX="${PREFIX:-}"
STEPS="${STEPS:-smoke baseline load stress recovery}"

command -v k6 >/dev/null || { echo "k6 is not installed. See tests/performance/README.md (step 2)."; exit 1; }
[ -n "${ADMIN_PASSWORD:-}" ] || { echo "Set ADMIN_PASSWORD first (the admin password of your LOCAL database)."; exit 1; }
curl -fsS "$BASE_URL/api/health" >/dev/null || { echo "The backend does not answer at $BASE_URL/api/health. Start it first (cd backend && npm start)."; exit 1; }

mkdir -p "$RESULTS"

# run_step <name> <virtual users> <duration>
run_step() {
  local name="$1" vus="$2" dur="$3"
  local base="$RESULTS/${PREFIX}${name}"
  echo
  echo "=== ${PREFIX}${name}: ${vus} virtual user(s), ${dur} ==="
  node "$HERE/monitor.mjs" "${base}-resources.csv" &
  local mon=$!
  local start; start=$(date +%s%3N)
  BASE_URL="$BASE_URL" ADMIN_PASSWORD="$ADMIN_PASSWORD" \
    k6 run -e VUS="$vus" -e DURATION="$dur" --summary-export="${base}-results.json" "$SCRIPT" 2>&1 | tee "${base}-results.txt"
  local status=${PIPESTATUS[0]}
  local end; end=$(date +%s%3N)
  kill "$mon" 2>/dev/null; wait "$mon" 2>/dev/null
  printf '{"name":"%s","vus":%s,"startMs":%s,"endMs":%s,"k6ExitCode":%s}\n' "${PREFIX}${name}" "$vus" "$start" "$end" "$status" > "${base}-meta.json"
  echo "k6 exit code: $status (0 = all thresholds passed, 99 = a threshold failed, 108 = aborted by the safety stop)"
  return 0
}

rest() { echo "Resting ${PAUSE}s so the application can settle..."; sleep "$PAUSE"; }

for step in $STEPS; do
  case "$step" in
    smoke)
      run_step smoke 1 15s
      echo "Check the smoke test above. Press Enter to continue, or Ctrl+C to stop and fix problems."; read -r _ ;;
    baseline) run_step baseline 1 "$DURATION" ;;
    load)     run_step load "$LOAD_VUS" "$DURATION" ;;
    stress)   run_step stress "$STRESS_VUS" "$DURATION" ;;
    recovery) run_step recovery 1 30s ;;
    *) echo "Unknown step: $step"; exit 1 ;;
  esac
  [ "$step" = "recovery" ] || rest
done

# The after-improvement run is also saved as one file, as the required repository structure shows.
if [ "$PREFIX" = "retest-" ]; then
  cat "$RESULTS"/retest-*-results.txt > "$RESULTS/retest-results.txt" 2>/dev/null
fi

echo
echo "Done. Next: node tests/performance/summarize.mjs"
