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

| Dependency                   | Kind                                  | Reaches user projects                                                    | Owner         | Exit plan                                                                                                                                                        |
| ---------------------------- | ------------------------------------- | ------------------------------------------------------------------------ | ------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `@duckdb/node-api@1.5.5-r.4` | Pre-release by numbering              | Yes, through `@relkit/inspector/observability-local` (Inspector history) | @mustafaskyer | DuckDB publishes its Node API only with `-r.N` suffixes; these are its normal releases. Follow the latest `-r.N` of the current DuckDB line.                     |
| `konsistent@1.0.0-beta.4`    | Pre-release                           | No; repository development tool                                          | @mustafaskyer | Move to 1.0 when it is released.                                                                                                                                 |
| `@effect/docgen@4.0.1`       | Patched (`patches/@effect%2Fdocgen`)  | No; API reference generation for the docs site                           | @mustafaskyer | The patch documents `.tsx`, `.mts` and `.cts` sources and sorts files for stable output. Send it upstream to Effect and drop it in the release that contains it. |
| `blume@2.2.5`                | Patched (`patches/blume@2.2.5.patch`) | No; docs site                                                            | @mustafaskyer | The patch shows each search hit's breadcrumb in `Search.astro`. Send it upstream to Blume and drop it in the release that contains it.                           |

## Version updates

Effect, Hono and Better Auth move to the latest patch or minor release in their line when the full
test suite passes. On 2026-11-03 Hono moved from 4.13.7 to 4.13.16. On 2026-11-05 oRPC moved from
the `2.0.0-beta.31` pre-release to the stable `1.16.1`; npm lists no stable 2.x (its `2.0.0` is a
deprecated 2024 publish). Once the typed client calls routes over REST (task 23.2), RelKit uses oRPC
only for the channel, agent and job procedures.

Pins that cannot move yet:

| Package                  | Pinned | Available | Why it stays                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | Owner         |
| ------------------------ | ------ | --------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------- |
| `effect` and `@effect/*` | 4.0.1  | 4.1.2     | With 4.1.2, six package tests fail that pass on 4.0.1: error tags in operation logs (`ConnectionError` where `TypeError` was recorded), primary-failure and finalizer-defect retention in `@relkit/better-auth` and `@relkit/testing`, and abort handling of pending pulls in `relkit/engine` invocation metrics. Moving needs those runtime paths adapted to Effect 4.1's cause and interruption behavior. `@effect/docgen` moves with Effect; its patch also needs porting, because the 4.0.1 patch does not apply cleanly to 4.1.2.                                                                                                                                                                                                                                                                                                                                                                                                                                  | @mustafaskyer |
| `better-auth`            | 1.7.7  | 1.7.25    | 1.7.7 is the first release without the advisories `npm audit` reports for 1.7.1 (GHSA-r4xp-prcw-77qf, GHSA-965c-763c-88jm, GHSA-44jh-23m7-hpcf) and the release the auth suites, the generated project and `examples/auth` were verified on (2026-11-15). From 1.7.3 Better Auth checks the database schema at startup; RelKit's adapter registers that check, and `relkit auth generate` writes entities without the `account.issuer` column 1.7.0–1.7.2 required. RelKit loads `@better-auth/core/db/internal` from beside the installed `better-auth` for the check, so `better-auth` stays pinned exactly and an upgrade re-runs `packages/better-auth/tests/relkit-database.test.ts`. Later 1.7 patches change startup schema validation (PostgreSQL schema lookup in 1.7.21, Cloudflare Workers validation on first use in 1.7.21–1.7.22); move to the latest 1.7 patch once the Better Auth package suite and `tests/generator/auth-runtime.test.ts` pass on it. | @mustafaskyer |

## MikroORM

`relkit/database` and the database drivers `@relkit/postgres`, `@relkit/mysql` and `@relkit/mongodb`
run on MikroORM. It is an implementation detail of RelKit, not a dependency of an application.

- The root `catalog` pins one exact MikroORM version for every `@mikro-orm/*` package (7.2.13 on
  `0.14.0`). `relkit` and the three drivers depend on it through `catalog:`, so a published release
  names that exact version.
- An application never installs, imports or upgrades MikroORM. No Core declaration names a
  MikroORM type: entities, repositories, the query builder, migration files, database errors and
  returned rows are RelKit's own (`scripts/orm-declarations.ts`, part of `bun run check`, fails on
  one that does). A database failure reaches a handler as a `DatabaseError` with a `RELKIT_DB_*`
  code, never as a MikroORM class.
- The pin is RelKit's to move. A MikroORM patch or minor moves in a RelKit patch or minor release.
  A MikroORM major moves the same way, in any RelKit release, because nothing of MikroORM reaches
  an application; it is never a reason for a RelKit major.
- Every move needs, on Bun, Node 22 and Node 24: the package and integration database suites, the
  capability conformance of SQLite, Postgres, MySQL and MongoDB and the replica conformance (the
  `features` and `database-replicas` jobs of `core-runtimes.yml`), and the database contract tests
  in `packages/relkit/tests/database/contract`, whose recorded migration fixture must still produce
  no new migration. A major also needs a changelog line that names it and says what an application
  sees change, if anything; a change an application would see is a RelKit change and follows the
  stability policy, whatever its cause.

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
