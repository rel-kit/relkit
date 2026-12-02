#!/usr/bin/env bash
# Opens an issue, or comments on the open one with the same title, so a check that keeps failing has
# one issue. `GH_REPO` and `GH_TOKEN` select the repository; DRY_RUN=1 prints what would be sent.
set -euo pipefail

title="${1:?usage: open-or-update-issue.sh <title> <body>}"
body="${2:?usage: open-or-update-issue.sh <title> <body>}"

send() {
  if test "${DRY_RUN:-}" = 1; then printf 'dry run: gh'; printf ' %q' "$@"; printf '\n'; else gh "$@"; fi
}

number="$(gh issue list --state open --search "\"$title\" in:title" --json number,title |
  TITLE="$title" jq -r 'map(select(.title == env.TITLE)) | .[0].number // empty')"
if test -n "$number"; then
  send issue comment "$number" --body "$body"
else
  send issue create --title "$title" --body "$body"
fi
