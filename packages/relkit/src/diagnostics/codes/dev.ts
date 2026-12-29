/** Codes of a running `relkit dev`: the application it starts and the helpers beside it. */
import type { DiagnosticCodeEntry } from "./codes.types.js";

export const devCodes = [
  {
    code: "RELKIT_APP_EXITED",
    title: "The application stopped while it was serving",
    happened:
      "The application was ready, and then its process ended: an error nothing caught, a call of `process.exit`, or a signal from outside.",
    fix: "Fix the error in the message. Without one, look for a call of `process.exit`, or for a system that ran out of memory. Then start the application again.",
  },
  {
    code: "RELKIT_APP_START_FAILED",
    title: "The application raised an error while it started",
    happened:
      "A file of the application could not be loaded, or its code threw an error before the server was ready.",
    fix: "Fix the error in the file and line of the message, then start the application again.",
  },
  {
    code: "RELKIT_DEV_CHECK_STOPPED",
    title: "The check process of relkit dev stopped",
    happened:
      "`relkit dev` checks each save in a process of its own, and that process ended before it answered.",
    fix: "Save the file again, or start `relkit dev` again if it ended: that starts a new process. If it stops again, report this on the RelKit issue tracker with the full output.",
  },
  {
    code: "RELKIT_DEV_ENVIRONMENT_FAILED",
    title: "The .env files could not be loaded",
    happened:
      "`relkit dev` loads the project's `.env` files in a process of its own, and that process failed, took too long or gave no answer it could read.",
    fix: "Correct the `.env` file the output names, or remove the last change to it, then start again.",
  },
  {
    code: "RELKIT_DEV_INSPECTOR_FAILED",
    title: "The Inspector connection could not start",
    happened:
      "The application is served, but the connection the Inspector reads from did not start or ended.",
    fix: "Correct the cause in the message, such as a port in use, or set another port under `inspector.connection`, then restart `relkit dev`.",
  },
  {
    code: "RELKIT_DEV_RELOAD_FAILED",
    title: "relkit dev could not reload any more",
    happened: "The part of `relkit dev` that reloads the application failed, so it stopped.",
    fix: "Run `relkit dev` again. If it happens again, report this on the RelKit issue tracker with the full output.",
  },
  {
    code: "RELKIT_DEV_TYPECHECK_STOPPED",
    title: "Type errors are no longer reported",
    happened:
      "`relkit dev` runs the TypeScript compiler beside the application, and the compiler ended. Reloads go on without it.",
    fix: "Correct what the compiler reports, such as an option in `tsconfig.json`, then restart `relkit dev`. `relkit check` checks the types once.",
  },
  {
    code: "RELKIT_DEV_WATCH_FAILED",
    title: "File changes could not be watched",
    happened: "The operating system stopped telling `relkit dev` about saved files, so it stopped.",
    fix: "Run `relkit dev` again. On Linux, a low `fs.inotify.max_user_watches` or open file limit causes this.",
  },
  {
    code: "RELKIT_PORT_INVALID",
    title: "The port is not valid",
    happened: "A port option, variable or setting is not a whole number in the allowed range.",
    fix: "Set the option, variable or setting the message names to a number from 1 through 65535.",
  },
] as const satisfies readonly DiagnosticCodeEntry[];
