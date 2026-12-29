/**
 * Holds what a generation prints until it is verified. A generation that becomes active logs it as
 * it was written; one that fails shows its error first and the end of this output after it, so the
 * reader does not search the error between other lines.
 */
import type { HeldCandidateOutput } from "./dev-activation.types.js";
import type { DevLog, DevLogEvent } from "./dev.types.js";
import { loggedFailure, readableLine } from "./logged-failure.js";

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
  held.diagnostic =
    lines
      .map((line) => loggedFailure(line))
      .filter(isPresent)
      .at(-1) ?? held.diagnostic;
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

/** Writes a record as a line; the failure of one is the failure that is shown. */
function readable(line: string): string | undefined {
  return loggedFailure(line) === undefined ? readableLine(line) : undefined;
}

function isPresent<Value>(value: Value | undefined): value is Value {
  return value !== undefined;
}
