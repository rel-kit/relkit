/**
 * Keeps what a server's process said about the error that stopped it. The message arrives before
 * anything waits for it, and the failure is built only after the process ended.
 */
import { Schema } from "effect";
import {
  applicationFailureMessageSchema,
  applicationFailureSchema,
} from "./candidate-failure.schemas.js";

/** The record of an application's error, and its stack. */
export type ApplicationFailure = typeof applicationFailureSchema.Type;

const failures = new WeakMap<object, ApplicationFailure>();

/**
 * Keeps the failure a message carries.
 * @typeParam Message - The message, narrowed here.
 * @param subprocess - The process that sent it.
 * @param message - A message of the process.
 * @returns Whether the message carried one.
 */
export function keepCandidateFailure<Message>(subprocess: object, message: Message): boolean {
  if (!Schema.is(applicationFailureMessageSchema)(message)) {
    return false;
  }

  failures.set(subprocess, message.relkitApplicationFailure);

  return true;
}

/**
 * Reads what stopped a process.
 * @param subprocess - The process.
 * @returns Its last report, absent when it ended without an error or was killed.
 */
export function candidateFailure(subprocess: object): ApplicationFailure | undefined {
  return failures.get(subprocess);
}
