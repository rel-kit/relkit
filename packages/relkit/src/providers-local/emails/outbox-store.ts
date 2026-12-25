/** Where the local outbox keeps its emails: in memory for tests, or in `.relkit/state/emails`. */
import { fileOutboxRecords, memoryOutboxRecords } from "../outbox-state.js";
import type { OutboxStore } from "./outbox.types.js";

export { OUTBOX_LIMIT } from "../outbox-state.js";

/**
 * An outbox store that lives as long as the process.
 * @returns The store.
 * @example const store = memoryOutboxStore();
 */
export function memoryOutboxStore(): OutboxStore {
  return memoryOutboxRecords();
}

/**
 * An outbox store under a state directory, such as `.relkit/state/emails`.
 * @param root - The directory that holds `outbox.json`.
 * @returns The store.
 * @example const store = fileOutboxStore(".relkit/state/emails");
 */
export function fileOutboxStore(root: string): OutboxStore {
  return fileOutboxRecords({
    root,
    field: "emails",
    isExpectedFailure: (cause) => cause instanceof OutboxRefusal,
  });
}

/** A refusal raised inside a transaction, such as cancelling an email that has gone out. */
export class OutboxRefusal extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}
