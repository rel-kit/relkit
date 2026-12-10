/**
 * Codes for deprecated APIs. A deprecated API keeps working for one minor release, warns with its
 * code through `deprecated()`, and names its replacement. The three codes below belong to APIs
 * removed in 1.0.0; they stay in the catalog so their error pages still resolve.
 */
import type { DiagnosticCodeEntry } from "./codes.types.js";

export const deprecatedCodes = [
  {
    code: "RELKIT_DEPRECATED_APP_PACKAGE",
    title: "@relkit/app was removed",
    happened:
      "The application imports `@relkit/app`. RelKit's core package became `relkit` in 0.9.0, when `@relkit/app` was deprecated; it was removed in 1.0.0, and no `@relkit/app` release works with RelKit 1.0.",
    fix: "Run `relkit migrate` to rewrite `@relkit/app` imports to `relkit`, then remove `@relkit/app` from your dependencies.",
  },
  {
    code: "RELKIT_DEPRECATED_BETTER_AUTH_OPTIONS",
    title: "Better Auth options were removed",
    happened:
      "`defineBetterAuthService` received Better Auth options. That form was deprecated in 0.9.0 and removed in 1.0.0: the service takes the instance `betterAuth()` returns, as `{ auth }`.",
    fix: "Write a Better Auth file with `betterAuth({ … })` and pass its instance as `defineBetterAuthService({ auth })`. Run `relkit migrate` to move the options into that file.",
  },
  {
    code: "RELKIT_DEPRECATED_TASK_LOGGING",
    title: "logging of a task was removed",
    happened:
      "A task sets `logging` in `defineTask`. The option never had an effect: no jobs backend read its `level` or its `redact` list. It was deprecated in 0.9.2 and removed in 1.0.0, so `defineTask` now refuses it.",
    fix: "Remove `logging` from the task. To keep a value out of recorded telemetry, list its key in `telemetry.redaction.redactKeys` of `defineApp`; to log less, set the application's log level.",
  },
] as const satisfies readonly DiagnosticCodeEntry[];

/** The code of a deprecated API, for `deprecated()`. */
export type DeprecatedCode = (typeof deprecatedCodes)[number]["code"];
