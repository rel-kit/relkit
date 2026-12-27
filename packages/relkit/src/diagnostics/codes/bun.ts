/** Codes reported by the Bun runtime adapter about the Bun release it runs on. */
import type { DiagnosticCodeEntry } from "./codes.types.js";

export const bunCodes = [
  {
    code: "RELKIT_BUN_VERSION_UNSUPPORTED",
    title: "Bun is too old",
    happened:
      "The server did not start because the running Bun is older than 1.4.1. Older releases can stop the whole server when a client leaves early.",
    fix: "Run `bun upgrade`, and set Bun 1.4.1 or later in `packageManager`, your `Dockerfile` and CI. `bun --version` shows the version in use.",
  },
] as const satisfies readonly DiagnosticCodeEntry[];
