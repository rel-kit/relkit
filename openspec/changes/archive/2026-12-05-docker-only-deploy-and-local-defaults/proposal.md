# Docker-only deploy, development services and a simpler defineApp

## Why

RelKit writes host-specific files (Railway, Vercel, Cloudflare, AWS) whose formats change without us:
Railway's docs say new services cannot use `railway.json` and that it stops being read on 2027-01-01.
A Dockerfile works on any container host.

The config has the same problem in small. `relkit add cache` writes `docker(redis())`, which has no production
connection, so `relkit build` stops until the developer rewrites it. And `defineApp` has one key per capability,
so one Redis is written three times with three functions, one Postgres twice, and `defaults` repeats the names.

## What Changes

- Add `relkit docker`: writes one `Dockerfile` and one `.dockerignore`, for Bun or Node and for Bun, npm or pnpm
  lockfiles. The image installs before it copies the source, and starts with the start entry that
  `relkit build` writes. It also writes a `compose.yaml` with the services the config uses, and their values
  in `.env.local`; its Postgres is the pgvector image.
- `defineApp` takes four objects of named entries: `database`, `cache`, `storage` and `providers`. The key of an
  entry is its name.
  - The database service, jobs, schedules and durable events use `database`; caches, realtime and agent state
    use `cache`; buckets use `storage`.
  - `providers` holds job services (`inngest()`) and AI models (`langchainModel()`).
  - One function per service: `postgres()`, `redis()`, `s3()` and new `sqlite()`. With no options they
    read variable names that come from the key: `DATABASE_URL`, `REDIS_URL`, `S3_*`, `LIVE_REDIS_URL`.
- Features need no config. `defineDrizzleService({ schema })` opens its client from `database`. To pick another
  entry there is one prop, `connection`; agents have `model` and `state`.
- Ephemeral events need no store. Durable events need a Postgres `database`, or `relkit check` fails.
- Development and production use the same connections. Nothing local stands in: a missing variable fails the
  start in both places and names it. Two database services that resolve to one database fail the start with
  `RELKIT_DATABASE_SHARED`.
- **BREAKING** Remove the `defineApp` keys `bucket`, `jobs`, `event`, `realtime`, `"agent-state"`, `model`,
  `defaults` and `deployment`; the functions `postgresJob`, `postgresEvent`, `redisRealtime`, `redisAgentState`;
  and the feature props `profile`, `service` and `stateProfile`.
- **BREAKING** Remove `docker()`, `@relkit/docker`, the local recipes, `relkit local`, and every local provider:
  `@relkit/local`, and with it the option to keep jobs on a mounted volume.
- **BREAKING** Remove `relkit deploy`, `relkit/deploy`, the Railway, Vercel and Cloudflare targets, the Workers
  runtime, `@relkit/aws`, `@relkit/pulumi` and `@relkit/cloudflare`. Vercel functions, Core today, get **no
  replacement**.
- **BREAKING** `inngest()` and `trigger()` need an address; today they fall back to `127.0.0.1`. The
  `RELKIT_INNGEST_BASE_URL` and `RELKIT_INNGEST_SERVE_ORIGIN` overrides are removed, and so is
  `RELKIT_POSTGRES_URL`.
- **BREAKING** Remove `@relkit/effect-mq` (Labs) and `effectMq()`. Its only Postgres store is Drizzle's, and
  Postgres jobs on a `database` entry cover the need.
- **BREAKING** `create --jobs` loses its Docker choices; the `tasks` template runs jobs on a Postgres `database`
  entry and ships a `compose.yaml`, like the agent and fullstack templates.
- No deprecation window, no `relkit migrate` rules and no migration guide: no production app uses RelKit yet,
  so the old spellings are removed in the same release, `0.13.0`, and the changelog shows each before and after.
  The versioning page, its spec and the release check change to say that those rules start at 1.0.
- Replace the Railway 1.0 criterion and the cloud newcomer tests with one image test.
- The `define…` call signatures do not change.

## Capabilities

### New Capabilities

- `application-configuration`: the keys of `defineApp`, which entry each feature uses, and how one is chosen.

### Modified Capabilities

- `deployment-targets`: one Docker output, the development services file and stated host needs; targets removed.
- `provider-bindings`: the same connections in development and production; named entries; `docker()`, local and
  infrastructure sources, `jobs` and `defaults.jobs` removed.
- `public-authoring`: the `defineApp` contract and the typed `connection` prop; `defaults` typing removed.
- `jobs-events`: delivery modes and stores; default selection without `defaults`.
- `local-provider-services`, `pulumi-aws-deployment`: every requirement removed.
- `release-stability`: tiers, the 1.0 image criterion, deprecation and migration rules that start at 1.0, and
  breaking releases before 1.0 that an approved change lists.
- `cli-scaffolding`, `tools-agents`, `realtime`, `jobs-provider-integrations`, `workspace-foundation`,
  `runtime-portability`, `developer-documentation`, `acceptance-verification`, `project-governance`,
  `agent-adapters`, `compiler-graph`, `development-inspector`, `typescript-compatibility`: follow the removals
  and the new names.

## Impact

Unmeasured estimate: up to 20,000 lines go. It counts whole files, some of them shared, so the true number is
lower. About 45 more source files mention local services or `relkit/deploy` and must be edited. Authoring types,
config normalization, the Drizzle service, event materialization, scaffolding, templates, examples and docs
change. The graph and the provider runtimes keep their capability profiles. Running cloud resources are never
touched.

**Depends on `separate-release-readiness-performance`.** That change modifies "Supported non-interactive
options" of `cli-scaffolding`, which lists `--cloud`, `--deploy` and the Docker job choices, and the creation
certification. Phase 2 rewrites the templates and the creator and makes the creation checks start
`compose.yaml`, so it starts only after that change is archived; its open tasks are acceptance and merge.
Phase 1 is additive and may start before. Task 2.2 then adds the deltas for that requirement, for "Default
generated projects are cloud free" and for the creation checks. Nothing in that change's folder is edited.

`local-provider-services` and `pulumi-aws-deployment` lose every requirement, so `.openspec.yaml` sets
`retire_capabilities: true` and the archive deletes both specs.

**Followed by `replace-drizzle-with-mikroorm`.** That change replaces `@relkit/drizzle` with `relkit/database`
and starts after this one is archived. It keeps what this change sets: the `database` key and its entry
functions, the `connection` prop, the selection rule, the same connections in development and production,
`relkit docker` with `compose.yaml`, and the rule that a breaking change before 1.0 needs only a changelog
entry. It replaces `defineDrizzleService({ schema })` with `defineDatabase({ entities })` and removes the
`client` option, so the Drizzle side of task 2.11 stays small. It also adds `mysql()` and `@relkit/mysql`,
once, on MikroORM, reading `MYSQL_URL`; this change adds neither, so that API does not break twice. Four of
its deltas modify requirements that this change adds; its `proposal.md` lists them. Three things are done
here so that it does not have to redo them: `@relkit/effect-mq` is removed here, the Postgres service of
`compose.yaml` is the pgvector image, and the image starts with a start entry, which that change extends to
apply SQLite migrations.
