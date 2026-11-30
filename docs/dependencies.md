# Dependency policy

RelKit tracks pre-release and locally patched dependencies as explicit debt.

- Packages installed into user projects depend only on stable releases, unless a row below lists the
  exception.
- Every pre-release version a workspace package depends on directly, and every patched dependency,
  has a row with an owner and an exit plan.
- Local patches are sent upstream; a patch stays only until the upstream release that contains it.

`bun scripts/dependency-policy.ts` (part of `bun run check`) compares this table with `bun.lock`. It
fails when the lockfile resolves a direct pre-release or a patch that has no row, when a row has no
owner or exit plan, and when a row names a version the lockfile no longer resolves.

## Pre-release and patched dependencies

| Dependency                       | Kind                                  | Reaches user projects                                                                                         | Owner         | Exit plan                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| -------------------------------- | ------------------------------------- | ------------------------------------------------------------------------------------------------------------- | ------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `drizzle-orm@1.0.0-rc.5-169397b` | Pre-release, patched                  | Yes, as the peer of `@relkit/drizzle` and `@relkit/better-auth`; the patch applies only inside this workspace | @mustafaskyer | The patch maps Drizzle's Effect integration from `effect/unstable/sql` to `effect/sql` for Effect 4. No stable Drizzle 1.0 exists yet (the stable line is 0.45, without the Effect integration). Drizzle `1.0.0-rc.5` (2026-10-21) already imports `effect/sql`, so the patch is no longer needed there: move to `1.0.0-rc.5` and remove the patch together with the patch-shipping steps in `create-relkit` and the CLI build catalog, then move to Drizzle 1.0 stable when it ships. If 1.0 is not stable by the breaking release, document the range users may install. Checked 2026-11-05 (task 23.4). |
| `drizzle-kit@1.0.0-rc.5-ab785fc` | Pre-release                           | No; examples and docs only                                                                                    | @mustafaskyer | Move together with `drizzle-orm` (to `1.0.0-rc.5`, then 1.0 stable).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| `@duckdb/node-api@1.5.5-r.4`     | Pre-release by numbering              | Yes, through `@relkit/inspector/observability-local` (Inspector history)                                      | @mustafaskyer | DuckDB publishes its Node API only with `-r.N` suffixes; these are its normal releases. Follow the latest `-r.N` of the current DuckDB line.                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| `konsistent@1.0.0-beta.4`        | Pre-release                           | No; repository development tool                                                                               | @mustafaskyer | Move to 1.0 when it is released.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| `@effect/docgen@4.0.1`           | Patched (`patches/@effect%2Fdocgen`)  | No; API reference generation for the docs site                                                                | @mustafaskyer | The patch documents `.tsx`, `.mts` and `.cts` sources and sorts files for stable output. Send it upstream to Effect and drop it in the release that contains it.                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| `blume@2.2.5`                    | Patched (`patches/blume@2.2.5.patch`) | No; docs site                                                                                                 | @mustafaskyer | The patch shows each search hit's breadcrumb in `Search.astro`. Send it upstream to Blume and drop it in the release that contains it.                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |

## Version updates

Effect, Hono and Better Auth move to the latest patch or minor release in their line when the full
test suite passes. On 2026-11-03 Hono moved from 4.13.7 to 4.13.16. On 2026-11-05 oRPC moved from
the `2.0.0-beta.31` pre-release to the stable `1.16.1`; npm lists no stable 2.x (its `2.0.0` is a
deprecated 2024 publish). Once the typed client calls routes over REST (task 23.2), RelKit uses oRPC
only for the channel, agent and job procedures.

Pins that cannot move yet:

| Package                  | Pinned | Available | Why it stays                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | Owner         |
| ------------------------ | ------ | --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------- |
| `effect` and `@effect/*` | 4.0.1  | 4.1.2     | With 4.1.2, six package tests fail that pass on 4.0.1: error tags in operation logs (`ConnectionError` where `TypeError` was recorded), primary-failure and finalizer-defect retention in `@relkit/better-auth` and `@relkit/testing`, and abort handling of pending pulls in `relkit/engine` invocation metrics. Moving needs those runtime paths adapted to Effect 4.1's cause and interruption behavior. `@effect/docgen` moves with Effect; its patch also needs porting, because the 4.0.1 patch does not apply cleanly to 4.1.2.                                                                                                                                                                                                                        | @mustafaskyer |
| `better-auth`            | 1.7.7  | 1.7.25    | 1.7.7 is the first release without the advisories `npm audit` reports for 1.7.1 (GHSA-r4xp-prcw-77qf, GHSA-965c-763c-88jm, GHSA-44jh-23m7-hpcf) and the release the auth suites, the generated project and `examples/auth-drizzle` were verified on (2026-11-15). From 1.7.3 Better Auth checks the Drizzle schema at startup; the generated schema, the example and `relkit migrate` (rule `better-auth-account-issuer`) drop the `account.issuer` column 1.7.0–1.7.2 required. Later 1.7 patches change startup schema validation (PostgreSQL schema lookup in 1.7.21, Cloudflare Workers validation on first use in 1.7.21–1.7.22); move to the latest 1.7 patch once the Better Auth package suite and `tests/generator/auth-runtime.test.ts` pass on it. | @mustafaskyer |

## Upstream packages of the agent adapters

`@relkit/langchain` and `@relkit/ai-sdk` accept a range of each upstream package they run, and say
which part of it is tested. Each package has three values:

| Value          | Meaning                                                                                               | Where it lives                                                                                     | Who moves it, and in which release                                                                                                                                        |
| -------------- | ----------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Lower bound    | The lowest version the scheduled upstream job tests.                                                  | `catalogs.peer` in the root `package.json`; `bun run release:sync` copies it to `supportedRange`   | A maintainer, by a deliberate decision, only when a version below it cannot be supported. Allowed in a RelKit minor release and listed in the changelog.                  |
| Tested through | The highest version the scheduled upstream job has passed with.                                       | `testedThrough` beside `supportedRange` in the adapter package's `relkit.integration.dependencies` | Any pull request, after the scheduled job passes with a newer version. A patch or minor release.                                                                          |
| Upper bound    | The next upstream major. A version at or above it fails with `RELKIT_DEPENDENCY_VERSION_UNSUPPORTED`. | `catalogs.peer`, copied to `supportedRange` with the lower bound                                   | A maintainer. Adding an upstream major is a RelKit minor release when the adapter's API does not change. Dropping one warns for one minor release first, then removes it. |

| Package                                    | Range              | Development pin |
| ------------------------------------------ | ------------------ | --------------- |
| `langchain`                                | `>=1.5.10 <2.0.0`  | `1.5.10`        |
| `@langchain/core`                          | `>=1.2.9 <2.0.0`   | `1.2.9`         |
| `@langchain/langgraph`                     | `>=1.4.14 <2.0.0`  | `1.4.14`        |
| `deepagents`                               | `>=1.13.3 <2.0.0`  | `1.13.3`        |
| `langsmith`                                | `>=0.10.8 <1.0.0`  | `0.10.8`        |
| `ai`                                       | `>=7.0.153 <8.0.0` | `7.0.153`       |
| `@langchain/langgraph-checkpoint-sqlite`   | `>=1.0.4 <2.0.0`   | `1.0.4`         |
| `@langchain/langgraph-checkpoint-postgres` | `>=1.0.5 <2.0.0`   | `1.0.5`         |
| `@langchain/langgraph-checkpoint-mongodb`  | `>=1.4.1 <2.0.0`   | `1.4.1`         |
| `@langchain/langgraph-checkpoint-redis`    | `>=1.0.11 <2.0.0`  | `1.0.11`        |

- A version from the lower bound through "tested through" is accepted without a message.
- A version above "tested through" and below the upper bound is accepted. `relkit check`, `relkit
build` and the server at start warn with `RELKIT_DEPENDENCY_VERSION_UNTESTED`, naming the
  package, the installed version and the highest tested one.
- `langsmith` ends at the upper bound the LangChain packages declare, so the version a newer
  `langchain` requires is accepted.
- The checkpointer and store drivers are optional peers of `@relkit/langchain`; an application
  installs only the one it uses. `relkit check` does not read their versions.
- The development pin is the exact version in the default catalog. Every pull request installs it,
  and `create-relkit`, the agent template and the docs install it. It is always inside the tested
  part. Moving it is a routine update and does not raise the lower bound.
- The scheduled workflow `upstream-agents.yml` runs the adapter suites daily with the lower bound and
  with the newest version in each range, and opens or updates one issue that names the package and
  the version when they fail. It also runs the first version outside each range and only reports
  the result. It never fails a pull request.
