#!/usr/bin/env bash
# Lists the files the release workflow attaches to the GitHub release, one per line.
#
#   bash scripts/release-assets.sh <npm-release directory> [<metrics directory>]
#
# The npm-release directory holds the validated archives, checksums, manifest, release notes and
# the evidence bundle. When a metrics directory is given, its metrics.json is required and listed:
# a published release carries its metrics report. Plain shell, no package manager.
set -euo pipefail

release="${1:?usage: release-assets.sh <npm-release directory> [<metrics directory>]}"
metrics="${2:-}"
shopt -s nullglob

archives=("$release"/*.tgz)
test "${#archives[@]}" -gt 0 || { echo "No package archives in $release" >&2; exit 1; }
printf '%s\n' "${archives[@]}"
for name in SHA256SUMS SHA512SUMS manifest.json RELEASE_NOTES.md; do
  test -f "$release/$name" || { echo "Missing $release/$name" >&2; exit 1; }
  printf '%s\n' "$release/$name"
done
for file in "$release"/evidence-*.tar.gz "$release"/evidence-*.tar.gz.sha256; do
  printf '%s\n' "$file"
done
if test -n "$metrics"; then
  test -f "$metrics/metrics.json" || { echo "Missing the release metrics report $metrics/metrics.json" >&2; exit 1; }
  printf '%s\n' "$metrics/metrics.json"
fi
