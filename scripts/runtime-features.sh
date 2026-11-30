#!/usr/bin/env bash
# Runs one suite of the `runtime-features` job on the runtime named by RUNTIME (`bun` or `node`).
# CI calls it once per step; a local run uses the same commands, so the two cannot drift.
# Vitest runs on Node through its own entry and on Bun through `bun x --bun vitest`; a `bun:test`
# suite runs on the Bun leg only. The three runtime-RPC files named `realtime-*.test.ts` that have a
# `realtime-*.bun.test.ts` twin test the Node adapter, so the Bun leg runs the twin instead.
set -euo pipefail

suite="${1:?usage: runtime-features.sh <suite>}"
runtime="${RUNTIME:?set RUNTIME to bun or node}"
case "$runtime" in bun | node) ;; *) echo "RUNTIME must be bun or node" >&2; exit 2 ;; esac
cd "$(dirname "$0")/.."

node_twins=(realtime-abort realtime-cancel-log realtime-session-guard)

vitest() {
  local flags=(run --maxWorkers=1 --no-file-parallelism --exclude='**/*.bun.test.ts' "$@")
  if test "$runtime" = bun; then
    bun x --bun vitest "${flags[@]}"
  else
    node node_modules/vitest/vitest.mjs "${flags[@]}"
  fi
}

case "$suite" in
  relkit-realtime)
    vitest --config packages/relkit/tests/realtime/vitest.config.ts
    vitest packages/relkit/tests/providers-local/realtime.test.ts \
      packages/relkit/tests/providers-local/realtime-publication.test.ts \
      packages/relkit/tests/runtime-hono/websocket-origin.test.ts
    ;;
  client-realtime)
    vitest --config packages/client/vitest.config.ts tests/realtime
    if test "$runtime" = bun; then bun test packages/client/tests/compatibility/realtime-manager.test.ts; fi
    ;;
  runtime-rpc-realtime)
    if test "$runtime" = bun; then
      excludes=()
      for twin in "${node_twins[@]}"; do excludes+=("--exclude=**/$twin.test.ts"); done
      vitest "${excludes[@]}" tests/runtime-rpc/runtime-hono/realtime-
      bun test tests/runtime-rpc/runtime-hono/realtime-*.bun.test.ts
    else
      vitest tests/runtime-rpc/runtime-hono/realtime-
    fi
    ;;
  local-realtime-conformance)
    "$runtime" packages/testing/tests/conformance/local-realtime-conformance.mjs
    ;;
  postgres-conformance)
    module=integrations/packages/postgres/tests/conformance/postgres-conformance.ts
    if test "$runtime" = bun; then bun "$module"; else node --experimental-strip-types "$module"; fi
    ;;
  *)
    echo "unknown suite: $suite" >&2
    exit 2
    ;;
esac
