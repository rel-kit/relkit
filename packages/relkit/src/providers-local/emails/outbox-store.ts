/**
 * Where the local outbox keeps its emails: in memory for tests, or in `.relkit/state/emails` as one
 * snapshot through the shared local state store, which locks across processes. Both keep the
 * newest `OUTBOX_LIMIT` emails, like the other local state.
 */
import { Effect } from "effect";
import { runLocal, runLocalSync } from "../local-effect.js";
import { makeLocalStateStore } from "../state-store.service.js";
import type { OutboxEmail, OutboxStore } from "./outbox.types.js";

/** The most emails the outbox keeps; the oldest go first. */
export const OUTBOX_LIMIT = 200;

interface OutboxState {
  readonly version: 1;
  readonly emails: readonly OutboxEmail[];
}

function bounded(emails: readonly OutboxEmail[]): readonly OutboxEmail[] {
  return emails.length > OUTBOX_LIMIT ? emails.slice(emails.length - OUTBOX_LIMIT) : emails;
}

/**
 * An outbox store that lives as long as the process.
 * @returns The store.
 * @example const store = memoryOutboxStore();
 */
export function memoryOutboxStore(): OutboxStore {
  let emails: readonly OutboxEmail[] = [];
  return {
    read: async () => emails,
    update: async (change) => {
      const [next, value] = change(emails);
      emails = bounded(next);
      return value;
    },
  };
}

/**
 * An outbox store under a state directory, such as `.relkit/state/emails`.
 * @param root - The directory that holds `outbox.json`.
 * @returns The store.
 * @example const store = fileOutboxStore(".relkit/state/emails");
 */
export function fileOutboxStore(root: string): OutboxStore {
  const store = runLocalSync(
    makeLocalStateStore<OutboxState>({
      root,
      filename: "outbox.json",
      lockname: ".outbox.lock",
      empty: () => ({ version: 1, emails: [] }),
      decode,
      prune: (state) => ({ version: 1, emails: bounded(state.emails) }),
      isExpectedFailure: (cause) => cause instanceof OutboxRefusal,
    }),
  );
  return {
    read: () => runLocal(Effect.map(store.read(), (state) => state.emails)),
    update: (change) =>
      runLocal(
        store.update((state) => {
          const [emails, value] = change(state.emails);
          return [{ version: 1, emails: bounded(emails) }, value] as const;
        }),
      ),
  };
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

function decode(value: unknown): OutboxState {
  const state = value as Partial<OutboxState> | null;
  if (
    state === null ||
    typeof state !== "object" ||
    state.version !== 1 ||
    !Array.isArray(state.emails)
  )
    throw new TypeError("The local outbox state is malformed.");
  return state as OutboxState;
}
