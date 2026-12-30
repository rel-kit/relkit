/** Reports an error a listener's handler let through, when the client gets a bare 500. */
import { causeOf } from "../diagnostics/failure/index.js";
import type { RuntimeServeOptions } from "./runtime-adapter.types.js";

/**
 * Tells the application of the error. Without a listener for it, or when that one fails, an
 * embedder still sees one line with a code and with secrets masked. It never throws.
 * @param error - What the handler threw.
 * @param options - The options of the listener.
 */
export function reportUnhandled(
  error: unknown,
  { onError }: Pick<RuntimeServeOptions, "onError">,
): void {
  try {
    if (onError !== undefined) {
      return onError(error);
    }
  } catch (failed) {
    console.error(unhandledLine(failed));
  }

  console.error(unhandledLine(error));
}

function unhandledLine(error: unknown): string {
  const { code, message } = causeOf(error, "RELKIT_UNEXPECTED_DEFECT");

  return `${code}: A request failed outside its handler: ${message}`;
}
