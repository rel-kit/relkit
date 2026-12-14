# Spec Delta

## ADDED Requirements

### Requirement: A check from cached results equals a clean check

A check that reuses results stored by an earlier process SHALL produce the same diagnostics, canonical
bytes, graph hash, activation fingerprint and generated outputs as a clean full check of the same source
state with an empty cache.

#### Scenario: Cached and clean results are compared

- **WHEN** a project is checked with a full cache, then with `--no-cache`
- **THEN** both runs report the same diagnostics and write byte-identical generated files

#### Scenario: A few files changed

- **WHEN** three files change and a new process checks the project from cached results
- **THEN** the graph hash equals the one a clean check of that state produces

#### Scenario: A failed check is not stored

- **WHEN** a check ends with an error diagnostic
- **THEN** no whole-project result is stored for that state and the next run reports the error again

### Requirement: Stored results follow the dependencies watch mode tracks

The dependency tracking that decides which stored results are reused across processes SHALL cover what
watch-mode compilation tracks: layout evidence, service moves, boundary additions and deletions,
imported ordinary helpers, Platform configuration fragments, environment contracts and the project's
module-resolution settings.

#### Scenario: A service moves between layouts

- **WHEN** a service is moved by `relkit migrate layout` and the project is checked
- **THEN** no result stored under the previous layout is reused for the moved files

#### Scenario: An environment contract changes

- **WHEN** `src/platform/env.ts` changes and a new process checks the project
- **THEN** every file that reads the environment contract is evaluated again
