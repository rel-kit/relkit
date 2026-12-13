# Tasks

> A box is checked only after the verification named in its task has run and passed. A test that is added is
> first seen to fail without the change. Keep implementation files at or under 250 lines.
>
> **Effect rules.** Every task that edits code follows the
> [use-effect skill](../../../.agents/skills/use-effect/SKILL.md): read its required references before the
> phase they govern, and check each Effect API used against the pinned version's source. Before a task's box
> is ticked, every TypeScript file it changed passes the traits check (`check_traits` of the traits server,
> against `.agents/traits`) in its final state. Each phase ends with a task for the `effect-reviewer` agent,
> which runs on Opus or Sonnet and is never the session that wrote the code.
>
> **Text.** Help text, CLI output lines and docs pages are written with the `docs-writer` agent.
>
> **Machine.** One building or testing job at a time, at most four workers, every heavy command with a
> timeout. Each task runs only the narrow check it names; the full gate runs once, in phase 8.
>
> **Order.** Phases run 1 to 8. No task needs a later phase, a push, GitHub or a published package before
> phase 8. Work is on the branch `fast-start-and-build` in the main checkout, without a worktree. Pushes, pull
> requests, merges and npm are the owner's.
>
> **Findings.** A measurement that differs from what the design assumes is recorded under "Decided", applied
> by the rule the design gives for it (D9, D11, D14, D16), and told to the owner in the phase report. It does
> not stop the phase.

## 1. Measure and decide

- [ ] 1.1 Add `.claude/agents/effect-reviewer.md` as design D17 describes, in the shape of `docs-writer.md`: it loads the `use-effect` skill, reviews a diff against the skill's "Verification and completion" reference and every file in `.agents/traits`, reports rule, file, line and what would satisfy it, and does not edit. Add one line to the "Effect work" section of `AGENTS.md` naming `.agents/traits`, the traits check and the reviewer. Verify the agent is listed as an available agent in a new session, `bun x prettier --check AGENTS.md` and `bun test tests/phase0.test.ts`.
- [ ] 1.2 Add a timings collector to the CLI runtime that records each `observeCli` span (name, start, duration, parent), and the option `--timings` / `--timings=json` to `relkit dev`, `relkit check` and `relkit build` (`commands/project-args.ts`), printing to standard error after readiness or exit, with an "outside stages" line so the durations sum to the total (D13). Give a span to any stage of design "Context" that has none. Verify with tests under `packages/cli/tests/timings`: the table lists the stages in order, the sum equals the total, the JSON parses, and output without the option is byte-identical to before; then `bun run --cwd packages/cli typecheck`.
- [ ] 1.3 Return the durations of work done in other processes to the collector: the check worker's and the evaluator's in their replies, the server child's start and readiness measured from the parent, and one duration per provider entry in the development server's readiness response (not in production). Verify with a test that starts a fixture application with a test provider that takes a fixed time to become ready and finds a line naming that entry, and a test that a production build's readiness response has no durations.
- [ ] 1.4 With `--timings`, profile today's `relkit dev` start, `relkit check` and `relkit build`, three runs each, one at a time, on the generated 10, 100 and 500-function apps, and on `examples/commerce`. Also profile the owner's linked test application if it is on the machine; if it is not, record that it was not measured and continue. Record the stage tables, the host and its load in `evidence/profile.md`, without machine paths. This is the "before" of task 8.4.
- [ ] 1.5 In a scratch project outside the workspace packages, run the project type-check with `--noEmit --incremental --tsBuildInfoFile <path>` on TypeScript 5.9 and on the TypeScript 7 compiler: once clean, once unchanged, once after an edit that adds a type error. Record for each compiler whether the state file is written and reused, the three durations, and that the diagnostics equal those of a run without the flags (D10).
- [ ] 1.6 Measure three numbers on the 100 and 500-function apps and record them in `evidence/profile.md`: the time to read and hash every check input (D3); the time from spawning the server child on an existing generation to its first correct response, with no check; and the peak memory of the type-check and the bundler run together against run one after the other (D11).
- [ ] 1.7 List every file that `examples/commerce` and the five templates read at import time outside the check's source list (a `readFile`, a JSON import, a glob), by reading their sources. Record the list; an empty list is a result.
- [ ] 1.8 Apply the design's rules to the results of 1.4 to 1.7 and record each outcome under "Decided": every unchanged-path stage over 50 ms at 100 functions gets "cut", "after Ready" or "keep, because" (D9); the type-check and bundler run together or stay serial (D11); the stages of `relkit check` that may move into the parent (D14); the incremental flags per compiler (D10); and whether each budget row of the `development-loop` delta is reachable (D16). Where a number of this change's specifications has to change, change it and verify `openspec validate fast-start-and-build --strict`. Put anything the owner has to decide in the phase report and continue.
- [ ] 1.9 Document `--timings` on the development and build pages and in the CLI help, with the `docs-writer` agent, and regenerate the CLI reference. Verify `bun scripts/generate.ts --cli-only --check` and `bun run test:docs`.
- [ ] 1.10 The `effect-reviewer` agent passed the diff of this phase against the `use-effect` skill and the traits; its findings are fixed and it has read the new diff.

## 2. Whole-result cache

- [ ] 2.1 Add the `cache` area to `packages/cli/src`: a `Cache` service with the layout of D2, a schema for the index and every payload, hash verification on read, writes through the filesystem service's `stage` and `rename` with the index last, and removal of payloads the index no longer names (D7). A live layer over the CLI filesystem service and a test layer in memory share one contract test. Typed failures for an unreadable and a damaged entry; callers turn both into a miss. Verify with tests under `packages/cli/tests/cache`: a truncated payload, a wrong hash, an unknown format version and another build identity are each a miss that removes the entry; an interruption during a write leaves no temporary file and the previous index; then `bun run --cwd packages/cli typecheck`.
- [ ] 2.2 Compute the whole-result digest of D3 from the same source list the check reads (`readCheckSources`), with paths relative to the project root, and one combined digest of the environment variables the check read: record the names read, unset ones included, through a recording view of the environment in the evaluator child and the configuration load, store the names with the result, and compare the digest of their current values at lookup. Verify with tests: touching a file without changing it keeps the digest; changing a file while keeping its size and modification time changes it; adding or deleting a source file changes it; changing a `tsconfig`, `package.json`, the lockfile, the mode or an allowlisted variable changes it.
- [ ] 2.3 Write a `build-id` file into the `dist` of `relkit` and `@relkit/cli` at build time, a hash of the emitted files, and use `version + build-id` in the key. For every other dependency that resolves outside the package store, include a digest of its directory's file names, sizes and modification times (D4), and print `linked packages: N, stamped` in the timings. Verify with tests on a fixture that links a package: rebuilding it changes the key, and an installed package's key does not depend on file times; verify `bun run build --filter=@relkit/cli` writes the file.
- [ ] 2.4 Look the whole result up before the check worker and the evaluator are started, in the development check (`commands/dev-initial-check.ts`, `dev-check.ts`) and in `checkProjectEffect` (`commands/check.ts`); on a hit, write any generated file whose hash differs and return the stored result; on a miss run today's path and store its result. Store nothing for a check that ends with an error diagnostic. Verify with tests: the second check of a fixture starts no evaluator and returns an equal result; a failed check is reported again on the next run; a deleted generated file is restored on a hit.
- [ ] 2.5 Add `--no-cache` to `relkit dev`, `relkit check` and `relkit build`, the command `relkit cache clear`, and let `relkit dev --prepare` store its result (`command-dispatch.ts`). Verify with tests: `--no-cache` evaluates everything and the next plain run is a hit; `relkit cache clear` removes `.relkit/cache` only and succeeds when it is absent; `--prepare` leaves a cache that the next check hits.
- [ ] 2.6 Add a compiler test that runs every fixture under `tests/compiler` three ways (empty cache, full cache, `--no-cache`) and compares the diagnostics, the graph hash, the activation fingerprint and every generated file byte for byte. Verify `bun run test:compiler`.
- [ ] 2.7 Add the secrets test of D12: a fixture whose `.env` sets known values for two secret-looking variables runs `relkit dev --prepare`, `relkit check` and `relkit build`, and no file under `.relkit/cache` contains either value; changing one value makes the next check a miss.
- [ ] 2.8 Add a test that runs `relkit check` and `relkit dev --prepare` in one fixture at the same time, twenty times: both succeed every time and the cache is complete afterwards.
- [ ] 2.9 Print one line for the cache state in human output (`cache  hit, N files unchanged`), nothing below the `info` log level, with the `docs-writer` agent; document the cache, `--no-cache` and `relkit cache clear`, and regenerate the CLI reference. Verify `bun scripts/generate.ts --cli-only --check` and `bun run test:docs`.
- [ ] 2.10 Add changesets for `@relkit/cli` and `relkit`. Verify the changelog check of `bun run check`.
- [ ] 2.11 The `effect-reviewer` agent passed the diff of this phase; its findings are fixed and it has read the new diff.

## 3. Per-file cache

- [ ] 3.1 Store one record per evaluated file (its descriptors, diagnostics and import list, as the worker already sends them between processes), under the key of D5, which covers the file and every project file it imports transitively. Store none for a file that failed to evaluate. Verify with tests: changing a helper changes the key of every file that imports it, directly or through another file, and of no other file.
- [ ] 3.2 On a whole-result miss, evaluate only the files without a record: the evaluator child (`compiler/discovery/evaluator-warm.ts`, `evaluator-process.ts`) imports those files only, and their records join the stored ones before `normalizeCompilation`. Verify with tests in a new process each time: one handler changed evaluates that file and its importers; a helper imported by twelve files evaluates those twelve; an added descriptor is in the graph; a deleted one is gone; a service moved by `relkit migrate layout` reuses no record of the moved files; a change to `src/platform/env.ts` evaluates every file that reads it.
- [ ] 3.3 Extend the comparison test of 2.6 with a fourth way per fixture: fill the cache, change three files, check in a new process, and compare with a clean check of that state. Verify `bun run test:compiler`.
- [ ] 3.4 Seed the development check worker from the stored records instead of a first full check (`commands/dev-check-worker.ts`), so a save after a cached start takes the worker's existing incremental path (D6). Verify with a test: after a start that evaluated nothing, a saved handler is served and exactly that file and its importers were evaluated.
- [ ] 3.5 State the number of files evaluated in the evaluation line of the timings and in the cache line of human output (`cache  2 of N files changed, 5 evaluated`). Verify with a test of both outputs.
- [ ] 3.6 Decide whether the per-file cache stays (design D5): in the reference container, on the 100-function application, measure `relkit dev` to "Ready" and `relkit check` with three files changed, five runs each, one at a time. If both are under one second, record the numbers under "Decided" and go on. If either is not, remove the code of 3.1 to 3.5, remove the requirement "Two levels of reuse" and the per-file scenarios from this change's deltas, mark the changed-files budget rows as reported, record the numbers under "Decided", and verify `openspec validate fast-start-and-build --strict` and `bun run test:compiler`.
- [ ] 3.7 Document, with the `docs-writer` agent, that a file a module reads at import time is not an input of the cache unless the check reads it, with `--no-cache` as the way out, using the list of task 1.7; if 3.6 removed the per-file level, the page describes the whole-result cache only. Verify `bun run test:docs`.
- [ ] 3.8 The `effect-reviewer` agent passed the diff of this phase; its findings are fixed and it has read the new diff.

## 4. Start path

- [ ] 4.1 Keep the last accepted development generation at `.relkit/cache/generation/<fingerprint>/` with a hash of each file in the index, and reuse it on a whole-result hit when the fingerprint and every hash match; re-create its framework module links every time; write it again from the stored result when anything differs (D8). Verify with tests: an unchanged restart writes no generation file; an edited generation file is rewritten; a project copied to another directory starts and serves the same response.
- [ ] 4.2 On a whole-result hit, start no check worker before "Ready"; start it afterwards in the background, seeded as in 3.4; a save that arrives first waits for it (D6). Verify with a test that samples the process tree until readiness and finds no worker and no evaluator, and a test that a save sent at the moment of readiness is served.
- [ ] 4.3 Take the development ports and the Inspector settings from the check's result instead of importing `relkit.config.ts` in the CLI process (`commands/dev-inspector.ts`). Verify with a test that counts evaluations of a fixture's configuration during one start: one on a miss, none in the CLI process on a hit.
- [ ] 4.4 Start the environment helper (`services/dev-environment.service.ts`) at the same time as the cache lookup and await it where the environment is first used; store none of its output. Verify with a test whose fake helper takes a fixed time: the start is not longer by that time; and with the secrets test of 2.7 still passing.
- [ ] 4.5 Probe liveness and readiness together in development by setting the supervisor's existing option (`supervisor/verification-service.ts`). Verify with the supervisor's verification tests and a test that both probes are in flight together.
- [ ] 4.6 Start the development type-check with its incremental state in `.relkit/cache/typecheck`, for the compilers task 1.8 allowed, unless the project's `tsconfig` sets `incremental` or `composite` (`dev-reload/typecheck-watch.ts`). Verify with a test of the arguments for each case and that a type error is still reported after a restart.
- [ ] 4.7 Carry out every "cut" and "after Ready" decision recorded by task 1.8 for the start path. Verify each with the timings test of 1.2 extended to assert the stage is gone from the path before readiness.
- [ ] 4.8 Verify the whole start in one test on a fixture application: first start, stop, second start evaluates no application module and its first response equals the first start's; then three files change while it is stopped and the third start evaluates only those and their importers.
- [ ] 4.9 Confirm that a project made by `create-relkit` starts from a full cache: its preparation step already runs `relkit dev --prepare` (`packages/create-relkit/src/generate-preparation.ts`). Verify with the generator's preparation test extended to assert the first `dev` start evaluates no application module, for the `minimal` template.
- [ ] 4.10 Document the cached start on the development page with the `docs-writer` agent. Verify `bun run test:docs`.
- [ ] 4.11 The `effect-reviewer` agent passed the diff of this phase; its findings are fixed and it has read the new diff.

## 5. Build and type-check

- [ ] 5.1 Pass the incremental flags and a state file in `.relkit/cache/typecheck` to the project's compiler in `relkit check` and `relkit build` (`compiler/typescript-compiler.ts`), for the compilers task 1.8 allowed, and nothing when the project's `tsconfig` already sets `incremental` or `composite`. Verify with tests: the arguments for each case; a type error is reported with the same code, file, position and message as without the state; the evaluator has exited before the compiler starts.
- [ ] 5.2 Compute the type-check digest of D10 and skip a type-check that passed under an equal digest; never skip when a `tsconfig` in effect names a path outside the project root. Verify with tests: an unchanged project starts no compiler; changing a test file that no descriptor imports runs it; a `tsconfig` with an `include` outside the root always runs it.
- [ ] 5.3 Record each successful build in `.relkit/cache/build.json` (the two digests and a hash of every output file) and stop with "Build is up to date" when both digests match and every file under `.relkit/build` matches (D11). Verify with tests: the second build runs no check, compiler or bundler and leaves the output byte-identical; a hand-edited output file makes the build run and restores it; `--no-cache` runs everything.
- [ ] 5.4 Run the type-check and the bundler together after the check when a build has to run, if task 1.8 allowed it; discard the stage when the type-check fails (`commands/build.ts`, `build-stage.ts`). Verify with tests: both are in flight together; a type error with a successful bundle exits non-zero and `.relkit/build` is the previous build; an interruption leaves no stage directory.
- [ ] 5.5 Use the per-file cache in the build's production check, with its own mode in the key. Verify with tests: a development result is not used as the production check; three changed files evaluate only those and their importers.
- [ ] 5.6 Document the up-to-date build and what makes a build run, with the `docs-writer` agent. Verify `bun run test:docs`.
- [ ] 5.7 The `effect-reviewer` agent passed the diff of this phase; its findings are fixed and it has read the new diff.

## 6. Check command

- [ ] 6.1 Let `relkit check` end without starting a child process when the whole result is a hit and the type-check digest matches, and evaluate only changed files otherwise, through its staged processes (`commands/check-stages.ts`). Verify with tests that sample the process tree: no child on an unchanged project; on a changed one, no sample shows the evaluator and the compiler alive together.
- [ ] 6.2 Carry out the decision task 1.8 recorded for the stages of `relkit check` (D14): move a stage into the parent only where the published memory budgets hold, otherwise leave the three stages and record why. Verify with `bun test scripts/tests/dev-loop-benchmark.test.ts` and one memory measurement of `relkit check` at 100 functions against the published limit, recorded in `evidence/profile.md`.
- [ ] 6.3 Verify that every diagnostic the project's compiler reports for RelKit keeps its `RELKIT_*` code, file, position and message on a hit, a partial hit and a miss, with the existing route-module check fixtures.
- [ ] 6.4 The `effect-reviewer` agent passed the diff of this phase; its findings are fixed and it has read the new diff.

## 7. Budgets and published numbers

- [ ] 7.1 Add the six measurements of D16 to `scripts/dev-loop-benchmark` (start and build, each unchanged, with three files changed, and with an empty cache), three runs judged by the median, using `--timings=json` for the stage data, and add them to the report types. Verify `bun test scripts/tests/dev-loop-benchmark.test.ts` with new cases for each measurement on a small generated app.
- [ ] 7.2 Add the start and build budgets to `scripts/dev-loop-benchmark/budgets.ts` and to the budget check, judged as the reload budgets are: the 100-function rows can block, the 10 and 500 rows are reported, a miss is published. Verify with unit tests of each row, of a miss message that names the value, limit and host, and of the 15 percent regression rule in `release-comparison.ts`.
- [ ] 7.3 Add a script that measures `examples/commerce` for the same six cases on the host, outside the container, and writes a row for the report. Verify by running it once and reading the row.
- [ ] 7.4 Show the new measurements on the benchmarks page: extend the generator of `apps/docs/content/_snippets/generated/dev-loop-benchmarks.mdx` and the page text, with the `docs-writer` agent. Verify `bun run test:docs` and that the page shows each size's six values with a budget beside the four that have one.
- [ ] 7.5 Pass the new measurements through the benchmark steps of `.github/workflows/release-readiness.yml` and `performance.yml`. Verify the workflow files with the repository's workflow test (`bun test tests/phase0.test.ts`) and `bun scripts/ci-local.ts --list`; the jobs themselves run in phase 8.
- [ ] 7.6 Update the `relkit` skill with what this change added, in `.agents/skills/relkit` only: `references/cli.md` gets `--timings`, `--no-cache` and `relkit cache clear`; `SKILL.md` says, where it tells an agent how to check and start a project, that `.relkit/cache` holds check results, that it is safe to delete, and that `--no-cache` is the first thing to try when a result looks stale. Copy it into the five templates with `bun run scripts/sync-app-skill.ts`. Search `relkit-docs`, `relkit-deploy` and the other skills under `.agents/skills` for start, build and check steps this change makes wrong, and fix them. Verify `bun run scripts/sync-app-skill.ts --check` and `bun run scripts/agent-skills.ts`.
- [ ] 7.7 Check that every package this change touched has a changeset and that `CHANGELOG.md` text follows `WRITING.md`. Verify the changelog check of `bun run check`.
- [ ] 7.8 The `effect-reviewer` agent passed the diff of this phase; its findings are fixed and it has read the new diff.

## 8. Gate

- [ ] 8.1 Verify `openspec validate fast-start-and-build --strict` and `bun run progress:check`.
- [ ] 8.2 Run, one at a time: `bun run check`, `bun run typecheck`, `bun run konsistent -- validate`, `bun run test:packages`, `bun run test:compiler`, `bun run test:generator`, `bun run test:examples` and `bun run test:docs`. All pass.
- [ ] 8.3 Run the development-loop benchmark in the reference container on the reference machine (`bun scripts/benchmark-dev-loop.ts --container --runs 3`). The unchanged and three-files-changed rows meet their budgets at 10 and 100 functions, and the unchanged rows at 500; the reload and memory budgets are no worse than the published values. Write the report to `apps/docs/data` and regenerate the benchmarks snippet. A missed row is a failed task: record it and bring it to the owner.
- [ ] 8.4 Repeat the profile of task 1.4 on the applications it measured, with a full cache and with three files changed, and record a before and after table per application in `evidence/report.md`, without machine paths.
- [ ] 8.5 Create one project from a packed build outside the repository. Start it twice and build it twice with `--timings`; change three files and do both again. Record the commands and the stage tables in `evidence/report.md`.
- [ ] 8.6 Run the traits check on every TypeScript file this change added or edited, in its final state, and have the `effect-reviewer` agent pass the whole diff of the branch against `main`.
- [ ] 8.7 Run `bun run prepush`. It passes.
- [ ] 8.8 On the commit to be pushed, run `bun scripts/ci-local.ts --full`. It passes, or each job that differs from GitHub because of the local architecture is named in the report.
- [ ] 8.9 With the owner's go-ahead, push the branch and open the pull request. Its CI is green, including the development-loop benchmark job on the runner.

## Workflow follow-up

- After the pull request is merged: sync this change's delta specifications into `openspec/specs` and verify `openspec validate --specs --strict`.
- Archive the change.

## Decided

Nothing yet. Each entry names its task and date.
