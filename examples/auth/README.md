# Better Auth showcase

From this directory, after installing workspace dependencies:

```sh
export DATABASE_PATH=./auth.sqlite
export BETTER_AUTH_URL=http://127.0.0.1:3000
export BETTER_AUTH_SECRET="$(openssl rand -base64 32)"
bun run db:migrate
bun run check
bun run typecheck
bun test
bun run dev
```

Open `http://127.0.0.1:3000`. Use the same hostname for the page and API. The secret
above is for a fresh local session; store a stable secret securely for subsequent
runs and deployments. Never commit secrets or database files.

Better Auth owns sign-up, sign-in, sign-out, and cookies. RelKit functions read
`context.auth.getSession()`. `/session` is public; `/account/profile` requires a
valid session. The HTML page exercises these flows without a frontend framework.
`src/platform/auth-client.ts` shows the native Better Auth TypeScript client.
`src/platform/browser-client.ts` is a separate RelKit transport-header example:
setting a bearer header does not enable server-side bearer authentication.

Better Auth's tables are entities generated from `src/services/auth/better-auth.ts` into
`src/services/database/entities/auth.entities.ts`, which the database service registers.
Never edit that file: change the Better Auth config, then run `relkit auth generate` (or
`relkit add auth <plugin>` to enable a plugin). It rewrites the entities and creates one
migration in `src/services/database/migrations`; review it and run `bun run db:migrate`
against the explicitly selected database. `relkit check` and `relkit dev` fail with
`RELKIT_AUTH_ENTITIES_STALE` when the config and the entities differ. The folders of the
earlier Drizzle migrations stay as history; a database they created adopts the first
migration with `relkit db migrate create --initial`, then `bun run db:migrate` applies
`drizzle_timestamps`, which turns the dates Drizzle stored in seconds into the
milliseconds the entities read, so existing sessions stay valid. Startup does not create
tables. Tests run on an in-memory test database with every table, never on your local
database; `tests/migrations.test.ts` adopts a Drizzle-created database.
