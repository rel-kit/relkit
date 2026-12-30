/** The redirected form, which scripts and CI logs read: one line per failure, then indented hints. */

import type { Failure, FailureSeverity } from "../failure/index.js";
import { adviceOnce, shownFailures, type Shown } from "./advice.js";
import type { PlainOptions } from "./failure-printer.types.js";
import { frameLines } from "./frame.js";
import { position } from "./position.js";

const COLORS = { error: 31, warning: 33, info: 36 } as const;

/**
 * Prints a failure for a file, a pipe or CI.
 * @param failure - The failure.
 * @param options - The command, colors, and whether an unlocated line names its severity.
 * @returns The lines, without headline and outcome.
 * @example plainLines(failure); // ["RELKIT_A: It failed.", "  next: …", "  docs: …"]
 */
export function plainLines(failure: Failure, options: PlainOptions = {}): readonly string[] {
  const shown = adviceOnce(shownFailures(failure, options));

  return shown[0]?.failure === failure
    ? shown.flatMap((each) => [firstLine(failure, options), ...hintLines(each, options)])
    : [
        firstLine(failure, options),
        ...shown.flatMap((each) => [
          ...causeLines(each, failure, options),
          ...hintLines(each, options),
        ]),
        ...outputLines(failure),
      ];
}

/**
 * A located cause starts its line with the location, so a script finds it as before. One in the
 * words of its wrapper adds only its code.
 */
function causeLines(
  { failure }: Shown,
  wrapper: Failure,
  options: PlainOptions,
): readonly string[] {
  if (failure.where !== undefined) {
    return [firstLine(failure, options)];
  } else if (failure.message === wrapper.message) {
    return failure.code === wrapper.code ? [] : [`  cause: ${failure.code}`];
  } else if (failure.code === wrapper.code) {
    return [`  cause: ${failure.message}`];
  } else {
    return [`  cause: ${failure.code}: ${failure.message}`];
  }
}

function firstLine(failure: Failure, { color, severity }: PlainOptions): string {
  const { code, message, where } = failure;
  const named = `${paint(failure.severity, color === true)} ${code}: ${message}`;

  if (where !== undefined) {
    return `${position(where)} - ${named}`;
  } else {
    return severity === true ? named : `${code}: ${message}`;
  }
}

function hintLines({ failure, advice }: Shown, { color }: PlainOptions): readonly string[] {
  const { where, frame, related = [] } = failure;

  return [
    ...(where === undefined ? [] : frameLines(where, frame, color)),
    ...related.flatMap((place) => [
      `  related: ${position(place)}${place.message === undefined ? "" : ` - ${place.message}`}`,
      ...frameLines(place, place.frame, color),
    ]),
    ...(advice.suggestion === undefined ? [] : [`  suggestion: ${advice.suggestion}`]),
    ...(advice.fix === undefined ? [] : [`  next: ${advice.fix}`]),
    ...(advice.command === undefined ? [] : [`    ${advice.command}`]),
    ...(advice.note === undefined ? [] : [`  ${advice.note}`]),
    ...(advice.docs === undefined ? [] : [`  docs: ${advice.docs}`]),
    ...outputLines(failure),
  ];
}

function outputLines({ output }: Failure): readonly string[] {
  return output === undefined
    ? []
    : [`  output of ${output.source}:`, ...output.text.trimEnd().split("\n")];
}

function paint(severity: FailureSeverity, color: boolean): string {
  return color ? `\u001b[${COLORS[severity]}m${severity}\u001b[0m` : severity;
}
