#!/usr/bin/env bash
# Downloads the CI outputs the metrics report is built from into one directory: the checks.yml
# artifacts of a main CI run, the latest nightly creation canary, the latest walkthrough timings, and
# the outcome of the latest nightly Core run on main.
# A missing run or artifact leaves its metric at "no data"; it never fails the download.
#
#   bash scripts/metrics/download-inputs.sh <directory> [<checks.yml run id>]
#
# Without a run id the latest completed checks.yml run on main is used (the weekly run); the
# release workflow passes the CI run that verified the release commit. Needs GH_TOKEN and GH_REPO
# or a gh login.
set -euo pipefail

directory="${1:?usage: download-inputs.sh <directory> [<checks.yml run id>]}"
checks_run="${2:-}"
mkdir -p "$directory"

latest_run() {
  gh run list --workflow "$1" "${@:2}" --status completed --limit 1 \
    --json databaseId --jq '.[0].databaseId // empty'
}

download() {
  workflow="$1"
  run="$2"
  shift 2
  if test -n "$run"; then
    gh run download "$run" --dir "$directory" "$@" ||
      echo "::notice::No artifacts to download from $workflow run $run."
  else
    echo "::notice::No completed run of $workflow."
  fi
}

if test -z "$checks_run"; then checks_run="$(latest_run checks.yml --branch main)"; fi
download checks.yml "$checks_run" --pattern 'metrics-runtime-http-*' \
  --pattern 'dev-loop-benchmark-*' --pattern 'agent-evals-*'
download creation-canary.yml "$(latest_run creation-canary.yml --branch main)" \
  --pattern 'metrics-creation-canary-*' --pattern 'metrics-node-canary-*'
for workflow in walkthrough.yml railway-newcomer.yml; do
  download "$workflow" "$(latest_run "$workflow")" --pattern 'metrics-walkthrough-*'
done

# The run's conclusion is the result, so nothing is downloaded. The release gate reads the same runs.
nightly="$(gh run list --workflow core-nightly.yml --branch main --status completed --limit 20 \
  --json databaseId,conclusion,createdAt,headSha,url,event --jq '
    [.[] | select(.event == "schedule" or .event == "workflow_dispatch")][0] // empty
    | {protocol: "relkit.core-nightly-result", outcome: .conclusion, commit: .headSha, url, createdAt}
  ' || true)"
if test -n "$nightly"; then
  printf '%s\n' "$nightly" > "$directory/core-nightly.json"
else
  echo "::notice::No completed run of core-nightly.yml on main."
fi
