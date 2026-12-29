/** Prints a failure in labelled parts, wrapped at the terminal width without breaking a word. */

import { Array } from "effect";
import type { AddFailureFinding, AddFailureReport } from "create-relkit/add-types";

/** The label column: two spaces, the longest label, and the gap before the text. */
const LABEL_WIDTH = 11;
const MARK = "▲  ";

/**
 * Reads the labelled parts a failure carries, whichever copy of the generator threw it.
 * @param failure - The terminal failure.
 * @returns The report, or nothing when the failure has only its code and message.
 */
export function failureReport(failure: unknown): AddFailureReport | undefined {
  const report =
    failure instanceof Error && "report" in failure ? (failure.report ?? undefined) : undefined;

  return typeof report === "object" &&
    report !== null &&
    "headline" in report &&
    "findings" in report
    ? (report as AddFailureReport)
    : undefined;
}

/**
 * Lays a failure out as a headline and labelled lines.
 * @param report - The failure in parts.
 * @param columns - The terminal width.
 * @returns The lines to print.
 */
export function failureReportLines(report: AddFailureReport, columns: number): string[] {
  const closing = [
    ...labelled("Fix", report.fix, columns),
    ...labelled("Docs", report.docs, columns),
    ...(report.then === undefined
      ? []
      : Array.map(wrap(report.then, columns - 2), (line) => `  ${line}`)),
  ];

  return [
    ...Array.map(
      wrap(report.headline, columns - MARK.length),
      (line, index) => `${index === 0 ? MARK : " ".repeat(MARK.length)}${line}`,
    ),
    ...Array.flatMap(report.findings, (finding) => ["", ...findingLines(finding, columns)]),
    ...(Array.isReadonlyArrayNonEmpty(closing) ? ["", ...closing] : []),
  ];
}

/** One finding: its code and message, then where it is and its own fix and docs. */
function findingLines(finding: AddFailureFinding, columns: number): string[] {
  const [first = "", ...rest] = finding.message;
  const pad = " ".repeat(LABEL_WIDTH);

  return [
    ...labelled("Cause", finding.code, columns),
    ...Array.map(wrap(first, columns - LABEL_WIDTH), (line) => `${pad}${line}`),
    // Continuation lines keep their own layout: a compiler's indentation carries meaning.
    ...Array.map(rest, (line) => `${pad}${line}`),
    ...labelled("Where", finding.where, columns),
    ...(finding.whereNote === undefined ? [] : [`${pad}(${finding.whereNote})`]),
    ...labelled("Fix", finding.fix, columns),
    ...labelled("Docs", finding.docs, columns),
  ];
}

/** A label and its text; lines after the first align under the text. */
function labelled(label: string, text: string | undefined, columns: number): string[] {
  if (text === undefined) {
    return [];
  }

  return Array.map(
    wrap(text, columns - LABEL_WIDTH),
    (line, index) =>
      `${index === 0 ? `  ${label}`.padEnd(LABEL_WIDTH) : " ".repeat(LABEL_WIDTH)}${line}`,
  );
}

/** Breaks text at spaces to fit a width; a word longer than the width stays whole on its own line. */
function wrap(text: string, width: number): string[] {
  return Array.reduce(text.split(" "), Array.empty<string>(), (lines, word) => {
    const last = lines.at(-1);

    return last === undefined ||
      (last.length + 1 + word.length > Math.max(width, 20) && last !== "")
      ? [...lines, word]
      : [...lines.slice(0, -1), `${last} ${word}`];
  });
}
