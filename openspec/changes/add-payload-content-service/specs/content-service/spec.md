# content-service Delta

## ADDED Requirements

### Requirement: Content is a Labs integration on a pinned stable Payload

Content management SHALL be provided by `@relkit/payload`, a Labs integration package that depends on one
exact stable version of `payload`. No application file SHALL need to import `payload` or a `@payloadcms/*`
package. The package's authoring entry SHALL NOT import `payload` at module scope.

#### Scenario: An application with content is checked

- **WHEN** `relkit check` evaluates an application whose content definition declares two collections
- **THEN** the check passes inside its sandbox without loading `payload`

#### Scenario: The maturity table is read

- **WHEN** the maturity page is built
- **THEN** it lists content as Labs, and every export of `@relkit/payload` carries `@experimental`

### Requirement: Collections use RelKit's field builders

`defineCollection(name, fields, options)`, `defineGlobal` and `defineBlock` SHALL take the field builders of
`relkit/database` and the content builders `t.richText`, `t.slug`, `t.list`, `t.group`, `t.blocks`, the
modifier `.localized()`, and `t.payload` for a raw Payload field. A field SHALL be required unless it is
`.nullable()`. Each builder SHALL translate to exactly one Payload field type. `t.id()` and `t.timestamps()`
SHALL be a type error in a collection.

#### Scenario: A collection with a localised title

- **WHEN** a collection declares `title: t.string().localized()`
- **THEN** the Payload config has a required `text` field `title` with `localized: true`

#### Scenario: A raw Payload field

- **WHEN** a collection declares `location: t.payload({ name: "location", type: "point" })`
- **THEN** the Payload config holds that field object unchanged

#### Scenario: An id is declared

- **WHEN** a collection declares `id: t.id()`
- **THEN** type checking fails and says that Payload adds the id

### Requirement: Collection access is declared once and closed by default

A collection's `access` SHALL have a `read` and a `write` value. `read` SHALL accept `"public"`,
`"published"`, `"authenticated"` or an access rule of the `access-control` capability; `write` SHALL accept
`"authenticated"` or an access rule. Each value SHALL be enforced both as the access rule of the
collection's generated functions and inside Payload, so the admin applies the same decision. A collection
without `access` SHALL get `read: "published"` and `write: "authenticated"`.

#### Scenario: Published reads

- **WHEN** an anonymous caller lists a collection with `read: "published"` that holds one draft and one
  published document
- **THEN** only the published document is returned

#### Scenario: A role rule in the admin

- **WHEN** a collection declares `write: { roles: ["editor"] }` and a signed-in user without that role opens
  it in the admin
- **THEN** the admin offers no create, edit or delete action for it

#### Scenario: No access is declared

- **WHEN** an anonymous client calls the create operation of a collection without an `access` option
- **THEN** the response is 401

### Requirement: The content definition reads the application's entries

`defineContent` SHALL open its database from the `database` entry it names (default `default`) and store
uploads in the `storage` entry it names, and SHALL add no key to `defineApp`. Payload's secret SHALL be the
`PAYLOAD_SECRET` variable of the application's environment contract. A `database` entry that is not
`postgres()` SHALL fail `relkit check` with `RELKIT_CONTENT_DATABASE`.

#### Scenario: The default entries

- **WHEN** an application declares `database: { default: postgres() }`, `storage: { media: s3() }` and a
  content definition with `media: "media"`
- **THEN** Payload connects with `DATABASE_URL` and stores uploads with the `MEDIA_S3_*` variables

#### Scenario: A SQLite entry

- **WHEN** the content definition names a `sqlite()` entry
- **THEN** `relkit check` fails with `RELKIT_CONTENT_DATABASE` and names `postgres()`

### Requirement: Supported runtimes are declared and checked

The integration SHALL declare the runtimes it supports. On another runtime `relkit check` SHALL fail with
`RELKIT_CONTENT_RUNTIME`, naming the running runtime and the supported ones.

#### Scenario: An older Node 22

- **WHEN** `relkit check` runs on a Node version below the one the pinned Payload accepts
- **THEN** it fails with `RELKIT_CONTENT_RUNTIME` and names the lowest supported version

### Requirement: Content entities are generated from Payload's tables

RelKit SHALL generate the content entities from the tables the pinned Payload would create for the
application's collections, read without a database connection, into one file of the database service. The
file SHALL carry a header that says it is generated and a hash line, SHALL export `contentEntities`, SHALL
keep Payload's table and column names, and SHALL NOT be edited by hand.

#### Scenario: Entities are registered

- **WHEN** the database service declares `entities: { ...contentEntities, orders: Order }`
- **THEN** `context.database.contentPosts.findMany(...)` is typed and reads the rows Payload wrote

#### Scenario: The same collections on two machines

- **WHEN** the generator runs twice on the same collections
- **THEN** both runs write the same bytes

### Requirement: Content column types map one to one

Each raw column type of Payload's table description SHALL map to exactly one field builder. A type with no
rule SHALL fail the generator with `RELKIT_CONTENT_FIELD_UNSUPPORTED`, naming the table, the column and the
type, and the generator SHALL write nothing in that case.

#### Scenario: A JSON column

- **WHEN** a collection holds a rich text field
- **THEN** its entity field is `t.json()`

#### Scenario: A column type with no rule

- **WHEN** a collection holds a `point` field
- **THEN** the generator writes nothing and fails with `RELKIT_CONTENT_FIELD_UNSUPPORTED`

### Requirement: RelKit owns the content schema

Every content table SHALL be created and altered by migrations in the database service's one migration
history, applied by `relkit db migrate up`. Payload SHALL run with schema push off, SHALL NOT create a
database or an extension, and its own migration commands SHALL NOT be used. `relkit content generate` SHALL
create one migration and SHALL NOT apply it. A later `relkit db migrate create` SHALL NOT propose a change
to a content table whose collections did not change.

#### Scenario: A field is added to a collection

- **WHEN** a developer adds a field and runs `relkit content generate`
- **THEN** the entity file and one migration change, and the next step the output names is
  `relkit db migrate up`

#### Scenario: Payload starts on an empty database

- **WHEN** content is first used before the content migration was applied
- **THEN** Payload creates no table, and the call fails with `RELKIT_CONTENT_SCHEMA_MISMATCH` naming the
  missing tables

#### Scenario: A fractional number survives

- **WHEN** an editor saves `1.5` in a number field of a collection whose tables a RelKit migration created
- **THEN** reading the document returns `1.5`

#### Scenario: An application entity changes

- **WHEN** a developer adds a field to an application entity and runs `relkit db migrate create`
- **THEN** the migration changes that entity's table and no content table

### Requirement: Stale generated content files fail the check

`relkit check` and `relkit dev` SHALL compare a hash of the collection definitions and the pinned Payload
version with the hash line of the generated entities, function files and route files, and SHALL fail with
`RELKIT_CONTENT_ENTITIES_STALE` when they differ, naming the changed collections and the command
`relkit content generate`. The comparison SHALL NOT load `payload`.

#### Scenario: A collection was edited by hand

- **WHEN** a collection gains a field and the entity file was generated without it
- **THEN** the check fails, names the collection and names the command

### Requirement: Content writes go through Payload

Content SHALL be created, changed, published and deleted through the content accessor or the generated
operations, so that Payload's hooks, versions and access rules run. The generated entities SHALL be
documented as read surfaces.

#### Scenario: A post is published from a function

- **WHEN** a function calls `content.use(context).posts.publish(id)` as a caller with the `editor` role
- **THEN** the post's status is `published`, a version row exists, and the collection's hooks ran

### Requirement: Functions read and write content through a typed accessor

The content definition SHALL offer `use(context)`, typed from its collections and globals, whose calls run
as the invocation's caller under the collection's access rules, and `system()`, which returns the same
surface without access rules. The function context SHALL NOT gain a key.

#### Scenario: The surface of a collection and a global

- **WHEN** a function reads `content.use(context)` for a definition with a `posts` collection and a
  `settings` global
- **THEN** `posts` offers `find`, `get`, `create`, `update`, `publish`, `unpublish` and `delete`, and
  `globals.settings` offers `get` and `update`

#### Scenario: An anonymous caller lists posts

- **WHEN** an anonymous caller's function calls `content.use(context).posts.find({ perPage: 5 })` on a
  collection with `read: "published"`
- **THEN** no draft is returned

#### Scenario: A job reads drafts

- **WHEN** a job calls `content.system().posts.find({ draft: true })`
- **THEN** drafts are returned

#### Scenario: A job uses the caller accessor

- **WHEN** a job without a session calls `content.use(context).posts.find({ draft: true })` on a collection
  with `read: "published"`
- **THEN** no draft is returned

### Requirement: Content lists use RelKit's page and filters

`find` SHALL return the page shape of `relkit/database` and SHALL accept its `where` operators, in the
accessor and in the generated operations alike.

#### Scenario: A page of posts

- **WHEN** a function calls `content.use(context).posts.find({ where: { kind: "news" }, perPage: 5 })`
- **THEN** it returns `rows`, `total`, `page`, `perPage`, `lastPage` and `nextPage`, and every row has
  `kind` `news`

### Requirement: Each collection has generated operations

For each collection `relkit content generate` SHALL write function descriptors with stable ids as source
files of the content service, and their route files, each with a header that says it is generated. The
functions SHALL appear in the graph, the OpenAPI document and the typed client like hand-written ones.

#### Scenario: The operations of a posts collection

- **WHEN** the generator runs for a collection `posts`
- **THEN** the functions `content.find-posts`, `content.get-post`, `content.create-post`,
  `content.update-post`, `content.publish-post`, `content.unpublish-post` and `content.delete-post` exist

#### Scenario: A frontend lists posts

- **WHEN** a frontend pulls the contract and calls `useRoute(api.content.findPosts, { input: { page: 1 } })`
- **THEN** the call is typed from the collection and returns a page of published posts

#### Scenario: A hand-written function sits beside them

- **WHEN** a developer adds their own function to the content service and runs `relkit content generate`
- **THEN** their function and its registration are unchanged

### Requirement: Generated operations are selectable

`operations: false` on a collection SHALL write no operation, and a list SHALL write only those named.

#### Scenario: Operations are turned off

- **WHEN** a collection declares `operations: false`
- **THEN** no function or route file is written for it and the contract lists none of its operations

#### Scenario: A read-only set

- **WHEN** a collection declares `operations: ["find", "get"]`
- **THEN** two functions and their routes are written for it

### Requirement: Payload's REST API is mounted only on request

The RelKit server SHALL NOT serve Payload's REST API unless the content definition declares `rest: true`.
When it does, the API SHALL be mounted at `/api/content` through per-method raw routes, and no route SHALL
export `ALL`.

#### Scenario: The default

- **WHEN** a content definition declares no `rest` option
- **THEN** `GET /api/content/posts` on the RelKit server is 404

### Requirement: The admin is hosted in the application's Next.js app

`@relkit/payload/next` SHALL mount Payload's admin in a Next.js app from the same content definition, with
schema push off. The admin SHALL sign users in through the Better Auth session and SHALL NOT offer Payload's
own login form. An unauthenticated visit SHALL lead to the application's sign-in URL. Roles and access
decisions SHALL come from the RelKit server, from the source the `access-control` capability reads.

#### Scenario: A signed-out visit

- **WHEN** a browser without a session opens `/admin`
- **THEN** it arrives at the configured sign-in URL and sees no Payload login form

#### Scenario: An editor signs in

- **WHEN** a user with the `editor` role opens `/admin` with a valid session cookie
- **THEN** the admin opens, and a `cms-users` row exists for that Better Auth user id

### Requirement: Uploads use the named storage entry

An upload collection SHALL store its files in the bucket of the `storage` entry the definition names, under
a prefix reserved for content, in the RelKit server and in the admin host alike.

#### Scenario: An image is uploaded in the admin

- **WHEN** an editor uploads an image to the `media` collection
- **THEN** the object is in the entry's bucket under the content prefix, and a frontend can load `cover.url`

### Requirement: Admin components are named, registered and checked

A collection SHALL refer to an admin component by name. The web app SHALL register components with
`defineCmsComponents`. `relkit check` SHALL fail with `RELKIT_CONTENT_COMPONENT_MISSING` when a collection
names a component the registry does not export.

#### Scenario: A misspelled component

- **WHEN** a field declares `.component("ColourPicker")` and the registry exports `ColorPicker`
- **THEN** `relkit check` fails, names the field and lists the registered names

### Requirement: Block components are pulled into frontends

A block SHALL be able to name its component by file path, which the server never imports.
`relkit client pull --components <dir>` SHALL copy each block's component into the frontend and write a
registry that maps block slugs to components. `relkit client check` SHALL fail with
`RELKIT_CONTENT_COMPONENTS_STALE` when the pulled files are older than the backend's. A production build
SHALL NOT serve component source.

#### Scenario: Blocks render without wiring

- **WHEN** a frontend that pulled the components renders `<Blocks data={page.layout} />`
- **THEN** each block renders with its pulled component

#### Scenario: One block is overridden

- **WHEN** the frontend renders `<Blocks data={page.layout} components={{ quote: MyQuote }} />`
- **THEN** quote blocks render with `MyQuote` and every other block with its pulled component

#### Scenario: The backend component changed

- **WHEN** a block's component changes and the frontend runs `relkit client check` without pulling
- **THEN** the check fails with `RELKIT_CONTENT_COMPONENTS_STALE`

### Requirement: Editors see content as visitors will

A collection with a `preview` option SHALL show the frontend page beside the edit form, updated while the
editor types, when the page reads its document through `useCmsPreview`. A block with a component SHALL be
drawn with it in the edit form and in rich text.

#### Scenario: Live preview

- **WHEN** an editor changes a heading of a `Page` whose collection declares `preview`
- **THEN** the embedded page shows the new heading before the document is saved
