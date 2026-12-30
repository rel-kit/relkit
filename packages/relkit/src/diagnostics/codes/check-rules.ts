/** Codes of the `relkit check` rules in `check` configuration, and of what a check could not use. */
import type { DiagnosticCodeEntry } from "./codes.types.js";

export const checkRuleCodes = [
  {
    code: "RELKIT_FUNCTION_ERROR_UNUSED",
    title: "Function declares an error it never raises",
    happened:
      "The opt-in `check.unusedErrors` rule is on, and a function lists an error in `errors` that its handler never throws or returns. The rule only looks inside the handler, so an error raised from a helper function also counts as unused.",
    fix: "Throw or return the error from the handler, or remove it from the function's `errors`.",
  },
  {
    code: "RELKIT_DEPENDENCY_UNUSED",
    title: "A declared dependency is never used",
    happened:
      'A function, task or event function lists a name in `dependencies` that its handler never reads, such as `cache: ["orders.rates"]` with no `context.cache.orders.rates` in the handler. A whole-service entry counts as used when the handler reads any member. A context the handler passes on whole counts as using everything. `check.dependencyUnused` sets the level; it is a warning by default.',
    fix: 'Remove the name from `dependencies`, or use it in the handler. Set `check.dependencyUnused` to `"off"` to silence the rule.',
  },
  {
    code: "RELKIT_HANDLE_IN_HANDLER",
    title: "A handler takes the application handle",
    happened:
      "A function, task or event-function handler calls `getRelkit()`. A call through the handle runs as `system`, not as the caller, and the graph does not show it. Middleware, raw routes, `server.onStart` and scripts may use the handle. `check.handleInHandler` sets the level; it is a warning by default.",
    fix: 'List what the handler uses in `dependencies` and reach it on the context, such as `context.functions.billing.charge`. Set `check.handleInHandler` to `"off"` to silence the rule.',
  },
  {
    code: "RELKIT_HANDLE_UNDECLARED",
    title: "Middleware or a raw route takes the application handle",
    happened:
      "A middleware handler or a raw route handler calls `getRelkit()`. The call works and runs as `system`, but the graph does not show it. `server.onStart` and scripts are never reported. `check.handleOutsideStartup` sets the level; it is off by default.",
    fix: "List what the handler uses in `dependencies` on the middleware or the route, and call it on the clients the handler receives: the third argument of a middleware handler, the second of a raw handler. Leave `check.handleOutsideStartup` off to keep using the handle.",
  },
  {
    code: "RELKIT_TYPESCRIPT_MISSING",
    title: "The project has no TypeScript of its own",
    happened:
      "`relkit check` runs the project's own compiler, and neither `typescript` nor `@typescript/native-preview` is installed. RelKit checked the types with the TypeScript it ships and found errors, which may differ from those in your editor.",
    fix: "Add `typescript` to the project's `devDependencies` and install it.",
  },
] as const satisfies readonly DiagnosticCodeEntry[];
