# Failure site inventory

The acceptance list of this change. Two independent reviews read the code and listed every place
where a failure is created, replaced, swallowed or printed outside the shared path. A task that
names a section of this file is done when every line of that section has a test. A site found
later is added here first, then fixed. Line numbers are as of commit `66599a8ef`.

Paths: `cli/` is `packages/cli/src/`, `cmd/` is `packages/cli/src/commands/`, `rk/` is
`packages/relkit/src/`, `cr/` is `packages/create-relkit/src/`, `insp/` is `packages/inspector/src/`.

## A. Root, binary, launcher

- `cli/bin.ts:37`, `:83-104`: rethrow and uncaught await print a raw stack.
- `cli/command-load.ts:23`: a failed module import becomes a defect.
- `cli/cli-runtime.ts:53-99`: one failure thrown, the rest of the `Cause` lost; `:59-63` warnings go to a logger with both sinks off.
- `cli/check-stages.ts:73`, `:117`, `:120`, `cli/check-stage-children.ts:100-114`: temporary folder, JSON, write and spawn failures outside `runCli`; a corrupt stage file.
- `cli/runtime/bun-handoff.ts:48-51`: `bun` cannot be spawned, silently continues on Node.
- `rk/launcher/launch-bun.ts:59-60`, `:65-72`: missing `npx` or `pnpm` uncoded; SIGHUP not forwarded.
- `rk/launcher/index.ts:19`, `:33`, `:78`, `:98-103`: invalid JSON and permission errors uncoded; no `--json`; code parsed from text.
- `cli/cli-stop-line.ts:8`, `:15-20`: pattern on text; SIGHUP is not a stop signal.
- `cli/cli-cleanup-presentation.ts:36-40`: cleanup failure without code, printed before the real error.
- `cli/cli-effect-runtime.ts:125-135`, `:138-141`, `:155-156`: parser text, `deploy` and `local` fixed text.
- `cli/timings/timings-present.ts:73-79`: `timings: not printed` without a code.
- `cli/main.ts:78`, `:88-95`, `:96`: stop line skipped and a fixed sentence for `db` and `migrate`; SIGTERM and SIGHUP exit 130.

## B. `create` and `create-relkit`

- `cr/cli.ts:54-63`, `:120`, `:128`, `cr/bin.ts:9`: own printer, raw cause, warnings.
- `cr/generate-process.ts:34-35`, `:102-110`: native codes published; raw install, git, check and doctor output; output read as `stderr || stdout`.
- `cr/generate-preparation.ts:113-118`: the nested check is `relkit dev --prepare`.
- `cr/generator-errors.ts:47`: keeps only `RELKIT_` codes.
- `cr/generator-cleanup.ts:48`: failed rollback is an uncoded warning.
- `cr/prompt-driver.ts:66-68`: cancelled prompt may print two lines.
- `cr/create-help.ts:38`, `cr/launcher.ts:34`: hand-built text.
- `cli/scaffold-mutations.ts:47-64`: wrapped usage errors, warnings written directly.
- Own option parser: `--verbose` unknown.

## C. `add <kind>`

- `cli/scaffolding/add-transaction.ts:57-67`, `:114-117`: any other error, such as `ENOSPC`, becomes `RELKIT_ADD_VALIDATION_FAILED`.
- `cli/scaffolding/add-transaction-acquisition.ts:36-46`: failed rollback, so "Nothing was changed" can be false.
- `cli/scaffolding/add-transaction-verification.ts:36-42`: package-manager output printed whole.
- `cli/scaffolding/add-transaction-process.ts:115-125`, `cli/scaffolding/add-check-failure.ts`: codes and findings read from text.
- `cli/scaffolding/pdfcn-registry.ts:100-120`: `RELKIT_PDF_BLOCK_REGISTRY_UNREACHABLE`, fetch without a timeout.
- `RELKIT_ADD_INVALID_PROJECT`, `RELKIT_TEMPLATES_FOLDER_TAKEN`: not yet records.

## D. Imports, `remove service`, middleware mount, `service diff`, `service info`

- `cli/imports/import-codes.ts:49-64`: keeps code and message only; unknown becomes internal.
- `cli/imports/remove-service.ts:59-75`, `:79-107`: broken contract shown as "not installed"; a failure midway does not say what was removed; database step failure hidden in a result field.
- `cli/imports/middleware-mount.ts:44-46`: broken contracts ignored.
- `cli/imports/import-graph.ts:72-74`: corrupt graph counts as no graph.
- `cli/imports/provenance.ts:41-54`, `cli/imports/import-result.ts:76`, `:88`: registry failure as an uncoded "Warning:" line.
- `cli/imports/import-db-step.ts:38-42`: failed database step never reaches the reporter.
- `cli/imports/import-update.ts:102-108`: "no longer fits" findings as plain lines with exit 0.
- `cli/imports/service-target.ts:87`, `:123`, `:183`: every failure becomes `RELKIT_SERVICE_UNKNOWN`.
- `cli/imports/registry-client.ts:188-196`: 401 and 403 reported as unreachable; replies printed unredacted.
- `cli/imports/registry-config.ts:125`: unreadable `.npmrc` ignored.

## E. `auth generate`, `add auth`, `remove auth`

- `cmd/auth.ts:36`, `:63`, `:70-80`: cause replaced; "nothing was applied" for any worker problem; failed temp delete after success.
- `cli/auth/auth-worker.ts:63-69`: raw first line as `RELKIT_AUTH_CONFIG`, exit 2, even for a database failure.
- `cli/auth/auth-run.ts:57`, `:155`: files may already be written.
- `cli/auth/auth-application.ts:22`, `:40`, `:62`: unreadable files look absent.
- `cli/auth/auth-migration.ts:85`: driver errors rethrown raw.
- `cli/auth/auth.schemas.ts:45-60`: closed code list.
- `cli/auth/auth-stale-gate.ts:26-29`: swallows its errors.
- `cli/auth/auth-entities-render.ts:60`, `:88`, `:93`, `cli/auth/auth-entities-names.ts:38`: hand-built text.

## F. `db migrate`

- `cli/database/migrate-worker.ts:155-157`, `:167-178`: cause dropped; one sentence claims a rollback for every subcommand; a failing `close()` after success reports a failure.
- `cmd/db.ts:51`, `:58-61`, `:66`, `:72-91`: cause dropped; more than 64 KB of output kills the worker.
- `cli/database/migrate-application.ts:81-95`, `:114`: bad `package.json`, version mismatch and missing package all become "Install X"; pattern on text.
- `cli/database/migrate-imports.ts:60`: issues joined, codes lost.
- `cli/database/migrate-history.ts:25`, `:39-40`, `:51`: load reason lost; unreadable folder counts as empty.
- `cli/database/migrate.schemas.ts:50-65`: closed code list.

## G. `migrate`, `migrate layout`, `rename`

- `cmd/migrate-failure.ts:20-21`, `:34-39`, `:41-55`: handles one cause only; every uncoded failure is `RELKIT_LAYOUT_FAILED`; failures on stdout without fix or docs.
- `cmd/migrate.ts:40-42`: refused layout prints raw JSON in text mode.
- `cli/migration/code-operations.ts:93-111`: failing `git diff` reported as uncommitted changes.
- `cli/migration/layout-active-dev.ts:17-24`: missing `ps` or `lsof` gives the wrong code.
- `cli/migration/code-publication.ts:66`: "rollback changed nothing" after a refused partial restore.
- `cli/migration/layout-operations.ts:35`: `Effect.orDie` adds a second cause.
- `cli/migration/code-apply.ts:48-53`: warnings without codes.
- `cmd/rename.ts:41-50`: code and message only.

## H. `check`, `dev --prepare`

- `cli/command-project.ts:39-42`, `:117`: stale-auth gate returns an error object; "Application check failed." has no code.
- `cmd/check-support.ts:23-55`, `:177`, `:190-203`: evaluator exit code, timeout and output dropped; missing driver parsed from text; fixed example and guessed line on config issues.
- `cli/compiler/discovery/evaluator-warm.ts:204-206`: warm evaluator output ignored.
- `cli/compiler/typescript-compiler.ts:64-76`: missing TypeScript falls back silently.
- `cmd/check-result.ts:45-49`, `:52-60`: `diagnostics.json` written before any redaction; native reason only as text.
- `cmd/check-failure-code.ts:17`, `cli/compiler/check-probes/probe-results.ts:91`, `:104`, `rk/diagnostics/diagnostic.ts:98-101`: text readers.
- `cmd/check-template-checks.ts:74-87`, `cli/editor-deprecations.ts:59-76`, `rk/diagnostics/reporter-ci.ts`: diagnostic field copies.
- No `DiagnosticSource` provided: no source frame.

## I. `build`

- `cmd/build.ts:61-73`, `cli/library/library-build-of.ts:39-48`: `RELKIT_BUILD_FAILED` keeps a message only; catches `CliAdapterError` only.
- `cmd/build-publish.ts:52-55`: type-check and bundler fail fast together, so a bundler failure can hide type errors.
- `cmd/build-bundle-process.ts:95-100`, `cmd/build-bundle-esbuild.ts:32-52`: bundler findings without location, stderr as one message.
- `cmd/build-stage-cohort.ts:152-160`, `rk/graph/graph-validation.ts:75-132`, `rk/graph/graph-validation-node.ts:57`: node and edge errors by graph path.
- `cli/command-project.ts:134`: "Application build failed." has no code.

## J. `dev`

- `cmd/ports.ts:44`, `:63`: bad `PORT` is a `RangeError`.
- `cmd/port-availability.service.ts:67-75`: busy port is a plain `Error`.
- `cli/services/dev-environment.service.ts:163-174`: environment load failure drops stderr and exit code.
- `cmd/dev-command-operation.ts:51-57`: `RELKIT_DEV_COMPILE_FAILED` with formatted findings as its message.
- `cli/supervisor/candidate-output.ts:51-55`, `:81`: retained output keeps the first 8 KiB; stderr marked `warn`.
- `cli/supervisor/verification-http.ts:52-55`: readiness timeout without the last error.
- `cli/supervisor/server-prewarm-child.ts:117-122`: unhandled prewarm rejection.
- `cmd/dev-activation-exit.ts:105-130`, `:135-165`: candidate exit hides the child's error; code stripped from text.
- `cmd/dev-activation.ts:165-186`: reload failure logged as strings.
- `cmd/dev-engine-start.ts:156-166`: "Inspector unavailable" without code or cause.
- `cmd/dev-engine-activation.ts:40-44`: reload worker crash as a cleanup note.
- `cmd/dev-activation-publish.ts:78-80`, `cmd/dev-watch-callbacks.ts:12-15`, `:50`, `cmd/dev-watch-worker.ts:59-65`, `cmd/dev-shutdown.ts:23`, `cmd/dev-log-format.ts:69`: `dev` stops itself and prints only "Stopping development server".
- `cli/dev-reload/typecheck-watch.ts:126-130`, `cli/dev-reload/typecheck-output.ts:9`: crashed `tsc --watch` ends silently; global tsconfig errors dropped.
- `cmd/dev-check-worker.ts:159-163`, `cmd/dev-check.schemas.ts:62-73`, `:93-108`: errors cross as text; diagnostic fields dropped.
- `cli/dev-reload/reload.ts:160-166`: reload-worker fallback is debug-only.
- `cmd/dev-log-format.ts:39-60`, `cmd/dev-log-reload-format.ts:43-57`, `cmd/dev-logger.ts:19`, `:66-98`, `cmd/dev-log-record.ts:14-70`: own layouts, text filters, swallowed logging errors.

## K. `start`, the built server, `migrate.js`

- `cmd/start-native.service.ts:26-30`: port range check; non-zero port returned without a probe.
- `cmd/start.service.ts:51-62`: option ranges uncoded.
- `cmd/start-built-workflow.ts:63-69`, `:112-140`, `cmd/start-built-validation.ts:8-46`, `cmd/start-built-artifacts.ts:45-117`: mismatched or broken build as plain errors.
- `cmd/start-process.service.ts:34-41`, `:56-70`, `:141`, `:155`: missing `bun` or `node` is internal; child output dropped without a sink; stop deadline failures uncoded.
- `cmd/start-health.ts:27-33`, `:52-59`: "exited with code N" and "did not become ready" drop the server's own error.
- `cmd/start.ts:44`: a non-zero exit after ready prints nothing.
- `cmd/build-server-tail.ts:36-39`: startup throw rethrown raw; a failing shutdown replaces it.
- `cmd/build-server-application.ts:46`: `CODE: message` from generated text.
- `cmd/build-server-provider.ts:39-41`: a rejected provider start leaves the server not ready.
- `cmd/build-server-database.ts:123`, `cmd/build-server-migrate.ts:26-61`: empty `catch`; own JSON shape without the cause.
- `cmd/build-server-shutdown.ts:39-40`: unhandled shutdown rejection.
- `cmd/build-server-runtime-support.ts:119-139`: native code or error name and raw message published.

## L. Failed requests

- `rk/runtime-hono/response-mapping.ts:47`, `:62-65`, `:73`, `:90`, `:126`, `rk/runtime-hono/response-mapping-encode.ts:23`, `:36`, `:90`: bare 500, some without a log.
- `rk/runtime-hono/problem-details.ts:39`, `rk/runtime-hono/route-response.ts:38-40`, `rk/runtime-hono/internal-endpoints.ts:75`, `cmd/build-server-http.ts:92-94`: bare 500 without the error.
- `rk/runtime/bun/index.ts:36-39`: raw `console.error`.
- `cmd/build-server-http-options.ts:40-42`: error logger set only outside production.
- `cmd/build-server-runtime-support.ts:149-164`: error records held until after the request line, in development logs.

## M. `graph`, `env`, `doctor`, `client`, `cache`, `docker`

- `cmd/graph.ts:35`: bad `--hash` exits 1, not 2.
- `cmd/graph-file.service.ts:49-65`: `EACCES` printed as "is not valid JSON".
- `cmd/graph-check-failure.ts:10-46`: last check's failure pasted into the message with a second code.
- `cli/command-dispatch.ts:210-228`: native code published.
- `cmd/env-project.service.ts:47-57`: syntax error or throw in `env.ts` printed as "was not found".
- `cmd/env-format.ts:142-148`: missing variable without code or fix.
- `cmd/env-imports.ts:77`: pattern on text.
- `cmd/doctor.ts:57-65`, `cmd/doctor-compat-metadata.ts:19`, `cmd/doctor-checks.ts:34`, `cmd/doctor-native.ts:101-108`, `cmd/doctor-config.ts:36`, `:75-81`, `cmd/doctor-runtime.ts:87`, `:134`: invalid `package.json` as "not found"; missing package manager stops every check; bind errors without the port; config reasons swallowed.
- `cmd/client-document.ts:32`, `cmd/client-check.ts:24-30`, `cli/services/client.service.ts:73`, `:127-131`: mistyped URL internal; invalid file as "No client contract"; refused connection internal; partial write.
- `cli/cache/cache.service.ts:166-178`: partial deletion not reported.
- `cmd/docker-project.ts:52-58`, `cmd/docker.ts:42`, `:53`, `:92`, `cmd/docker-compose.ts:33-40`: any read error is "No package.json"; write errors internal; a config failure becomes a success note.

## N. `jobs`, `inspector`, `mcp`

- `cmd/jobs.ts:171-175`, `cmd/jobs-rpc-support.ts:14-33`, `cmd/jobs-rpc-core.ts:43-47`, `:98-101`: any local error becomes `RELKIT_JOB_SUBMISSION_UNKNOWN`; `runs watch` does not say the run continues.
- `cmd/jobs-http.ts:75-83`: a 2xx reply with invalid JSON passes as success; the body of a 500 is dropped.
- `cmd/jobs-json.ts:18-19`, `:36`: invalid input file unexpected; unreadable manifest counts as none.
- `cmd/inspector.ts:63-99`, `cli/contributor-process.service.ts:61-66`: unreadable manifest is "not installed"; child output inherited.
- `insp/tool-main.ts:12-13`, `:59-72`: port error wording; bad option falls to the "unexpected" sentence; not-ready timeout, runtime failure and a later UI exit.
- `insp/ui-native.service.ts:134`, `insp/history.service.ts:30`, `insp/remote.service.ts:80`, `:93`: uncoded lines.
- `cmd/mcp.ts:34-40`, `:97`, `cmd/mcp-session.ts:26-27`, `:34-116`, `cmd/mcp-project.ts:42`, `cli/command-dispatch-tools.ts:20-33`: permission, timeout, 401 and version mismatch all become `RELKIT_MCP_NO_SESSION`; every import failure is a missing server; unhandled `connect` rejection; a five-minute kill not mentioned.

## O. Hand-built message text in libraries

- `rk/emails/runtime-errors.ts:14-15`, `rk/pdfs/runtime-errors.ts:15-16`, `rk/notifications/runtime-errors.ts:28-29`, `rk/notifications/service/group-errors.ts:9`, `rk/notifications/worker/worker-log.ts:14`, `:30`.
- `packages/better-auth/src/auth-schema.ts:62-73`.
- `rk/services/import-errors.ts:21-152`, `rk/services/export-runtime.ts:37`.
- `rk/database/database-errors.ts:67`, `mongo-activation.ts:28`, `database-logger.ts:62`, `database-tables.ts:88`, `entity-lifecycle.ts:93`, `invocation-session.ts:177`, `mongo-session.ts:48`, `:159`, `database-failure.ts:131`.
- `rk/engine/push-identity.ts:104`, `provider-registry-types.ts:29`, `registry.ts:48`, `model-readiness.ts:75`.
- `rk/provider/dependency-warning.ts:28-31`, `rk/provider/dependency-runtime.ts:34`, `rk/provider/dependency-preflight.errors.ts:28`, `:43`.
- `rk/diagnostics/deprecated.ts:40-43`, `cli/editor-deprecations.ts:66`.
- `cli/supervisor/verification-error.ts:8`, `cmd/jobs-rpc-support.ts:20`.
- `packages/testing/src/test-database-errors.ts:14`, `packages/testing/src/application-database-services.ts:86`.
- `insp/observability-local/local/duckdb-schema.ts:51`, `rk/observability/storage/segment-files-core.ts:142`.
- `rk/notifications/service/get-push-identity.function.ts:48`.

## P. Diagnostic field copies and schemas

- `rk/diagnostics/diagnostic-core.ts:33-44`, `cmd/dev-check.schemas.ts:62-73`, `rk/inspector-api/diagnostics.ts:30`, `cmd/check-template-checks.ts:74-87`, `cmd/graph-check-failure.ts:10-46`, `cli/editor-deprecations.ts:59-76`, `rk/observability/model-traces.types.ts:108-121`, `rk/diagnostics/reporter-ci.ts`.

## Q. Background work, integrations and the client

Read in phase 9. `int/` is `integrations/packages/`, `client/` is `packages/client/src/`.

- `rk/jobs/` task execution, `rk/engine/materialize-events.ts`: a failed job attempt or event delivery wrote no log record. Both now write one, whichever service runs them.
- `rk/engine/in-process-events.ts:45`, `int/postgres/src/runtime/events-provider.ts:76`, `rk/providers-local/events/router-admin.ts:88`: a dropped rejection of an ephemeral delivery. It stays, with a comment: the record above is written before it.
- `rk/engine/server-runtime/runtime-workers.ts`: a retried registration said nothing until it gave up, and a failing worker loop wrote the same line every second.
- `cmd/build-server-database.ts`, `rk/realtime/held-events.ts`: two records for one failed held send, without its reason.
- `int/postgres/src/runtime/database.ts:88`: the pool's loops wrote to the console instead of the server's log.
- `rk/runtime-hono/rpc-websocket.ts`: a socket closed with 1011 without a record.
- `rk/engine/provider-registry-lifecycle.ts`, `rk/engine/provider-registry.service.ts`: construction, readiness and release failures without a cause.
- `rk/agent-adapters/adapter-loop.ts:75`, `int/ai-sdk/src/runtime-invoke.ts:59`: a failed agent run lost what the model or tool threw.
- `int/inngest/src/runtime/submission.ts`, `int/inngest/src/runtime/runs.ts`, `int/trigger/src/runtime/sdk-native.ts`: an unknown outcome had no cause, and a request of the Inngest run API that reached no server had an "unknown" outcome.
- `int/inngest/src/runtime/runs.ts`: the text of a refused answer was dropped, and an answer that is not JSON counted as empty.
- `rk/observability/telemetry-exporter-lane-core.ts`, `int/otlp/src/runtime/exporter.ts`: a failed exporter was only a counter.
- `int/redis/src/runtime/redis-native.node.ts`, `int/redis/src/runtime/redis-native.http.ts`: a refused connection and a timeout without their reason.
- `int/mongodb/src/database/migration-lock.ts`: ten silent minutes behind another run's lock.
- `int/trigger/src/runtime/task-binding.ts`, `sdk-native.ts`, `subscription.ts`, `int/inngest/src/runtime/task-binding-support.ts`, `task-binding-function.ts`, `rk/jobs/schedule-reconciliation.ts`, `schedule-reconciliation-support.ts`: a bare code as the message.
- `int/inngest/src/runtime/runs.ts`, `int/trigger/src/runtime/sdk-mapping.ts:67`: a stored run error that is an object became "native error".
- `client/rest-sse.ts`: a stream that ended early looked complete.
- `client/react/realtime-session.service.ts`: the status `error` without the error.
- `cmd/dev-log-details.ts:30`, `cli/supervisor/application-failure.ts:70`, `cmd/check-redaction.ts:43`: paths compared with `/` alone, which misses Windows.
- `rk/graph/event-validation.ts`: an event function in a service's list passed `relkit check` and stopped `relkit dev` with `RELKIT_INTERNAL_ERROR`.

Not a defect: `int/redis` blocks on a read whose connection was lost, and the next read raises the error.
Out of scope: a record of its own for an event that ran out of deliveries. The record of its last attempt carries the attempt number.
