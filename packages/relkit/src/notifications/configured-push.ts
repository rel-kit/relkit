/**
 * The application's push entries, as the notifications service reads them. Which entry sends a
 * notification, who holds its devices and which fields it keeps for RelKit are known from the
 * configuration alone, so a send decides by them and calls no provider.
 */
import { sharedAcrossCopies } from "../invocation/package-identity.js";
import type { ImportState } from "../services/import-state.types.js";
import type { NotificationPush } from "./define-notification.types.js";
import type { DeviceAddress, PushBehavior } from "./provider.types.js";

/** One entry of `providers.push`, without its connection. */
export interface ConfiguredPushEntry {
  /** Its key, such as `default`. */
  readonly key: string;
  /** The adapter's name, such as `fcm`, which a device registers with. */
  readonly adapter: string;
  /** What the adapter declares. */
  readonly behavior: PushBehavior;
}

interface ConfiguredPush {
  readonly entries: readonly ConfiguredPushEntry[];
  /** The key of the entry a push without a `connection` uses. */
  readonly selected: string | undefined;
  /** Whether every push goes to the local outbox, as under `relkit dev`. */
  readonly outbox: boolean;
}

/** How startup runs the pushes of an application.
 * @example const options: BindPushOptions = { outbox: true };
 * @experimental Notifications are Labs and can change in any release.
 */
export interface BindPushOptions {
  /** Keeps every push on this machine: one for a user without a device is stored too. */
  readonly outbox?: boolean;
}

/** What `defineApp` keeps of one capability. */
interface PushProfiles {
  readonly push?: {
    readonly profiles: Readonly<
      Record<
        string,
        {
          readonly adapter: {
            readonly adapterId: string;
            readonly behavior: { readonly value: PushBehavior };
          };
        }
      >
    >;
  };
  readonly defaults?: { readonly push?: string };
}

const NONE: ConfiguredPush = { entries: [], selected: undefined, outbox: false };

/** The connection of a push that is stored in development and has no entry to go through. */
export const LOCAL_OUTBOX = "local-outbox";

// Shared so what startup binds is found by the service of another package copy. The key is what the
// mounting call keeps, so two applications in one process have their own.
const bound = sharedAcrossCopies("push-entries@1", () => new WeakMap<object, ConfiguredPush>());

/**
 * Gives the notifications service the push entries of its application, as startup and the test
 * harness do.
 * @param imports - Each import with its application service name, as `importsAmong` gives them.
 * @param application - The value `defineApp` returned.
 * @param options - Whether pushes stay on this machine.
 * @example bindPushEntries(importsAmong(descriptors), application);
 * @experimental Notifications are Labs and can change in any release.
 */
export function bindPushEntries(
  imports: ReadonlyMap<ImportState, string>,
  application: unknown,
  { outbox = false }: BindPushOptions = {},
): void {
  const { push, defaults } = (application ?? {}) as PushProfiles;
  const configured: ConfiguredPush = {
    entries: Object.entries(push?.profiles ?? {}).map(([key, { adapter }]) => ({
      key,
      adapter: adapter.adapterId,
      behavior: adapter.behavior.value,
    })),
    selected: defaults?.push,
    outbox,
  };
  for (const { settings } of imports.keys())
    if (settings !== undefined) bound.set(settings, configured);
}

/**
 * The push entries of the application.
 * @param settings - What the mounting call keeps for the service.
 * @returns The entries, by key; none where the application has none.
 */
export function pushEntriesOf(settings: object | undefined): readonly ConfiguredPushEntry[] {
  return configuredOf(settings).entries;
}

/**
 * Whether pushes go to the local outbox and none leaves this machine.
 * @param settings - What the mounting call keeps for the service.
 * @returns True under `relkit dev` without `--send-push`.
 */
export function pushesStayLocal(settings: object | undefined): boolean {
  return configuredOf(settings).outbox;
}

/**
 * The entry that sends a push: the one its `connection` names, else `default`, else the only one.
 * @param settings - What the mounting call keeps for the service.
 * @param push - The push of a notification; without a connection for the entry of one that names none.
 * @returns The entry; undefined where the application has none, as under `relkit dev`.
 */
export function pushEntryFor(
  settings: object | undefined,
  push: Pick<NotificationPush<never>, "profile">,
): ConfiguredPushEntry | undefined {
  const { entries, selected } = configuredOf(settings);
  const key = push.profile ?? selected;
  return entries.find((entry) => entry.key === key);
}

/**
 * Whether an entry reaches a kind of address: its adapter takes devices, and devices of that kind.
 * @param entry - A push entry.
 * @param kind - The kind of a device's address.
 * @returns True when a push to the address can be sent.
 */
export function takesAddress(entry: ConfiguredPushEntry, kind: DeviceAddress["kind"]): boolean {
  return entry.behavior.targets === "device" && entry.behavior.addresses.includes(kind);
}

function configuredOf(settings: object | undefined): ConfiguredPush {
  return (settings === undefined ? undefined : bound.get(settings)) ?? NONE;
}
