# Add a content service on Payload, with RelKit-owned tables

## Why

RelKit 1.0 has no content management. An application that needs editors to manage pages, posts or media
has to bolt a CMS on beside RelKit and then keep two schemas, two logins and two client libraries in step.

Payload 3 is the strongest code-first engine with an in-process API: drafts, versions, localisation, access
rules, hooks, uploads and a full admin. Two things stop it from fitting RelKit as it ships:

- Payload creates and migrates its own tables. RelKit's rule since 0.13 is one migration history per database
  service, owned by `relkit/database`.
- Its configuration, field vocabulary and client are Payload's own, so application code and frontends would
  import Payload directly.

RelKit already solved a similar problem once. `@relkit/better-auth` keeps a third-party config as the source
of truth, generates entities and one migration from it (`relkit auth generate`), fails `relkit check` when
they drift, and exposes the library through RelKit's own surface. This change applies that pattern to
Payload, with the differences `design.md` names: Better Auth is wired into Core by name, and this
integration is not.

The first draft of this change was reviewed against `main` at 1.0.0 and against the published
`payload@3.95.0` packages on 2026-12-10. `design.md` lists what was verified and what the review changed.

## What Changes

- **A spike decides go or no-go** before any package work (tasks phase 0). It creates Payload's tables from a
  RelKit migration, starts Payload 3.95.0 with `push: false`, and edits and publishes a document on Node 22,
  Node 24 and Bun. It also picks one of the two schema strategies of design decision 3. If Payload cannot
  run on tables that a `relkit/database` migration created, this change stops.
- Add **`@relkit/payload`**, a Labs integration package in `integrations/packages/payload`. It depends on the
  stable `payload@3.95.0` line. No application file imports `payload` or `@payloadcms/*`.
- Add **`defineCollection`, `defineGlobal` and `defineBlock`**, which take RelKit's `t.` field builders plus
  content builders (`t.richText()`, `t.slug()`, `t.list()`, `t.group()`, `t.blocks()`, `.localized()`), and
  `t.payload({ … })` as an escape hatch for any raw Payload field.
- Add **`defineContent({ collections, globals, media })`**, the content definition. It reads its connection
  from a `database` entry and its uploads from a `storage` entry of `defineApp`, builds Payload's config,
  and gives functions a typed accessor: `content.use(context).posts.find(…)`. Nothing is added to the
  function context and nothing changes in Core's context types.
- Add **generated content entities**. `relkit content generate` reads the tables Payload would create
  (`payload.db.rawTables`, without connecting) and writes `content.entities.ts` and one migration. Payload
  runs with `push: false` and its own migrations are never used. `relkit check` and `relkit dev` fail with
  `RELKIT_CONTENT_ENTITIES_STALE` when the collections changed and the generated files did not.
- Add **generated operations**: for each collection, ordinary RelKit function files (`find`, `get`, `create`,
  `update`, `publish`, `unpublish`, `delete`), the service file that lists them and their route files.
  Frontends call them with the existing `useRoute` and `useRouteMutation`; no new client API.
- Add **`relkit add content`**, which scaffolds the definition, a first collection, the media collection, the
  entities, the operations, the routes and, in a project with a Next.js web app, the admin host files.
- Add **the admin host**: `@relkit/payload/next` mounts Payload's admin in the application's Next.js app, signed
  in through the Better Auth session.
- Add **`@relkit/payload/react`** (`RichText`, `Blocks`, `useCmsPreview`) and **`@relkit/payload/admin`**
  (`defineCmsComponents`, admin hooks), and extend `relkit client pull` to write block components and their
  registry into a frontend.

Not in this change:

- Payload 4. It is in beta (`4.0.0-beta.13` on 2026-12-10) and the dependency policy allows only stable
  releases in user projects. It gets its own change after its stable release.
- A Payload database adapter on MikroORM. Payload keeps its Postgres adapter for queries; see design
  decision 3.
- A `content` key on the function context. It needs an extension point Core does not have; the accessor can
  become one when the feature is promoted.
- MySQL, SQLite and MongoDB entries. Payload has no MySQL adapter, and this change supports `postgres()` only.
- A RelKit-served admin. Payload's admin needs Next.js.
- Payload's GraphQL API, its jobs queue and scheduled publishing, an MCP surface for content, and React
  Native components.

## Capabilities

### New Capabilities

- `content-service`: content collections in RelKit's vocabulary, the Payload-backed definition and its
  accessor, generated content entities and their checks, generated operations, the admin host, uploads,
  components and their pull.

### Modified Capabilities

- `cli-scaffolding`: the add command surface gains `content`; the new `relkit content generate` command.
- `http-runtime`: the client contract carries a hash of the content components, and `relkit client pull`
  and `relkit client check` read it.

## Impact

- **New package:** `@relkit/payload` (Labs), with the entry points `.`, `./react`, `./admin` and `./next`.
- **Changed packages:** `@relkit/cli` (the `content` add kind, `relkit content generate`, the stale gate, the
  component pull, the client manifest's new field), `relkit` (diagnostic codes `RELKIT_CONTENT_*` in its
  catalog; one small addition to `relkit/database`, which one depends on the schema strategy the spike
  picks),
  `@relkit/client` (pulled component registry), `create-relkit` (the fullstack template's React moves from
  19.2.8 to a version Payload's admin accepts).
- **Runtimes:** the service runs where Payload runs. Payload 3.95.0 declares Node `^22.23.5 || ^24.22.3`;
  RelKit's own floor is Node 22.17.0. Payload does not support Bun upstream, so Bun is decided by the spike.
  An unsupported runtime fails `relkit check` with `RELKIT_CONTENT_RUNTIME`, as the `runtime-portability`
  capability requires of an integration that needs a runtime-specific client.
- **Database:** a second connection pool to the same Postgres database, opened by Payload inside the RelKit
  server. All DDL stays in RelKit's migration history.
- **Docs:** a new `build/content` section, the maturity table (Labs row), the generated CLI reference and
  error pages.
- **Tests:** generator mapping, stale gate, schema check, generated operations on Node 22 and Node 24 (and
  Bun if the spike passes), admin host smoke test, component pull.
- **Delivery:** one branch and one pull request for the whole change. Nothing merges before every task is
  verified on it.
