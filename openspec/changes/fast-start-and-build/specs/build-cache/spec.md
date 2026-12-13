# build-cache Specification

## Purpose

Defines the cache a project keeps between two runs of the RelKit CLI: the results of the check, the
type-check, the development generation and the build, what each is keyed by, when a cached result may be
used, how it is verified, what it never stores and how a developer bypasses or clears it.

## ADDED Requirements

### Requirement: Results are kept between runs

`relkit dev`, `relkit check` and `relkit build` SHALL store the result of a successful check in
`.relkit/cache` inside the project and SHALL read it on a later run. The cache SHALL be an optimisation
only: a project whose cache is missing, empty or deleted SHALL behave as it does without one, apart from
time.

#### Scenario: Second run of an unchanged project

- **WHEN** `relkit check` succeeds and runs again with no input changed
- **THEN** the second run evaluates no application module and reports the same result

#### Scenario: The cache directory is deleted

- **WHEN** `.relkit/cache` is deleted and a command runs
- **THEN** the command succeeds with the same result and writes the cache again

### Requirement: A cached result is used only for unchanged content

A cached check result SHALL be used only when every input of the check has the same content as when the
result was stored. A file's size and modification time SHALL NOT alone certify that it is unchanged. An
added or deleted source file SHALL be a change.

#### Scenario: A file is touched without a content change

- **WHEN** a source file's modification time changes and its content does not
- **THEN** the cached result is used

#### Scenario: A file changes and keeps its size and time

- **WHEN** a source file's content changes while its size and modification time stay the same
- **THEN** the cached result is not used for that file

#### Scenario: A new file appears

- **WHEN** a descriptor file is added to a service and nothing else changes
- **THEN** the whole-result cache is not used and the new descriptor is in the graph

### Requirement: The inputs of a check

The inputs that decide reuse SHALL include every source file the check reads, `relkit.config.ts` and the
files it imports, the `tsconfig` files in effect, `package.json`, the lockfile, the build identity of
the installed RelKit packages, the runtime and its version, the check mode (development or production)
and one digest of the environment variables that check read, by name and value, a variable it read and
found unset included.

#### Scenario: A dependency is upgraded

- **WHEN** the lockfile changes
- **THEN** no cached result of any level is used and the check runs in full

#### Scenario: A variable the check read changes

- **WHEN** a module reads `FEATURE_BILLING` while it is evaluated, a result is stored, and the variable
  then changes or is unset
- **THEN** the next run does not use that result

#### Scenario: A variable the check did not read changes

- **WHEN** a variable no module and no configuration read during the check changes
- **THEN** the stored result is still used

#### Scenario: A development result is not a production result

- **WHEN** `relkit dev` has stored a result and `relkit build` runs on the same sources
- **THEN** the build does not use the development result as its production check

#### Scenario: The compiler options change

- **WHEN** a `tsconfig` file in effect changes
- **THEN** no cached result of any level is used

### Requirement: Linked packages are covered

When a dependency of the project resolves to a directory outside an installed package store, such as a
package linked from a workspace, the cache key SHALL cover that directory's files, so rebuilding the
linked package is a change. The CLI SHALL say that linked packages were found when timings are printed.

#### Scenario: A linked RelKit package is rebuilt

- **WHEN** a project links `relkit` from a local checkout and that package is rebuilt
- **THEN** the next run does not use a result stored before the rebuild

### Requirement: Two levels of reuse

The cache SHALL hold a result for the whole project and a result for each evaluated file. When every
input is unchanged, no application module SHALL be evaluated. When some files changed, only those files
and the files that import them, directly or through other files, SHALL be evaluated. A missing level
SHALL fall back to the next, and to a full check when neither is usable.

#### Scenario: One handler changes

- **WHEN** one function file changes in a project of 100 functions and a command runs in a new process
- **THEN** that file and its importers are evaluated and the other files are not

#### Scenario: A shared helper changes

- **WHEN** a helper imported by twelve descriptor files changes
- **THEN** those twelve files are evaluated again and the result names the same descriptors as a full
  check

### Requirement: A damaged or foreign cache is a miss

Every cached payload SHALL be verified against a recorded hash before use. A payload that fails the
verification, cannot be read, was written by another cache format or by another RelKit build SHALL be
ignored and removed, and the command SHALL continue as a miss without an error. Cached data SHALL be
read as data and SHALL NOT be executed, except a development generation whose every file matches its
recorded hash.

#### Scenario: A cache file is truncated

- **WHEN** a cache file is cut short and a command runs
- **THEN** the command runs as a miss, succeeds and replaces the file

#### Scenario: RelKit is upgraded

- **WHEN** the project's RelKit version changes
- **THEN** results stored by the previous version are not used

### Requirement: Cache writes are atomic

A cache entry SHALL become visible to other processes only when it is complete. Two commands running in
one project at the same time SHALL each end with a complete cache and SHALL NOT read a partial entry.

#### Scenario: Check and dev run together

- **WHEN** `relkit check` runs while `relkit dev` stores a result
- **THEN** both succeed and the cache holds one complete result

#### Scenario: A command is interrupted while writing

- **WHEN** a command is stopped while it stores a result
- **THEN** the next run finds the previous complete entry or none, and succeeds

### Requirement: The cache holds no secret values

The cache SHALL NOT store the value of an environment variable, the content of an environment file, a
credential or a connection string. Where a result depends on such a value, the cache SHALL record only a
digest that covers all of them together.

#### Scenario: A secret is searched for in the cache

- **WHEN** a project with a `.env` file that sets `DATABASE_URL` and `RESEND_API_KEY` runs `relkit dev`
- **THEN** no file under `.relkit/cache` contains either value

#### Scenario: An environment value changes

- **WHEN** a variable the evaluation reads changes its value
- **THEN** the cached result is not used

### Requirement: The type-check keeps its state

`relkit check`, `relkit build` and the type-check `relkit dev` runs beside reloads SHALL let the
project's compiler keep its incremental state in `.relkit/cache`, where the compiler supports it and the
project's own configuration does not already choose a place. The diagnostics SHALL be the ones a
type-check without that state reports. A type-check that passed SHALL be skipped only when no file the
compiler could read has changed; where RelKit cannot establish that, the type-check SHALL run.

#### Scenario: Unchanged project

- **WHEN** `relkit build` runs twice on an unchanged project whose type-check passes
- **THEN** the second run starts no compiler process

#### Scenario: A type error is introduced

- **WHEN** a file gains a type error and `relkit check` runs
- **THEN** the error is reported with the same code, file, position and message as without the cache

#### Scenario: The configuration reaches outside the project

- **WHEN** a `tsconfig` in effect includes files outside the project root
- **THEN** the type-check runs on every `relkit check` and `relkit build`, with its incremental state

### Requirement: A developer can bypass and clear the cache

`relkit dev`, `relkit check` and `relkit build` SHALL accept `--no-cache`, which neither reads nor uses
a stored result for that run and stores the new one. `relkit cache clear` SHALL delete `.relkit/cache`
and nothing else, and SHALL succeed when there is no cache.

#### Scenario: One run without the cache

- **WHEN** `relkit build --no-cache` runs on an unchanged project
- **THEN** the check, the type-check and the bundler all run, and the next plain `relkit build` is up to
  date

#### Scenario: Clearing

- **WHEN** `relkit cache clear` runs
- **THEN** `.relkit/cache` is gone and `.relkit/generated`, `.relkit/build`, `.relkit/state` and
  `.relkit/observability` are untouched
