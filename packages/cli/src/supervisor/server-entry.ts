/**
 * Runs the server entry of a generation and tells the CLI what stopped it. The error crosses as a
 * record: read from the terminal output, it would have lost its code and its file.
 */
import { pathToFileURL } from "node:url";

/** The server entry as it is generated; another one only has to run when it is imported. */
interface ServerEntry {
  readonly activateRelkitApplication?: () => Promise<void>;
}

/**
 * Imports the entry and activates it. An error of the application ends the process with status 1.
 * @param entry - Absolute path of the entry.
 * @returns Completion once the application serves.
 */
export async function runServerEntry(entry: string): Promise<void> {
  const report = failureReport();
  handleUncaught(report);

  try {
    const module: ServerEntry = await import(pathToFileURL(entry).href);
    await module.activateRelkitApplication?.();
  } catch (error) {
    await report(error);
  }
}

/** The runtime would print an uncaught error in its own form, with lines of RelKit's source. */
function handleUncaught(report: (error: unknown) => Promise<void>): void {
  const handler = (error: unknown) => {
    void report(error);
  };
  process.on("uncaughtException", handler);
  process.on("unhandledRejection", handler);

  // An application, or its error tracker, that handles these errors decides whether it goes on.
  // It must be the only listener then, as in production: some trackers count the others.
  process.on("newListener", (event: string | symbol) => {
    if (event === "uncaughtException") {
      process.off("uncaughtException", handler);
    }

    // The runtime hands a rejection nobody handles to the listener of uncaught exceptions.
    if (event === "uncaughtException" || event === "unhandledRejection") {
      process.off("unhandledRejection", handler);
    }
  });
}

/** Creates the report of one process: the first error is the reason, later ones follow from it. */
function failureReport(): (error: unknown) => Promise<void> {
  let reported = false;

  return async (error) => {
    if (reported) {
      return;
    }

    reported = true;
    try {
      const { applicationFailure } = await import("./application-failure.js");
      const stack = error instanceof Error ? error.stack : undefined;
      await send({
        relkitApplicationFailure: {
          failure: applicationFailure(error, process.cwd()),
          ...(stack === undefined ? {} : { stack }),
        },
      });
    } catch {
      // The CLI is gone, so the terminal is all that is left.
      console.error(error);
    } finally {
      process.exit(1);
    }
  };
}

/** Sends a message and waits until it left: the process ends right after. */
function send(message: object): Promise<void> {
  return new Promise((resolve, reject) => {
    if (process.send === undefined) {
      reject(new Error("The CLI has no channel to this process."));

      return;
    }

    process.send(message, undefined, undefined, (error) =>
      error === null ? resolve() : reject(error),
    );
  });
}
