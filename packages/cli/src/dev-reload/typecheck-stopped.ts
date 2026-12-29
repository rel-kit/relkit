/** The failure of a type checker that ended by itself, with what it wrote last. */
import { createFailure } from "relkit/diagnostics/failure";
import { failureField } from "../commands/dev-generation-failed.js";
import type { DevLog } from "../commands/dev.types.js";
import type { WatchProcess } from "./watch-process.js";

/** Characters kept from the end of what the checker wrote. */
const MAX_TAIL = 8_192;

/** The end of a text that arrives in pieces. */
export interface OutputTail {
  /** @param text - The next piece. */
  readonly add: (text: string) => void;
  /** Forgets the text, which a finished pass has reported. */
  readonly clear: () => void;
  /** @returns The end of the text. */
  readonly read: () => string;
}

/**
 * Keeps the end of a text.
 * @returns The tail.
 */
export function outputTail(): OutputTail {
  let text = "";

  return {
    add: (piece) => {
      text = `${text}${piece}`.slice(-MAX_TAIL);
    },
    clear: () => {
      text = "";
    },
    read: () => text.trim(),
  };
}

/**
 * Reads the error output of a checker, so its pipe never fills.
 * @param stream - The error stream.
 * @param tail - Keeps its end.
 * @returns Completion when the stream closed; never rejects.
 */
export async function readErrors(
  stream: WatchProcess["child"]["stderr"],
  tail: OutputTail,
): Promise<void> {
  const reader = stream?.getReader();
  const decoder = new TextDecoder();
  try {
    for (;;) {
      const chunk = await reader?.read();
      if (chunk?.value === undefined) {
        return;
      }

      tail.add(decoder.decode(chunk.value, { stream: true }));
    }
  } catch {
    // A stopped checker closes its pipes in any order.
  }
}

/**
 * Logs that type errors are no longer reported.
 * @param log - Session log.
 * @param exitCode - Exit status of the checker.
 * @param tail - What it wrote last.
 */
export function reportStopped(log: DevLog, exitCode: number, tail: OutputTail): void {
  const text = tail.read();
  const failure = createFailure({
    code: "RELKIT_DEV_TYPECHECK_STOPPED",
    message: `The TypeScript compiler exited with code ${exitCode}.`,
    severity: "warning",
    ...(text === "" ? {} : { output: { source: "the TypeScript compiler", text } }),
  });

  log({
    level: "warn",
    event: "dev.typecheck.stopped",
    fields: { message: failure.message, failure: failureField(failure) },
  });
}
