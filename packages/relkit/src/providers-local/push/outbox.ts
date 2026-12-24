/**
 * The local outbox of pushes (Labs, design D12): where `relkit dev` sends every push. It keeps what a
 * device would show and who it is for, and never an address. A push stored twice, as after a server
 * that stopped in between, is one record.
 */
import { fileOutboxRecords, memoryOutboxRecords } from "../outbox-state.js";
import type { LocalPushOutbox, OutboxPush } from "./outbox.types.js";

export type { LocalPushOutbox, OutboxPush } from "./outbox.types.js";

/** Where a new outbox keeps its pushes.
 * @example const options: LocalPushOutboxOptions = { root: ".relkit/state/push" };
 * @experimental Notifications are Labs and can change in any release.
 */
export interface LocalPushOutboxOptions {
  /** A directory such as `.relkit/state/push`; omit it to keep the pushes in memory. */
  readonly root?: string;
  /** The clock; the outbox stores ISO 8601 times. */
  readonly now?: () => Date;
}

/**
 * Creates a local outbox of pushes.
 * @param options - Where it keeps them.
 * @returns The outbox, which holds the newest 200.
 * @example const outbox = createLocalPushOutbox({ root: ".relkit/state/push" });
 * @experimental Notifications are Labs and can change in any release.
 */
export function createLocalPushOutbox({
  root,
  now = () => new Date(),
}: LocalPushOutboxOptions = {}): LocalPushOutbox {
  const records =
    root === undefined
      ? memoryOutboxRecords<OutboxPush>()
      : fileOutboxRecords<OutboxPush>({ root, field: "pushes" });
  return Object.freeze<LocalPushOutbox>({
    store: ({ message, target, userId, deviceId }, entry) => {
      const { id, notification, ...shown } = message;
      const push: OutboxPush = {
        id,
        notification,
        entry: entry ?? null,
        userId: target?.kind === "audience" ? null : userId,
        audience: target?.kind === "audience" ? target.audience : null,
        device:
          target?.kind === "device" && deviceId !== null
            ? { id: deviceId, platform: target.platform }
            : null,
        noDevice: target === undefined,
        ...shown,
        createdAt: now().toISOString(),
      };
      return records.update((pushes) => [
        [...pushes.filter((stored) => stored.id !== id), push],
        `outbox_${id}`,
      ]);
    },
    sent: () => records.read(),
    clear: () => records.update(() => [[], undefined]),
  });
}
