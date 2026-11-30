# Section 10: proof

Run on the development machine, 2026-11-30, on branch `feat/measure-core-and-promote-realtime`. Bun 1.3.10, Node 24.22.2. Only this session ran builds or tests.

## 10.1 Changesets

Every package this branch touches has a changeset: `relkit`, `@relkit/postgres`, `@relkit/redis`, `@relkit/testing`, `@relkit/client`, `@relkit/cloudflare`, `@relkit/cli`, `create-relkit` and, through the fixed group, the other workspace packages (`.changeset/measure-core-workspace.md`).

The removed exports and their replacements are listed in:

- `.changeset/postgres-core.md`: the eleven exports that left `@relkit/postgres` and `@relkit/postgres/runtime` (2.1). None has a replacement, because only the package used them.
- `.changeset/realtime-surface.md`: every name that left `relkit/realtime` and `relkit/realtime/operation-id` (5.1, 5.2), with its new entry (`relkit/realtime/provider`, `relkit/effect`, `relkit/realtime/operation-id`, `relkit/host`) or "nothing replaces". This phase made two changes to the file:
  - It now names the Effect forms that were only described before: `currentRealtimeDispatcherEffect`, `setActiveRealtimeDispatcherEffect`, `runWithRealtimeDispatcherEffect`, `createOperationIdEffect`, `parseOperationIdEffect` and `operationIdTimestampEffect`.
  - It adds `@relkit/app`, whose deprecated `@relkit/app/realtime` re-exports `relkit/realtime` and loses the same names.
- `.changeset/redis-realtime-streams.md`: the package-internal `createRedisRealtimeStore` and `RedisRealtimeStore`.

`bun run changeset status` passes and lists the 24 packages of the fixed group for a minor bump.

## 10.2 The four commands

| Command                     | Result                                                                             | Time        |
| --------------------------- | ---------------------------------------------------------------------------------- | ----------- |
| `bun run prepush`           | passes (sixth run; the first five found the failures below)                        | 10 min 32 s |
| `bun run test:types`        | passes: 247 tests, and the editor assertions                                       | 32 s        |
| `bun run test:packages`     | passes: 842 test files, 1 skipped (second run; the first found two failures below) | 16 min 21 s |
| `openspec validate --specs` | 39 passed, 0 failed (warnings on long requirement text only)                       | seconds     |

The failures were all caused by this branch, and all are fixed:

1. **Prettier.** `scripts/newcomer-sweep/databases.ts` (4.1) had one line over the print width. Reformatted.
2. **Boundary check.** `packages/relkit/tests/realtime/publication.test.ts` (5.5) imported `relkit/providers-local` from the `relkit/realtime` test area (`descriptor-runtime-import`). It moved to `packages/relkit/tests/providers-local/realtime-publication.test.ts`, next to the local provider's other realtime test. `scripts/runtime-features.sh` runs it in the `relkit-realtime` suite, the evidence of 5.5 and the findings point to the new path, and the generated export table that cites it was regenerated.
3. **Type check of the tests.** In its new place the test is type-checked: `publish(...).catch` on a `MaybePromise` became `Promise.resolve(publish(...)).catch`. 5 pass.
4. **`tests/unit/release-github-recovery.test.ts`.** Since 8.3 the publish step builds its upload list with `scripts/release-assets.sh`, which the test's temporary folder lacked (exit 127). The fixture now holds the script, an archive, the checksum and notes files and `release-metrics/metrics.json`, runs the step in publish mode, and also checks that the upload includes the metrics report. 5 pass.
5. **`packages/relkit/tests/app/host.test.ts`.** `relkit/host` exports the three dispatcher functions since 5.2; the test's list of host exports now names them. 3 pass.
6. **`packages/relkit/tests/events/source-export.test.ts`.** The event terminology guard found the word for a realtime channel subscription in five realtime requirement tests added in 5.3 to 5.8. They join the guard's list of realtime terminology files. 6 pass.

One failure was transient: in the fourth prepush run, `tests/unit/release-selection.test.ts` ("the fake GitHub boundary keeps state…") timed out at 5 s. This branch does not change the test or what it runs. It passes alone (8 pass, 8.9 s) and passed in the next two prepush runs, so it is load-sensitive, not a failure.

No failure was pre-existing on `main`, so none is left unfixed.

### The docs browser tests of 7.5

Run on a plain `cp -R` copy of the repository checked out at `main` (827fec92a), after building the packages and the docs. The run used the repository's config with only the port and `launchOptions.executablePath` changed, because the headless shell Playwright 1.63 wants cannot be downloaded here (7.5).

On `main`: 21 pass, 10 fail. The 8 failures recorded in 7.5 all fail on `main`, so they are pre-existing and are not fixed here:

- `content.spec.ts:6`
- `docs.spec.ts:22`
- `docs.spec.ts:60`
- `home.spec.ts:62`
- `navigation.spec.ts:4`
- `navigation.spec.ts:41`
- `presentation.spec.ts:4`
- `presentation.spec.ts:144`

The other two failures on `main` are not failures on this branch:

- `labs.spec.ts:22` passes here, because this change moved Realtime to the Core table and updated the test.
- `landing.spec.ts:79` passed on this branch in 7.5.

The preview server and the browser stopped with Playwright, and nothing listens on the port afterwards.

## 10.3 The logistics application

The application was copied with `cp -R` into a scratch folder. The original was not changed. The application was on RelKit 0.8.x from npm.

### The upgrade

1. The workspace packages were rebuilt with `bun x turbo run typecheck --filter='./packages/*' --concurrency=2`: 13 of 13 tasks.
2. The copy was linked to them with the contributor link step (`prepareWorkspaceLinks`, which writes `link:` dependencies and runs `bun link`), then `bun install` ran.
3. Before any code change, `relkit check` failed with `RELKIT_EVALUATOR_PROTOCOL_INVALID`, because the source was still 0.8 code.
4. `relkit migrate --write` updated 144 files. It also listed 10 changes to make by hand:
   - **Channel publications.** The four `trigger` calls on imported channel descriptors in `trips.realtime.ts` and `messaging.core.ts` now go through `getRelkit().channels["<id>"]`, as the realtime guide says. This is the change a 0.9 application makes for realtime.
   - **The Better Auth column.** Better Auth no longer writes `account.issuer`. Without a migration, sign-up failed with "NOT NULL constraint failed: account.issuer". `bun run db:generate` produced a migration that drops the index and the column.
   - **Left as warnings.** Moving the Better Auth options into a Better Auth file stays a deprecation warning. The two skill-reference notes are documentation the migration tool does not change.

### Results

| Check                                     | Bun 1.3.10        | Node 24.22.2      |
| ----------------------------------------- | ----------------- | ----------------- |
| `tsc --noEmit`                            | passes            | passes            |
| `relkit check`                            | passes, 1 warning | passes, 1 warning |
| `tests/e2e/realtime.e2e.test.ts`, 2 tests | 2 pass            | 2 pass            |

- **The one warning** is `RELKIT_DEPRECATED_BETTER_AUTH_OPTIONS`.
- **The end-to-end test.** It is the application's own test. It builds the production server, migrates a fresh database, serves it on a free port and opens `relkit.realtime.subscribe` with `@relkit/client` for two users:
  - A user receives their own notification live and is refused another user's inbox.
  - The requester and dispatch both see trip status changes and driver locations live.
- **What the Node leg changed.** The application's own database service imports `bun:sqlite`, which Node cannot load (`ERR_UNSUPPORTED_ESM_URL_SCHEME`), so for this leg it used `node:sqlite` through `drizzle-orm/node-sqlite`. The CLI itself ran on Node: `node node_modules/.bin/relkit check`, `build --runtime node` and `db migrate`. The server was started with `node`. This is a property of the application, not of RelKit.
- **What the Bun leg ran.** Bun ran the original `bun:sqlite` service, built with `--runtime bun`.

**Clean-up.** Every server stopped with its test, and nothing listens on the ports used afterwards.

**Finding for a follow-up.** `relkit build --runtime node` accepted a source that imports `bun:sqlite` and produced a server that fails when it starts on Node. Neither `relkit check` nor the build warned.

## 10.4 Review of the complete diff

A read-only review compared `git diff main..HEAD` with the tasks of sections 1 to 9 and with the evidence:

- Every checked task is in the diff.
- No `@experimental` tag is left on a realtime or Postgres file.
- No document, example or template imports a removed name.
- The export counts match 2.1 and 5.1: realtime 77 → 17, operation-id 9 → 3, postgres 15 → 10, runtime 24 → 18.
- No new source file is over 250 lines.
- No machine path or debugging leftover is in the diff.
- Every touched package has a changeset.

### Fixed in this phase

- **The `runtime-features` path filter.** In `checks.yml`, `runtime/` did not match `runtime-hono/`, so a pull request that changed only the realtime RPC layer skipped the realtime suites. This covers `realtime-rpc.ts`, the 429/503 mapping of 5.8 and the realtime observation. The filter now includes `packages/relkit/src/runtime-hono/`, `packages/relkit/src/app/host.ts` and `packages/relkit/src/app/realtime.ts`. `actionlint` passes.
- **The Redis figure.** The providers guide now says that the measured figure covers appends, and that each waiting subscriber holds a Redis connection of its own.
- **The `@relkit/app/realtime` re-export** is named in the changeset (10.1).

### Left for follow-ups, not defects of this change

- **The 503 for presence capacity.** For the local and Redis providers, it is recognised by the error's message (`PRESENCE_CAPACITY_EXCEEDED`), not by a code.
- **The generated API reference.** `api/realtime.mdx` lists source-file exports under "Complete reference", including the names that left the public entry. This is how the generator works today.
- **The Redis subscriber load.** It is not measured: each waiting subscription opens its own connection for `XREAD BLOCK`.
- **The bound-identity fix.** `7e448163b` carries its own changeset and test, but no task in this change.

### Checked tasks whose named CI or GitHub run is deferred

7.1, 7.2, 8.1 and 8.3 are checked on the local proof the owner accepted on 2026-11-30. Each one states its deferral in `tasks.md`. Their runs on GitHub are outstanding with 3.2 to 3.4, 3.6, 4.2, 4.3 and part of 4.5, and so is the archive.
