# Deployment

A RelKit application ships as one container image, built from a `Dockerfile` that `relkit docker` writes once; the file is the user's afterwards. Deploy only when the user asks, and never create, change or delete hosted resources without their explicit approval: pushing an image or creating a service on a host can incur cost.

## Before any deploy

Run, from the application root, and fix every failure first:

```sh
bun run check
bun run typecheck
bun run test
bun run build
```

`relkit build` needs no store variables. The image keeps no durable state on its own disk: jobs, schedules and durable events run on a Postgres `database` entry or a job service in `providers`, and `relkit check` fails with `RELKIT_APP_STORE_REQUIRED` when they have none. To add the Postgres entry, which reads `DATABASE_URL`:

```sh
bun run relkit add jobs --provider postgres
```

A `sqlite()` database is a file: a container loses it without a volume.

## Write the Docker files

```sh
bun run relkit docker
```

| File            | What it holds                                                                              |
| --------------- | ------------------------------------------------------------------------------------------ |
| `Dockerfile`    | A build stage, a production dependencies stage and a small runtime stage                   |
| `.dockerignore` | Keeps `node_modules`, `.relkit`, `.env` files, `.git` and local databases out of the build |
| `compose.yaml`  | One development service per kind of store the config names: Postgres, Redis, MinIO for S3  |
| `.env.local`    | The development values of those services; names already in the file are left alone         |

The lockfile beside `package.json` picks the package manager and the runtime: `bun.lock` builds on Bun, `package-lock.json` and `pnpm-lock.yaml` build on Node 24. `--runtime node` runs a Bun project on Node. None or more than one lockfile stops with `RELKIT_DOCKER_LOCKFILE_REQUIRED`. A file that differs stops the command with `RELKIT_DOCKER_FILE_CONFLICT`; show the user the difference before rerunning with `--force`, which replaces only the `Dockerfile` and `.dockerignore`. A `compose.yaml` that differs is never replaced: the command prints the service blocks and variables it lacks. A config with no stores gets no `compose.yaml`.

The install runs before the source is copied, so a source edit reuses it. If the install reads other project files, add them to that `COPY` line.

## Develop with the services

```sh
docker compose up -d
bun run dev
```

Postgres is the pgvector image on Postgres 16; ports bind to loopback with fixed development passwords. `relkit dev` reads `.env.local`; a missing store variable stops the start with `RELKIT_PROVIDER_ENV_MISSING` and names it. A second entry of one kind uses the same container, since its variables fall back to the plain names; a second `storage` entry gets its own bucket and `<KEY>_S3_BUCKET`. `docker compose down` stops the services and keeps their volumes. RelKit starts, stops and tracks no container itself.

## Build and run the image

```sh
docker build -t my-app .
docker network create my-app
docker run -d --name my-app-db --network my-app -e POSTGRES_PASSWORD=dev -e POSTGRES_DB=app postgres:16-alpine
docker run --rm --name my-app -p 3000:3000 --network my-app -e DATABASE_URL=postgres://postgres:dev@my-app-db:5432/app my-app
curl -f http://127.0.0.1:3000/healthz
```

Expect `{"status":"ready","live":true,"ready":true}`. An app with no stores needs only `docker run --rm -p 3000:3000 my-app`. Inside a container, `127.0.0.1` is the container itself: reach a store by its name on the network or the address the host gives. The build never reads `.env` files, and the image holds none.

## What a host must provide

| A host must provide                                                 | Why                                                             |
| ------------------------------------------------------------------- | --------------------------------------------------------------- |
| One always-on container, Linux, HTTP on `PORT`                      | Workers, schedules and event delivery run in the server process |
| `DATABASE_URL` to Postgres, when jobs, events or schedules are used | Durable state is not kept in the container                      |
| Redis and S3 variables, when the config names them                  | Cache, realtime, agent state, uploads                           |
| A health check on `/healthz`, HTTP 200 when ready                   | Traffic must wait for providers                                 |
| SIGTERM and 70 s before kill                                        | The server drains for 60 s                                      |
| WebSocket pass-through, when realtime is used                       | Long connections                                                |
| `RELKIT_TRUST_PROXY=1`, only behind a trusted TLS proxy             | Otherwise clients could forge the scheme                        |

Each entry reads its variables from the host by its key, as [configuration](config-environments.md) describes; set secrets in the host's secret store. A missing variable keeps `/healthz` at 503 and names the variable in the log. The image runs as a non-root user and needs no writable root file system.

Function-style container hosts, which keep a container only while a request is open, answer HTTP but do not run jobs, schedules, events or WebSockets unless they offer an always-on mode. RelKit makes no claim for them.

## Migrations

The server does not change a Postgres database: while a migration is pending it stays not ready (`/healthz` 503) and logs `RELKIT_DB_MIGRATION_PENDING`. Run the build's migrate entry once, from the new image, before it takes traffic, as the host's pre-deploy step:

```sh
docker run --rm --network my-app -e DATABASE_URL=postgres://postgres:dev@my-app-db:5432/app my-app node server/migrate.js
```

It applies every pending migration of every database service and holds a lock, so two replicas running it apply each migration once. On a Bun image, run it with `bun` instead of `node`. A host with no pre-deploy step runs the migrate entry and then `server/start.js` in one command. A `sqlite()` database lives on the runtime's volume: the image's start entry, `server/start.js`, applies its migrations before starting the server. A server whose database holds migrations newer than the image starts and warns with `RELKIT_DB_MIGRATION_UNKNOWN`; it never runs `down`.

## Scaling and workers

Several containers share Postgres safely: each schedule occurrence runs once and each job or event delivery runs on one instance at a time. To separate request handling from background work, run a second container from the same image with `RELKIT_WORKER_ROLE=worker` and set `RELKIT_WORKER_ROLE=api` on the one that serves requests.

## Health and shutdown

- `/healthz` answers `200` once every provider is ready and `503` before and while draining; the image's Docker `HEALTHCHECK` reports the same.
- `/_relkit/v1/health/live` answers while the process runs.
- On `SIGTERM` the server stops admitting requests and drains within `RELKIT_DRAIN_TIMEOUT_MS` (60 seconds by default).

Report the image, the host and URL when deployed, the commands run, and any step that was skipped or not verified.
