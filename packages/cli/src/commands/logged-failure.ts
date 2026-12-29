/**
 * Reads the log records a server prints: the failure one carries, and one as a line for a person.
 * The development server marks each record with a control character; a production one writes plain
 * JSON lines.
 */
import { Schema } from "effect";
import { createFailure, type Failure } from "relkit/diagnostics/failure";
import { failureSchema } from "../failure.schemas.js";
import { runtimeLogSchema } from "./dev-log-record.schemas.js";

/** What the development server writes before a record. */
const RECORD_MARK = "\u001e{";

/**
 * Reads the failure a runtime log record carries: a provider that did not start, for example.
 * @param line - One line of the server's output.
 * @returns The failure, or undefined for any other line.
 */
export function loggedFailure(line: string): Failure | undefined {
  const { level, fields } = runtimeRecord(line) ?? {};
  if (level !== "error" || fields === undefined) {
    return undefined;
  }

  const { failure, code, detail } = fields;
  if (Schema.is(failureSchema)(failure)) {
    return failure;
  } else if (typeof code !== "string" || !code.startsWith("RELKIT_")) {
    return undefined;
  }

  // The words often start with the code, which the printer writes itself.
  const text = typeof detail === "string" ? detail.replace(`${code}: `, "").trim() : "";

  return createFailure({ code, message: text === "" ? code : text });
}

/**
 * Tells the record of a failed cleanup from that of the failure before it.
 * @param line - One line of the server's output.
 * @returns Whether the server logged it while it released its resources.
 */
export function isCleanupRecord(line: string): boolean {
  return runtimeRecord(line)?.fields.cleanup === true;
}

/**
 * Writes a line of the server's output for a person.
 * @param line - One line of the server's output.
 * @returns A record as its level, component and message, with its failure; any other line as it is.
 */
export function readableLine(line: string): string {
  const record = runtimeRecord(line);
  if (record === undefined) {
    return line;
  }

  const failure = loggedFailure(line);
  const text = `${record.level} ${record.component} ${record.message}`;

  return failure === undefined ? text : `${text}: ${failure.message}`;
}

function runtimeRecord(line: string): typeof runtimeLogSchema.Type | undefined {
  const start = line.startsWith("{") ? 0 : line.indexOf(RECORD_MARK) + 1;
  if (start === 0 && !line.startsWith("{")) {
    return undefined;
  }

  try {
    const record: unknown = JSON.parse(line.slice(start));

    return Schema.is(runtimeLogSchema)(record) ? record : undefined;
  } catch {
    // Not a record: the application printed it.
    return undefined;
  }
}
