## ADDED Requirements

### Requirement: Lowest supported Bun

RelKit SHALL support Bun 1.4.1 and later, and CI SHALL test the lowest supported version. On an older Bun an
application's server SHALL refuse to start with `RELKIT_BUN_VERSION_UNSUPPORTED`, naming the running version
and the version it needs.

#### Scenario: Start on an older Bun

- **WHEN** an application starts on Bun 1.3.10
- **THEN** it does not listen, and the error names Bun 1.3.10, Bun 1.4.1 and `bun upgrade`

#### Scenario: Doctor on an older Bun

- **WHEN** `relkit doctor` runs on Bun 1.3.10
- **THEN** it reports the Bun version as unsupported and does not report free ports as taken
