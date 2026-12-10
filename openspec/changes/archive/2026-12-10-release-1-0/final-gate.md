# Final gate

Verification that was skipped during the sections and runs once at the end (see the header of `tasks.md`). A section session adds a line when it skips a check a task names. Section 5 runs every line.

## Added by the sections

| Task | What was skipped | How to run it | Result |
| --- | --- | --- | --- |
| 3.4 | `bun run test:integration` and `bun run test:generator` at the candidate, after sections 1 to 3 (both passed on Bun on 2026-12-10, at the 3.4 commit) | `bun run test:integration`, then `bun run test:generator` | |
| 3.3 | The database suites on Node 22 and Node 24 (`where-operators.test.ts` on Postgres and MySQL is a 3.2 line; on Bun the test and `tests/database/vitest.config.ts` passed; one run of the latter failed once in `audit-key.test.ts` "a composite primary key is recorded whole" and passed on the rerun and alone) | `bun x vitest run --config tests/database/vitest.config.ts` in `packages/relkit` on each Node | |
| 3.2 | The lock and connection codes on Node 22 and Node 24 (both passed on Bun on 2026-12-10, with Postgres 16 and MySQL 8.4 containers) | `node --experimental-strip-types integrations/packages/postgres/tests/conformance/labs-conformance.ts` with `RELKIT_TEST_POSTGRES_URL`, and `integrations/packages/mysql/tests/conformance/capabilities-conformance.ts` with `RELKIT_TEST_MYSQL_URL`, after building `relkit` and both drivers | |
| 3.2 | `sql-errors.test.ts` and `where-operators.test.ts` on Postgres, and `where-operators.test.ts` on MySQL, on Node 22 and Node 24 (passed on Bun and on the local Node on 2026-12-10) | `vitest run --config packages/relkit/tests/database/contract-postgres/vitest.config.ts` and the MySQL one, as `scripts/runtime-features.sh` runs them | |
| 3.1 | `migrations.test.ts` on Postgres and MySQL on Node 22 and Node 24 (passed on Bun on 2026-12-10, and failed as it should with each recorded `.snapshot.json` hidden) | `vitest run --config packages/relkit/tests/database/contract-postgres/vitest.config.ts` and the MySQL one on each Node, as `scripts/runtime-features.sh` runs them | |
| 2.1 | The suites of the removed APIs and of the `@relkit/app` wiring beyond the narrow files (on Bun 2026-12-10: the type-checks of `relkit`, `@relkit/testing`, `@relkit/cli`, `@relkit/better-auth`, `@relkit/inspector`, the Inngest, LangChain, AI SDK, Postgres and Trigger packages and `tests/types` passed; the jobs, schema, diagnostics, editor, Better Auth, Inspector history and `check-task-options` tests, `tests/phase0.test.ts` and the release unit tests passed). Deferred: `tests/generator/local-workspace*.test.ts`, the `tests/compiler` files that lost the `@relkit/app` symlink, `packages/cli/editor-compatibility.test.ts`, `route-path-input.test.ts`, `bun scripts/rehearse-beta.ts`, `bun run release:check`, and the full suites over the about 370 test files whose `z` import became `s` | `bun run test:generator`, `bun run test:compiler`, `bun run test:packages`, `bun run test:integration`, `bun scripts/rehearse-beta.ts`, `bun run release:check`; all on Node 22 and 24 too | |
| 2.4 | The CI release rehearsal (`release-readiness.yml`, job "Rehearse clean versioning": `bun run version:packages` with `changeset version`, `certify-create` and `sync-release`) on a clean clone. Run here on 2026-12-10: `bun run changeset status` and `bun scripts/version-packages.ts --check`, which planned all 18 published packages at `1.0.0` and rendered the changelog. Note: the branch still holds the `0.14.0` changesets until `main`'s version pull request of `0.14.0` is merged into it; the rehearsal at the candidate must run after that merge, so `1.0.0` carries only this change's entries | Dispatch `release-readiness.yml` on the branch, or run `bun run version:packages` in a throwaway clone of the candidate | |
| 2.5 | `bun run check` fails on this branch by design: `scripts/release-gate.ts` refuses the major changeset `.changeset/release-1-0.md` until task 5.3 commits `.changeset/release-gate.json`. It is not a regression. Write the record's `sourceHash` with `bun scripts/release-gate.ts --hash` at the candidate | `bun run check` after 5.3 must pass; then change a file under a published package's `src` and see it fail | Passed on 2026-12-10: `bun scripts/release-gate.ts` passes with the record of `ed27b27d0`, and fails (exit 1, "package code changed after the gate passed") with a line appended to `packages/relkit/src/agent-adapters/adapter-bridge.ts`; restored. `bun run check` passed at `a241c882a`. |
| 1.1 | `migrations.test.ts` (adoption refusal, kept Drizzle log) and `hooks-audit.test.ts` (actor in transactions) of `packages/relkit` on Node 22 and Node 24, and the migrations one on Postgres and MySQL (passed on Bun with SQLite on 2026-12-10, and failed as they should without each fix) | `vitest run --config packages/relkit/tests/database/vitest.config.ts` on each Node, and the contract-postgres and MySQL configs | |
| 1.1 | The `@relkit/cli` tests of the fixes: `auth-commands.test.ts`, `database-migrate-errors.test.ts`, `boundary-entity-files.test.ts`, `package-imports.test.ts`, `check-removed-package.test.ts` on Node (passed on Bun on 2026-12-10) | the CLI's Node test lane in CI | |

## The gate at the candidate `4df8d80ce` (section 5)

| Proof | Run or command | Result |
| --- | --- | --- |
| Core nightly, dispatched on the branch | [48509340487](https://github.com/rel-kit/relkit/actions/runs/48509340487) | passed, every job |
| Creation canary, dispatched on the branch | [48509346015](https://github.com/rel-kit/relkit/actions/runs/48509346015) | passed |
| `metrics.yml` with `strict` | [48509685408](https://github.com/rel-kit/relkit/actions/runs/48509685408) | passed: every launch checklist item done (it reads the latest runs on `main`, as the workflow does) |
| Criteria table | `criteriaSnippetFor` with that run's `metrics.json` and `evidence/dev-loop-reference.json` as the reference | 9 of 9 met |
| Reference measurement, three runs (5.1) | `bun scripts/benchmark-dev-loop.ts --container --runs 3`, judged by `bun scripts/check-dev-loop-budgets.ts` | valid; 100 functions: reload p95 960.7 ms (< 1000), check adds 201.1 MiB (≤ 260); 10 and 500 functions miss their non-blocking reload budgets, as at 0.13 |
| Gate record (5.3) | `.changeset/release-gate.json`, commit `ed27b27d0`: candidate `4df8d80ce`, the three run links, the measurement report and `sourceHash` `sha256:9a2b3533…1ead` | `bun scripts/release-gate.ts` passes; fails when a package source file changes |
| `bun run prepush` (5.4) | at `2e0f16677`, then `bun run check` at `a241c882a` (only a changeset added between) | passed. The first run at the record's commit `ed27b27d0` failed twice: an empty untracked `.agents/skills/relkit-docs/references/` folder left on this machine tripped the agent-skills check (removed; a clone never has it), and `tests/unit/metrics.test.ts` found `apps/docs/data/metrics.json` still counting 19 published packages after 2.1 removed `@relkit/app`; fixed in `2e0f16677` with the generated metrics and database API pages (forced edits in `docs-notes.md`; `apps/docs` is outside the gate's hash) |
| `bun scripts/ci-local.ts` (5.4) | at `2e0f16677`, then at `a241c882a`; failed jobs repeated by name | passed at `a241c882a`: scope, static checks, changeset coverage, workspace type-checks on TypeScript 7, types and focused tests. Changeset coverage failed at `2e0f16677` for real (`@relkit/client`, `@relkit/mongodb`, `@relkit/mysql`, `@relkit/postgres`, `@relkit/testing` changed without a changeset naming them; fixed by `.changeset/release-1-0-package-tests.md` in `a241c882a`). The other failures were this machine, not the code: `bun install` stalled twice in the act container and four TypeScript 5.9 language-service tests timed out (137 s against 120 s) at a host load of 12 to 19 with 13 GB of swap in use; on the host the slowest of them takes 7 s, and the repeated jobs passed. CI on GitHub stays the authority (arm64 here) |

## The gate again at the rebased candidate `7018bb313`

The branch was rebased on `main` (lead decisions 31 and 32), which changed files the hash covers, so the gate ran again.

| Proof | Run or command | Result |
| --- | --- | --- |
| Core nightly | [48534057168](https://github.com/rel-kit/relkit/actions/runs/48534057168) | passed, every job |
| Creation canary | [48534062897](https://github.com/rel-kit/relkit/actions/runs/48534062897) | passed |
| `metrics.yml` with `strict` | [48534173557](https://github.com/rel-kit/relkit/actions/runs/48534173557) | passed: every launch checklist item done |
| Reference measurement | kept from `4df8d80ce` (lead decision 32) | 100 functions: reload p95 960.7 ms, check adds 201.1 MiB |
| Gate record (5.3) | `.changeset/release-gate.json`, commit `759986c22`, `sourceHash` `sha256:0463bad0…b7d3` | `bun scripts/release-gate.ts` passes; fails (exit 1) with a line appended to `packages/relkit/src/agent-adapters/adapter-bridge.ts`; restored |
| `bun run prepush` (5.4) | at `759986c22`, then `bun run check` at `7097d371d` (only a changeset added between) | passed. The first run failed once: `release-staging-completeness.test.ts` timed out at 30 s at a host load of 15 (the docs rewrite was building beside it); alone it passes in 91 ms, and the repeated run passed |
| `bun scripts/ci-local.ts` (5.4) | at `759986c22`, then in full at `7097d371d` | passed at `7097d371d`, every job and the CI Gate. At `759986c22` changeset coverage failed for real: 0.14.0 had consumed the changesets that named `@relkit/ai-sdk`, `@relkit/langchain`, `@relkit/otlp`, `@relkit/redis`, `@relkit/s3`, `@relkit/sentry`, `@relkit/trigger` and `create-relkit`; fixed by `.changeset/release-1-0-workspace.md` in `7097d371d` |

## The gate at the candidate `685db6f30`, rebased on the docs rewrite

The branch was rebased on `main` at `6643a7057` (lead decisions 33 and 34), and tasks 4.2 and 4.3 landed, so the gate ran again.

| Proof | Run or command | Result |
| --- | --- | --- |
| Core nightly | [48592414652](https://github.com/rel-kit/relkit/actions/runs/48592414652) | passed, every job: runtime HTTP, runtime features (the Postgres, MySQL, MongoDB and SQLite capability suites of 3.1 to 3.3) and read replicas on Bun, Node 22 and Node 24, Node creation, the inspector container |
| Creation canary | [48592422324](https://github.com/rel-kit/relkit/actions/runs/48592422324) | passed |
| `metrics.yml` with `strict` | [48534173557](https://github.com/rel-kit/relkit/actions/runs/48534173557), kept | it reads the latest runs on `main`, not the branch, so a new run would read the same |
| Reference measurement | kept from `4df8d80ce` (lead decision 34) | 100 functions: reload p95 960.7 ms, check adds 201.1 MiB |
| Gate record (5.3) | `.changeset/release-gate.json`, commit `aab39dd47`, `sourceHash` `sha256:0f55d028…06c8` | `bun scripts/release-gate.ts` passes; fails (exit 1) with a line appended to `packages/relkit/src/agent-adapters/adapter-bridge.ts`; restored |
| `bun run prepush` (5.4) | at `52183d872` | passed. The first run at `aab39dd47` failed on the user-text check ("just" in the new 0.14 upgrade guide); fixed in `52183d872` |
| `bun scripts/ci-local.ts` (5.4) | at `52183d872`; changeset coverage again at `e5d34d5b8` | passed, every job and the CI Gate |
| Pull request CI at `685db6f30` | run 48592424520 | the static checks and unit tests failed on the same "just" (fixed in `52183d872`); both release rehearsals failed because `main`'s `.changeset/docs-revamp-links.md` named `@relkit/app`, which 2.1 removed (fixed in `e5d34d5b8`; `bun x changeset status` and `bun scripts/version-packages.ts --check` plan every package at `1.0.0`). Every other job passed. The next push runs them again |
| Docs (4.2, 4.3) | `bun --cwd=apps/docs run check`, `bun --cwd=apps/docs run build`, `bun run test:docs` | passed (305 tests) |

