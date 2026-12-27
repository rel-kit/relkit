#!/usr/bin/env bash
# Runs one suite of the `features` job (core-runtimes.yml) on the runtime named by RUNTIME (`bun` or
# `node`). CI calls it once per step; a local run uses the same commands, so the two cannot drift.
# scripts/maturity-workflows.ts reads the files a suite runs from its lines here.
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

# Runs a TypeScript module directly: `bun` on the Bun leg, Node's type stripping on a Node leg.
strip_types() {
  if test "$runtime" = bun; then bun "$1"; else node --experimental-strip-types "$1"; fi
}

case "$suite" in
  relkit-realtime)
    vitest --config packages/relkit/tests/realtime/vitest.config.ts
    vitest packages/relkit/tests/providers-local/realtime.test.ts \
      packages/relkit/tests/providers-local/realtime-publication.test.ts \
      packages/relkit/tests/runtime-hono/websocket-origin.test.ts
    ;;
  client-realtime)
    vitest --config packages/client/vitest.config.ts tests/realtime tests/react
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
  local-conformance)
    "$runtime" packages/testing/tests/conformance/local-providers-conformance.mjs
    ;;
  s3-conformance)
    "$runtime" integrations/packages/s3/tests/conformance/s3-conformance.mjs
    ;;
  redis-conformance)
    # The Redis and Sentry suites run their conformance module on `bun` and on the leg's `node`.
    RELKIT_TEST_DOCKER=1 bun test integrations/packages/redis/tests/runtime-conformance.test.ts
    RELKIT_TEST_DOCKER=1 vitest tests/agents/redis-agent-state-cases.test.ts
    ;;
  sentry-conformance)
    bun test integrations/packages/sentry/tests/runtime-conformance.test.ts
    ;;
  core-app)
    bun scripts/runtime-http-suite.ts --app core --runtime "$runtime" --tests "${CORE_TESTS:-}"
    vitest packages/relkit/tests/runtime-hono/declared-clients.test.ts
    ;;
  core-tools)
    bun scripts/runtime-http-suite.ts --app core --runtime "$runtime" --tools
    ;;
  postgres-conformance)
    strip_types integrations/packages/postgres/tests/conformance/postgres-conformance.ts
    ;;
  vector-conformance)
    strip_types integrations/packages/postgres/tests/conformance/vector-conformance.ts
    ;;
  mysql-conformance)
    strip_types integrations/packages/mysql/tests/conformance/mysql-conformance.ts
    ;;
  mongodb-conformance)
    strip_types integrations/packages/mongodb/tests/conformance/mongodb-conformance.ts
    ;;
  # The database capabilities of D4 (filters, views, hooks and the audit trail), one suite per
  # database, each on the server of its leg; SQLite runs on the leg's own driver. The SQL suites also
  # run the query builder's contract tests, on Postgres and MySQL through their own configs.
  sqlite-capabilities)
    strip_types packages/relkit/tests/database/conformance/labs-conformance.ts
    strip_types packages/relkit/tests/database/conformance/views-conformance.ts
    vitest packages/relkit/tests/database/contract/query-builder
    # Only Bun can lose a statement's raw fragments, so its leg is the one that proves the guard.
    vitest packages/relkit/tests/database/raw-fragments.test.ts
    ;;
  postgres-capabilities)
    strip_types integrations/packages/postgres/tests/conformance/labs-conformance.ts
    vitest --config packages/relkit/tests/database/contract-postgres/vitest.config.ts
    ;;
  mysql-capabilities)
    strip_types integrations/packages/mysql/tests/conformance/capabilities-conformance.ts
    vitest --config packages/relkit/tests/database/contract-mysql/vitest.config.ts
    ;;
  mongodb-capabilities)
    strip_types integrations/packages/mongodb/tests/conformance/capabilities-conformance.ts
    ;;
  database-replicas)
    # The `database-replicas` job of core-runtimes.yml: each script starts its own pair in Docker
    # (RELKIT_TEST_DOCKER=1). The served project's test is a `bun:test` suite; it runs on the Bun leg.
    strip_types integrations/packages/postgres/tests/conformance/replica-conformance.ts
    strip_types integrations/packages/mysql/tests/conformance/replica-conformance.ts
    strip_types integrations/packages/mongodb/tests/conformance/replica-conformance.ts
    if test "$runtime" = bun; then bun test tests/integration/database-replicas.test.ts; fi
    ;;
  emails)
    vitest --config packages/relkit/tests/emails/vitest.config.ts
    if test "$runtime" = bun; then
      bun test packages/testing/tests/emails integrations/packages/resend/tests \
        integrations/packages/usesend/tests integrations/packages/ses/tests
    fi
    ;;
  pdfs)
    vitest --config packages/relkit/tests/pdfs/vitest.config.ts
    ;;
  notifications)
    vitest --config packages/relkit/tests/notifications/vitest.config.ts
    vitest --config packages/testing/vitest.config.ts tests/push
    vitest --config packages/client/vitest.config.ts tests/react/notification tests/react/push
    vitest tests/runtime-rpc/client
    vitest --config integrations/packages/fcm/vitest.config.ts
    vitest --config integrations/packages/onesignal/vitest.config.ts
    vitest packages/cli/tests/help-examples.test.ts --exclude='**/.claude/**'
    # The served applications are `bun:test` suites; the live inbox starts its own Redis.
    if test "$runtime" = bun; then
      # Each starts many evaluators, which can exhaust the open files of one shared process.
      for file in tests/integration/notifications-*.test.ts; do
        RELKIT_TEST_DOCKER=1 bun test "$file"
      done
      bun test tests/compiler/notification-checks.test.ts
      bun test tests/compiler/notification-broadcast.test.ts
      bun test tests/compiler/notifications-discovery.test.ts
      # The entries of a push, the outbox lines of `relkit check`, and the store of durable work.
      bun test tests/compiler/push-selection.test.ts
      bun test tests/compiler/store-required.test.ts
      bun test tests/integration/store-environment.test.ts
      bun test packages/cli/tests/check-push-outbox.test.ts
      bun test packages/cli/tests/check-email-outbox.test.ts
      bun test packages/cli/tests/check-provider-categories.test.ts
      # `relkit add notification`, the bridge, and the rename and the codemods of a notification.
      bun test tests/generator/add-notification-acceptance.test.ts
      bun test tests/generator/add-notification-folders.test.ts
      bun test packages/cli/tests/push-providers-table.test.ts
      bun test packages/cli/tests/rename/rename-dependencies.test.ts
      bun test packages/cli/tests/migration/codemods/id-word.test.ts
      bun test packages/cli/tests/migration/codemods/named-exports.test.ts
      bun test packages/relkit/tests/inspector-api/compatibility/actions-notifications.test.ts
      bun test integrations/packages/fcm/tests/entry-variables.bun.test.ts
      bun test integrations/packages/onesignal/tests/entry-variables.bun.test.ts
    fi
    ;;
  agent-conformance)
    strip_types integrations/packages/langchain/tests/conformance/agent-conformance.ts
    strip_types integrations/packages/ai-sdk/tests/conformance/agent-conformance.ts
    ;;
  agent-adapters)
    vitest --config integrations/packages/langchain/vitest.config.ts
    vitest --config integrations/packages/ai-sdk/vitest.config.ts
    ;;
  relkit-agents)
    vitest --config packages/relkit/tests/agents/vitest.config.ts
    vitest packages/relkit/tests/runtime-hono/agent- \
      packages/relkit/tests/providers-local/agent-state \
      packages/relkit/tests/providers-local/effect/agent-state-read-errors.test.ts
    ;;
  runtime-rpc-agents)
    vitest tests/runtime-rpc/runtime-hono/agent- tests/runtime-rpc/runtime-hono/deepagent- \
      tests/runtime-rpc/runtime-hono/graph-
    ;;
  agent-restart)
    # A `bun:test` suite whose workers run on Node through tsx; it runs on the Bun leg only.
    if test "$runtime" = bun; then bun test tests/restart/agent-graph-restart.test.ts; fi
    ;;
  *)
    echo "unknown suite: $suite" >&2
    exit 2
    ;;
esac
