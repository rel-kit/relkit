# workspace-foundation Delta

## MODIFIED Requirements

### Requirement: Integrations are independently installable workspace packages

The workspace SHALL publish each integration — Redis, S3, Postgres,
agent adapters, Sentry and OTLP — as its own `@relkit/*`
package on the shared release version. Each SHALL own its exports, project reference, build, check and
test participation, public documentation, packed verification and maturity label. Integration
metadata SHALL live in `create-relkit`, not in a separate catalog package.

#### Scenario: Application installs only Redis

- **WHEN** it depends on `@relkit/redis`
- **THEN** package resolution and generated runtime output do not require S3, Sentry,
  OTLP, or their SDKs

#### Scenario: Application installs the catalog

- **WHEN** an application or tool needs the list of available integrations
- **THEN** it reads the metadata bundled with `create-relkit`, no `@relkit/integrations` package is
  installed, and selecting Redis uses `@relkit/redis` directly

### Requirement: Jobs packages preserve optional integrations and safe dependency direction

Core authoring/runtime contracts SHALL remain separate from the optional Inngest and Trigger implementations. Browser contracts SHALL import no server handlers, secrets, Effect or deployment SDKs. Task/job schema inference and legacy type exports SHALL resolve without cyclic jobs/functions implementation dependencies. All new exports/integrations SHALL participate in package metadata, declaration, packing and fixed release-cohort checks; no workflow/task-store package SHALL be introduced.

#### Scenario: Browser bundle is built

- **WHEN** a consumer imports generated jobs and client helpers
- **THEN** the bundle includes only safe contracts/helpers and no server/provider implementation

#### Scenario: App installs one provider

- **WHEN** an application uses only Inngest
- **THEN** core packages do not install the Trigger SDK
