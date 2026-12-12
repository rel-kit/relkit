# Tasks

> One branch and one pull request for the whole change; nothing merges before every task is verified on it.
> Check a box only after its verification passed. Phase 0 is a go or no-go gate: no package work starts until
> 0.6 records "go". Files stay at or under 250 lines. `@relkit/payload` is Labs: every export carries
> `@experimental`. One changeset per changed package. Per task, run only the suites the changed paths need;
> the full gate runs once, on CI, before the merge.

## 0. Spike: Payload on RelKit-created tables

- [ ] 0.1 Install Node 22.23.5 and Node 24.22.3 or later. In a scratch app outside the workspace, declare three collections in a plain Payload 3.95.0 config (one with drafts, a localised field, a `number` field and a `select`; one upload collection; one auth collection with `disableLocalStrategy`) and print `payload.db.rawTables` from `getPayload({ config, disableDBConnect: true, disableOnInit: true })`. Verify the output lists every table and column Payload's own `push` creates on an empty Postgres, by diffing names.
- [ ] 0.2 Strategy A: write the matching entities by hand with `defineEntity` (`table`, `columns: "preserve"`), run `relkit db migrate create` and `relkit db migrate up`. Verify with `\d+` against the `push` database of 0.1 and record every difference: `numeric(10,0)`, text enums, `timestamptz`, missing `now` defaults, constraint names.
- [ ] 0.3 Strategy B: get the DDL for the same config from Payload's adapter offline (the path `payload migrate:create` takes), put it in a RelKit migration with `addSql`, and apply it with `relkit db migrate up`. Verify the tables equal the `push` database, and that a later `relkit db migrate create` with the entities registered and their tables skipped writes no change.
- [ ] 0.4 Start Payload with `push: false` and the settings of design decision 2 on the databases of 0.2 and 0.3, in a Next.js 16.4.5 host on Node 22 and Node 24. Verify in the admin on each database: create a draft, save a fractional number, edit the localised field in two locales, upload an image to MinIO, publish, restore a version, sort a list by the `select` field; no SQL error in the log, no table created or altered, no `payload-types.ts` written. Verify a signed-out visit to `/admin` reaches an external URL through a `beforeLogin` redirect.
- [ ] 0.5 Run the same config in-process in a RelKit function (`await import("payload")`, Local API `create`, `find`, `update` with `overrideAccess: false`) on Node 22, Node 24 and Bun 1.3.10. Verify each call returns, and that `relkit check` on the app passes within the evaluator's 10 second limit with the package imported lazily.
- [ ] 0.6 Record the result in `design.md` under "Spike result": go or no-go, strategy A or B with the differences that decided it, the Bun verdict, the redirect verdict, and the measured cold start of the first content call. Keep raw output out of the repository. Update decision 3, the proposal's impact and task 2.1 to the chosen strategy. On no-go, stop and close the pull request with the result.

## 1. Package and collection authoring

- [ ] 1.1 Create `integrations/packages/payload` as `@relkit/payload` with `maturity: "labs"`, the `relkit.integration` manifest pinning `payload` and `@payloadcms/db-postgres` to 3.95.0, and engines for the runtimes 0.6 recorded. Add the Labs row to `scripts/maturity-features.ts`. Verify `bun scripts/dependency-policy.ts` and the maturity check pass.
- [ ] 1.2 Add `defineCollection`, `defineGlobal` and `defineBlock` with the builders of design decision 4, as plain data with no import of `payload`. Verify with type tests: a required field, `.nullable()`, `.localized()`, `t.id()` and `t.timestamps()` rejected with a message, a relation to an upload collection.
- [ ] 1.3 Add the translation from a collection to Payload's `CollectionConfig`, one rule per builder, and `t.payload` passed through unchanged. Verify with a snapshot per builder and one for the `Post` collection of `design.md`.
- [ ] 1.4 Add the access translation of design decision 4: `"public"`, `"published"`, `"authenticated"` and an `AccessRule` become a function `access` rule and a Payload access function. Verify a table test of each value against an anonymous, a signed-in and an `editor` caller, and that a collection without `access` gets `read: "published"` and `write: "authenticated"`.
- [ ] 1.5 Add `defineContent` as plain data with the definition hash (collections and the Payload pin). Verify `relkit check` on an app that exports it from `src/services/content/content.ts` reports no diagnostic for the file and does not load `payload`.

## 2. Generated tables and entities

- [ ] 2.1 Add the generator in `packages/cli/src/content`, modelled on `packages/cli/src/auth`: a worker that builds the config and reads `rawTables`, the entity renderer with the column rules of design decision 3, the hash line, and one migration by the strategy 0.6 chose, with the addition to `relkit/database` that strategy needs. Verify two runs write the same bytes, and that a `point` field fails with `RELKIT_CONTENT_FIELD_UNSUPPORTED` and writes nothing.
- [ ] 2.2 Add `relkit content generate` to the CLI with its help model and `--json` result. Verify it never applies a migration and names `relkit db migrate up` as the next step.
- [ ] 2.3 Add the stale gate to `relkit check` and `relkit dev`: the definition hash against the hash line of the generated files, `RELKIT_CONTENT_ENTITIES_STALE` with the changed collections and the command. Verify it runs inside the check evaluator without loading `payload`.
- [ ] 2.4 Add the schema check at first use with `RELKIT_CONTENT_SCHEMA_MISMATCH`, and `RELKIT_CONTENT_DATABASE` for a non-Postgres entry and for `PAYLOAD_DROP_DATABASE`. Verify by dropping a column, by pointing the definition at a `sqlite()` entry, and by setting the variable.
- [ ] 2.5 Add the seven `RELKIT_CONTENT_*` codes to `packages/relkit/src/diagnostics/codes` with their docs error pages. Verify `bun run generate:check` in `apps/docs`.

## 3. Accessor and generated operations

- [ ] 3.1 Build Payload's config from a definition with the settings of design decision 2, resolving the `database` and `storage` entries with `resolveProviderConnection`, and create the instance lazily. Verify the server starts, serves a function that never touches content without loading `payload`, and `relkit check` fails with `RELKIT_CONTENT_RUNTIME` on a runtime 0.6 excluded.
- [ ] 3.2 Add `content.use(context)` and `content.system()` with `find`, `get`, `create`, `update`, `publish`, `unpublish`, `delete` and `globals`, typed from the collections. Verify the page shape, `where` operator translation, locale, that `use` applies the access rules as the caller with `overrideAccess: false`, and that `system` skips them.
- [ ] 3.3 Add `content.operation(collection, name)` and have `relkit content generate` write the function files with literal ids (`content.find-posts`, …), `functions/index.ts` and the route files. Verify the graph, `/_relkit/v1/openapi.json` and the pulled contract list them through a hand-written `service.ts` that spreads `contentFunctions`; if spread members do not resolve, generate `service.ts` and update design decision 6. Verify `operations: false` and `operations: ["find", "get"]` write none and two.
- [ ] 3.4 Add the optional `rest: true` mount of `handleEndpoints` through generated per-method raw routes. Verify `GET /api/content/posts` answers in Payload's shape, is 404 without the option, and no route exports `ALL`.
- [ ] 3.5 Wire the package's tests into the CI jobs for each supported runtime (`scripts/ci-scope-table.ts`). Verify the pull request's checks run them on Node 22 and Node 24, and on Bun if 0.6 passed it.

## 4. Admin host, sign-in and uploads

- [ ] 4.1 Add `@relkit/payload/next`: `payloadConfig`, `withRelkitPayload`, `AdminPage`, `adminMetadata`, the layout and the REST route handlers. Verify a Next.js 16.4.5 build of the fullstack template with the host files.
- [ ] 4.2 Add the `cms-users` collection, the `relkit-session` strategy and the generated `content.session` function that returns the user id, roles and per-collection decisions. Verify: signed-out `/admin` reaches the sign-in URL, an `editor` can edit and a user without a role gets Payload's unauthorized view, a `cms-users` row exists per Better Auth user id, and no local login form is reachable.
- [ ] 4.3 Configure `@payloadcms/storage-s3` from the named `storage` entry's settings with the `content` prefix on each upload collection. Verify an upload in the admin lands in MinIO under the prefix and `cover.url` loads in the frontend.
- [ ] 4.4 Move the fullstack template's React to a version `@payloadcms/ui` accepts (`~19.2.9` or `^19.3.1`). Verify `bun run test:generator` passes and a generated fullstack project builds.

## 5. Scaffolding

- [ ] 5.1 Add the `content` kind to `relkit add`: `content.ts`, `service.ts`, the `post` and `media` collections, the storage entry when missing, `PAYLOAD_SECRET` as `env.secret()` with a blank example, the entities and their migration, the function and route files; and in a project with `web/`, the host files, the blank `web/.env.example` lines and the move of the existing app into `(app)`. Verify the edit is transactional, `relkit check` passes after it, and a failure rolls everything back.
- [ ] 5.2 Verify `relkit add content` in a project without a database builds a Postgres database service in the same plan, and in a project with a non-Postgres entry fails before any write and names `postgres()`.

## 6. Components and frontend

- [ ] 6.1 Add `@relkit/payload/admin`: `defineCmsComponents`, the re-exported admin hooks, `.component(…)` rendering into Payload's import map, and `RELKIT_CONTENT_COMPONENT_MISSING` in `relkit check`, read from the registry's export names. Verify the `ColorPicker` field of `design.md` in the admin, and the diagnostic for a misspelled name.
- [ ] 6.2 Add `@relkit/payload/react`: `RichText`, `Blocks`, `BlockProps`, `CmsComponentsProvider`, `useCmsPreview`. Verify a type test that a block without a component fails on `Blocks`, and live preview of the `Page` collection updating while typing.
- [ ] 6.3 Add the optional components hash to the client manifest schema, `--components <dir>` to `relkit client pull`, the development-only source endpoint, and `RELKIT_CONTENT_COMPONENTS_STALE` in `relkit client check`. Verify pull, edit a backend component, check fails, pull again, check passes; a production build serves no source; and a manifest without the field still validates.
- [ ] 6.4 Verify block display in the admin: the `Quote` block renders with `QuoteCard` in the form and inside rich text, and its thumbnail shows in the block picker.

## 7. Docs and release

- [ ] 7.1 Write `apps/docs/content/docs/build/content`: overview, define collections, generated entities, read and write, admin, components, with the Labs badge, each page from its template in `apps/docs/page-templates`. Verify `bun run generate:check` and the docs lints.
- [ ] 7.2 Add `examples/content` (a blog with pages and blocks) and include its files in the docs. Verify its test runs in CI on each supported runtime.
- [ ] 7.3 Regenerate the CLI reference and the maturity page. Verify both list the new command, kind and Labs row.
- [ ] 7.4 Add changesets. Verify `openspec validate add-payload-content-service --strict`, `bun run check`, `bun run lint` and `bun run konsistent -- validate`, and that CI is green on the pull request.
