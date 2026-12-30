/** Codes reported by `relkit start`, which runs the server `relkit build` wrote. */
import type { DiagnosticCodeEntry } from "./codes.types.js";

export const startCodes = [
  {
    code: "RELKIT_START_BUILD_INVALID",
    title: "The build cannot be read",
    happened:
      "`relkit start` read a file of `.relkit/build` that is not what `relkit build` writes: broken JSON, a missing field or another path. The file was edited or cut short.",
    fix: "Run `relkit build` again, then `relkit start`. Do not edit the files of a build.",
  },
  {
    code: "RELKIT_START_BUILD_MISMATCH",
    title: "The build does not match this version of RelKit",
    happened:
      "The build was made by another version of RelKit, or its files come from different builds. A server started from it could behave differently from your source.",
    fix: "Run `relkit build` with the installed version of RelKit, then `relkit start`. Copy a build as a whole folder.",
  },
  {
    code: "RELKIT_START_NOT_READY",
    title: "The server did not become ready",
    happened:
      "The server's process runs, but its health check did not succeed in time. A database, a provider or a variable it needs is missing, or its startup code still waits.",
    fix: "Fix the error under the message. Without one, look for startup code that waits, such as a connection or an `await` outside of a function.",
  },
  {
    code: "RELKIT_START_OPTION_INVALID",
    title: "A start option is out of range",
    happened: "A time limit given to `relkit start` from code is not a whole number it accepts.",
    fix: "Give the option a whole number of milliseconds in the range of the message.",
  },
  {
    code: "RELKIT_START_RUNTIME_MISSING",
    title: "The runtime of the build is not installed",
    happened:
      "The server was built for Bun or Node.js, and `relkit start` did not find that program on the `PATH`.",
    fix: "Install the runtime, or build for the one you have with `relkit build --runtime bun` or `relkit build --runtime node`.",
  },
  {
    code: "RELKIT_START_STOP_TIMEOUT",
    title: "The server did not stop in time",
    happened:
      "`relkit start` asked the server to stop, then killed it, and its process or its output was still open after the limit.",
    fix: "Look for a process the application started that is still running, and stop it before you start the server again.",
  },
] as const satisfies readonly DiagnosticCodeEntry[];
