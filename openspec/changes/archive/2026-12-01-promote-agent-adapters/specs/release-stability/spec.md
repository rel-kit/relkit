## MODIFIED Requirements

### Requirement: Initial tier assignment

Core SHALL include functions, services, routes, schemas, env and config, events, jobs and schedules
with local and Postgres backends, cache, buckets, Drizzle, Better Auth, built-in telemetry, the
typed client, testing, the CLI, the Inspector, `relkit mcp`, agent declarations and tools, Bun and
Node LTS, and the Docker and Railway deploys. Every other feature SHALL start in Labs. A Labs feature
SHALL move to Core only when it is tested on every Tier 1 runtime and has a docs guide. A deploy
target SHALL move to Core only when its newcomer deploy test also passes in CI and the runtime and
packages it deploys are Core. The maturity table SHALL be the source of each feature's tier.

#### Scenario: Maturity table is published

- **WHEN** the docs site is built
- **THEN** a maturity page lists every feature with the tier the maturity table gives it

#### Scenario: A Labs feature is promoted

- **WHEN** a Labs feature meets the bar for Core
- **THEN** it moves to Core in one pull request that changes the maturity table, the package's
  maturity field, its `@experimental` tags and its docs badges

#### Scenario: A Labs target is promoted

- **WHEN** a Labs deploy target passes its newcomer deploy test in CI and the runtime and packages
  it deploys are Core
- **THEN** it moves to Core through an update to the maturity table

#### Scenario: A target that deploys a Labs runtime

- **WHEN** a deploy target passes its newcomer deploy test while the runtime it deploys is Labs
- **THEN** the target stays Labs and its docs page says what it waits for
