/** The JSON form: `code` and `message` as before, and the other parts beside them. */

import type { Failure } from "../failure/index.js";
import { shownFailures } from "./advice.js";
import type { Advice, FailureJson, PrintOptions } from "./failure-printer.types.js";

/**
 * Builds the `error` member of a `--json` failure.
 * @param failure - The failure.
 * @param options - The command that failed.
 * @returns A JSON-safe object without absent fields. A wrapper's message names its first cause.
 * @example console.log(JSON.stringify({ ok: false, error: failureJson(failure) }));
 */
export function failureJson(failure: Failure, options: PrintOptions = {}): FailureJson {
  const { code, where, found, expected, causes = [], output } = failure;
  const [first] = shownFailures(failure, options);
  const { suggestion, docs } = first?.advice ?? {};
  const fix = first === undefined ? undefined : fixText(first.advice);

  return {
    code,
    message: withCause(failure.message, causes.length === 0 ? undefined : first?.failure.message),
    ...(fix === undefined ? {} : { fix }),
    ...(suggestion === undefined ? {} : { suggestion }),
    ...(docs === undefined ? {} : { docs }),
    ...(where === undefined ? {} : { where: placeJson(where) }),
    ...(found === undefined ? {} : { found }),
    ...(expected === undefined ? {} : { expected }),
    ...(where?.owner === undefined ? {} : { owner: where.owner }),
    ...(causes.length === 0 ? {} : { causes: causes.map((cause) => failureJson(cause, options)) }),
    ...(output === undefined ? {} : { output }),
  };
}

function fixText({ fix, command, note }: Advice): string | undefined {
  const run = command === undefined ? undefined : `Run \`${command}\`.`;

  return fix === undefined
    ? undefined
    : [fix, run, note].filter((part) => part !== undefined).join(" ");
}

function placeJson({
  file,
  line,
  column,
}: NonNullable<Failure["where"]>): FailureJson["where"] & {} {
  return {
    file,
    ...(line === undefined ? {} : { line }),
    ...(column === undefined ? {} : { column }),
  };
}

function withCause(message: string, cause: string | undefined): string {
  return cause === undefined || message.includes(cause)
    ? message
    : `${message.replace(/[.:]$/u, "")}: ${cause}`;
}
