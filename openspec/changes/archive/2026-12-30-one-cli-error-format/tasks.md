# Tasks

> Every task with code follows the [use-effect skill](../../../.agents/skills/use-effect/SKILL.md),
> and every TypeScript file a task changes is checked in its final state with the traits server's
> `check_traits` against `.agents/traits` before the box is ticked. User-facing text goes through the
> [relkit-docs skill](../../../.agents/skills/relkit-docs/SKILL.md) or the `docs-writer` agent.
>
> [inventory.md](inventory.md) is the acceptance list. A task that names one of its sections is
> verified with one test per line of that section, not one per command or class. A site found while
> working is added to the inventory first.
>
> Each phase lands its own tests and runs only the suites it touches. A phase that adds a code adds
> its catalog entry and regenerated page in the same commit; entries that do not fit a catalog file
> near its size limit go in a new file. A file near 250 lines gets a helper split out before it grows.

## 1. Record, printer, redactor and library errors

- [x] 1.1 Add the `Failure` record, the coded-error base and the redactor in `relkit/diagnostics/failure`, without Effect or catalog imports, and register the entry in `packages/relkit/package.json`, `scripts/release-package-contract-tables.ts`, `scripts/maturity-features.ts`, `scripts/maturity-coverage-paths.ts` and `apps/docs/scripts/public-api-manifests.ts` (design D1, D5). Verify the package typecheck, a test that the launcher's import graph loads no Effect module, and one redactor test per form D5 lists.
- [x] 1.2 Add `found`, `expected`, `owner` and `causes` to `Diagnostic` and carry them through every site of inventory section P (D2). Verify the fields survive a cached check, the dev check worker, the build record, template checks and CI annotations, and that `tests/compiler/fixtures` are unchanged.
- [x] 1.3 Add the printer in `relkit/diagnostics/failure-printer`: terminal layout with frame, redirected forms, JSON object with `output`, the stream taken from the caller, with the wrapping moved from `packages/cli/src/failure-report.ts` (D3, D6). Verify unit tests for wrap, alignment, wrapped causes, `suggestion` in place of the fix, a narrow width and each output, and that a built server contains no catalog text.
- [x] 1.4 Render diagnostics through the printer in `reporter-render.ts`, keeping redirected output and its stream. Verify `packages/relkit/tests/diagnostics/reporter.test.ts` passes without snapshot changes.
- [x] 1.5 Move the library errors of inventory section O to the coded-error base, split over two sessions: runtime packages first, then `packages/better-auth`, `packages/testing` and `packages/inspector`. Copy the record through `refusalOf`, `refusedError` and job failure records; keep the deprecation reporter protocol's message complete (D4). Verify their unit tests, that each `message` is one sentence, and that the fix and docs are on the error's `failure` field.
- [x] 1.6 Let a catalog fix name the commands it applies to, and review every entry whose fix names a command, starting with `RELKIT_DB_DEPENDENCY` (D14). Verify a printer test that drops a fix under another command, and the regenerated error pages.
- [x] 1.7 Add `scripts/error-presentation.ts` in report-only mode with today's sites as its allow-list (D13). Verify unit tests for each rule and that the report lists the inventory's sites.
- [x] 1.8 Have the `effect-reviewer` agent review the phase diff, and fix what it finds. Verify the phase's tests again.

## 2. One path in the CLI, `create-relkit` and the launcher

- [x] 2.1 Make `toFailure`, `createReporter` and the catch of `runCli` build and print records, keep every failure of a `Cause` with several, and replace the fixed sentences for `db` and `migrate` in `main.ts`; leave the `next:` detection in place until 5.7 (D4, D5, D6). Verify `packages/cli/error-presentation.test.ts` with refreshed snapshots, a test with two failures in one `Cause`, and that `--json` keeps `code` and `message`.
- [x] 2.2 Catch failures outside `runCli` through the printer, per inventory section A, with the handler of D8: abort, wait for cleanup, print, exit 1; own handlers in the check stages, evaluator, prewarm child and check worker; none in built servers. Verify one test per line of section A's first five lines, each in text and `--json`, and that an uncaught error during `dev` leaves no application process behind.
- [x] 2.3 Launcher: records, `--json`, codes for invalid JSON, permission errors, a missing `npx` or `pnpm` and a `bun` that cannot be spawned; forward SIGHUP; split a helper out of `launcher/index.ts` first. Verify `packages/relkit/tests/launcher/missing-cli.test.ts` and one test per case.
- [x] 2.4 `create-relkit` and the CLI's `create` path: records and warnings per inventory section B, except the nested check (4.4). Verify the `create-relkit` tests and that `EACCES` is not published as the code.
- [x] 2.5 End the progress line before any result or diagnostic for every command and every check stage that has one; print a cleanup failure after the main error as a record; print the outcome line for every command that fails in a terminal; print the stop line on Ctrl+C for every command, with the applied-state line for `db` and `migrate`; treat SIGHUP as a stop (D11). Verify an order test and an outcome test per command, a cleanup-failure test and a cancelled `db migrate up` test.
- [x] 2.6 Usage errors: the closest match as a command on its own line, kept with the list of available commands, and an example for a missing option; the parser's own text, the root menu and removed commands; split a helper out of `cli-effect-runtime.ts` first. Verify tests for `relkit add constant`, `relkit add route` without `--mode`, `relkit add middleware` without `--path`, an unknown root command and `relkit deploy`.
- [x] 2.7 Move `--verbose` from `dev` to the shared root flags as D3 describes. Verify `relkit --verbose dev`, `relkit dev --verbose`, `relkit create --verbose`, that every command still parses, and one shortened and one full failure.
- [x] 2.8 Have the `effect-reviewer` agent review the phase diff, and fix what it finds. Verify the phase's tests again.

## 3. `relkit check` and `relkit build`

- [x] 3.1 Set `found` and `expected` in `validateDomainId` and the other identity and reference rules that compare two values. Verify the affected `expected.diagnostics.json` fixtures, `bun run test:compiler`, and that `check` and `build` print the same finding the same way.
- [x] 3.2 Provide source text to the renderer in `check` and `build`, loaded only after a finding exists; group, shorten and count TypeScript and bundler findings in a terminal; report type errors even when the bundler fails first (D3, D10). Verify a test with three errors on one line, a frame test and a build where both fail.
- [x] 3.3 Give `RELKIT_BUILD_FAILED` its cause at both creators and for every error `build` can catch; make every node and edge validator name the kind, ID and file (D5, D9). Verify the `promptId` case names the agent and its file, an edge case, a node with an invalid ID, and that no text output contains `graph.nodes[`, `Graph nodes[` or `Graph edges[`.
- [x] 3.4 Fix the remaining sites of inventory sections H and I: coded records for the stale-auth gate, "Application check failed." and "Application build failed."; evaluator exit, timeout and output kept; missing TypeScript reported; config issues without the fixed example; `diagnostics.json` redacted. Verify one test per line.
- [x] 3.5 Add the check rule for a constant registered twice with both locations (D8). Verify a compiler fixture.
- [x] 3.6 Measure `start-unchanged` and `build-unchanged` with `scripts/benchmark-dev-loop.ts` against their one-second budget. Verify the recorded numbers.
- [x] 3.7 Have the `effect-reviewer` agent review the phase diff, and fix what it finds. Verify the phase's tests again.

## 4. `relkit add` and `relkit create`

- [x] 4.1 Run the nested check with `--json`, read the result from stdout only, accept the check result and the gate's error object, set `owner` from the plan, decide pending steps from codes (D7). Verify `tests/generator/add-transaction.test.ts`, an add that leaves `RELKIT_AUTH_ENTITIES_STALE` pending and keeps its files, a warning on stderr beside a good result, and a 1.9.0 result, mixed output lines, no JSON and a crash.
- [x] 4.2 Build the add failure as a record, delete the patterns in `add-check-failure.ts` and the `report` field with its two types from `create-relkit`; show what a name was normalized to. Verify `packages/cli/tests/scaffolding/add-check-failure.test.ts` rewritten on data, a generated file that clashes with a project file, and the regenerated API pages.
- [x] 4.3 Fix the remaining sites of inventory section C: own codes for file, permission and registry failures; a fetch timeout; "Nothing was changed" only after a successful rollback, else the files left behind; package-manager output passed through. Verify one test per line.
- [x] 4.4 `create`: read the nested `relkit dev --prepare --json` and doctor as data from stdout; pass install and git output through. Verify the generator tests for a failed install and a failed check.
- [x] 4.5 Run `relkit add service pub_settings` and an add in a project with its own error in a copy of a generated project, in a real terminal and redirected. Verify against the `cli-scaffolding` scenarios and keep both outputs in the ignored `.relkit/one-cli-error-format/` for the pull request.
- [x] 4.6 Have the `effect-reviewer` agent review the phase diff, and fix what it finds. Verify the phase's tests again.

## 5. `relkit dev`

- [x] 5.1 Carry the application's error from the child as a record with its file and line; add `RELKIT_APP_START_FAILED`; keep the last bytes of child output; hold first-start output for at most two seconds or 64 KiB and print failure, held output, outcome in that order; stop relabelling application stderr as `WARN` (D8). Verify `packages/cli/tests/commands/dev-candidate-diagnostic.test.ts`, an application that prints more than 64 KiB before it throws, and one that hangs.
- [x] 5.2 Give the first-start sites of inventory section J their own codes and causes: a bad `PORT`, a busy port, a failed environment load, a readiness timeout with its last error; make `RELKIT_DEV_COMPILE_FAILED` carry its diagnostics as causes. Verify one test per line, in text and `--json`.
- [x] 5.3 Print the reason whenever `dev` stops itself: application exit after ready, watcher error, activation defect; exit non-zero. Verify one test each and that Ctrl+C still prints no error.
- [x] 5.4 Fix the running sites of section J: a crashed `tsc --watch`, global tsconfig errors, a reload worker crash, check-worker errors as records, the Inspector being unavailable. Verify one test per line.
- [x] 5.5 Print type errors in watch mode through the printer; delete the layout in `dev-log-reload-format.ts`. Verify the dev log tests.
- [x] 5.6 Apply the internal-error rule of D8 with real package roots. Verify a RelKit bug called from a handler, a linked package and a database outage.
- [x] 5.7 Delete the `next:` detection in `errorLines`, now that no producer writes it. Verify `rg` finds no `next:` text in a message under `packages/*/src` and that no failure prints two fixes.
- [x] 5.8 Have the `effect-reviewer` agent review the phase diff, and fix what it finds. Verify the phase's tests again.

## 6. `relkit start`, the built server and `relkit docker`

- [x] 6.1 Give the `start` sites of inventory section K their own codes with found and expected values and the fix: a build made by another version or with other hashes, a broken build, an option or port out of range, a missing `bun` or `node`, a busy port found by a probe, a stop deadline. Verify one test per line.
- [x] 6.2 Make "exited with code N", "did not become ready" and an exit after ready carry the server's own error; classify an uncoded startup error of a built server as `RELKIT_APP_START_FAILED` without a file (D8). Verify a missing variable under `relkit start`, an uncoded throw in a production build, and JSON log lines in production mode.
- [x] 6.3 Fix the built-server sites of section K: the raw rethrow, a failing shutdown that replaces the startup error, generated `CODE: message` text, the two empty `catch` blocks, the unhandled shutdown rejection, native codes in `recordRuntimeFailure`; keep the migration result's shape and add its cause. Verify one test per line.
- [x] 6.4 `relkit docker`: an unreadable `package.json`, a failed write with what was written, and a config failure that today becomes a success note. Verify one test each.
- [x] 6.5 Have the `effect-reviewer` agent review the phase diff, and fix what it finds. Verify the phase's tests again.

## 7. The other commands

- [x] 7.1 `db migrate`, per inventory section F: records through the worker schema, any catalog code accepted, the real cause redacted, a true statement per subcommand of what was applied, distinct codes for a bad `package.json`, a version mismatch and a missing package. Verify one test per line, including a password in the URL.
- [x] 7.2 `auth generate`, `add auth`, `remove auth`, per section E: the same, and the right code and exit status for a database failure. Verify one test per line.
- [x] 7.3 Imports, `remove service` and the middleware mount, per the first seven lines of section D. Verify one test per line.
- [x] 7.4 `service diff`, `service info` and the registry client, per the rest of section D: 401 and 403 as an authentication failure, replies redacted. Verify one test per line.
- [x] 7.5 `migrate`, `migrate layout` and `rename`, per section G: a `Cause` with several failures, the recovery code and record path first, no `RELKIT_LAYOUT_FAILED` for `rename` or code migrations. Verify one test per line, including a publish failure whose restore also fails, a missing `git` and a missing rollback record.
- [x] 7.6 `graph` and `env`, per section M. Verify one test per line.
- [x] 7.7 `doctor`, `client`, `cache` and `docker`'s shared reads, per section M. Verify one test per line.
- [x] 7.8 `jobs`, per section N: a 2xx reply that cannot be read is a failure, the body of a failed reply is kept redacted, local errors keep their own code. Verify one test per line.
- [x] 7.9 `inspector`, per section N, in the CLI and in `packages/inspector/src`. Verify one test per line.
- [x] 7.10 `mcp`, per section N. Verify one test per line.
- [x] 7.11 Delete the remaining text readers named in the inventory. Verify `rg` finds no pattern on `next:` or a leading code in `packages/cli/src` and `packages/relkit/src`.
- [x] 7.12 Have the `effect-reviewer` agent review the phase diff, and fix what it finds. Verify the phase's tests again.

## 8. Runtime request errors

- [x] 8.1 Write one error record for every branch of inventory section L, once per request, with the function, route or middleware ID; in development add the file, the failing fields as path, expected type and received kind, and the first project frame; split a helper out of `response-mapping.ts` first (D12). Verify one test per line, that a received value never appears in the log, that production writes no message or stack, and that the response body is unchanged.
- [x] 8.2 Release a request's error records before its request line in development logs, keeping the pairing and the 256-request limit (D11). Verify two parallel failing requests.
- [x] 8.3 Have the `effect-reviewer` agent review the phase diff, and fix what it finds. Verify the phase's tests again.

## 9. Guard, sweep and docs

- [x] 9.1 Read what the inventory lists under "Not read", add what is found and fix it. Verify one test per added line.
- [x] 9.2 Make `scripts/error-presentation.ts` fail in `bun run prepush` and the pull request workflow, with its allow-list at its final size and a row in the rules table of `CONTRIBUTING.md` (D13). Verify the script passes on the tree and fails on each rule's fixture.
- [x] 9.3 Rewrite "Messages" in `WRITING.md`, the error page generator's format line and the CLI pages that quote output, split over two sessions; add the changeset and upgrade guide sections that D16 calls for. Verify `bun scripts/user-text.ts`, `bun scripts/breaking-migrations.ts`, `bun run test:docs` and the docs review checklist.
- [x] 9.4 Run every case and rule of rel-kit/relkit#301 and one failure per inventory section against a generated project, in a terminal and redirected. Verify each against its scenario and keep the outputs in the ignored `.relkit/one-cli-error-format/` for the pull request.
- [x] 9.5 Have the `effect-reviewer` agent review the phase diff, and fix what it finds. Verify the phase's tests again.

## Decided

- The owner asked for one change covering every command, not one command at a time (2026-12-29).
- Two reviews by separate sessions found gaps in two drafts; their site lists became `inventory.md`, and tasks are verified per line of it.
- Changed `message` text and a move from no code or `RELKIT_INTERNAL_ERROR` to a real code ship as Fixed. A move from one published code or exit status to another ships as Breaking with a guide section (D16).
- The usage requirement keeps the list of available commands that `cli-scaffolding` already promises, and adds the closest match above it.
- No task waits for the pull request: tasks 4.5 and 9.4 save their outputs, and opening the pull request posts them.
- The guard runs inside `bun run check`, which `prepush` and the pull request workflow both run, so no workflow file changes.
- A production server keeps writing request errors to the observability sink only.
- RPC, realtime, agent and MCP tool-call errors stay out: they answer a client, not the terminal.
- `relkit/diagnostics/failure` and the printer stay free of Effect (D1), so the traits that ask for Effect array helpers, `Option` and namespace imports do not apply there. The documented-exports rule of this repository wins over `explain-surprises-not-statements`.
- The printer takes the catalog as an option: a server prints the advice its errors carry and never loads the catalog.
- An editor's deprecation message stays one text with its code, because the editor shows a single field.
- A stored job failure keeps the record of a coded error without its causes: a database driver quotes the row it refused. An error of the application adds no words, as before.
- `groupNotAccepted` answers a caller, so its message has no code and no docs link; its catalog page names the error.
- Every catalog fix that names a command was reviewed. Only `RELKIT_DB_DEPENDENCY` surfaces under commands its fix does not fit; ten others now say "run the command again" or "build or start the app again". The rest are raised by the command they name, or repair a stale build under any command.
- `@relkit/postgres` may import `relkit/diagnostics`: a failed run stores the failure record of a coded error.
- `relkit add route` has no `--path` option (its path is positional), so the missing-option case is `--mode` for a route and `--path` for a middleware.
- A stop keeps the status of its signal for every command: `db` and `migrate` ended with 130 for SIGTERM and SIGHUP too, and now end with 143 and 129. This is Breaking (9.3).
- A cancelled prompt is a stop: it prints the stop line, not a failure block. `--json` still gets the coded failure.
- A cleanup warning names the cause of each release that failed, with secrets masked. Before, it named only the kind of cause.
- The progress line is RelKit's own: the spinner of `@clack/prompts` reads keys and ends the process with status 0 on Ctrl+C.
- An uncaught error waits at most ten seconds for the cleanup of the command, then the process ends.
- A command's modules load through `Effect.promise`: a module that cannot be loaded is a broken installation, so it is a defect with its own code, not a failure a command could recover from.
- Every record is masked where it prints, not where it is made: a worker or a driver chose some of its words.
- After a result went out under `--json`, a later failure prints on standard error, so standard output keeps one document. `jobs runs watch` writes one document per event and keeps its failure there.
- An error nothing caught in a process that imports the project's files is the project's, so it has its own code and prints its stack.
- The CLI process imports `relkit.config.ts` too, so an uncaught error with a file of the project on its stack is the project's there as well, and names the file and line.
- An error after a command ended prints on standard error without an outcome line: the result is already out and stays true. In the first step of a check, which has printed nothing yet, it is the result, and the check fails.
- The built executable is a bundle with its own copy of the CLI's classes, so an uncaught error is recognized by its name, not with `instanceof`.
- `relkit db migrate up` and `down` name the migrations the run itself finished and the database still records, through the `onMigration` option of the run. A read of the log before the run would need a second connection on MySQL, and could count what another run applied.
- An uncaught error is the project's when the innermost frame that is not a dependency is a file of the project, or when the value is no `Error`: RelKit throws nothing else.
- `migrate-run.ts` keeps its `any` for the modules it loads from the application: their types belong to the version installed there.
- The path inside the graph is not printed anywhere, `--json` included: the kind, the ID and the file name the definition, and the path only helped someone reading RelKit's own data.
- A bundler error with a place in a source file keeps the code `RELKIT_BUILD_FAILED`, one finding for each. Redirected output prints no source frames and one line for each finding.
- The file-kind failure is `RELKIT_FILE_KIND`: `RELKIT_PATH_INVALID` already names a route path that is not valid.
- In a type error only a string written as a type is masked in `diagnostics.json`: masking `password: string` would hide the error.
- The missing database driver is still read from the words of the import error, because Node gives no field with the package name. The finding keeps that error as its cause.
- The evaluator repeats what a file prints to its standard error at once, so the output survives an exit or a kill.
- A project without TypeScript of its own still gets a type check from RelKit's own. Only when that check finds a type error does `RELKIT_TYPESCRIPT_MISSING` say so: a clean project has nothing to explain.
- The probe reader keeps comparing the compiler's own text: a probe is a type the compiler prints, and it has no other channel.
- With 100 functions on the reference machine, an unchanged start takes 517 ms and an unchanged build 262 ms.
- Redirected and `--json` output of a failed `relkit add` does not say that nothing was changed: the outcome line is for a terminal (D3), and the exit status and the cleanup failure tell a script the rest.
- A failed `relkit add` brings back the lockfile of every package manager, also the one at the root of a workspace. What an install put in `node_modules` stays, so the outcome says so instead of "Nothing was changed."
- After a failed rollback the cleanup failure names what stayed, and the outcome says only that not every change could be undone, so the list prints once.
- A nested result is a check or doctor report first, and an error object only with a `RELKIT_*` code: the application may log an object with an `error` of its own.
- Every file of a project under creation counts as RelKit's, except `node_modules`, so an error in it asks for a bug report.
- `relkit dev` starts the server through a small entry of its own that sends the error as a record. When the application handles uncaught errors itself, that entry removes its own handlers, so the application behaves as in production.
- Node children of the CLI use source maps for the project's files, not for installed packages, so an error names the source line and the start stays fast.
- Output of a reload is held until the new version is verified. `dev` logs once why it stopped itself and returns a failure status; with `--log-level fatal` or `none` the reason prints after the log.
- The messages in `worker-log.ts` stay: a server log prints no catalog fix, so nothing is said twice.
- The use-effect skill forbids `unknown`. A caught value has no other type, so the CLI keeps it at that edge, as the code around it does.
- `relkit start` probes the address the server listens on (`RELKIT_HOSTNAME`, or `0.0.0.0`) and the address of its health checks. The second probe stops the start only for a port another program uses. An address the system refuses has its own code, `RELKIT_PORT_UNAVAILABLE`.
- A provider that fails keeps a built server up and not ready, as before; `relkit start` then names the logged failure as the cause.
- A built server logs the error that stopped its start, then ends with status 1. When the application listens for uncaught errors, the server throws the error again after the log, so an error tracker still gets it.
- A failure record is written also when the application captures no logs. The record of a failed cleanup has `cleanup: true`, so `relkit start` does not take it for the reason.
- An error while the modules of a built server load comes before its logger, so outside `relkit start` the runtime prints it raw, as before. `relkit start` shows it with its secrets masked.
- A production server that esbuild bundles has lines of at most 500 characters: Node prints the whole line that threw, and the error after it was lost in a full pipe. `bun build` has no such setting, so a server for Node that Bun bundled can still lose it.
- `relkit docker` reads the config after it wrote the Docker files, so a config it cannot read fails with those files in place. It ended with status 0 and a `note` before; the change of status and the removed field are Breaking (9.3).
- A pool that fails to close after its `relkit db` command finished does not change the result of the command. The auth worker accepts an in-memory database when it only writes a migration.
- `remove service` deletes the import's folder last, so a failure before it leaves an import that can be removed again.
- A `relkit doctor` check that cannot run is a failed check that says why, and the checks after it still run.
- `client-contract.json` is written last, so a pull that stops part way is not taken for a finished one.
- The Inspector prints the words of an error only when they are its own or its launcher's. Another error may carry a session credential, so its operation and the system's error are named instead.
- A job trigger is of unknown outcome only when the server was reached and its answer was lost. A refusal and a server that was never reached are `RELKIT_JOBS_REQUEST_FAILED`.
- `relkit check` no longer reads a code from the start of a message. Every package of this repository raises coded errors; an error of an older package keeps its words under `RELKIT_CHECK_FAILED`.
- A failed `relkit db migrate` shows the driver's error, which can quote the statement and a refused value: whoever runs it owns the database and cannot repair a migration without it. The connection's URL and password are masked. A stored job failure goes to readers of the run, so it stays without causes.
- A connection password is masked in what the application, the driver and the database said, not in RelKit's own words: a password such as `postgres` would garble the names and commands in them.
- `relkit rename` and `relkit migrate` report files that could not be put back also after Ctrl+C; the exit status stays the signal's.
- The Inspector's contributor server keeps its inherited output: it runs only in this repository, and its own failure follows it.
- Breaking moves of phase 7 for 9.3: `graph --hash` with a bad value (exit 1 to 2); database failures of the auth commands (`RELKIT_AUTH_CONFIG` with 2 to their own code with 1); a refused or unsent `jobs trigger` (`RELKIT_JOB_SUBMISSION_UNKNOWN` to `RELKIT_JOBS_REQUEST_FAILED`); 401 and 403 of a registry (`RELKIT_SERVICE_REGISTRY_UNREACHABLE` to `RELKIT_SERVICE_REGISTRY_DENIED`); a broken service contract (`RELKIT_SERVICE_UNKNOWN` to `RELKIT_SERVICE_CONTRACT_INVALID`); failures of `rename` and `migrate` without a code (`RELKIT_LAYOUT_FAILED` to their own); an MCP session that is there and unusable (`RELKIT_MCP_NO_SESSION` to `RELKIT_MCP_SESSION_UNUSABLE`); a wrong Inspector option (exit 1 to 2).
- A value thrown by a middleware or a route handler that is not an `Error` is wrapped in one, so its 500 now carries a request ID like every other.
- A request that failed because its client left writes no error record: no one got the 500.
- A request that reaches no route, such as one the server refuses to start, is named by its path in development only. A path can hold a customer's identifier.
- A 500 for a provider's or a database's failure keeps the driver's own words in the development log, with its bound parameters masked; only a schema's words are left out.
- A failure outside every handler goes through the server's log (`onError` of the listener). An embedder without one gets a single line on standard error, in place of a raw `console.error`.
- When a function fails and a middleware then throws over its answer, both errors are recorded: they are two failures, and dropping one would hide it.
- A key the schema does not declare, such as one of a record, is written as `[key]`: it can be an email address.
- A validator of the application that throws keeps its own words in the development log, like any error of the application.
- The errors of a control-plane request print at once in development: it has no request line to wait for.
- The traits server had no credits left from the review fixes of phase 8 on, so the reviewer agent read the traits instead of `check_traits`.
- Production prints a record for a failed job attempt and event delivery, unlike for a request: no response and no request line shows them. It holds the code and the IDs, and none of the error's words. A failed socket message is part of a request, so production keeps its record in the observability store, like that of a 500.
- A loop or a retry that fails again and again writes a reason once, and again after it worked in between. A database that is down is one line for each loop that needs it, not one a second. A telemetry exporter does not say when it works again, so each of its reasons is written once per process.
- What a provider, an exporter or a held send threw is named by its kind, native code and status, since its words can hold a credential or the event it refused. A server that could not be reached is named with its address.
- Three wrappers of the database client are looked through for a refused connection. An application's own error that wraps one keeps its words.
- A request to a job service that reached no server fails for certain only where RelKit sends it once (the Inngest run API). The Inngest client and the Trigger.dev SDK send again by themselves and throw the last error, so a job they could not send keeps its unknown outcome, now with the error as its cause: an earlier try may have arrived, and a caller who submits again would run the job twice.
- `useChannel` keeps trying after a refusal and gives the reason in `error`: stopping would strand a feed that a login is about to open.
- A migration behind another run's MongoDB lock says so through `process.emitWarning`: the driver has no log of its own, and the wait can last ten minutes.
- The guard accepts an empty `catch` whose comment says why the error does not matter, and leaves a `catch` that returns an ordinary value to review, and reads Clack's `cancel` and `log.*` only in files that import Clack: other objects have a `log` too.
- The cause line of a failed request or job leaves out what a driver said behind one of RelKit's database errors: it quotes stored values, and the privacy tests of notifications hold that back in development too.

## Workflow follow-up

- Commit, run `bun scripts/ci-local.ts --full` on the commit, push once it passes and open the pull request with
  `Closes #301` and the outputs saved by tasks 4.5 and 9.4.
- Archive the change before merge.
