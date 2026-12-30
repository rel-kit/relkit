/**
 * The sites the error-presentation guard accepts. A count may only shrink: move the site to the
 * printer, then lower its number here.
 */
import type { AllowedSites } from "./error-presentation.types.js";

/** Every accepted site, with its reason. */
export const ALLOWED_SITES: readonly AllowedSites[] = [
  {
    file: "packages/cli/src/bin.ts",
    rule: "terminal-write",
    count: 1,
    reason: "Waits for the output before it ends a process that an uncaught error left open.",
  },
  {
    file: "packages/cli/src/cli-presentation.ts",
    rule: "terminal-write",
    count: 6,
    reason: "Writes the printer's lines at the end of a command.",
  },
  {
    file: "packages/cli/src/cli-reporter.ts",
    rule: "terminal-write",
    count: 3,
    reason: "Writes results and the printer's lines.",
  },
  {
    file: "packages/cli/src/supervisor/server-entry.ts",
    rule: "terminal-write",
    count: 1,
    reason: "The fallback of the application's process when the CLI that prints is gone.",
  },
  {
    file: "packages/cli/src/edge-failure.ts",
    rule: "terminal-write",
    count: 1,
    reason: "The fallback when the printer itself cannot be loaded.",
  },
  {
    file: "packages/cli/src/commands/build-server-failure.ts",
    rule: "terminal-write",
    count: 1,
    reason: "Sends the built server's log records to `relkit dev`, which prints them.",
  },
  {
    file: "packages/create-relkit/src/create-failure.ts",
    rule: "terminal-write",
    count: 1,
    reason: "Writes the stop line; failures go through the printer.",
  },
  {
    file: "packages/inspector/src/tool-main.ts",
    rule: "terminal-write",
    count: 1,
    reason: "Prints the help text; failures go through the printer.",
  },
  {
    file: "packages/cli/src/cli-logger.ts",
    rule: "terminal-write",
    count: 2,
    reason: "The sinks of the structured logger.",
  },
  {
    file: "packages/cli/src/command-dispatch.ts",
    rule: "terminal-write",
    count: 1,
    reason: "The sink of a command that runs without the CLI's own.",
  },
  {
    file: "packages/cli/src/commands/build-server-migrate.ts",
    rule: "terminal-write",
    count: 2,
    reason: "Writes the JSON result of a migration, which the CLI or the operator reads.",
  },
  {
    file: "packages/cli/src/commands/dev-logger.ts",
    rule: "terminal-write",
    count: 2,
    reason: "The sinks of the development log.",
  },
  {
    file: "packages/cli/src/compiler/discovery/evaluator-child.ts",
    rule: "terminal-write",
    count: 1,
    reason: "Sends the evaluator's reply to the CLI.",
  },
  {
    file: "packages/cli/src/local.ts",
    rule: "terminal-write",
    count: 1,
    reason: "Writes the printer's lines after the command has ended.",
  },
  {
    file: "packages/cli/src/main-effect.ts",
    rule: "terminal-write",
    count: 1,
    reason: "Writes progress for a caller that brings its own output.",
  },
  {
    file: "packages/cli/src/main.ts",
    rule: "terminal-write",
    count: 2,
    reason: "The process's own output, which every writer above receives.",
  },
  {
    file: "packages/cli/src/scaffold-mutations.ts",
    rule: "terminal-write",
    count: 1,
    reason: "Writes the printer's lines of a warning.",
  },
  {
    file: "packages/cli/src/scaffold-presentation.ts",
    rule: "terminal-write",
    count: 2,
    reason: "Writes notes and progress.",
  },
  {
    file: "packages/cli/src/timings/timings-present.ts",
    rule: "terminal-write",
    count: 1,
    reason: "Writes the timing report.",
  },
  {
    file: "packages/create-relkit/src/bin.ts",
    rule: "terminal-write",
    count: 1,
    reason: "The fallback when the printer itself cannot be loaded.",
  },
  {
    file: "packages/create-relkit/src/cli.ts",
    rule: "terminal-write",
    count: 3,
    reason: "Writes help, the result and the printer's lines of a warning.",
  },
  {
    file: "packages/relkit/src/launcher/index.ts",
    rule: "terminal-write",
    count: 2,
    reason: "Prints the version and the help text.",
  },
  {
    file: "packages/relkit/src/provider/dependency-runtime.ts",
    rule: "terminal-write",
    count: 1,
    reason: "Writes the printer's lines of a warning, before an application has a logger.",
  },
  {
    file: "packages/relkit/src/runtime-effect/logger.ts",
    rule: "terminal-write",
    count: 2,
    reason: "The default sinks of the application's logger.",
  },
  {
    file: "packages/relkit/src/runtime/unhandled-error.ts",
    rule: "terminal-write",
    count: 2,
    reason: "The one line of a listener that was given no `onError`, or whose `onError` failed.",
  },
  {
    file: "packages/testing/src/state-root.ts",
    rule: "terminal-write",
    count: 1,
    reason: "Says where a failed test's state was kept, on request.",
  },
  {
    file: "packages/relkit/src/inspector-api/jobs/filters.ts",
    rule: "lost-cause",
    count: 1,
    reason: "A token from a client stays opaque: the parser's error quotes it.",
  },
  {
    file: "packages/relkit/src/jobs/authorization-cursor-codec.ts",
    rule: "lost-cause",
    count: 1,
    reason: "A token from a client stays opaque: the parser's error quotes it.",
  },
  {
    file: "packages/relkit/src/jobs/run-id-codec.ts",
    rule: "lost-cause",
    count: 1,
    reason: "A token from a client stays opaque: the parser's error quotes it.",
  },
  {
    file: "packages/relkit/src/providers-local/buckets/pagination.ts",
    rule: "lost-cause",
    count: 1,
    reason: "A token from a client stays opaque: the parser's error quotes it.",
  },
  {
    file: "packages/relkit/src/runtime-hono/jobs/authorization.ts",
    rule: "lost-cause",
    count: 1,
    reason: "The answer to a client that may not know the job or run is always the same.",
  },
  {
    file: "packages/relkit/src/runtime-hono/jobs/cursors.ts",
    rule: "lost-cause",
    count: 2,
    reason: "A token from a client stays opaque: the parser's error quotes it.",
  },
  {
    file: "packages/relkit/src/runtime-hono/jobs/handlers-validation.ts",
    rule: "lost-cause",
    count: 1,
    reason: "The answer stays opaque: a schema's error quotes the run's stored data.",
  },
  {
    file: "packages/relkit/src/runtime-hono/jobs/projection.ts",
    rule: "lost-cause",
    count: 1,
    reason: "The answer stays opaque: a schema's error quotes the run's stored data.",
  },
  {
    file: "packages/relkit/src/notifications/client-receivers.ts",
    rule: "lost-cause",
    count: 1,
    reason: "This error can reach a log, and the lost one can quote a user's data.",
  },
  {
    file: "packages/cli/src/compiler/jobs/observability.ts",
    rule: "uncoded-log",
    count: 1,
    reason: "Counts an operation; its failure is reported by the one who asked for it.",
  },
  {
    file: "packages/relkit/src/contracts/operation-observer.ts",
    rule: "uncoded-log",
    count: 1,
    reason: "Traces an operation with the code of its error; the failure is reported by its owner.",
  },
];
