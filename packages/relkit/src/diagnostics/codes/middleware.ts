/** Codes `relkit check` reports for middleware a service owns and mounts it by name (Labs). */
import type { DiagnosticCodeEntry } from "./codes.types.js";

export const middlewareCodes = [
  {
    code: "RELKIT_MIDDLEWARE_NOT_LISTED",
    title: "Service middleware is not listed",
    happened:
      "A file in a service's `middleware/` folder defines middleware without a path, and the service's `middleware` list does not name it.",
    fix: 'Add its name, such as `"posthog.track"`, to `defineService({ middleware: [...] })`. It can stay unmounted, but its service must list it.',
  },
  {
    code: "RELKIT_MIDDLEWARE_PATH_REQUIRED",
    title: "Middleware has no path",
    happened:
      "Middleware defined without a path, as `defineMiddleware({ handler })`, is outside a service's `middleware/` folder, for example in `src/routes/middleware/`.",
    fix: 'Give it a path, as `defineMiddleware("/orders/*", { handler })`, or move it to `src/services/<service>/middleware/` and list it in that service\'s `middleware`.',
  },
] as const satisfies readonly DiagnosticCodeEntry[];
