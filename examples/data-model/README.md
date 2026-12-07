# Data model showcase

The example covers SQLite CRUD with `relkit/database` entities, schemas from
`User.schema`, composite unique selectors, one transaction per invocation, a replaced
`findOne` and added methods in the entity's `extend`.

From this directory, use a new local file:

```sh
export DATABASE_PATH=./data-model.sqlite
bun run db:migrate
bun run check
bun run typecheck
bun test
bun run dev
```

The entities live in `src/services/database/entities`; `relkit db migrate create`
(`bun run db:generate`) writes a migration from their diff into
`src/services/database/migrations`, and `relkit db migrate up` (`bun run db:migrate`)
applies it. The `20260831090701_initial` folder is the Drizzle history this sample
had before `relkit/database`; it is kept as history and no longer run.

A database that the Drizzle migration already created keeps its rows: run
`bun ../../packages/cli/dist/bin.js db migrate create --initial` once. It records the
first migration as applied without running it, and leaves the old
`__drizzle_migrations` log as it is. `relkit db migrate status --check` then proves the
entities match. The service opens a connection; it does not create tables.

`users.registerMember` inserts a user and membership together. `users.updateUserEmail`
uses generated update/select validation. Both are internal workflow examples without public
write routes; add authorization before exposing them. Only `listUsers` is mounted at `/users`.

See the Database pages in `apps/docs/content/docs/modules/database/` for setup, modeling,
customization, migrations, and testing. Tests apply generated migrations to isolated
databases; the migration test verifies that a second shared-tooling run preserves rows.
