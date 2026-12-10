# cli-scaffolding Delta

## ADDED Requirements

### Requirement: Generated projects point coding agents at the installed docs

Unless `--no-agents` is passed, creation SHALL write `AGENTS.md` at the project root with exactly one block
between `<!-- relkit:start -->` and `<!-- relkit:end -->`, of at most ten lines. The block SHALL point at the
installed docs directory `node_modules/relkit/docs`, not at files in it, SHALL name the `check` command of the
selected package manager, and SHALL NOT be stored in template files. No tool-specific copy such as
`CLAUDE.md` SHALL be written.

#### Scenario: Every template gets the block once

- **WHEN** a project is created from `minimal`, `api`, `agent`, `fullstack` or `tasks`
- **THEN** its `AGENTS.md` holds the marked block exactly once and the result's file list names it

#### Scenario: The opt-out is passed

- **WHEN** a caller passes `--no-agents` to `create-relkit` or `relkit create`
- **THEN** no `AGENTS.md` is written and the creation preview does not list it

#### Scenario: Another package manager is selected

- **WHEN** a caller passes `--package-manager npm`
- **THEN** the block names `npm run check`

### Requirement: An existing AGENTS.md keeps its text

When the staged project already has an `AGENTS.md`, creation SHALL replace only the marked block, or append
the block when the file has none, and SHALL keep all other text byte for byte.

#### Scenario: The template already ships AGENTS.md

- **WHEN** the copied template contains an `AGENTS.md` with other text and an older marked block
- **THEN** only the marked block is replaced, and the other text is kept byte for byte

#### Scenario: The file has no marked block

- **WHEN** the copied template contains an `AGENTS.md` without the markers
- **THEN** the block is appended after a blank line

## MODIFIED Requirements

### Requirement: Supported non-interactive options

The generator SHALL resolve template `minimal|api|agent|fullstack|tasks`, install, Git, examples,
`AGENTS.md` (`--agents`/`--no-agents`), directory, empty-directory override, package manager, `--strict`
and JSON flags, and SHALL expose no
persistence, identity, jobs, cloud or deployment flags. `--jobs` and its Docker choices SHALL NOT
exist; a job service is added after creation with `relkit add`. `--cloud` and `--deploy` SHALL NOT
exist; the Docker image comes from `relkit docker`. Every valid combination SHALL be offered. A
combination without current CI readiness evidence for the running tool and runtime SHALL produce a
coded warning and continue, or, with `--strict`, SHALL be rejected before any file is written.

#### Scenario: Agent template without install is selected

- **WHEN** a caller uses `--template agent --no-install --json`
- **THEN** deterministic files are generated, installation is skipped, and the machine-readable
  result reports installation, checking and development next steps

#### Scenario: A removed jobs choice is passed

- **WHEN** a caller passes `--jobs inngest-docker`, `--jobs effect-mq-docker` or `--jobs trigger-docker`
- **THEN** creation stops with a usage error before any file is written

#### Scenario: A removed cloud or deploy option is passed

- **WHEN** a caller passes `--cloud` or `--deploy` with any value
- **THEN** creation stops with an unknown-option usage error before any file is written

#### Scenario: A combination misses the readiness gate

- **WHEN** a valid combination has failed, missing or stale CI readiness evidence for the running
  Bun or Node version
- **THEN** creation continues and prints a coded warning that names the combination and links to its
  docs page

#### Scenario: Strict mode refuses an untested combination

- **WHEN** `--strict` is set and the requested combination is untested
- **THEN** creation stops before writing any file, with a coded error that lists the tested
  combinations

#### Scenario: Interactive partial choices would permit a rejected tuple

- **WHEN** the developer has made some runtime-affecting choices interactively
- **THEN** later choices still offer every valid combination and mark untested ones, and only
  `--strict` limits them to tested combinations

#### Scenario: Default combination fails in CI

- **WHEN** the default minimal combination fails release readiness on any Tier 1 runtime
- **THEN** the release is blocked
