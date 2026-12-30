# Design

## Context

See [proposal.md](proposal.md) for the motivation. Two independent reviews checked the drafts
against the code. Their site lists are in [inventory.md](inventory.md), which is the acceptance list
of this change; this section is the corrected summary.

- Printers: the reporter (`createReporter`, `errorLines` in `packages/cli/src/main-support.ts`,
  called from the catch of `runCli`), the diagnostics renderer
  (`packages/relkit/src/diagnostics/reporter-render.ts`), `packages/create-relkit/src/cli.ts`, the
  launcher's `guidance` (`packages/relkit/src/launcher/index.ts`, which parses the code out of the
  message), the development log (`commands/dev-log-format.ts`, with its own type-error layout in
  `dev-log-reload-format.ts`), `commands/migrate-failure.ts`, `cli-cleanup-presentation.ts`, and
  `commands/build-server-migrate.ts`.
- Text built by hand: the coded errors of emails, PDFs and notifications, the notification group
  error, the Better Auth schema mismatch (`packages/better-auth/src/auth-schema.ts`),
  `provider/dependency-warning.ts`, `diagnostics/deprecated.ts`, `create-relkit/src/create-help.ts`
  and the `relkit add` check failure. More classes put `CODE:` inside `message`
  (`services/import-errors.ts`, `database/database-errors.ts`, `supervisor/verification-error.ts`).
- Text parsed back: `errorLines`, `commands/check-failure-code.ts`, `scaffolding/add-check-failure.ts`,
  `scaffolding/add-transaction-process.ts`, `commands/dev-log-format.ts`,
  `commands/dev-activation-exit.ts`, the launcher, `commands/env-imports.ts`, `commands/dev-logger.ts`,
  `commands/dev-log-record.ts` and `cli-stop-line.ts`.
- Causes are dropped by `RELKIT_BUILD_FAILED` (`commands/build.ts`, which catches only
  `CliAdapterError`), by `toFailure` (uncoded becomes `RELKIT_INTERNAL_ERROR`), by the candidate exit
  error, by the `db` and `auth` workers before the parent sees the error, by `commands/jobs-http.ts`
  and by `imports/import-codes.ts`.
- Failures outside `runCli` print a raw stack: `packages/cli/src/bin.ts`, `check-stages.ts`,
  `check-stage-children.ts`. No package installs an uncaught-exception or unhandled-rejection handler.
- User mistakes reported as internal errors: a busy port (`commands/port-availability.service.ts`),
  a stale or broken build (`commands/start-built-workflow.ts`, `start-built-validation.ts`), option
  ranges (`commands/start.service.ts`), a failed first check of `relkit dev`
  (`RELKIT_DEV_COMPILE_FAILED` with the whole formatted output as its message).
- A `Diagnostic` has no field for a found value, an expected value or causes. Its fields are copied
  one by one in `diagnostics/diagnostic-core.ts`, `commands/dev-check.schemas.ts` (also used by the
  check cache, the build record and the type-check verdict) and `inspector-api/diagnostics.ts`.
- `--json` errors are `{ code, message }` for the reporter and `create-relkit`. `migrate`, cleanup,
  the built server's migration and the check, build and doctor results have their own shapes. The
  launcher has none.
- Failed diagnostics print on stdout; coded failures print on stderr, except `migrate` and `rename`,
  which print theirs on stdout. The stream is per command.
- Many sites lose the cause before any record exists: a `catch` that replaces the error, a file that
  cannot be read treated as absent, a failed step reported as success (inventory sections D to N).
- At least three redactors exist. `sanitizeConfigMessage` masks URL user info and `name=value`
  pairs, keeps one line and cuts at 300 characters. `runtime-effect/failure-redaction.ts` handles
  Bearer, authorization and cookie values, and imports Effect.
- The built server is one bundled file without a source map, so a stack frame cannot tell project
  code from RelKit there.
- `relkit start` does not compare a build with the source; it checks versions and hashes.
  `relkit docker` starts no process; it writes files and prints `docker build` as a next step.
- The launcher imports only `diagnostics/codes`; the full diagnostics entry loads Effect.
  `create-relkit` already imports Effect. The runtime avoids importing the catalog
  (`provider/dependency-warning.ts`).
- `--verbose` exists only on `relkit dev`, declared on the subcommand; a root flag of the same name
  makes the parser throw.
- Output validation and unknown errors return a bare 500 from several branches of
  `runtime-hono/response-mapping.ts` and `response-mapping-encode.ts`; some log nothing. Response
  validation is skipped in production. The built server holds a request's error records until after
  its request line on purpose, in development logs only
  (`commands/build-server-runtime-support.ts`). In production the error logger is not set
  (`build-server-http-options.ts`); request errors go to the observability sink only.

A first fix for #301 is in the working tree: a labelled layout for the failed check of `relkit add`,
built by reading the check's printed text. This design keeps its layout and replaces its parsing.

Constraints: Core codes, exit statuses and `--json` fields are stable in 1.x; files stay at or below
250 lines; `Bun.*`, `bun:` and `node:` stay in runtime adapters; the launcher must stay light.

## Goals / Non-Goals

**Goals:**

- One record type and one printer, in an entry every package that prints errors can import cheaply.
- Fields travel with the error, across process boundaries; no text is parsed back.
- Every failure RelKit prints is covered, including those raised before or after the command runs.
- A failure is never lost before it becomes a record, never shown as success and never shown under
  the name of a different failure.
- A check that keeps new code on this path.

**Non-Goals:**

- Rewriting output of the user's code or of third-party tools. It is passed through.
- The Inspector UI, the client package and the RPC, realtime, agent and MCP tool error mappers.
- Changing the response body of a failed request.
- A setting for the layout.

## Decisions

### D1. Two entries without Effect

`relkit/diagnostics/failure` holds the record, the coded-error base and the redactor, and imports no
catalog. `relkit/diagnostics/failure-printer` holds the printer and imports the catalog. The runtime
imports only the first, so a built server contains no catalog text. The CLI, `create-relkit`, the
launcher and the Inspector's tool entry import both. Tests assert that the launcher's import graph
loads no Effect module and that a built server holds no catalog text. Both entries are registered in
`packages/relkit/package.json` and in the scripts that list public entries.

`Failure` fields: `code`, `message` (one sentence), `severity`, `headline`, `where` (file, line,
column, `owner`: `"project"` or `"command"`), `frame` (the source lines), `found`, `expected`,
`fix` (text, optional command, optional list of commands it applies to), `suggestion` (the rule's
own advice, which replaces the catalog fix as today), `docs`, `related`, `causes`, `output` (text
passed through from a tool or the application, with its source), `outcome`.

Alternative: the existing `relkit/diagnostics` entry. Rejected: it loads Effect, which slows the
launcher. Alternative: one entry for record and printer. Rejected: runtime errors would pull the
catalog into production servers.

### D2. `Diagnostic` gains `found`, `expected`, `owner` and `causes`

All optional. They are carried through every copy and schema in inventory section P, so they
survive a cached check, the check worker, the build record, template checks, CI annotations and
model traces. The check-cache key gains nothing: the fields derive from inputs
already in it. `owner` is set by the command that knows which files it wrote. `causes` lets
`RELKIT_BUILD_FAILED`, which is a diagnostic in the build result, keep its cause.

Messages keep stating both values in words, so text consumers lose nothing.

### D3. One printer, three outputs, today's streams

- Terminal: headline, then `Cause`, `Where` with the frame, `Fix`, `Docs`, then the outcome line.
- Redirected or CI: a located finding starts with `file:line:column - severity CODE: message`,
  followed by indented `next:` or `suggestion:`, `docs:` and `related:` lines, as today. An unlocated
  failure prints `CODE: message`, `next:` and `docs:`, as today. No headline and no outcome line are
  added, so redirected text changes only where a message itself changes.
- JSON: D6.

Each failure keeps the stream its command uses today: check and build findings on stdout, coded
failures on stderr, `migrate` and `rename` failures on stdout. The printer takes the stream from its
caller. The labelled `relkit add` layout built for #301 currently prints when redirected too; it
moves behind the terminal test.

The caller passes the width, whether output is a terminal, and `--verbose`. The printer reads no
globals. `check` and `build` provide the source text for the frame, as `dev` does today.

`--verbose` moves from `dev` to the shared root flags, and the `dev` declaration is removed in the
same edit, since two declarations make the parser throw. It is accepted before and after the
command, by the check-stage entry, `create-relkit`'s own parser, the launcher and the Inspector
tool, and is passed to nested processes. On `dev` it keeps raising the log level. Without it, long
types, stacks and passed-through output are shortened by the layout; with it, nothing is. The
printer and source text load only after a failure exists.

### D4. Coded errors carry fields; text detection goes last

A small base in the first entry gives a coded error its `code` and its `Failure`. Phase 1 moves the
library errors of inventory section O to it; their `message` becomes one sentence. The CLI's own
producers of embedded text move in their phases: the `relkit add` check failure in phase 4,
`RELKIT_DEV_COMPILE_FAILED` in phase 5. The `next:` detection in `errorLines` is deleted only at the
end of phase 5, after the last producer is gone, so no phase prints two fixes.

The record is copied wherever a coded error crosses the engine or a process: `refusalOf` and
`refusedError`, the worker result schemas and job failure records. The deprecation reporter protocol
keeps sending a message that is complete on its own, because another copy of `relkit` may read it.
A user's own log of `error.message` loses the `next:` and `docs:` lines; the fix and docs stay
reachable on the error's `failure` field, and the changelog says so.

`toFailure` reads the record off any error that has one, follows `cause`, keeps every failure of an
Effect `Cause` that holds several, and builds a record from `code` and `message` for the rest.

### D5. Wrappers keep their cause; causes are redacted

A wrapper sets `causes`. The printer shows the innermost cause with a fix as `Cause`, uses its
`fix`, `suggestion` and `docs`, and takes `headline` and `outcome` from the outermost.

Every cause is redacted when its record is created, before it is printed, written to a file such as
`diagnostics.json`, sent between processes or returned as JSON. A new Effect-free redactor replaces
`sanitizeConfigMessage` and keeps all lines. It masks URL credentials, secret query parameters,
`Authorization`, `Cookie`, Bearer and Basic values, secret-named pairs in plain and JSON form, known
key formats, and the exact values of environment variables declared secret, which the caller passes
in. Registry, HTTP and jobs replies pass through it too. Length is limited by the layout, never by
the redactor. `db`, `auth` and `jobs` therefore show their real cause where today they show a
generic sentence.

Workers send the record, not one line: the result schemas of the migration worker and the auth
worker gain the record, and their closed code lists accept any catalog code, so a new code no
longer fails decoding into a generic sentence.

### D6. The JSON error object grows

`{ ok: false, error: { code, message, … } }` gains `fix`, `suggestion`, `docs`, `where`, `found`,
`expected`, `owner`, `causes` and `output`. `message` stays one sentence and, for a wrapper, names the first
cause in words. The other shapes stay as they are and build their `error` member through the
printer: `migrate`, cleanup records, the built server's migration result, and the import and
remove results whose failed step is a field today. `check`, `build` and
`doctor` keep their result objects; their diagnostics gain the D2 fields. The launcher gains the
reporter's shape when `--json` is passed.

### D7. `relkit add` and `create` read the check as data

The nested check runs with `--json`. The reader takes the result from stdout only; stderr is
attached as passed-through output, so a warning on stderr cannot hide the result. It accepts both shapes the command can return: the
check result with diagnostics, and the error object that the stale-auth gate returns. It matches
each finding's file and `descriptorId` against the plan to set `owner`. The pending-steps decision
(keep the files when only a pending migration or stale auth entities are reported) reads codes from
the same data. `create` reads its nested `relkit dev --prepare --json` and its doctor the same way.

A failure that is not a check finding keeps its own code: a full disk, a permission error or an
unreachable registry is not `RELKIT_ADD_VALIDATION_FAILED`. "Nothing was changed" is printed only
after the rollback succeeded; otherwise the files left behind are listed.

The nested command is the project's installed CLI. The launcher refuses a version that differs from
the project's, so the mixed-version case is `@relkit/cli` run directly. The reader therefore
handles: a result without the D2 fields, output lines mixed around the JSON, no JSON at all, and a
crash. Each degrades to one record with the output as its message.

Package-manager output is passed through: its last lines in a terminal, all of it with `--verbose`.

### D8. Classification

- An error with a `RELKIT_*` code keeps it.
- Known environment and project mistakes get a code where they are raised: a busy port, a stale or
  broken build, an option out of range, a failed first check of `relkit dev` (which carries its
  diagnostics as causes, not as text), a watcher failure, a reload worker crash.
- An error thrown while the application loads or starts is a project error,
  `RELKIT_APP_START_FAILED`. In unbundled code (the CLI and the development server) it carries the
  first frame of the stack outside RelKit's real package roots, so a linked package counts as
  RelKit. In a built server, which is one bundled file, an uncoded startup error is always
  `RELKIT_APP_START_FAILED` without a file; `RELKIT_INTERNAL_ERROR` is never inferred from a bundled
  stack.
- `RELKIT_INTERNAL_ERROR` needs both: the throwing frame is inside RelKit in unbundled code, and no
  environment cause is known (a system error code such as `ECONNREFUSED`, `EADDRINUSE`, `EACCES` or `ENOSPC` is an
  environment cause with its own code). Its output is the message, the report link and the docs
  page; the stack prints with `--verbose`.
- A native code such as `ENOENT` is never published as the error code; it becomes the found value of
  a RelKit code.
- Child output that is not a record is the application's output and keeps its own level. On a first
  start it is held for at most two seconds or 64 KiB, then streams. The retained copy keeps the last
  bytes, not the first, so the error at the end survives. After a failure the order is: the failure,
  the held output under a label, the outcome line. This is new behaviour for first start and reload.
- `relkit dev` says why it stops itself: an application that exits after it was ready, a watcher
  error and an activation defect each print a failure record before the shutdown line, and the
  command exits non-zero.
- A process-level handler for uncaught exceptions and unhandled rejections aborts the invocation
  with the error as its reason, waits for cleanup up to the shutdown limit, prints and exits 1. The
  check stages, the evaluator, the prewarm child and the check worker install their own. It is not
  installed in built servers, where it would change the user's own handling.

A constant registered twice is found by the compiler, which knows both source files, as a
`relkit check` finding. The runtime resolver, which knows only names, keeps a coded error as the
fallback.

### D9. Names instead of graph paths

Every graph validator in `packages/relkit/src/graph`, for nodes and edges (`graph.nodes[…]`,
`Graph nodes[…]`, `Graph edges[…]`), fails with the kind, ID and source file. A node whose ID is
itself invalid is named by its file. The path stays in `--json` only.

### D10. Passed-through findings

TypeScript findings are already diagnostics. The terminal layout groups those with the same file and
line, shortens long types and prints a count line. Redirected output and `--json` are neither
grouped nor shortened. Bundler findings get the same treatment, and `build` reports type errors even
when the bundler fails first.

### D11. Order

- The progress line of every command that has one ends before the command writes a result or a
  diagnostic.
- A cleanup failure prints after the main error, as a record with its own code.
- Ctrl+C prints the stop line for every command. For `db` and `migrate` it is followed by one line
  that says what may already be applied and how to check it, as today's note does.
- Every command that fails in a terminal ends with its outcome line.
- Request logs stay paired in development logs: a request's records are held, and the error records
  are released first, then the request line. The 256-request limit stays.

### D12. The request error log

Every branch that returns a bare 500 writes one error record with the function ID and its source
file; a branch without a function names the route or middleware. The branches are those of
inventory section L. A 500 that already wrote a record does not write a second. Output validation adds each failing field as path, expected type and received kind; the
validation library's own message text is not logged, since it can quote the value. A thrown handler
error adds its first project frame. The response keeps its request ID, which the log record carries,
so the two can be matched. Response validation stays off in production. In production the record
goes where request errors go today, the observability sink, with the code, the function or
middleware ID, the request ID and the trace ID, and no message, stack or file name. Whether
production also writes it to stdout is the owner's decision (Open Questions).

### D13. The guard

`scripts/error-presentation.ts` parses source, as `scripts/check-logger-sinks.ts` does, and fails on:

- a string, template or array element that starts a `next:` or `docs:` line, outside the printer;
- a `message` argument of an error constructor that begins with a code, or with an expression,
  followed by a colon;
- a write to the terminal outside an allow-list: `console.*`, `process.stdout.write`,
  `process.stderr.write`, `io.stdout`, `io.stderr`, `log.*` and `cancel` in a file that imports Clack, and every Effect
  `logWarning` or `logError`, unless its annotations carry a `RELKIT_*` code or the allow-list names
  it;
- a `catch` with an empty body and no comment that says why, and a `catch` that throws or returns a new failure without passing
  the caught error as its cause. A `catch` that returns an ordinary value is left to review: whether
  "no value" is the answer or a lost error needs a reader.

It also reads generated server source inside template strings. It runs from phase 1 in report-only
mode with the full list of today's sites as its allow-list, and each phase shrinks that list; phase
9 makes it fail the build.

It covers `packages/cli`, `packages/create-relkit`, `packages/relkit`, `packages/better-auth`,
`packages/inspector`, `packages/testing` and `integrations/packages`. The allow-list names each
exception with its reason and may only shrink. What it cannot see is stated in the spec: inherited
child output and strings in generated server code, which tasks 6.x cover with tests.

### D14. A fix that works here

A catalog entry's fix may name the commands it applies to. The printer drops a catalog fix under any
other command and falls back to the cause's fix. `RELKIT_DB_DEPENDENCY` and the other entries whose
advice names a command are reviewed against the commands that can raise them.

### D15. Causes are kept at the source

Each site in the inventory that swallows or replaces an error is fixed where it is, by file:

- A `catch` that replaces an error keeps it as `causes`.
- "Not found" is used only when the file system says so (`ENOENT`). A file that cannot be read or
  parsed is reported as such, never treated as absent or empty.
- A failed step is never reported as success: an unreadable reply, a partial write, a partial
  delete and a failed rollback each say what was and was not done.
- A failure keeps the code of what actually failed, not the code of the nearest known case.

### D16. Stability

No code, exit status or JSON field is removed. A failure that moves from `RELKIT_INTERNAL_ERROR`, a
native code or no code to its own code ships as Fixed. A failure that moves from one published
`RELKIT_*` code or exit status to another ships as Breaking in a minor release, with its upgrade
guide section and changelog line; no `relkit migrate` rule is needed, since no application code
changes. The changesets name both groups and link the upgrade guide, whose tables list each move and
every code whose message text changed. A phase that
adds a code adds its catalog entry and regenerated page in the same commit; entries that do not fit
a catalog file near its size limit go in a new one.

### D17. One pull request, phased

The phases of `tasks.md` land as commits of one pull request, as the owner asked for one change; the
tree passes its checks after each. Phase 8 (request logs) does not depend on the CLI printer and may
move to its own pull request if the review of the rest is held up.

## Risks / Trade-offs

- [About 146 test files assert on error text] → Redirected output keeps its form (D3), and most
  tests capture redirected output. Each phase refreshes only what it moves.
- [Showing real causes leaks a secret] → D5 redaction, with a test that puts a password in a
  database URL and a token in a provider error.
- [A script matches the old `message` text] → Codes are unchanged; the changelog lists every code
  whose message text changed.
- [Classification blames the wrong side] → D8 needs two conditions for an internal error; tests
  cover a RelKit bug called from a handler, a linked package, and a database outage.
- [`relkit add` rolls back good files after reading the wrong shape] → D7 accepts both shapes; a
  test keeps the files of an add that leaves stale auth entities pending.
- [Start and build speed] → The printer runs only on failure and its entry is Effect-free; the
  `start-unchanged` and `build-unchanged` budgets are measured in phase 3 and the launcher's import
  graph is tested.
- [File size] → `launcher/index.ts`, `response-mapping.ts` and `cli-effect-runtime.ts` are near 250
  lines; the tasks that touch them split a helper file out first.
- [The guard blocks legitimate output] → The allow-list names each exception.

## Migration Plan

No user migration. The unreleased `AddScaffoldError.report` field and its two exported types are
removed in phase 4 before any release contains them. Rollback is a revert; no stored data changes.

## Open Questions

- Whether a production server also writes the request error record to stdout as one JSON line. The
  plan keeps today's behaviour (observability sink only) until the owner decides; task 8.1 is the
  same either way apart from one sink.
- The length at which a TypeScript type is shortened in a terminal: a constant chosen while writing
  the phase 3 tests.
- Whether the Inspector UI shows `found`, `expected` and `owner`. It can adopt them later.
