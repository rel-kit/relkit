# Proposal

## Why

RelKit errors are built as text in many places and printed by several unrelated printers, so the
same failure reads differently in each command and often hides its cause
([rel-kit/relkit#301](https://github.com/rel-kit/relkit/issues/301)). Fixing one message at a time
leaves the rest as they are; this change gives every failure RelKit prints one record and one
printer, and a check that keeps it so.

## What Changes

The promise: every failure and warning that RelKit itself prints, from any command, goes through one
record and one printer. Output of the user's own code and of third-party tools is passed through,
shortened and attributed, not rewritten.

- One failure record carries what a message needs as data: the code, what happened, the value found
  and the value expected, where, the source lines, whose file it is (the project's or one RelKit
  wrote), the fix or the rule's own suggestion, the docs page and the errors it wraps.
- One printer turns that record into terminal text, redirected text and the `--json` error object.
  `relkit`, `create-relkit`, the launcher, the diagnostics renderer, the `relkit dev` log, the
  Inspector's start and the built server's start use it.
- In a terminal a failure prints as one headline and labelled lines (`Cause`, `Where`, `Fix`,
  `Docs`), wrapped at the terminal width without breaking a word. Redirected output keeps today's
  one-line forms and today's stream.
- A wrapper adds context and nothing else: one cause, one fix and one docs link, from the innermost
  error that has them. A cause from a database, provider, authentication or configuration error is
  redacted before it is shown.
- A failure is kept where it happens: no `catch` drops or replaces its cause, a file that cannot be
  read is not treated as absent, and a failed step is never reported as success. The sites are
  listed, by file, in [inventory.md](inventory.md), which is the acceptance list of this change.
- `relkit dev` says why it stops itself.
- Errors keep their fields from where they are raised to where they are printed, across worker and
  child processes. The code that reads a printed message back with a pattern is removed; `relkit add`
  reads the project check's findings as data.
- Failures outside the command runner are caught: the start of the CLI binary, the check stages,
  uncaught exceptions, unhandled rejections and cleanup failures.
- A user or environment mistake is never `RELKIT_INTERNAL_ERROR` and never printed at `WARN`: a busy
  port, a stale build, a bad option value, a missing variable and an application that throws at start
  each carry their own code.
- A message names the user's thing: a descriptor by its name and file, never a graph index.
- A fix is printed only where it works: a catalog fix names the commands it applies to.
- Findings passed through from TypeScript and the package manager are grouped, shortened and
  counted; the full text stays available with `--verbose`, now on every command, and in `--json`.
- A progress line ends before an error starts, the cause prints before its consequence, and in a
  terminal a final line states the outcome.
- Warnings follow the same shape: deprecations, dependency warnings and scaffold warnings.
- A request that fails at runtime logs the function, its file and the field that failed validation.
  The response body does not change.
- Usage errors print the command to run on its own line.
- A source check in `bun run prepush` and CI fails on a hand-built message and on any error written
  outside the printer.
- `WRITING.md`, the error pages and the changelog describe the new shape.

- **BREAKING**: a failure that today carries the wrong published code or exit status gets the right
  one, such as a database failure reported as `RELKIT_AUTH_CONFIG` with exit 2. Each is listed in
  the changelog with an upgrade guide section; no application code changes.

No code, exit status or JSON field is removed or renamed, and no output moves between stdout and
stderr. The text of `message` changes for some codes: it becomes one sentence, without embedded
`next:` and `docs:` lines or a whole nested check output. Codes are the stable interface
(`WRITING.md`), so this ships as Fixed with the affected codes listed in the changelog.

## Capabilities

### New Capabilities

- `error-presentation`: the one failure record, how it prints in a terminal, in redirected output
  and as JSON, how wrapped errors, ownership, redaction, found and expected values, ordering,
  warnings and process-level failures behave, and the check that keeps every error on this path.

### Modified Capabilities

- `user-facing-text`: "Actionable messages" names the parts of a message and points at the one
  shape.
- `compiler-graph`: "Structured portable diagnostics" gains the found value, the expected value and
  wrapped causes; a constant registered twice becomes a check finding.
- `cli-scaffolding`: "Add results and failures are stable" says what a failed project check reports
  and how the JSON failure object grows.
- `development-loop`: a new requirement on how a failed start or reload reports an application
  error.
- `http-runtime`: a new requirement on what the error log of a failed request names.

## Impact

- Code: `packages/relkit/src/diagnostics` (record, printer, renderer, catalog, deprecation
  warnings), `packages/cli/src` (binary entry, reporter, `runCli`, check stages, every command and
  its workers, status lines), `packages/create-relkit/src`, `packages/relkit/src/launcher`, the coded
  runtime errors of emails, PDFs, notifications, imported services and the database module,
  `packages/relkit/src/provider` (dependency warning), `packages/relkit/src/graph` (validators),
  `packages/relkit/src/runtime-hono` (request error log), `packages/better-auth` (schema mismatch),
  `packages/inspector` (start errors), the built-server templates in `packages/cli/src/commands`.
- Public surface: additive fields on `Diagnostic` and on the JSON error object; a new Effect-free
  entry `relkit/diagnostics/failure` for the record and the printer; `--verbose` on every command.
  The `report` field added to `AddScaffoldError` for #301, not yet released, is replaced.
- Tests: about 146 test files assert on error text; redirected output keeps its form, so each phase
  refreshes only what it moves.
- Docs: `WRITING.md` "Messages", generated error pages, CLI pages that quote output, `CHANGELOG.md`.
- Samples: no source change; recorded output in tests is refreshed.
- Not in scope: the Inspector UI, the client package, and the error mappers of RPC, realtime, agent
  and MCP tool calls. They answer a client, not the terminal.
