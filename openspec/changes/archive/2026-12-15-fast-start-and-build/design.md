# Design

## Context

See `proposal.md` for the motivation. This is what a start and a build do today, read from `main` at
`62c9132`. Paths are under `packages/cli/src`.

**`relkit dev`, in order, all serial and all before "Ready":**

| Stage                              | Where                                                  | Note                                                                                        |
| ---------------------------------- | ------------------------------------------------------ | ------------------------------------------------------------------------------------------- |
| Launcher, then the CLI in Bun      | `packages/relkit/src/launcher/launch-bun.ts`, `bin.ts` | One process hop, two when Node runs the CLI under `bun run`                                 |
| Auth stale gate                    | `auth/auth-stale-gate.ts`                              | A worker, only with Better Auth and a database service                                      |
| Config load in the CLI             | `commands/dev-inspector.ts:24`                         | `relkit.config.ts` imported here and again in the check worker (`check-input.ts:23`)        |
| Initial check                      | `commands/dev-initial-check.ts`, `dev-check.ts:87`     | Forks a check worker; first check is always full                                            |
| Evaluation                         | `compiler/discovery/evaluator-warm.ts:160`             | Spawns an evaluator child that imports every application module                             |
| Graph, registries, generated files | `commands/check-normalization.ts`                      | Registries written three at a time, everything else serial                                  |
| Generation                         | `commands/build-stage.ts`, `build-stage-files.ts`      | Writes the server entry and links `effect` and `relkit`; no bundler                         |
| Environment                        | `services/dev-environment.service.ts:93`               | A `bun --print` helper process when `.env` files exist, 3 s timeout                         |
| Server child                       | `supervisor/candidate-start.ts:77`                     | `bun server/index.ts`; Bun transpiles the application and RelKit as it loads                |
| Verification                       | `supervisor/verification-service.ts:62`                | Polls `/health/live`, then `/health/ready`, one after the other; ready needs every provider |

After "Ready": the Inspector bridge, the source watcher and `tsc --watch` (cold, no incremental state).

**`relkit build`, in order, all serial:** check in production mode with a one-shot evaluator child
(`compiler/discovery/evaluator-process.ts:171`), the project's `tsc` as a child
(`compiler/typescript-compiler.ts`, `-p … --noEmit`, no `--incremental`), stage files, the bundler
(`bun build` as a child on Bun, esbuild in process on Node; `commands/build-bundle-process.ts`), metadata,
an atomic rename (`commands/build-activation.ts`). Nothing is skipped when nothing changed.

**What exists to build on:**

- The check worker already tracks, per file, a stamp and what imports it, and re-evaluates only changed
  files and their dependents during one session (`commands/dev-check-worker.ts:36-69`). This is in
  memory and lost on exit.
- The activation fingerprint (`compiler/activation-fingerprint.ts`) already hashes the graph and the
  generated manifests.
- Generated files are written only when their content differs (`compiler/generated-artifacts-write.ts`).
- `observeCli` (`cli-runtime.ts:30`) wraps every stage in a named span with a duration; the CLI's logger
  is silent and no exporter reads them.
- The benchmark already measures first start, `relkit check` and plain `tsc`
  (`scripts/dev-loop-benchmark`), in a reference container.

**Constraints:**

- `relkit check` keeps the memory rule of the `development-loop` specification: no second TypeScript
  program in its process, and the evaluator has exited before the project's `tsc` starts. That rule is
  why `relkit check` is three processes.
- Type-checking uses the project's installed compiler as a separate process (`typescript-compatibility`).
- `Bun.*` and `node:` imports stay in the runtime adapters and the CLI; the cache lives in the CLI.
- Implementation files stay at or under 250 lines.
- The development machine has 16 GB shared with other work: one building or testing job at a time.

**The lesson of the deleted snapshot cache.** It stored a complete, relocatable server start with an
eligibility matrix per template and its own start path. It was 7.7k lines, covered only an unchanged
project, and had to be kept correct beside the normal path. This design stores less and adds no second
path.

## Goals / Non-Goals

**Goals:**

- A start and a build with a usable cache meet the budgets in the `development-loop` delta.
- A cached result is indistinguishable from a clean one, apart from time.
- A miss, a damaged cache and `--no-cache` all run today's code, unchanged.
- A developer can see where a start or a build spent its time.

**Non-Goals:**

- A fast run with an empty cache. It is measured and published.
- A faster graph build for very large applications. At 500 functions a warm reload takes 2.9 s; making
  the graph step itself incremental is its own change if phase 1's reload profile (task 1.8) shows it
  is the limit.
- A shared or remote cache, or a cache that survives moving the project.
- Changing what the production server does at start, or how providers connect.
- Changing the reload path's budgets.

## Decisions

### D1. One cache that stores results of the check, not a start

The cache stores what the check produced: the evaluated descriptor record of each file, the whole
result (graph, manifests, diagnostics, generated-file hashes), the compiler's incremental state, the
last development generation and a record of the last build. A command asks the cache first; on a miss
it calls the function it calls today and stores the answer.

_Why not bring the snapshot back:_ it sped up one case and needed a second start path. Here the dev
server, `relkit check` and `relkit build` share one cache and one code path each.

_Why not make evaluation itself faster instead:_ the evaluator imports application code, whose cost
RelKit does not control. Not running it is the only reliable saving.

### D2. Layout of `.relkit/cache`

```text
.relkit/cache/
  index.json                  format version, RelKit build identity, runtime, one entry per mode
  files/<sha256>.json         one evaluated file: its descriptors, diagnostics and import list
  results/<digest>.json       one whole result, per mode (development, production)
  typecheck/<mode>.tsbuildinfo
  generation/<fingerprint>/   the last accepted development generation
  build.json                  the last build: input digest and a hash of every output file
```

`index.json` is the only entry point. Every other file is named by a hash the index records. All files
are JSON or compiler output; nothing in the cache is imported as a module except the generation, which
is the same generated server `relkit dev` writes today.

### D3. The key is content, and the inventory is the check's own

The whole-result digest is a SHA-256 over, in a fixed order:

1. The cache format version.
2. The build identity of `relkit` and `@relkit/cli` (D4).
3. The runtime's name and version.
4. The mode: development or production.
5. The path and content hash of every file the check reads: the source roots, `relkit.config.ts` and
   what it imports, `src/platform`, `src/templates`, the route tree.
6. The content hash of each `tsconfig` in the `extends` chain, `jsconfig.json`, `package.json`,
   `bunfig.toml` and the lockfile.
7. One digest over the names and values of the environment variables the check read (owner's rule,
   13 December 2026). The evaluator child and the configuration load see the environment through a
   recording view, so the result knows which names were read, unset ones included. The names are stored
   with the result; the values never are. A lookup matches items 1 to 6 first, then computes this digest
   from the current values of the stored names.

The list in 5 comes from the function that reads sources for the check today (`readCheckSources`,
`check-evaluation.ts:26`), so the cache and the check cannot disagree about what a source is. Paths are
relative to the project root, so two projects never share a digest by accident, and a moved project is
simply a miss for the generation (D8).

Every file is hashed on every run. Size and modification time are not consulted.

_Why not trust stamps:_ the archived design already found that timestamps cannot certify a hit (editors
that preserve mtime, checkouts, restores). Phase 1 measures the hashing; the budget for the whole lookup
is 100 ms at 500 functions. If it is missed, the fallback is hashing in parallel, not stamps.

### D4. RelKit's build identity, and linked packages

A published package's identity is its name and version. That is not enough for a contributor's project
that links `@relkit/*` from a checkout: the version does not change when the package is rebuilt.

- Each RelKit package build writes a `build-id` file into its `dist`: a hash of its emitted files.
- The key uses `version + build-id` for `relkit` and `@relkit/cli`.
- For any other dependency that resolves outside the package store (a `link:`, `file:` or `workspace:`
  specifier, or a top-level `node_modules` entry that is a symlink to a directory outside
  `node_modules`), the key includes a digest of that directory's file names, sizes and modification
  times, without its own `node_modules`.

This is the one place stamps are used, and only for code the project does not own. `--timings` prints
"linked packages: N, stamped" so nobody is surprised.

_Alternative:_ turn the cache off when anything is linked. Rejected: the owner's own test project is
linked, and it is the one that is slow.

### D5. The per-file record

**Kept only if it earns its place** (owner's rule, 13 December 2026). Task 3.6 measures `relkit dev`
and `relkit check` with three files changed on the 100-function application in the reference container.
If either is not under one second, the per-file level is removed: its code, the requirement "Two levels
of reuse" and its scenarios, and the budget rows for a few changed files become reported, not judged.
The whole-result cache does not depend on it.

**Removed by task 3.6** (15 December 2026): with three files changed at 100 functions the reference
container measured 6.2 s for `relkit dev` and 4.3 s for `relkit check`, of which evaluation was 1.5 s and
1.2 s, so no per-file record could bring either under one second. The rest of this section describes
the level as it was proposed; it is not built.

After a file is evaluated, the worker already has its descriptors, its diagnostics and the files it
imports, as data it sends between processes. The record is that data, stored under the hash of: the
file's content hash, the content hashes of every file it imports transitively inside the project, and
items 1 to 4, 6 and 7 of D3.

On a run where the whole result is a miss:

1. Every file whose record exists is not evaluated.
2. The others are sent to an evaluator child, which imports only them. Their imports load as modules do
   today.
3. Records from both sources go to the graph step (`normalizeCompilation`), unchanged.

The graph, the registries and the generated files are always rebuilt from the full set of records on
this path. That is the part the cache does not shorten, and the reason the 500-function case has no
budget.

A file that fails to evaluate has no record stored. A whole result is stored only when the check ends
with no error diagnostic.

### D6. The same path serves a cold start and a save

Today a save is incremental only because the worker remembers the previous check in memory. The whole
result stores the evaluator's per-file output (descriptors, diagnostics, import list) beside the graph,
under the whole result's own key, so the worker can be seeded from a hit. So:

- On a whole-result hit, `relkit dev` starts no worker before "Ready". The worker starts afterwards, in
  the background, seeded with the per-file output stored in the whole result, and evaluates nothing.
- The first save goes through the worker's existing incremental path with that seed.
- A save that arrives before the worker is up waits for it. The wait is bounded by process start, not
  by a full check.

### D7. Integrity, atomic writes and what a damaged cache does

- The index records a SHA-256 for every payload it names. A payload is hashed when read; a mismatch, a
  parse failure, an unknown format version or another build identity removes the entry and continues as
  a miss. No error is printed; `--timings` shows `cache: miss (damaged entry removed)`.
- A payload is parsed with a schema before use. Nothing in a payload is trusted to be well formed.
- Every write goes to a temporary file in the same directory and is renamed into place, using the
  filesystem service's existing `stage` and `rename`. The index is written last.
- Two processes writing at once each rename a complete index; the later one wins. Payload files are
  content-addressed, so the loser's files are harmless.
- Old payloads are removed when a new index is written: files the index no longer names, and
  generations other than the current one.

The threat this covers is accident: a full disk, a killed process, an old version. Someone who can write
to the project can already change its source, so the cache is not defended against them.

### D8. The development generation

`relkit dev` writes each generation into a staging directory under `.relkit/generated` and renames it
(`dev-command-session.ts:47`). The last accepted generation is also kept at
`.relkit/cache/generation/<activation fingerprint>/`, with a hash of each of its files in the index.

On a whole-result hit whose fingerprint matches and whose files all match their hashes, the generation
is used as it is and the start goes straight to the server child. The framework module links inside it
are symlinks to the project's `node_modules`; they are re-created, not hashed. If the project moved, the
links are re-created against the new path; if anything else differs, the generation is written again
from the cached result, which costs the "generation" stage only.

### D9. The start path

- **Configuration once.** The CLI process stops importing `relkit.config.ts` to learn the ports
  (`dev-inspector.ts:24`). The ports and the Inspector settings come from the check's result, cached or
  fresh, which already holds the loaded configuration.
- **Environment beside the lookup.** The `.env` helper process starts at the same time as the cache
  lookup and is awaited where the environment is first needed. Its output is never stored (see D12).
- **Probes together.** Dev sets the supervisor's existing `concurrentHealth` option, so liveness and
  readiness are polled together.
- **Anything else the profile shows.** Phase 1 produces a stage table. A stage that takes more than
  50 ms at 100 functions on the unchanged path and is not on this list gets a recorded decision: cut it,
  move it after "Ready", or keep it with the reason.

### D10. The type-check

`relkit check` and `relkit build` pass `--incremental --tsBuildInfoFile .relkit/cache/typecheck/<mode>.tsbuildinfo`
to the project's compiler, and `relkit dev`'s `tsc --watch` does the same with its own file, unless the
project's `tsconfig` already sets `incremental` or `composite`; then RelKit passes nothing, as today.

A passed type-check is skipped only under a second digest: D3's inputs plus the content hash of every
`.ts`, `.tsx`, `.mts`, `.cts`, `.d.ts`, `.js`, `.jsx` and `.json` file under the project root outside
`node_modules`, `.git` and `.relkit` (but including `.relkit/generated`). This is wider than what the
compiler reads, on purpose: it can only cause an unneeded type-check, never a skipped one. If any
`tsconfig` in effect names a path outside the project root (`include`, `files`, `references`, `paths`,
`rootDirs`, `typeRoots`), the verdict is never skipped and the compiler runs with its incremental state.

Phase 1 confirms on TypeScript 5.9 and on the TypeScript 7 compiler that `--noEmit --incremental`
writes and reuses its state and reports identical diagnostics. For a compiler where it does not, RelKit
passes no incremental flags and only the verdict digest applies.

The memory rule holds: the evaluator has exited before the compiler starts, on every path.

### D11. The build

1. Compute the production digest (D3) and the type-check digest (D10).
2. If both match `build.json` and every file under `.relkit/build` matches its recorded hash, print
   "Build is up to date" and exit 0.
3. Otherwise run the check through the cache (D5), then start the type-check and the bundler together.
4. When both succeed, write the metadata and rename the stage into place, as today, and write
   `build.json`. If the type-check fails, the stage is discarded; `.relkit/build` is the previous build.

A build in CI starts with no cache and behaves as today, except that step 3 overlaps two processes.
Phase 1 measures the peak memory of the overlap at 100 and 500 functions. If it exceeds the peak of the
serial build by more than 260 MiB, the published limit `relkit check` may add to `tsc`, the two stay
serial and the changed-build budget is reported instead of judged. That outcome is recorded under
"Decided" in `tasks.md` and told to the owner with the phase report; it does not stop the phase.

### D12. Nothing secret is stored

The plan the owner approved said the `.env` helper's result would be cached by the hash of the `.env`
files. This design does not do that: it would write every secret of the project into a second file.
The helper runs beside the lookup instead (D9), which removes its wall time without storing anything.

What the cache may hold: source-derived data (descriptors, the graph, diagnostics, generated code),
hashes, the names of the environment variables a check read, and one combined digest of their
values (D3, item 7). A test in phase 2 writes
known secret values into a fixture's `.env`, runs every command, and searches every byte under
`.relkit/cache` for them.

### D13. Timings

- A collector layer records each `observeCli` span: name, start, duration, parent. No stage gets a new
  timer if it has a span; stages without one get a span.
- Work in other processes reports through channels that exist: the check worker and the evaluator
  return their durations in their reply; the server child's start and readiness are measured from the
  parent. Per-provider readiness durations are added to the development server's readiness response,
  which the supervisor already reads. They are not added in production.
- `--timings` prints the table to standard error after readiness or exit. `--timings=json` prints one
  JSON document there instead. Standard output does not change.
- The table has a line "outside stages" so the durations sum to the total.

### D14. The check command

The approved plan said `relkit check` would become one process. That conflicts with the memory rule
above, so it is not done. What changes:

- With a whole-result hit and a matching type-check digest, `relkit check` starts no child process.
- Whether the first and third of the three stages can run in the parent is decided by the phase 1
  profile, under one rule: the published memory budgets still hold.

### D15. Controls and output

- `--no-cache` on `dev`, `check` and `build`: the run reads nothing from the cache and stores its
  result. The approved plan also named `relkit build --force`; one flag with one meaning on three
  commands is simpler, so `--force` is not added.
- `relkit cache clear` removes `.relkit/cache`.
- `relkit dev --prepare` stays a finite check and stores its result, so `create-relkit` leaves a full
  cache.
- Human output gains at most one line per run: `cache  hit, 412 files unchanged` or
  `Build is up to date`. With `--log-level` below
  `info` it prints nothing. The wording is written with the `docs-writer` agent.

### D16. Benchmark and budgets

`scripts/dev-loop-benchmark` gains, per size:

| Measurement                                    | How                                                                                        |
| ---------------------------------------------- | ------------------------------------------------------------------------------------------ |
| Start, nothing changed                         | Start once to fill the cache, stop, start again; time from spawn to the first correct body |
| Start, three files changed                     | Fill, stop, edit three handler files, start                                                |
| Start, empty cache                             | `relkit cache clear`, start                                                                |
| Build, nothing changed / three changed / empty | The same three, time from spawn to exit 0                                                  |

Each is three runs judged by the median, in the reference container, like the reload measurement. The
budgets and their release policy are in the `development-loop` delta. Commerce is measured for the same
six cases on the reference machine, outside the container, with its local defaults, and published as a
row of its own.

The 10 and 100 rows of the unchanged cases are what this change must meet before it
is archived (task 8.3); the three-changed rows are published without a budget since task 3.6. If phase 1's profile shows a row cannot be met by this design, for example
because the server child alone takes longer, the finding and the options go to the owner in the phase 1
report, and the work continues on every part the finding does not touch.

### D17. Effect rules and the reviewer

- Every task that edits code follows the `use-effect` skill: its required references are read before
  the phase they govern, and the pinned Effect version's source is checked for each API used, as
  `AGENTS.md` says.
- Every changed TypeScript file is checked with the traits server's `check_traits` against
  `.agents/traits` in its final state, before its task's box is ticked.
- `.claude/agents/effect-reviewer.md` is added: it loads the `use-effect` skill, reads the diff it is
  given against the skill's "Verification and completion" reference and every trait, reports rule, file,
  line and what would satisfy it, and edits nothing. It runs on Opus or Sonnet.
- Each phase ends with a task that the reviewer passed the phase's diff. The reviewer is never the
  session that wrote the code.
- Where a trait, the skill and existing RelKit code disagree, the nearest `AGENTS.md` wins, then the
  skill; the case is recorded under "Decided".

The cache itself is Effect code: a `Cache` service with a live layer over the CLI filesystem service and
a test layer in memory, typed failures for "damaged" and "unreadable" that the callers turn into a miss,
and scoped ownership of temporary files so an interruption leaves none.

## Risks / Trade-offs

- [A cached result that is wrong is worse than a slow one] → The key is content only and covers every
  file the check's sources import, inside or outside `src`; a compiler test runs every fixture cached and clean and
  compares bytes; `--no-cache` and `relkit cache clear` exist; a failed check is never stored.
- [A module reads a file at import time that the check does not know about] → Same limit as a reload
  today. The docs say so, with `--no-cache` as the way out. Phase 1 lists what commerce and the
  templates read at import time.
- [Hashing every file costs more than it saves on a small project] → Measured in phase 1 against a
  100 ms lookup budget at 500 functions.
- [The server child, not the check, is the slow part] → Phase 1 measures it before any cache is built.
  If so, the owner is told then, with the number, and the options are a separate decision.
- [The incremental type-check behaves differently on the TypeScript 7 compiler] → Phase 1 tests both
  compilers; the flags are passed only where they are proven.
- [Type-check and bundler together use too much memory] → D11's rule decides from a measurement.
- [The cache grows without bound] → Unreferenced payloads are removed at each index write (D7).
- [Linked packages are stamped, not hashed] → Limited to code outside the project, printed in the
  timings, and a rebuild always changes the stamp.
- [Two speed features to keep correct: the warm reload and the cross-run cache] → D6 makes them one
  path: the worker's memory and the cache hold the same records.
- [Budgets judged in a container on one machine] → Same method and same policy as the reload budgets
  that exist.

## Migration Plan

Nothing to migrate. The cache appears on the first run after the upgrade. Rolling back is removing the
package version; an older CLI ignores `.relkit/cache`. A project can delete the directory at any time.

## Open Questions

- Whether the first and third stages of `relkit check` can run in the parent process within the memory
  budgets. Decided by the phase 1 profile under D14's rule; no task depends on the answer.
- Whether the launcher's extra process hop is worth removing. Decided by D9's 50 ms rule.
