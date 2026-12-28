---
name: relkit-deploy
description: Build and run a RelKit application's container image with `relkit docker`, and check what its host must provide. Use for RelKit deployment; not for local feature development.
---

# Deploy a RelKit application

A RelKit application ships as one container image. `relkit docker` writes the `Dockerfile`
once; the file is the user's afterwards, and RelKit never rewrites it. The image runs on any
host that keeps a Linux container running, with Postgres, Redis and S3 from the host or a
provider the user chooses. Work from the application's root and check the installed CLI's
`bun run relkit docker --help` before relying on an option.

Deploy only when the user asks. Creating a service, pushing an image or changing a host's
variables can incur cost: get the user's approval for the target, and never create, change
or delete hosted resources without it. Keep secrets out of logs, images and committed files.

## Prepare

1. Run `bun run check`, `bun run typecheck`, `bun run test` and `bun run build`, and fix
   failures in source or configuration. `relkit build` needs no store variables. A Bun project
   needs Bun 1.4.1 or later: on an older one the server refuses to start with
   `RELKIT_BUN_VERSION_UNSUPPORTED`.
2. Read `relkit.config.ts`. Each `defineApp` entry reads its variables by key: the entry
   `default` reads `DATABASE_URL` (`database`, `postgres()`), `REDIS_URL` (`cache`,
   `redis()`) and `S3_ENDPOINT`, `S3_BUCKET`, `S3_REGION`, `S3_ACCESS_KEY_ID`,
   `S3_SECRET_ACCESS_KEY` (`storage`, `s3()`); another key reads `<KEY>_` names first, then the
   plain ones. Job services in `providers` read their own names: `inngest()` needs
   `INNGEST_BASE_URL`, `trigger()` needs `TRIGGER_API_URL`.
3. Jobs, schedules and durable events need a Postgres `database` entry or a job service; the
   container keeps no durable state. A `sqlite()` database is a file that a container loses
   without a volume.

## Write the Docker files

```sh
bun run relkit docker
```

It writes `Dockerfile` and `.dockerignore`, and for a config with `database`, `cache` or
`storage` entries a `compose.yaml` (Postgres 16 with pgvector, Redis, MinIO) for development
plus their values in `.env.local`. The single lockfile beside `package.json` picks the package
manager and the runtime: `bun.lock` builds on Bun; `package-lock.json` or `pnpm-lock.yaml`
builds on Node 24 with no Bun in the image. `--runtime node` runs a Bun project on Node. No
lockfile, several, or one in a workspace root above the project stops with
`RELKIT_DOCKER_LOCKFILE_REQUIRED`. A `Dockerfile` written by an earlier release keeps its Bun
version: after an upgrade that raises the minimum, move it by hand or with `--force`. A differing file stops with `RELKIT_DOCKER_FILE_CONFLICT`:
show the user the difference before `--force`, which replaces only `Dockerfile` and
`.dockerignore`; a differing `compose.yaml` is never replaced, and the command prints the
blocks it lacks. Commit the files with the lockfile.

## Build and verify locally

```sh
docker build -t my-app .
docker network create my-app
docker run -d --name my-app-db --network my-app -e POSTGRES_PASSWORD=dev -e POSTGRES_DB=app postgres:16-alpine
docker run --rm --name my-app -p 3000:3000 --network my-app -e DATABASE_URL=postgres://postgres:dev@my-app-db:5432/app my-app
curl -f http://127.0.0.1:3000/healthz
```

Expect `{"status":"ready","live":true,"ready":true}`. An app with no stores runs with
`docker run --rm -p 3000:3000 my-app`. A missing store variable keeps `/healthz` at 503 and
logs `RELKIT_PROVIDER_ENV_MISSING` with the variable names (`RELKIT_PROVIDER_ENV_INCOMPLETE`
when only some are set). Inside a container, `127.0.0.1` is the container itself.

## What the host must provide

| A host must provide                                                         | Why                                                             |
| --------------------------------------------------------------------------- | --------------------------------------------------------------- |
| One always-on container, Linux, HTTP on `PORT`                              | Workers, schedules and event delivery run in the server process |
| `DATABASE_URL` to Postgres, when jobs, events or schedules are used         | Durable state is not kept in the container                      |
| Redis and S3 variables, when the config names them                          | Cache, realtime, agent state, uploads                           |
| A health check on `/healthz`, HTTP 200 when ready                           | Traffic must wait for providers                                 |
| SIGTERM and 70 s before kill; more when `RELKIT_DRAIN_TIMEOUT_MS` is raised | The server drains for 60 s, or for that variable                |
| WebSocket pass-through, when realtime is used                               | Long connections                                                |
| `RELKIT_TRUST_PROXY=1`, only behind a trusted TLS proxy                     | Otherwise clients could forge the scheme                        |

The image runs as a non-root user, needs no writable root file system and holds no `.env`
values; set secrets in the host's secret store. Several containers on one Postgres share the
work: each job run, event delivery and schedule occurrence runs once. Function-style container
hosts, which keep a container only while a request is open, answer HTTP but do not run jobs,
schedules, events or WebSockets unless they offer an always-on mode; RelKit makes no claim for
them.

## Migrations

The image does not change the database. Run the build's migrate entry once, before the new version
takes traffic:

```sh
docker run --rm -e DATABASE_URL=<url> my-app node server/migrate.js
```

On a Bun image, write `bun` for `node`. A `sqlite()` database migrates in `server/start.js`, so
it needs no step. A pending migration keeps `/healthz` at 503 and logs
`RELKIT_DB_MIGRATION_PENDING`.

From the build stage, which has the CLI and the source, the same step is
`./node_modules/.bin/relkit db migrate up`.

Do not migrate from every replica at startup.

## Report

Rich Inspector registration is excluded from production; do not add `@relkit/inspector` to the
image. In production a `POST`, `PUT`, `PATCH` or `DELETE` with no `Origin`, `Referer`,
`Sec-Fetch-Site` or cookie reaches its route, as a webhook does, so check that every route that
must not be public has `auth` or a signature check. After an authorized deploy, verify `/healthz` and a relevant request flow on the
deployed URL. Report the image, the host, the variables set (names only), the commands run,
and every step that was skipped or not verified. See the
[deployment page](https://relkit.dev/docs/operate/deploy-docker) for the full reference.
