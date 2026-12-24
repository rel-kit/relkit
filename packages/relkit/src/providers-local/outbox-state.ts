/**
 * Where a local outbox keeps what `relkit dev` and the tests would have sent: in memory, or in one
 * snapshot under `.relkit/state` through the shared local state store, which locks across processes.
 * Both keep the newest `OUTBOX_LIMIT` records, like the other local state.
 */
import { Effect } from "effect";
import { runLocal, runLocalSync } from "./local-effect.js";
import { makeLocalStateStore } from "./state-store.service.js";

/** The most records an outbox keeps; the oldest go first. */
export const OUTBOX_LIMIT = 200;

/** The records of one outbox, oldest first. */
export interface OutboxRecords<Item> {
  read(): Promise<readonly Item[]>;
  update<A>(change: (items: readonly Item[]) => readonly [readonly Item[], A]): Promise<A>;
}

/** Where an outbox keeps its file. */
export interface OutboxFile {
  /** The directory that holds `outbox.json`. */
  readonly root: string;
  /** The field of the snapshot that holds the records, such as `emails`. */
  readonly field: string;
  /** Tells a refusal the caller expects from a broken store. */
  readonly isExpectedFailure?: (cause: unknown) => boolean;
}

/**
 * Records that live as long as the process.
 * @typeParam Item - One record.
 * @returns The records.
 */
export function memoryOutboxRecords<Item>(): OutboxRecords<Item> {
  let items: readonly Item[] = [];
  return {
    read: async () => items,
    update: async (change) => {
      const [next, value] = change(items);
      items = next.slice(-OUTBOX_LIMIT);
      return value;
    },
  };
}

/**
 * Records in a file that several processes can use.
 * @typeParam Item - One record.
 * @param file - Where it is.
 * @returns The records.
 */
export function fileOutboxRecords<Item>({
  root,
  field,
  isExpectedFailure = () => false,
}: OutboxFile): OutboxRecords<Item> {
  type State = Readonly<Record<string, 1 | readonly Item[]>>;
  const itemsOf = (state: State) => state[field] as readonly Item[];
  const stateOf = (items: readonly Item[]): State => ({
    version: 1,
    [field]: items.slice(-OUTBOX_LIMIT),
  });
  const store = runLocalSync(
    makeLocalStateStore<State>({
      root,
      filename: "outbox.json",
      lockname: ".outbox.lock",
      empty: () => stateOf([]),
      decode: (value) => {
        const state = value as State | null;
        if (state?.["version"] !== 1 || !Array.isArray(state[field]))
          throw new TypeError("The local outbox state is malformed.");
        return state;
      },
      prune: (state) => stateOf(itemsOf(state)),
      isExpectedFailure,
    }),
  );
  return {
    read: () => runLocal(Effect.map(store.read(), itemsOf)),
    update: (change) =>
      runLocal(
        store.update((state) => {
          const [items, value] = change(itemsOf(state));
          return [stateOf(items), value] as const;
        }),
      ),
  };
}
