/**
 * Holds what a generation prints until it is verified. A generation that becomes active logs it as
 * it was written; one that fails shows its error first and the end of this output after it, so the
 * reader does not search the error between other lines.
 */
import { Schema } from "effect";
import { createFailure, type Failure } from "relkit/diagnostics/failure";
import type { HeldCandidateOutput } from "./dev-activation.types.js";
import type { DevLog, DevLogEvent } from "./dev.types.js";
import { runtimeLogSchema } from "./dev-log-record.schemas.js";
import { failureSchema } from "../failure.schemas.js";

/** Output events held for one attempt before they are released to the log. */
const MAX_HELD_EVENTS = 500;

/** Bytes held for one attempt before they are released to the log. */
const MAX_HELD_BYTES = 64 * 1024;

/** Characters at the end of the output that a failure shows. */
const MAX_TAIL = 16 * 1024;

/** Lines at the end of an output that the log already shows. */
const REPEATED_LINES = 20;

/** How long the output of the first generation is held: it may wait for something, or hang. */
export const FIRST_START_HOLD_MS = 2_000;

/**
 * Creates the output hold of one attempt.
 * @returns The hold.
 */
export function createHeldOutput(): HeldCandidateOutput {
  return { events: [], bytes: 0, tail: "", dropped: false };
}

/**
 * Logs an output event now, or holds it while the generation is unverified.
 * @param held - The attempt's hold.
 * @param log - Session log.
 * @param event - Projected candidate event.
 */
export function logCandidateEvent(
  held: HeldCandidateOutput,
  log: DevLog,
  event: DevLogEvent,
): void {
  const output = event.fields?.output;
  if (event.event !== "candidate.startup-output" || typeof output !== "string") {
    log(event);

    return;
  }

  const lines = output.split("\n");
  held.diagnostic = lines.map(loggedFailure).filter(isPresent).at(-1) ?? held.diagnostic;
  held.tail = `${held.tail}${lines.map(readable).filter(isPresent).join("\n")}\n`.slice(-MAX_TAIL);
  if (held.dropped) {
    return;
  } else if (held.events === undefined) {
    log(event);

    return;
  }

  held.events.push(event);
  held.bytes += Buffer.byteLength(output);
  if (held.events.length >= MAX_HELD_EVENTS || held.bytes >= MAX_HELD_BYTES) {
    releaseHeldOutput(held, log);
  }
}

/**
 * Logs every held event and stops holding.
 * @param held - The attempt's hold.
 * @param log - Session log.
 */
export function releaseHeldOutput(held: HeldCandidateOutput, log: DevLog): void {
  const events = held.events ?? [];
  held.events = undefined;
  events.forEach(log);
}

/**
 * Takes the end of the output for a failure, which shows it in place of the log.
 * @param held - The attempt's hold.
 * @returns The text, or undefined when the generation printed nothing.
 */
export function takeOutputTail(held: HeldCandidateOutput): string | undefined {
  const logged = held.events === undefined;
  held.events = undefined;
  held.dropped = true;
  const text = held.tail
    .trim()
    .split("\n")
    .slice(logged ? -REPEATED_LINES : 0)
    .join("\n");

  return text === "" ? undefined : text;
}

/** Reads the failure a runtime log record carries: a provider that did not start, for example. */
function loggedFailure(line: string): Failure | undefined {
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

/** Writes a runtime log record as a line; the failure of one is the failure that is shown. */
function readable(line: string): string | undefined {
  const record = runtimeRecord(line);

  if (record === undefined) {
    return line;
  } else if (loggedFailure(line) !== undefined) {
    return undefined;
  } else {
    return `${record.level} ${record.component} ${record.message}`;
  }
}

function runtimeRecord(line: string): typeof runtimeLogSchema.Type | undefined {
  const start = line.indexOf("\u001e{");
  if (start === -1) {
    return undefined;
  }

  try {
    const record: unknown = JSON.parse(line.slice(start + 1));

    return Schema.is(runtimeLogSchema)(record) ? record : undefined;
  } catch {
    // Not a record: the application printed it.
    return undefined;
  }
}

function isPresent<Value>(value: Value | undefined): value is Value {
  return value !== undefined;
}
