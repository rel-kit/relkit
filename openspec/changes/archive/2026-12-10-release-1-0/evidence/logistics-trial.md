# Logistics trial (task 1.1)

A copy of the logistics application, upgraded from RelKit 0.8 on Drizzle to `0.14.0` from npm as a
user would, on 2026-12-10. The original application was not touched. Every problem found is below,
ranked, with what fixed it on `feat/release-1-0`. Task 1.1 stays open until the owner has used the
copy for a day.

## Starting the copy for a day of use

The copy is the folder `logistics-platform-0-14` next to the original application. It has its own
Git history (one commit per upgrade step), pins `relkit`, `@relkit/*` at `0.14.0` from npm and runs
beside the original on other ports.

1. Redis must be running at the `REDIS_URL` of the copy's `.env.local` (database index 14 of the
   local Redis). Channels and agent state need it; `@relkit/local` is gone.
2. `bun install`, then `bun dev`. The API is on `http://127.0.0.1:3100`, the API reference on
   `/_relkit/v1/api-reference`.
3. `bun run inspector` opens the Inspector on `http://127.0.0.1:3310`.

What to try:

- Sign up, sign in, and the trip lifecycle: request, assign, start, report location, complete,
  history. Existing users, trips and messages from before the upgrade should show with correct
  dates.
- `GET /companies/:id/trip-report`, the report written with `queryBuilder`: trips and cargo weight
  per status for one company. Staff and company members get it; a driver gets `403`.
- Trips carry a `company` filter and `audit: true`: each trip write adds a row to
  `relkit_audit_records`. On `0.14.0` the `actor` column is `null` for trips written inside
  `database.transaction(...)` (creating a trip, reporting a location); that is fixed on the branch
  (F4 below) and not yet on npm.
- Notifications, messaging threads and the support assistant; the notification event functions run
  `delivery: "ephemeral"`, so a delivery is lost if the server stops mid-delivery.

## Problems

Time is the time the problem cost the trial, from first sign to a working step.

### Blocks the upgrade

| # | What a user hits | Where the docs or the error failed | Time | Fix |
| --- | --- | --- | --- | --- |
| F1 | On the Drizzle database before adoption, `relkit db migrate create` (and `relkit auth generate`) wrote a migration that dropped `__drizzle_migrations` and rebuilt all 15 tables through `__temp_alter` copies, then said "Next: relkit db migrate up". | MikroORM's schema generator was built before RelKit set its skipped tables, so a diff against the live database ignored them. Nothing warned. | 25 min | `8ffb8e27e` fix: a first migration keeps the Drizzle log and RelKit's tables |
| F2 | The same command on a database that already holds the entities' tables offers to rebuild them instead of saying the database must be adopted first. | The adoption order (`--initial` before any other migration) is in the guide, not in the command. | (with F1) | `428616835` fix: refuse a first migration on tables made before RelKit's migrations; `relkit auth generate` reports it as `RELKIT_DB_MIGRATE_FAILED` |
| F9 | `relkit db migrate create --initial` on a Drizzle database after adding `audit: true` (or any new entity) failed with "Migration failed. Check the database entry…", no table named. With F2 in place this would be a dead end. | MikroORM's "some tables already exist" refusal reached the command as a plain failure. | 10 min | `df5bc9d62` fix: create --initial on only some tables names the missing ones |
| P1 | Sign-up fails on the adopted database: Better Auth's 0.8 schema has `account.issuer` `not null`. `relkit dev` reports `RELKIT_AUTH_SCHEMA_MISMATCH`, whose message is clear. | 0.13 removed the migrate rule that handled it; the adoption guide and the changelog do not mention the column; `relkit db migrate create` says "No changes" and `status --check` passes, so the user writes the migration file by hand. | 30 min | Changelog `42f50420c`; docs note; hand-written migration in the copy |
| P2 | Better Auth's timestamps are seconds in the Drizzle tables and milliseconds for `t.datetime()`. | Documented in the adoption guide; it still needs a hand-written migration. | 10 min | none needed beyond the docs note |
| P3 | On SQLite, event functions that ran on `@relkit/local` need `delivery: "ephemeral"` or Postgres, and channels and agent state need a Redis `cache` entry. | The `@relkit/local` hint named Postgres for jobs and events only; the app failed again at `relkit dev` for channels. | 20 min | `4ddccf350` fix: the hint names Redis for channels and agent state; lead decision 22 |

### Costs real time

| # | What a user hits | Where the docs or the error failed | Time | Fix |
| --- | --- | --- | --- | --- |
| F3 | `relkit db migrate` with no subcommand (the 0.8 habit) reports `RELKIT_DB_MIGRATE_FAILED`, "Migration worker failed". | The usage error `RELKIT_DB_CONFIG` was swallowed by the command's catch-all. | 5 min | `7d440c47d` fix: relkit db migrate without a subcommand reports RELKIT_DB_CONFIG |
| F4 | Audit records of writes inside `database.transaction(...)` have `actor` `null`. | The transaction's session did not carry the invocation's actor. | 15 min | `d38deb087` fix: an audited write inside database.transaction records the actor |
| F5 | `relkit check` rejects importing `entities/trips.entities.ts` from another service with `RELKIT_DOMAIN_BOUNDARY` and suggests the database service's `service.ts`, although `relkit auth generate` itself writes `auth.entities.ts`. | Only `*.entity.ts` was public. The copy renamed the file to `trip.entity.ts`. | 10 min | `4a2d76f2a` fix: entities/*.entities.ts files are public like entities/*.entity.ts |
| F6 | `relkit migrate` listed nothing for the imports of `@relkit/local` and `@relkit/drizzle` in `relkit.config.ts` and the database service; the first sign was `relkit check` failing to load the config. | Its package map knew only the packages removed in 0.9. | 10 min | `b70db3684` fix: relkit migrate reports the packages removed after 0.9 |
| F7 | That `relkit check` failure reads "Cannot find module '@relkit/local' Require stack: <project>/noop.js" and does not name `relkit.config.ts`. | The loader's stack, not the importing file. | 5 min | open: the hint is fixed (P3); the file name is not |
| F8 | `findMany` `orderBy: { field, direction }` and the Better Auth repository key `user` stop type-checking. | The 0.13.0 changelog says the `findMany` call site is "unchanged" and does not mention the auth keys (`authUsers`…). | 15 min | `42f50420c` changelog; docs note |
| P4 | The copy's tests read `body.message` of an error; it is Problem Details `detail` since 0.9. | Documented in 0.9. | 2 min | none |

### Cosmetic

| # | What a user sees | Fix |
| --- | --- | --- |
| C1 | `relkit migrate` rewrites old `.agents/skills` markdown and lists code samples in it as changes to make by hand. | open |
| C2 | `RELKIT_DB_REPEATED_STATEMENT` shows `functionId: "An invocation"` instead of the function's id. | open |
| C3 | Better Auth logs "could not determine a client IP" for rate limiting in development. | open |
| C4 | `relkit dev --prepare` passes while `relkit dev` fails on the auth schema (P1). | open |
| C5 | `@relkit/app@0.14.0` is not marked deprecated on npm. | owner's npm action |
| C6 | `RELKIT_DB_MIGRATE_FAILED` from an adoption refusal carries the generic next step "Check your database connection settings and the failing SQL". | open |
| C7 | Without a `.snapshot.json`, `relkit db migrate create` on an adopted Drizzle database rewrites the tables whose column types differ from the entities (data is copied; the Drizzle log is kept). With the snapshot `--initial` writes, only the real change is generated. | open; only after a deleted snapshot |

## Checks

On the copy at `0.14.0` from npm: `relkit check`, `bun run typecheck`, `bun run test` (35 tests),
`relkit dev --prepare` and `relkit dev` on 3100 passed, and the routes listed above answered as
expected. Each fix was then checked once against the copy with `relkit` and `@relkit/cli` linked
from this branch: F2, F3, F9 on a copy of the database before adoption; F1 with the snapshot
removed; F5 by renaming the trips file back to `trips.entities.ts` (boundary error with the old
rule, none with the fix); F6 and P3 with a scratch file importing both packages; F4 with one trip
created on `relkit dev` (the new audit row names the actor). The pins were restored to `0.14.0`
and the scratch data removed. Node runs of the new tests are listed in `final-gate.md`.
