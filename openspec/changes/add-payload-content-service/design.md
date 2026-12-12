# Design: a content service on Payload, with RelKit-owned tables

Everything named `@relkit/payload`, `relkit content …` and `RELKIT_CONTENT_*` is new in this change. The
RelKit APIs it builds on were read at `main` `5cfeb9bd` (1.0.0). The Payload APIs it calls were read in the
published `payload@3.95.0` packages. Nothing in this design has been run; phase 0 exists to run it.

## Context: what was verified, and where

| Fact                                                                                                                                                                                                 | Where                                                                                                   |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| `relkit/database` runs on MikroORM and no entry point hands out the ORM                                                                                                                              | `CHANGELOG.md` 0.13.0, 0.14.0                                                                           |
| The Better Auth bridge: generated entities with a hash header, one migration that is never applied, a stale gate in `check` and `dev`                                                                | `packages/cli/src/auth/*`, `openspec/specs/auth-entities/spec.md`                                       |
| That gate loads Better Auth in a plain child process, outside the check sandbox                                                                                                                      | `packages/cli/src/auth/auth-stale-gate.ts`, `packages/cli/src/commands/auth.ts`                         |
| Better Auth is wired into Core and the CLI by name; it is not an extension mechanism                                                                                                                 | `packages/cli/src/compiler/context-registry.ts`, `normalize-graph-services.ts`                          |
| The function context is a closed interface with `database`, `auth`, `constants`, `prompts`                                                                                                           | `packages/relkit/src/functions/function-context.types.ts`                                               |
| The compiler discovers descriptors from module exports; a service member must resolve to one                                                                                                         | `packages/cli/src/compiler/discovery/*`, `normalize-domain-members.ts`                                  |
| `defineApp` entries are `database`, `cache`, `storage`, `providers`                                                                                                                                  | `packages/relkit/src/app/app-entry-stores.ts`                                                           |
| A `storage` entry keyed `media` reads `MEDIA_S3_*`, then `S3_*`; `postgres()` reads `DATABASE_URL` for `default`                                                                                     | `integrations/packages/s3/src/s3.ts`, `integrations/packages/postgres/src/providers.ts`                 |
| A package can resolve an entry's settings with `resolveProviderConnection`, given the environment values                                                                                             | `packages/relkit/src/provider/binding-resolution.ts`                                                    |
| `t.decimal()` is `numeric(10,0)`, `t.string()` is `varchar(255)`, `t.enum` is `text` with a check, `t.datetime()` is `timestamptz`; no database `now` default; index and foreign-key names are fixed | `packages/relkit/src/database/fields.ts`, `entity-metadata.ts`, the Postgres contract fixture migration |
| Generated migrations leave some tables alone (`skipTables`)                                                                                                                                          | `packages/relkit/src/database/migration-runner.ts`                                                      |
| A migration may run raw SQL (`addSql`)                                                                                                                                                               | `apps/docs/content/docs/api/database/migration.mdx`                                                     |
| An access rule is `{ roles?, permissions?, allow? }`; only runtime-handle calls are `system` callers                                                                                                 | `packages/relkit/src/contracts/access.types.ts`, `packages/relkit/src/engine/access.ts`                 |
| A raw route mounts a handler per method; `ALL` is reserved for Better Auth                                                                                                                           | `packages/cli/src/compiler/normalize-route-file.ts`                                                     |
| The client manifest is a fixed schema                                                                                                                                                                | `packages/cli/src/client-generator/generate-public-manifest.ts`                                         |
| A new integration starts in Labs, from an approved OpenSpec change                                                                                                                                   | `apps/docs/content/docs/maturity.mdx`                                                                   |
| User projects depend only on stable releases                                                                                                                                                         | `docs/dependencies.md`                                                                                  |
| The fullstack template runs Next.js 16.4.5 and React 19.2.8 from `web/`                                                                                                                              | `templates/default/v1/fullstack/package.json`                                                           |
| `payload@3.95.0` is `latest`; `4.0.0-beta.13` is `beta`                                                                                                                                              | npm registry, 2026-12-10                                                                                |
| Payload declares Node `^22.23.5 \|\| ^24.22.3 \|\| >=26.13.1` and no Bun; its docs do not guarantee other runtimes                                                                                   | npm registry, `docs/local-api/outside-nextjs.mdx`                                                       |
| `getPayload({ config, disableDBConnect: true, disableOnInit: true })` fills `payload.db.rawTables` in `init`, before any connection                                                                  | `payload/dist/index.js`, `@payloadcms/drizzle/dist/postgres/init.js`                                    |
| `RawColumn.type` is one of boolean, geometry, jsonb, numeric, serial, text, varchar, enum, integer, timestamp, uuid, vector, halfvec, sparsevec, bit                                                 | `@payloadcms/drizzle/dist/types.d.ts`                                                                   |
| With `push: false` and no `prodMigrations`, Payload creates and alters nothing, in any `NODE_ENV`                                                                                                    | `@payloadcms/db-postgres/dist/connect.js`                                                               |
| Payload's queries cast to no enum type, so text columns serve reads and writes                                                                                                                       | `@payloadcms/drizzle/dist`                                                                              |
| Payload's REST layer is a fetch handler: `handleEndpoints({ basePath, config, request })`                                                                                                            | `payload/dist/utilities/handleEndpoints.d.ts`                                                           |
| An auth strategy receives `{ headers, payload, … }` and returns `{ user }`; `disableLocalStrategy` adds no auth columns                                                                              | `payload/dist/auth/types.d.ts`, `getAuthFields.js`                                                      |
| An unauthenticated `/admin` redirects to `/admin/login`; no documented option points it elsewhere                                                                                                    | `@payloadcms/next/dist/utilities/handleAuthRedirect.js`                                                 |
| React peers are on `@payloadcms/ui`: `~19.2.9 \|\| ^19.3.1`; `@payloadcms/next` accepts Next `>=16.4.5 <17`                                                                                          | npm registry                                                                                            |
| `@payloadcms/storage-s3` sets a key prefix per collection                                                                                                                                            | `@payloadcms/plugin-cloud-storage` types                                                                |

## Decisions by the owner

Taken on 2026-12-10, after the review:

1. The change covers the whole draft: the service, the admin host, and the components with their pull.
2. Functions reach content through an accessor. Core's function context does not change.
3. One branch and one pull request. Nothing merges before every task of every phase is verified on it.

## Decisions

### 1. A Labs integration package, pinned to one stable Payload version

`@relkit/payload` lives in `integrations/packages/payload`, beside `@relkit/redis` and `@relkit/s3`, with
`"maturity": "labs"` and the `relkit.integration` manifest the other integrations carry. Every
`@payloadcms/*` package pins `payload` to one exact version, so the manifest names one:

```json
{
  "relkit": {
    "maturity": "labs",
    "integration": {
      "id": "payload",
      "exports": { "authoring": ["."] },
      "dependencies": [
        {
          "package": "payload",
          "supportedRange": "3.95.0",
          "installSection": "dependencies",
          "capabilities": ["content"],
          "phases": ["check", "build", "runtime"]
        },
        {
          "package": "@payloadcms/db-postgres",
          "supportedRange": "3.95.0",
          "installSection": "dependencies",
          "capabilities": ["content"],
          "phases": ["build", "runtime"]
        }
      ]
    }
  }
}
```

A Payload upgrade is an ordinary RelKit release that moves the pin, regenerates the fixture entities and
runs the suite. Payload 4 is a separate change after its stable release.

### 2. Payload runs inside the RelKit server; the admin runs in the Next.js app

Two Payload instances share one database:

- **In the RelKit server**, created lazily on first use, for the accessor and the generated operations.
- **In the Next.js app**, for the admin UI, because Payload's admin is a set of React Server Components that
  only `@payloadcms/next` can host.

Both read the same collection definitions and both run with the same safety settings, built by the package
and never written by the application:

| Setting                                        | Why                                                                  |
| ---------------------------------------------- | -------------------------------------------------------------------- |
| `push: false`, no `prodMigrations`             | Payload never creates or alters a table                              |
| `disableCreateDatabase: true`, no `extensions` | Payload never creates a database or an extension                     |
| `typescript.autoGenerate: false`               | No `payload-types.ts` written from the RelKit server in development  |
| jobs `autoRun` off                             | Payload's queue is out of scope, and two instances would both run it |
| `PAYLOAD_DROP_DATABASE` set                    | Start fails with `RELKIT_CONTENT_DATABASE`; RelKit owns the schema   |

The package's root entry imports nothing from `payload` at module scope: `relkit check` evaluates
application modules in a sandbox that blocks sockets and gives each module 10 seconds, and
`@relkit/better-auth` already loads its library with `await import(…)` in the runtime path for that reason.

Runtimes: Node 22 (from 22.23.5) and Node 24 (from 24.22.3) are supported. Payload does not support Bun, so
Bun is supported only if phase 0 passes on it. On any other runtime `relkit check` fails with
`RELKIT_CONTENT_RUNTIME`, naming the runtime and the ones that work, as `runtime-portability` requires.

### 3. RelKit owns the tables; Payload keeps its own queries

Payload's Postgres adapter runs every content query, through its own pool. Every table is created and
altered by a migration in the database service's one history.

`relkit content generate` does for Payload what `relkit auth generate` does for Better Auth:

1. Build the Payload config from the collections, in a CLI worker (a child process, as the auth worker is).
2. `getPayload({ config, disableDBConnect: true, disableOnInit: true })`, then read `payload.db.rawTables`.
3. Render `src/services/database/entities/content.entities.ts`, with a "generated, do not edit" header and
   a hash line. It exports `contentEntities`.
4. Create one migration. Never apply it.

Where the migration's DDL comes from is the one thing the first draft got wrong, and phase 0 picks between
two strategies. The draft assumed RelKit's field builders can reproduce Payload's tables. They cannot today:

| Payload column                              | Closest builder                 | Difference                                           |
| ------------------------------------------- | ------------------------------- | ---------------------------------------------------- |
| `numeric` (every `number` field)            | `t.decimal()`                   | `numeric(10,0)`: fractions are lost                  |
| `varchar` (unbounded)                       | `t.string()`                    | `varchar(255)`; `t.text()` fits                      |
| native enum `enum_posts_status`             | `t.enum([...])`                 | `text` with a check constraint; sorts alphabetically |
| `timestamp(3) with time zone`, `defaultNow` | `t.datetime()`                  | `timestamptz`, no database default                   |
| named indexes and foreign keys              | `indexes`, `uniques`, relations | names are fixed by RelKit                            |

**Strategy A: the entities drive the DDL.** The migration is the ordinary diff of the generated entities.
It needs two additions to `relkit/database` (precision and scale on `t.decimal`, a database `now` default)
and accepts text for enums. Every other difference must be shown harmless in phase 0.

**Strategy B: the migration carries Payload's own DDL.** The generator asks Payload's adapter for the SQL
that takes the previous table description to the current one, offline, the way `payload migrate:create`
does, and writes it into a RelKit `Migration` with `addSql`. The description it diffed against is kept
beside the entities as `content.snapshot.json`. The tables are exact. The generated entities are read
models, and `relkit db migrate create` leaves their tables out of its diff, as it already leaves RelKit's
jobs tables out. That needs one addition to `relkit/database`: a way to mark entities as migrated elsewhere.

Both keep the rule: one migration history, written by RelKit, applied by `relkit db migrate up`. Phase 0
runs both and records the choice under "Spike result". The spec is worded so either satisfies it.

Entity column rules, one builder per raw type, for both strategies:

| `RawColumn.type`                                    | Field builder          | Notes                                         |
| --------------------------------------------------- | ---------------------- | --------------------------------------------- |
| `serial` primary key                                | `t.id()`               |                                               |
| `uuid` primary key                                  | `t.id("uuid")`         | when the service sets `idType: "uuid"`        |
| `varchar`, `text`                                   | `t.text()`             |                                               |
| `integer`                                           | `t.integer()`          |                                               |
| `numeric`                                           | `t.decimal()`          | read as a string                              |
| `boolean`                                           | `t.boolean()`          |                                               |
| `jsonb`                                             | `t.json()`             | rich text, JSON fields, blocks                |
| `timestamp`                                         | `t.datetime()`         |                                               |
| `uuid`                                              | `t.uuid()`             |                                               |
| `enum`                                              | `t.enum([...options])` | the shared `_locales` enum included           |
| `geometry`, `vector`, `halfvec`, `sparsevec`, `bit` | none                   | fails with `RELKIT_CONTENT_FIELD_UNSUPPORTED` |

`notNull: false` becomes `.nullable()`. `reference` becomes a relation. Table and column names are pinned
with `table`, `columns: "preserve"` and `.column(name)`. Payload's side tables (`_locales`, `_rels`, `_v`,
`_texts`, `_numbers`) and its internal tables (`payload_preferences`, `payload_locked_documents`,
`payload_kv`, and their `_rels`) are generated like any other.

```ts
// src/services/database/entities/content.entities.ts
// Generated by `relkit content generate` from src/services/content. Do not edit.
// relkit-content-schema: 9f2c41aa
import { defineEntity } from "relkit/database";

export const ContentMedia = defineEntity(
  "ContentMedia",
  (t) => ({
    id: t.id(),
    alt: t.text(),
    url: t.text().nullable(),
    filename: t.text().nullable(),
    mime_type: t.text().nullable(),
    filesize: t.decimal().nullable(),
    updated_at: t.datetime(),
    created_at: t.datetime(),
  }),
  { table: "media", columns: "preserve", uniques: [["filename"]] },
);

export const ContentPosts = defineEntity(
  "ContentPosts",
  (t) => ({
    id: t.id(),
    slug: t.text().nullable(),
    body: t.json().nullable(),
    cover: () =>
      t.belongsTo(ContentMedia, { nullable: true, column: "cover_id", onDelete: "set null" }),
    _status: t.enum(["draft", "published"]).default("draft"),
    updated_at: t.datetime(),
    created_at: t.datetime(),
  }),
  { table: "posts", columns: "preserve", uniques: [["slug"]] },
);

// posts_locales (the localised `title`), _posts_v (versions), payload_* tables …

export const contentEntities = { contentPosts: ContentPosts, contentMedia: ContentMedia /* … */ };
```

The developer registers them once, as with auth:

```ts
// src/services/database/service.ts
import { defineDatabase } from "relkit/database";
import { authEntities } from "./entities/auth.entities.js";
import { contentEntities } from "./entities/content.entities.js";
import { Order } from "./entities/order.entity.js";

export default defineDatabase({ entities: { ...authEntities, ...contentEntities, orders: Order } });
```

Rules that follow:

- **Writes go through Payload.** Its hooks, versions and access rules run only there. The generated
  entities are for reads, joins with application entities and `queryBuilder`.
- **Stale gate.** `relkit check` and `relkit dev` hash the collection definitions and the pinned Payload
  version, and compare with the hash line of the generated files. A mismatch fails with
  `RELKIT_CONTENT_ENTITIES_STALE` and names `relkit content generate`. The definitions are plain data the
  check has already evaluated, so the gate does not load Payload. This is new code: the Better Auth gate
  loads its library in a worker.
- **Schema check.** When the content service first starts Payload, it compares the tables it expects with
  the database and fails with `RELKIT_CONTENT_SCHEMA_MISMATCH`, naming each missing table or column.
- **Postgres only.** A definition whose `database` entry is not `postgres()` fails the check with
  `RELKIT_CONTENT_DATABASE`.

### 4. Collections are written with RelKit's field builders

`defineCollection(name, fields, options)` has the signature of `defineEntity`. It returns plain data; the
package turns it into Payload's `CollectionConfig`. A field is required unless it is `.nullable()`.

```ts
// src/services/content/collections/post.collection.ts
import { defineCollection } from "@relkit/payload";
import { Media } from "./media.collection.js";

export const Post = defineCollection(
  "Post",
  (t) => ({
    title: t.string().localized(),
    slug: t.slug({ from: "title" }).unique(),
    excerpt: t.text().nullable(),
    body: t.richText(),
    cover: () => t.belongsTo(Media, { nullable: true }),
    tags: t.list(t.string()),
    kind: t.enum(["news", "guide"]).default("news"),
  }),
  {
    drafts: true,
    versions: 20,
    access: { read: "published", write: { roles: ["editor", "admin"] } },
    admin: { titleField: "title" },
  },
);
```

```ts
// src/services/content/collections/media.collection.ts
import { defineCollection } from "@relkit/payload";

export const Media = defineCollection("Media", (t) => ({ alt: t.string() }), {
  upload: { accept: ["image/*"] },
});
```

```ts
// src/services/content/collections/settings.global.ts
import { defineGlobal } from "@relkit/payload";

export const Settings = defineGlobal("Settings", (t) => ({
  siteName: t.string(),
  footer: t.richText().nullable(),
}));
```

Builder to Payload field:

| Builder                                   | Payload field                                                | New in this change |
| ----------------------------------------- | ------------------------------------------------------------ | ------------------ |
| `t.string()`, `t.text()`                  | `text`, `textarea`                                           |                    |
| `t.integer()`, `t.float()`, `t.decimal()` | `number`                                                     |                    |
| `t.boolean()`                             | `checkbox`                                                   |                    |
| `t.date()`, `t.datetime()`                | `date`                                                       |                    |
| `t.enum([...])`                           | `select`                                                     |                    |
| `t.json()`                                | `json`                                                       |                    |
| `() => t.belongsTo(C)`                    | `relationship`, or `upload` when `C` is an upload collection |                    |
| `() => t.hasMany(C, "inverse")`           | `join`                                                       |                    |
| `t.richText({ blocks? })`                 | `richText` (Lexical)                                         | yes                |
| `t.slug({ from })`                        | `text` with a `beforeValidate` hook                          | yes                |
| `t.list(inner)`                           | `array`, or `hasMany` on text and number                     | yes                |
| `t.group(fields)`                         | `group`                                                      | yes                |
| `t.blocks([...])`                         | `blocks`                                                     | yes                |
| `.localized()`                            | `localized: true`                                            | yes                |
| `.component(name)`                        | `admin.components`                                           | yes, decision 9    |
| `t.payload({ … })`                        | the object, unchanged                                        | yes                |

`t.id()` and `...t.timestamps()` are not written in a collection: Payload adds `id`, `createdAt` and
`updatedAt`. Using them is a type error that says so.

Collection options: `drafts`, `versions`, `upload`, `access`, `admin`, `hooks`, `preview`, `operations`.

`access` has two keys, `read` and `write`. RelKit's `AccessRule` is `{ roles?, permissions?, allow? }` and
has no word for "anyone" or "signed in", so content adds three:

| Value                     | Meaning                                                                | Function `access` rule                                    | Payload access                                 |
| ------------------------- | ---------------------------------------------------------------------- | --------------------------------------------------------- | ---------------------------------------------- |
| `"public"` (read only)    | anyone, drafts included                                                | none                                                      | `true`                                         |
| `"published"` (read only) | anyone reads published documents; callers who pass `write` read drafts | none                                                      | a `_status` filter for callers without `write` |
| `"authenticated"`         | any signed-in user                                                     | `{ allow: ({ principal }) => principal.kind === "user" }` | the caller is a user                           |
| an `AccessRule`           | as in functions                                                        | the rule                                                  | the rule, decided for the same caller          |

A collection with no `access` gets `read: "published"` and `write: "authenticated"`. `hooks` are Payload's
hooks and run wherever Payload runs.

`t.payload` keeps every Payload feature reachable without a builder for each:

```ts
location: t.payload({ name: "location", type: "point" }),
```

### 5. The content definition reads `defineApp`, and functions use its accessor

```ts
// relkit.config.ts
import { defineApp } from "relkit/config";
import { postgres } from "@relkit/postgres";
import { s3 } from "@relkit/s3";
import env from "@app/platform/env.js";

export default defineApp({
  env,
  database: { default: postgres() }, // DATABASE_URL
  storage: { media: s3() }, // MEDIA_S3_*, then S3_*
});
```

```ts
// src/services/content/content.ts
import { defineContent } from "@relkit/payload";
import { Post } from "./collections/post.collection.js";
import { Media } from "./collections/media.collection.js";
import { Settings } from "./collections/settings.global.js";

export default defineContent({
  collections: { posts: Post, media: Media },
  globals: { settings: Settings },
  media: "media", // the `storage` entry uploads go to
  locales: ["en", "ar"],
});
```

The first draft called this `definePayloadService` and made it the default export of `service.ts`. That
cannot work: the compiler accepts only descriptors it knows as a service, and members must be exported
function descriptors. So the definition is plain data in `content.ts`, and `service.ts` is an ordinary
`defineService` (decision 6).

No key is added to `defineApp`. `database` defaults to `"default"`. The package resolves the entry's
connection and the storage entry's settings with `resolveProviderConnection` from `relkit/provider`, from
the application's environment; no new Core API. `PAYLOAD_SECRET` is added to the application's `defineEnv`
as `env.secret()` by `relkit add content`, with a blank line in `.env.example`, as `add auth` does for
`BETTER_AUTH_SECRET`. No value is ever generated.

Functions reach content through the definition's accessor. `use(context)` runs as the invocation's caller,
so the collection's access rules apply:

```ts
// src/services/newsletter/functions/send-digest.function.ts
import { defineFunction } from "relkit/functions";
import { z } from "zod";
import content from "@app/services/content/content.js";

export default defineFunction({
  input: z.object({ locale: z.enum(["en", "ar"]) }),
  output: z.object({ sent: z.number() }),
  handler: async ({ locale }, context) => {
    const cms = content.use(context);
    const latest = await cms.posts.find({
      where: { kind: "news" },
      orderBy: { createdAt: "desc" },
      perPage: 5,
      locale,
    });
    const settings = await cms.globals.settings.get({ locale });
    // sendDigest is the application's own mailer, not part of this change
    return { sent: await sendDigest(settings.siteName, latest.rows) };
  },
});
```

`cms.<collection>` has `find`, `get`, `create`, `update`, `publish`, `unpublish` and `delete`. `find`
returns RelKit's `Page` (`rows`, `total`, `page`, `perPage`, `lastPage`, `nextPage`), converted from
Payload's. `where` takes the operators of `relkit/database` and is translated to Payload's.

The caller comes from `context.auth` when the application has Better Auth, and is anonymous otherwise.
Every Local API call passes `overrideAccess: false` and that caller.

`content.system()` returns the same surface without access rules, for jobs, scripts and startup code. It is
explicit because RelKit treats only runtime-handle calls as `system` callers; a job is not one.

The typed accessor needs no generated types: it is typed from the `collections` the definition was given.
A `content` key on the context would need an extension point in Core's context registry; the owner chose
not to add one in this change.

Reading through entities stays available where SQL is the point:

```ts
const perKind = await queryBuilder(context.database, ContentPosts)
  .select({ kind: "kind", posts: count() })
  .where({ _status: "published" })
  .groupBy("kind")
  .all();
```

### 6. Each collection gets ordinary function files and routes

`relkit content generate` writes one function file per collection and per global. Each export is a
`defineFunction` descriptor with a literal `id`, so it is discovered like a hand-written one and appears in
the graph, OpenAPI, the Inspector and the typed client.

```ts
// src/services/content/functions/posts.functions.ts
// Generated by `relkit content generate`. Do not edit.
// relkit-content-schema: 9f2c41aa
import { defineFunction } from "relkit/functions";
import content from "@app/services/content/content.js";

export const findPosts = defineFunction({
  id: "content.find-posts",
  ...content.operation("posts", "find"),
});
export const getPost = defineFunction({
  id: "content.get-post",
  ...content.operation("posts", "get"),
});
export const createPost = defineFunction({
  id: "content.create-post",
  ...content.operation("posts", "create"),
});
// updatePost, publishPost, unpublishPost, deletePost
```

`content.operation(collection, name)` returns the function's `input` and `output` schemas, built from the
collection's fields, its `access` rule from decision 4, and a handler that calls `content.use(context)`.
It loads nothing from `payload` until the handler runs.

```ts
// src/services/content/functions/index.ts
// Generated by `relkit content generate`. Do not edit.
import { findPosts, getPost, createPost /* … */ } from "./posts.functions.js";
import { getSettings, updateSettings } from "./settings.functions.js";
import { session } from "./session.functions.js";

export const contentFunctions = {
  findPosts,
  getPost,
  createPost,
  getSettings,
  updateSettings,
  session,
};
```

```ts
// src/services/content/service.ts — written once by `relkit add content`, then the developer's
import { defineService } from "relkit/services";
import { contentFunctions } from "./functions/index.js";

export default defineService({ functions: { ...contentFunctions } });
```

The service file is the developer's, so hand-written functions can sit beside the generated ones. Whether
the compiler resolves spread members is verified in task 3.3; if it does not, `service.ts` is generated
too and names each member.

| Function id              | Client property             | Route                                | Access                  |
| ------------------------ | --------------------------- | ------------------------------------ | ----------------------- |
| `content.find-posts`     | `api.content.findPosts`     | `GET /content/posts`                 | the collection's `read` |
| `content.get-post`       | `api.content.getPost`       | `GET /content/posts/[id]`            | `read`                  |
| `content.create-post`    | `api.content.createPost`    | `POST /content/posts`                | `write`                 |
| `content.update-post`    | `api.content.updatePost`    | `PATCH /content/posts/[id]`          | `write`                 |
| `content.publish-post`   | `api.content.publishPost`   | `POST /content/posts/[id]/publish`   | `write`                 |
| `content.unpublish-post` | `api.content.unpublishPost` | `POST /content/posts/[id]/unpublish` | `write`                 |
| `content.delete-post`    | `api.content.deletePost`    | `DELETE /content/posts/[id]`         | `write`                 |

A global `settings` gets `content.get-settings` and `content.update-settings`.

The route files are generated one-liners on RelKit's existing route API. Generated route files are new in
RelKit; they carry the same header and hash line as the entities.

```ts
// src/routes/content/posts/route.ts
// Generated by `relkit content generate`. Do not edit.
// relkit-content-schema: 9f2c41aa
import { defineRoute } from "relkit/routes";
import content from "@app/services/content/service.js";

export const GET = defineRoute({ target: content.findPosts });
export const POST = defineRoute({ target: content.createPost });
```

`operations: false` on a collection writes none; `operations: ["find", "get"]` writes a read-only set. The
stale gate of decision 3 covers the function and route files: they carry the same hash.

Payload's own REST API is not mounted in the RelKit server by default. `rest: true` on the definition has
the generator write per-method raw routes that call `handleEndpoints` at `/api/content` (not `ALL`, which
stays reserved for Better Auth), for callers that need Payload's native REST shape.

### 7. Frontends use the existing client

After `relkit client pull`, a frontend reads and writes content with the hooks it already has:

```tsx
// web/app/(app)/blog/page.tsx
"use client";
import { api } from "@relkit/client";
import { useRoute, useRouteMutation } from "@relkit/client/react";
import { RichText } from "@relkit/payload/react";

export default function Blog() {
  const posts = useRoute(api.content.findPosts, {
    input: { where: { kind: "news" }, locale: "en", page: 1, perPage: 10 },
  });
  const publish = useRouteMutation(api.content.publishPost);

  if (posts.error) return <p role="alert">{posts.error.message}</p>;
  if (!posts.data) return <p>Loading…</p>;

  return (
    <ul>
      {posts.data.rows.map((post) => (
        <li key={post.id}>
          <h2>{post.title}</h2>
          {post.cover && <img src={post.cover.url} alt={post.cover.alt} />}
          <RichText data={post.body} />
          <button disabled={publish.isPending} onClick={() => publish.mutate({ id: post.id })}>
            Publish
          </button>
        </li>
      ))}
    </ul>
  );
}
```

Outside React, the same contract works through the plain client:

```ts
import { createApi } from "@relkit/client";

const backend = createApi({ baseUrl: "https://api.example.com" });
const guides = await backend.content.findPosts({ where: { kind: "guide" }, perPage: 20 });
```

`@relkit/payload/react` exports three things and depends on `react` only at the frontend:

- `RichText`: renders Payload's Lexical document, a re-export of `@payloadcms/richtext-lexical/react`
  configured with the application's block components.
- `Blocks`: renders a `t.blocks` field with the registered components (decision 9).
- `useCmsPreview(data)`: returns `data` outside the admin, and the live document while an editor types
  (wraps `useLivePreview` of `@payloadcms/live-preview-react`).

A frontend that wants HTML instead passes `richText: "html"` in the input; the function converts on the
server with `@payloadcms/richtext-lexical/html`.

### 8. The admin lives in the Next.js app and signs in with Better Auth

`relkit add content` in a project with `web/` writes the host files and wraps the Next config:

| File                                               | Role                                                                                |
| -------------------------------------------------- | ----------------------------------------------------------------------------------- |
| `web/payload.config.ts`                            | Builds Payload's config from the content definition and the component registry      |
| `web/app/(payload)/layout.tsx`                     | Payload's root layout                                                               |
| `web/app/(payload)/admin/[[...segments]]/page.tsx` | The admin                                                                           |
| `web/app/(payload)/api/[...slug]/route.ts`         | The REST endpoints the admin itself calls                                           |
| `web/app/(payload)/admin/importMap.js`             | Generated component map                                                             |
| `web/app/(app)/…`                                  | The application's existing `layout.tsx`, `page.tsx` and `providers.tsx`, moved here |

The move into `(app)` is required: Payload's admin renders `<html>` in its own root layout, and Next.js
allows two root layouts only in separate route groups.

```ts
// web/payload.config.ts
import { payloadConfig } from "@relkit/payload/next";
import content from "../src/services/content/content.js";
import components from "./cms/components";

export default payloadConfig(content, { components });
```

```ts
// web/next.config.ts
import { withRelkitPayload } from "@relkit/payload/next";

export default withRelkitPayload({/* the application's Next config */});
```

```tsx
// web/app/(payload)/admin/[[...segments]]/page.tsx
// Generated by `relkit add content`. Do not edit.
import { AdminPage, adminMetadata, type AdminPageArgs } from "@relkit/payload/next";
import config from "../../../../payload.config";
import { importMap } from "../importMap.js";

export const generateMetadata = (args: AdminPageArgs) => adminMetadata({ config, ...args });
export default (args: AdminPageArgs) => AdminPage({ config, importMap, ...args });
```

The web app needs the variables the server has: `DATABASE_URL`, `PAYLOAD_SECRET`, the storage entry's
variables, and `RELKIT_URL`. `relkit add content` writes blank examples for them in `web/.env.example`.

Sign-in:

- The package adds one auth collection, `cms-users`, with `disableLocalStrategy: true` and one strategy,
  `relkit-session`. With the local strategy off, Payload adds no email, password or session columns.
- In the RelKit server the strategy is not used: the accessor passes the caller to each Local API call.
- In the Next.js app the strategy sends the request's cookies to the RelKit server and receives the user id,
  the roles, and the caller's `read` and `write` decision for each collection. The server decides with the
  resolver `access-control` already uses (the organization member role, or `user.role` of the admin
  plugin), so an access rule is evaluated in one place. The endpoint is a generated function of the content
  service, `content.session`.
- A session maps to a `cms-users` row by the Better Auth user id, created on first sight.
- An unauthenticated visit to `/admin` is redirected by Payload to `/admin/login`. Payload has no supported
  option that points this elsewhere, so the package registers a `beforeLogin` server component that
  redirects to the application's sign-in page (`admin.signInUrl` of the definition, default `/sign-in`).
  Phase 0 proves this. If it fails, the login view shows one link to the sign-in page. Payload's own form
  is never shown either way.

Uploads: the package configures `@payloadcms/storage-s3` from the settings of the named `storage` entry,
with the prefix `content` on each upload collection so RelKit buckets on the same entry do not collide. An
editor uploads in the admin; a frontend reads `cover.url`.

### 9. Components: named in collections, registered in the web app, pulled into frontends

A collection file is loaded by the server and by `relkit check`, so it never imports React. It names a
component; the web app registers it. Payload solves the same problem with path strings and an import map,
and the registry below is rendered into that map.

**Admin field, cell and view components**

```ts
// src/services/content/collections/product.collection.ts
export const Product = defineCollection(
  "Product",
  (t) => ({
    name: t.string(),
    brandColor: t.string().component("ColorPicker"),
    stock: t.integer().component({ cell: "StockBadge" }),
  }),
  { admin: { titleField: "name" } },
);
```

```tsx
// web/cms/ColorPicker.tsx
"use client";
import { useField } from "@relkit/payload/admin";

export function ColorPicker({ path }: { path: string }) {
  const { value, setValue } = useField<string>({ path });
  return (
    <input type="color" value={value ?? "#000000"} onChange={(e) => setValue(e.target.value)} />
  );
}
```

```ts
// web/cms/components.ts
import { defineCmsComponents } from "@relkit/payload/admin";
import { ColorPicker } from "./ColorPicker";
import { StockBadge } from "./StockBadge";

export default defineCmsComponents({ ColorPicker, StockBadge });
```

`relkit check` fails with `RELKIT_CONTENT_COMPONENT_MISSING` when a collection names a component the
registry does not export. The check reads the registry's export names from its source; it does not
evaluate React components.

**Blocks, with the component beside the definition**

```ts
// src/services/content/blocks/quote.block.ts
import { defineBlock } from "@relkit/payload";

export const Quote = defineBlock(
  "quote",
  (t) => ({ text: t.text(), author: t.string().nullable() }),
  { component: "./quote.component.tsx", admin: { thumbnail: "/cms/blocks/quote.png" } },
);
```

```tsx
// src/services/content/blocks/quote.component.tsx
import type { BlockProps } from "@relkit/payload/react";
import type { Quote } from "./quote.block.js";

export default function QuoteCard({ text, author }: BlockProps<typeof Quote>) {
  return (
    <figure>
      <blockquote>{text}</blockquote>
      {author && <figcaption>{author}</figcaption>}
    </figure>
  );
}
```

```ts
// src/services/content/collections/page.collection.ts
export const Page = defineCollection(
  "Page",
  (t) => ({
    title: t.string(),
    slug: t.slug({ from: "title" }).unique(),
    layout: t.blocks([Hero, Quote]),
    body: t.richText({ blocks: [Quote] }),
  }),
  { drafts: true, preview: (doc) => `/pages/${doc.slug}` },
);
```

The path in `component` is a string; the server never imports the file.

**Pull**

```sh
bun run relkit client pull http://127.0.0.1:3000 --out .relkit/generated --components cms/blocks
```

`--components` copies each block's component source into the frontend and writes `registry.ts`, which maps
block slugs to components. `relkit dev` serves the sources at a development-only endpoint, beside the
existing `/_relkit/v1/client/contract-events`; a production build does not. The client manifest gains one
optional field, a hash of the components, written in every mode. `relkit client check <baseUrl> --out
<directory>` fails with `RELKIT_CONTENT_COMPONENTS_STALE` when the backend's hash differs from the pulled
one. The manifest is a Core contract, so this field is specified in the `http-runtime` delta.

**Use, and override**

```tsx
// web/app/(app)/pages/PageView.tsx
"use client";
import { api } from "@relkit/client";
import { useRoute } from "@relkit/client/react";
import { Blocks, RichText, useCmsPreview } from "@relkit/payload/react";
import { MyQuote } from "./MyQuote";

export function PageView({ slug }: { slug: string }) {
  const page = useRoute(api.content.findPages, { input: { where: { slug }, perPage: 1 } });
  const doc = useCmsPreview(page.data?.rows[0]);
  if (!doc) return <p>Loading…</p>;
  return (
    <main>
      <h1>{doc.title}</h1>
      {/* Without `components`, every block renders with its pulled component. */}
      <Blocks data={doc.layout} components={{ quote: MyQuote }} />
      <RichText data={doc.body} />
    </main>
  );
}
```

`components` is optional. A block with neither a pulled component nor an override is a type error on
`Blocks`, and renders nothing with a console warning in production.

Pulled files are generated and overwritten on the next pull. An override is a separate file passed to
`components`, or set once on `CmsComponentsProvider`.

**How an editor sees a component in the admin**

| The editor sees                                                    | Mechanism                                                                                                 |
| ------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------- |
| The page as visitors will, updating while typing                   | `preview` on the collection; Payload's live preview embeds the frontend page, which calls `useCmsPreview` |
| A block drawn with its real component inside the form or rich text | The block's `component` is registered as the block's admin display                                        |
| A picture of each block in the "add block" picker                  | `admin.thumbnail` on the block                                                                            |
| A custom input or list cell                                        | `.component(…)` on the field                                                                              |

### 10. Diagnostics

The codes go in Core's catalog, `packages/relkit/src/diagnostics/codes`, where the Better Auth and Inngest
integration codes already are. Each gets a generated docs error page.

| Code                               | When                                                                                  |
| ---------------------------------- | ------------------------------------------------------------------------------------- |
| `RELKIT_CONTENT_ENTITIES_STALE`    | The collections or the pinned Payload version changed and the generated files did not |
| `RELKIT_CONTENT_FIELD_UNSUPPORTED` | A raw column type has no builder; the generator writes nothing                        |
| `RELKIT_CONTENT_SCHEMA_MISMATCH`   | At first use, the database lacks a table or column the content tables need            |
| `RELKIT_CONTENT_DATABASE`          | The `database` entry is not `postgres()`, or `PAYLOAD_DROP_DATABASE` is set           |
| `RELKIT_CONTENT_RUNTIME`           | The runtime is not one the integration supports                                       |
| `RELKIT_CONTENT_COMPONENT_MISSING` | A collection names a component the registry does not export                           |
| `RELKIT_CONTENT_COMPONENTS_STALE`  | `relkit client check`: pulled components are older than the backend's                 |

## Alternatives considered

1. **A Payload database adapter on `relkit/database`.** Every query would go through MikroORM and one pool.
   Payload's adapter interface has about 47 members and no documentation, and its shared SQL adapter is
   about 25,000 lines. Rejected for the first release; decision 3 leaves the generated entities and every
   public API unchanged if this is built later.
2. **Payload only in the Next.js app, with RelKit calling it over HTTP.** One instance and no Bun question,
   but every content call becomes a network hop, hooks cannot run in the RelKit server, and content is
   unreachable when the web app is down. Kept as the fallback if phase 0 fails in-process on Node.
3. **BTST's CMS plugin.** Its data layer is Better Auth's adapter pattern, so RelKit's existing adapter would
   serve it and content would run on MikroORM. It stores content as JSON in one generic table and its docs
   label it "Preview". Rejected for feature depth.
4. **A native content engine on RelKit entities.** Full control and typed columns, and the largest build:
   versions, publishing, localisation, an admin UI. Rejected against the project's wish not to write a CMS.
5. **Payload's field objects in `defineCollection`.** No translation layer, but collections would read like
   Payload, not RelKit. Rejected; `t.payload({ … })` covers the gap.
6. **`context.content`.** Needs a new extension point in Core's context registry and types, or another
   integration wired into Core by name. Set aside by the owner; the accessor can move there on promotion.
7. **Operations carried by the definition, with no files.** The compiler discovers only exported
   descriptors. The one exception, an agent's generated function, is a special case in Core and internal.
   Rejected for generated files.

## Risks

1. **Schema fidelity (decides go or no-go).** The tables a RelKit migration creates must satisfy Payload's
   queries. Decision 3 lists the known differences and two strategies; phase 0 runs both.
2. **Bun.** Payload does not support Bun, and RelKit projects run on Bun by default. If phase 0 fails on
   Bun, an application with content must run on Node, and `relkit check` says so on Bun.
3. **Two pools on one database.** Payload's writes are not in the invocation's transaction, so a function
   that writes an order and a post cannot roll both back together. Documented; alternative 1 is the cure.
4. **Payload upgrades change tables.** Every pin move regenerates fixtures; a table change ships as a RelKit
   release note with the migration the generator writes.
5. **The sign-in redirect is undocumented in Payload.** It rests on a `beforeLogin` component. Phase 0
   proves it and decision 8 names the fallback.
6. **Two Payload instances.** The Local API ignores document locks unless told otherwise, so the accessor
   passes `overrideLock: false`. Jobs stay off in both.
7. **Node floor.** Payload needs Node 22.23.5 or 24.22.3; RelKit accepts 22.17.0. The diagnostic names the
   floor.
8. **Table sprawl.** Localisation, relationships and versions each add tables per collection.
   `blocksAsJSON` removes the block tables. The generated file will be long.
9. **Session across origins.** The admin host calls the RelKit server with the browser's cookies. On
   separate subdomains this needs Better Auth's cross-subdomain cookie setting; the docs page says so.
10. **Generated files in the application's source.** Entities, function files and route files are written
    into `src/`. A hand edit is overwritten by the next `relkit content generate`; the header says so.
11. **Size.** Eight phases on one pull request. Phase 0 can end the change early, and phase 6 depends only
    on phases 1 to 4.

## Spike result

Not run yet. Task 0.6 records here: go or no-go, the schema strategy, the Bun verdict, the sign-in
redirect verdict, and the measured cold start of the first content call. Raw output is not committed.

## Open questions

1. **Read-only repositories for content entities.** Should the generated entities refuse `insert`,
   `update` and `delete` in types, or is the documented rule enough, as it is for auth?
2. **Generated operations by default.** This design writes them for every collection unless
   `operations: false`. The alternative is opt-in per collection.
3. **Scheduled publishing.** Payload's scheduler needs its jobs queue to run. Run it from a RelKit schedule
   in a later change, or leave it out?
4. **Where block components live.** Beside the block in the backend (this design), or only in the web app,
   with the backend holding names?
5. **An Inspector panel** listing collections and generation state: this change, or later?
