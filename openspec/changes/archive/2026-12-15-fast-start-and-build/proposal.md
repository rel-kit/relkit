# Fast start and build

## Why

Starting `relkit dev` or running `relkit build` on a real application takes many seconds: the owner
reports more than twenty on theirs. The repository's own numbers agree on the direction. On the
reference machine (`apps/docs/data/dev-loop-reference.json`, 2026-12-10) a generated application starts
in 2.0 s, 3.3 s and 9.4 s at 10, 100 and 500 functions, and `relkit check` alone takes 2.2 s, 3.2 s and
9.7 s, while the project's own `tsc` takes 0.18 s, 0.28 s and 0.83 s.

Reading `main` at `62c9132` (1.2.0) found why:

- **Nothing is kept between two runs.** Every start forks a check worker, spawns an evaluator that
  imports every module, and rebuilds the graph. Every build runs the check, then `tsc`, then the
  bundler, one after the other, even when no file changed. No descriptor, graph, type-check or bundle
  result is read back from disk.
- **It was fast once.** The minimal template started in 0.41 s (median) in 0.7.x. The snapshot cache
  behind that number was deleted on 2026-11-09 (`adopt-lead-review-plan`, task 13.9) as 7.7k lines that
  sped up only the first start. The same template starts in 2.1 s in 1.2.0.
- **Nobody is told.** No budget covers the first start or a build, the first-start numbers the
  benchmark already collects are not published, and the CLI cannot print where a start spent its time.
  The spans exist (`Dev.*`, `Project.*`) and nothing reads them.

The owner's requirement is a start and a build under one second. That is reachable for every run that
has a cache, and this change makes it a measured budget. It is not promised for a run with an empty
cache, where everything is evaluated, type-checked and bundled from nothing.

Nothing was measured for this proposal: the development machine was short of memory when it was
written, so the twenty seconds are the owner's report and every other number is one the repository
already records. Phase 1 measures before anything is built.

## What Changes

- **Stage timings.** `relkit dev --timings`, `relkit check --timings` and `relkit build --timings` print
  one line per stage with its duration, and one line per provider for the time it took to become ready.
  `--timings=json` writes the same as JSON for the benchmark.
- **A cache of the check's result, kept between runs** in `.relkit/cache`, keyed by content hashes of
  every input. It holds the whole result (nothing changed: no worker, no evaluator); a per-file level
  was measured and removed under design D5 (task 3.6). A miss runs exactly the code that runs today. A cached result is the same, byte for byte, as a clean check of the same sources.
- **A cached start.** With an unchanged project `relkit dev` reuses the last check and the last
  generation and only starts the server. The first save after such a start is an incremental reload.
- **A build that does only what changed.** With nothing changed `relkit build` verifies the existing
  output and stops with "Build is up to date". With changes it uses the cached check, and runs the
  type-check and the bundler at the same time.
- **An incremental type-check.** The project's compiler keeps its incremental state in `.relkit/cache`
  for `relkit check`, `relkit build` and the type-check `relkit dev` runs beside reloads.
- **A shorter start path.** The configuration is imported once, the environment helper runs beside the
  cache lookup instead of before the check, and the two health probes run together.
- **Controls.** `--no-cache` on `dev`, `check` and `build` ignores the cache for one run, and
  `relkit cache clear` deletes it. `relkit dev --prepare` fills it, so a project created by
  `create-relkit` starts from a full cache.
- **Budgets that are judged.** The development-loop benchmark gains six measurements per size (start
  and build, each with nothing changed, three files changed and an empty cache) and a budget of one
  second for the two unchanged ones at 10 and 100 functions; the rest are published without one. The benchmarks page publishes all of them, with
  the commerce example as a real application.
- **Effect rules and a reviewer.** Every code change of this change follows the `use-effect` skill and
  passes the traits check, and a new `effect-reviewer` agent, which did not write the code, passes each
  phase's diff before the phase's boxes are ticked. `AGENTS.md` names both.

Nothing here is breaking. No public authoring API changes. The cache is an optimisation a project can
delete at any time.

## Capabilities

### New Capabilities

- `build-cache`: the cache of check, type-check, generation and build results kept in a project between
  CLI runs: what it is keyed by, when it is used, how it is verified, what it never stores and how a
  developer bypasses or clears it.

### Modified Capabilities

- `development-loop`: stage timings; a cached start; an unchanged build that stops; the type-check and
  the bundler of a build running together; start and build budgets; the benchmarks page publishing
  them.
- `compiler-graph`: a check that uses cached results agrees with a clean check, across process starts
  as watch mode already must within one.
- `cli-scaffolding`: `relkit dev --prepare` fills the cache instead of leaving nothing behind;
  `--timings`, `--no-cache` and `relkit cache clear` join the CLI contract.
- `acceptance-verification`: a code change passes the traits check and an independent Effect review in
  addition to the `use-effect` review it already needs.

## Impact

- **Code:** `packages/cli/src/commands` (dev, check and build paths, argument parsing, dispatch), the
  compiler's discovery and evaluation (`packages/cli/src/compiler/discovery`), the supervisor's
  verification, a new `packages/cli/src/cache` area, and `packages/relkit` only where a span or a
  readiness duration has to be exposed. `packages/create-relkit` keeps calling `relkit dev --prepare`.
- **Scripts:** `scripts/dev-loop-benchmark` (measurements, budgets, report types),
  `scripts/benchmark-dev-loop.ts`, the generated benchmarks snippet and `apps/docs/data`.
- **Docs:** the development, build and benchmarks pages, the CLI reference (generated), `AGENTS.md`.
- **Agents:** a new `.claude/agents/effect-reviewer.md`.
- **Disk:** a new `.relkit/cache` directory in every project. Every template already ignores the whole
  `.relkit` directory.
- **Not affected:** descriptors, the graph format, generated registries, runtime behaviour, the
  production server, published package exports.
- **Order:** this change is planned before `name-based-authoring`, which is held to the budgets this
  change adds. Neither needs the other to be merged first.
