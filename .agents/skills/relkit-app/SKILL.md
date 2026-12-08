---
name: relkit-app
description: Build or extend a RelKit TypeScript backend using domain services, validated functions, routes, and tests. Use for RelKit application work, not framework internals or deploying the Docker image.
---

# Build a RelKit application

Work in the application's root, where `relkit.config.ts` and `package.json` live. If it is an
existing app, read its domains, routes, configuration, and tests before adding files. Keep its
installed RelKit version and conventions. For a new app, start with
`bunx create-relkit@latest <name> --template minimal|api|agent|fullstack|tasks`. The
creator warns about option combinations CI has not tested; `--strict` refuses them.

## Start from the request

For features, establish scope, expected behavior and acceptance criteria, then explain a short implementation/verification plan before editing. For bugs, establish expected versus actual behavior, attempt reproduction and trace the failing path; separate confirmed causes from hypotheses and explain the fix before editing. If reproduction is unavailable, say so. Discussion requests stay read-only; mixed requests apply those rules separately. An explicit implementation request authorizes proceeding after the plan without another approval prompt.

Before creating an app, establish database engine/driver or explicit no database and whether authentication is needed. Ask missing choices together before writes, reuse supplied/project decisions, and do not repeat onboarding for unrelated fixes. Resolve auth requiring persistence versus a no-database choice before scaffolding. Use supported create/add commands rather than inventing flags.

Suggest only task-relevant optional modules, explain their benefit, and ask for a selection before adding an unrequested capability. For capabilities already requested, resolve only missing provider/configuration decisions. Check installed help/types; explain unsupported choices before editing.

Default to backend work without unsolicited pages, app.js, assets.css or demo interfaces. Preserve explicit fullstack requests, existing frontend files and the Inspector. Give users/orders separate validated resource contracts with applicable authorization; do not expose a generic public table dispatcher. Infrastructure services and private tables need no endpoint; preserve intentional auth protocol handlers and shared internal helpers.

Inspection is optional: generated apps omit it. `inspector: { enabled: true }` starts only
the development bridge (`127.0.0.1:0`, configured with `inspector.connection.host/port`).
Install and launch `@relkit/inspector` separately for its UI and history; its own `--port`
defaults to `3210`. Keep dev and Inspector as separate scripts/processes. Preserve existing
`.relkit/observability` history, private connection files and business data. Production
builds exclude rich inspection even when development enables it.

## Design domain ownership

Before scaffolding business behavior, identify its owning domain. For multi-capability work,
include a compact ownership map in the implementation plan: service name, owned rules/state,
public operations/events, dependencies, and any transaction spanning capabilities. Proceed
with authorized implementation after the plan; this adds no approval gate.

A service owns one cohesive business responsibility and its invariants. Separate capabilities
with distinct rules, lifecycles, or public contracts. Keep related entities together when
they share those rules; do not create a service per table, endpoint, or noun. Shared auth,
database, tenant ID, or deployment does not make the whole application one domain. Avoid a
product-named catch-all containing unrelated capabilities.

For example, orders can own order acceptance/lifecycle, pricing its quote/discount rules,
and notifications delivery/deduplication. Orders calls the pricing public `service.ts`
contract; notifications can react to an orders-owned event. Routes target the owning service,
and each function/event belongs to exactly one domain. Read the generated application's
`.agents/skills/relkit/references/domain-apis.md` for collaboration examples when available.

Reuse an existing owner for a small feature; do not reorganize unrelated code. Name the
owner of cross-domain invariants and explain the atomic boundary. Each invocation is one
transaction per database: a nested function call joins it in a savepoint, a declared error
rolls its writes back, and `transaction: "per-call"` commits each write instead. Events and
jobs leave after the commit (held sends are at most once); a second database never shares the
transaction. Keep tightly coupled invariants with one owner. Keep one shared database/auth
service and migration history. Moving operations between domains is a redesign requiring ID/durable-contract and
caller review, not an identity-preserving grouped/flat layout migration.

## Put behavior in the right place

- `src/services/<domain>/` owns one business area. Keep functions, specialized service
  schemas, events, tasks, jobs, agents, tools, channels, helpers, and assets together.
- `src/services/<domain>/service.ts` selects public functions, events, tasks, and jobs. It does not
  automatically expose HTTP endpoints or authorize callers.
- A function owns validated input, business behavior, output, and declared domain errors.
  Keep rules needed by every caller in the function, not only in a route or middleware.
- `src/routes/**/route.ts` maps a URL and HTTP method to a public service operation. Keep
  transport concerns such as request mapping, status, and headers there.
- Name the services the app connects to in `relkit.config.ts` under `defineApp`'s `database`
  (`postgres()` from `@relkit/postgres`, `sqlite()` from `relkit/database`), `cache`
  (`redis()`), `storage` (`s3()`) and `providers` (job services such as `inngest()`, models
  such as `langchainModel()`), each an object of named entries: `database: { default: postgres() }`.
  The entry `default` reads `DATABASE_URL`, `REDIS_URL` or `S3_*`; another key reads
  `<KEY>_` names first, then the plain ones. A Postgres entry also runs jobs, schedules and
  durable events; `redis()` also serves channels and agent state. A feature uses the entry
  `default` of its kind, or the only one, and names another with `connection` (agents: `state`).
  The key is where RelKit stores jobs, deliveries and threads, so keep it when editing.
- Put environment contracts and explicitly imported configuration fragments in `src/platform`.
  Platform cannot depend on services or Routes; cross-service and route imports must use the
  other service's `service.ts`. Helpers are ordinary modules and do not invent a service.

Flat `src/<domain>/service.ts` apps remain supported. Add preserves their layout; empty
projects default to grouped. Do not mix layouts, nest service boundaries, or create an
aggregate `src/services/service.ts`. Database and auth use the same selected service root
and remain singletons. Entities are `defineEntity` files at
`src/services/database/entities/<name>.entity.ts`, registered by name in `defineDatabase`
from `relkit/database`; add or replace repository methods with `extend` (the service-level
`extend` for generated auth entities). Never install or import MikroORM, which RelKit carries.
Application descriptors remain plain TypeScript; Effect imports are not required.

For an optional move, preview `bun run relkit migrate layout`, review conflicts, then use
`--write`. Guarded restoration uses `--rollback <receipt>`. Keep IDs, exposure, durable
versions, and `connection` names stable. After either operation, run check, typecheck, and
`bun run relkit dev --prepare` before `bun run dev`. Keep the private migration record that `--rollback` reads.

Use the public `@relkit/app/*` authoring paths and documented optional integrations.
Native model/graph execution uses `@relkit/langchain` and its selected SDK peers; generic
agent declarations remain SDK-free. Keep generic and database tests on `@relkit/testing`,
which opens each database service on a test database (in-memory SQLite for `sqlite()`, an
embedded Postgres for `postgres()`; `createTestDatabase(service, { kind })` for one service),
and auth tests on `@relkit/testing/better-auth`.
Native agent helpers come from `@relkit/langchain/testing`. Install only selected peers
and use the project manager shown by its manifest rather than inferring it from a runner. Do not
import RelKit compiler/runtime internals or edit `.relkit/generated` or `.relkit/build`.
Use `bun run relkit add --help` for available scaffolding commands, then inspect the files
created; do not create a second service for an existing domain.

## Verify the change

Compare actual services and route targets with the ownership map. Each capability needs real
operations under its owner, public cross-service imports, and owner-local rules; empty facade
services around a catch-all implementation do not satisfy the design. Explain intentional
merges/splits and test cross-domain consistency/failure behavior. Graph validity alone does
not establish domain cohesion.

Review the diff and run focused checks after logical changes. Before completion, run applicable check, typecheck, build, unit/integration and existing relevant end-to-end coverage, using scripts present in package.json:

```sh
bun run check
bun run typecheck
bun run test
bun run build
```

Development and production use the same connections. When the config has `database`,
`cache` or `storage` entries, run `bun run relkit docker`, then `docker compose up -d`, before
`bun run dev`: it writes `compose.yaml` (Postgres, Redis, MinIO) and their values in
`.env.local`. A missing store variable stops the start with `RELKIT_PROVIDER_ENV_MISSING`; a
feature without its store fails `relkit check` with `RELKIT_APP_STORE_REQUIRED`. Tests need no
services: `createTestApplication(config, { resourceProviders: "fake" })` uses fakes and test databases.

Exercise a changed endpoint against `bun run dev` and check its actual status and response.
Test success and relevant failure paths, including invalid input and unauthorized access.
For protected data, derive the owner from the authenticated session and enforce ownership in
the domain operation; never accept a submitted owner ID as authority.
For protected streams, check the session and ownership inside the function as well.
Exercise an authorized stream through real HTTP until its completion event, then
check foreign user/tenant denial and cancellation cleanup. An in-memory invocation
alone does not verify the generated server's request context or iterator lifetime.

Replay the original bug through its failing boundary. A direct function test alone does not verify an HTTP route or complete flow; test valid/invalid input and denied/allowed access where applicable. Use backend/API verification without adding a frontend for testing. Report the change, exact checks/results, and failed/skipped/blocked verification; do not claim full completion from partial checks. Stop test-owned servers and clients.

`bun run relkit add database --driver sqlite|postgres|mysql|mongo` scaffolds the `database` entry, an entity, the service and the scripts. Each database service keeps one tracked history at `src/services/database/migrations`, shared by auth and business entities. After an entity change, set the environment, run `bun run db:generate` (`relkit db migrate create`), review the migration, then explicitly run `bun run db:migrate` (`relkit db migrate up`); `down`, `status --check` and `create --initial` (adopt existing tables) take `--database <service>`. A server with a pending migration is not ready (`RELKIT_DB_MIGRATION_PENDING`); in production run the build's `node server/migrate.js` before traffic, while `server/start.js` migrates `sqlite()` entries itself. Auth tables are generated: `relkit add auth`, then `relkit auth generate` after any `better-auth.ts` edit, `relkit add auth <plugin>` and `relkit remove auth <plugin>`; never edit `entities/auth.entities.ts` (`RELKIT_AUTH_ENTITIES_STALE` reports drift). Scaffolding opens no database and applies no SQL. Preserve existing entities/history/data; do not split histories by business service or reset migration logs. On `mysql()` (`@relkit/mysql`, `MYSQL_URL`) an `upsert` must not set another unique column in `create` and a failed migration keeps its earlier statements ([MySQL guide](https://relkit.dev/docs/modules/database/mysql)). On `mongo()` (`@relkit/mongodb`, `MONGO_URL`, a replica set) entities take `t.id("objectId")`, migrations are written by hand from the blank file `create` writes, a failed write fails the whole invocation with `RELKIT_DB_TRANSACTION_ABORTED` (no savepoints; use `transaction: "per-call"` to go on), and `database.query` and Better Auth need SQL ([MongoDB guide](https://relkit.dev/docs/modules/database/mongodb)). Vector search runs on `postgres()` and `mongo()`: `t.vector(n)`, a `{ on, type: "vector", distance, filterBy }` index and `findNearest`, whose rows carry `distance`, lower is closer, on Postgres and `score`, higher is closer, on MongoDB, where `where` may use only `filterBy` fields ([vector search guide](https://relkit.dev/docs/modules/database/vector-search)).

Follow the [Orders tutorial](https://relkit.dev/docs/start/create-an-app) for a
continuous first app, [Service](https://relkit.dev/docs/service) for code placement,
and [HTTP routes](https://relkit.dev/docs/http) for transport behavior. Use the
[API reference](https://relkit.dev/docs/api/app) for exact signatures. If the
installed version differs from the published docs, inspect its CLI help and package types.
