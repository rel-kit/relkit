# Evidence report

Facts the phases build on. Paths are relative to the repository root. Measured on the development machine (Apple silicon, 10 cores, 16 GB, under load from other sessions) on 2026-12-08, at commit `499efb34f` plus a fresh build of `relkit`, `@relkit/postgres`, `@relkit/mysql`, `@relkit/mongodb`, `@relkit/testing` and `@relkit/client`. Bun is `1.3.10`. Node 22 and Node 24 were not run (see `final-gate.md`).

## 1.2 Tests of the four capabilities today

Durations are wall time of one run of the file alone.

| Test | Capability | Runner | Workflow that runs it today | Duration |
| --- | --- | --- | --- | --- |
| `packages/relkit/tests/database/filters.test.ts` (5 tests) | Filters, SQLite | Vitest on Node (`node:sqlite`) | None. Only `bun run test:packages`, which `test:all` and `verify` call locally | 0.8 s |
| `packages/relkit/tests/database/hooks-audit.test.ts` (3 tests) | Hooks and audit, SQLite, with spans | Vitest on Node | None, as above | 0.8 s |
| `packages/relkit/tests/database/views.test.ts` (3 tests) | Views `virtual` and `view`, SQLite | Vitest on Node | None, as above | 1.2 s |
| `packages/relkit/tests/database/replicas.test.ts` (6 tests) | Replica routing and the causal token, without a real replica | Vitest on Node | None, as above | 3.3 s |
| `packages/client/tests/causal-fetch.test.ts` (1 test) | The client's causal token | `bun:test` | None, as above | 0.15 s |
| `packages/relkit/tests/database/conformance/labs-conformance.ts` | Filters, SQLite | Conformance script | None; by hand | under 1 s |
| `integrations/packages/postgres/tests/conformance/labs-conformance.ts` | Views (three kinds), hooks and audit, Postgres | Conformance script | None; by hand | 17 s with the container start |
| `integrations/packages/postgres/tests/conformance/replica-conformance.ts` | Read replicas, Postgres pair | Conformance script | None; by hand | 5 s |
| `integrations/packages/mysql/tests/conformance/replica-conformance.ts` | Read replicas, MySQL pair | Conformance script | None; by hand | 30 s |
| `integrations/packages/mongodb/tests/conformance/replica-conformance.ts` | Read replicas, MongoDB replica set | Conformance script | None; by hand | 42 s |
| `tests/integration/database-replicas.test.ts` (1 test) | Read replicas through the generated server, Postgres pair | `bun:test`, skipped without `RELKIT_TEST_DOCKER=1` | None. Only `bun run test:integration`, local | 5.9 s |
| `tests/unit/maturity-database-labs.test.ts` (7 tests) | The tier of the four rows, not their behaviour | `bun:test` | `checks.yml` (`bun run test:unit`) | 7.6 s |

Tests that touch a capability's names without testing it: `packages/relkit/tests/database/telemetry-spans.test.ts` and `integrations/packages/otlp/database-telemetry.test.ts` assert `relkit.database.entity` and `relkit.database.target`; `packages/relkit/tests/database/query.test.ts` holds the one test of `entityManager` (see 1.6).

What the phases must know:

- **No workflow runs any behaviour test of the four capabilities.** `checks.yml` runs `test:postgres`, `test:mysql` and `test:mongodb`, which are `bun test` over the driver packages' `*.test.ts` files; none of those files covers a capability, and the conformance scripts are not `*.test.ts`. `core-runtimes.yml` runs `postgres-conformance`, `mysql-conformance` and `mongodb-conformance` through `scripts/runtime-features.sh`, and no capability script.
- The four Vitest files import `node:sqlite` through `NodeSqliteDialect`, so they run on Node only. `bun x --bun vitest` fails every test with "Cannot destructure property 'DatabaseSync'". The Bun proof of a capability is its conformance script.
- The conformance scripts import the built packages. A stale `dist` gives a stale result: build before running.
- The header of `packages/relkit/tests/database/views.test.ts` says a materialized view is refused off Postgres. No test and no code does that (see 1.4).

## 1.3 Baseline: today's proofs on Bun

One run each, Bun `1.3.10`, `RELKIT_TEST_DOCKER=1`, Docker available.

| Proof | Database | Result |
| --- | --- | --- |
| `packages/relkit/tests/database/conformance/labs-conformance.ts` | SQLite (Bun's driver) | pass |
| `integrations/packages/postgres/tests/conformance/labs-conformance.ts` | Postgres, container | pass: views, hooks and audit |
| `integrations/packages/postgres/tests/conformance/replica-conformance.ts` | Postgres primary and streaming replica | pass |
| `integrations/packages/mysql/tests/conformance/replica-conformance.ts` | MySQL 8.4 source and replica | pass |
| `integrations/packages/mongodb/tests/conformance/replica-conformance.ts` | MongoDB 8.0 replica set with a secondary | pass |
| `tests/integration/database-replicas.test.ts` | Postgres pair | pass: 1 test, 8 assertions |

No failure. Node 22 and Node 24 were not run in this phase.

