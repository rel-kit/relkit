# Spec Delta

## ADDED Requirements

### Requirement: A check from cached results equals a clean check

A check that reuses results stored by an earlier process SHALL produce the same diagnostics, canonical
bytes, graph hash, activation fingerprint and generated outputs as a clean full check of the same source
state with an empty cache.

#### Scenario: Cached and clean results are compared

- **WHEN** a project is checked with a full cache, then with `--no-cache`
- **THEN** both runs report the same diagnostics and write byte-identical generated files

#### Scenario: A failed check is not stored

- **WHEN** a check ends with an error diagnostic
- **THEN** no whole-project result is stored for that state and the next run reports the error again
