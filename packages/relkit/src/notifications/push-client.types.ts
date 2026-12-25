/**
 * The contract of an adapter's browser half, which `usePush` of `@relkit/client/react` drives. The
 * hook owns the user's choice and the calls to the notifications service; a browser half owns the
 * provider's script.
 */
import type { DeviceAddress } from "./provider.types.js";

/** A push that arrived while the page is open.
 * @example const title = (push: ReceivedPush): string => push.title;
 * @experimental Notifications are Labs and can change in any release.
 */
export interface ReceivedPush {
  /** The first line. */
  readonly title: string;
  /** The text under the title. */
  readonly body?: string;
  /** The address the push opens. */
  readonly url?: string;
  /** The values the notification sent for the client. */
  readonly data: Readonly<Record<string, string>>;
}

/** What `getPushIdentity` answers: the signed-in user's ID, and a proof of it where the entry signs one.
 * @example const identity: PushClientIdentity = { userId: "user_1", token: "eyJhbGciOi" };
 * @experimental Notifications are Labs and can change in any release.
 */
export interface PushClientIdentity {
  readonly userId: string;
  readonly token?: string | undefined;
}

/** What every browser half has. It is created while a page renders, also on a server, so its
 * factory reads no browser global and loads no script. */
interface PushClientBase {
  /** The server adapter's name, such as `fcm`. */
  readonly adapter: string;
  /** Whether this browser can take the provider's pushes. It asks and loads nothing. */
  isSupported(): boolean;
}

/** What a device registration tells `usePush` while the page is open.
 * @example const report = (events: DevicePushEvents): void => events.onAddress({ kind: "fid", fid: "cKq1" });
 * @experimental Notifications are Labs and can change in any release.
 */
export interface DevicePushEvents {
  /** Called with each address that replaces the one `register` answered. */
  onAddress(address: DeviceAddress): void;
  /** Called with each push that arrives. */
  onMessage(push: ReceivedPush): void;
}

/** The browser half of an adapter that declares `targets: "device"`. It gives the browser an address,
 * and `usePush` keeps that address at the notifications service.
 * @example const adapterName = (client: DevicePushClient): string => client.adapter;
 * @experimental Notifications are Labs and can change in any release.
 */
export interface DevicePushClient extends PushClientBase {
  readonly targets: "device";
  /** The language of this browser's pushes; the browser's own when left out. */
  readonly locale?: string;
  /** Gets this browser's address. It is called only with permission granted, and again on each page
   * load. */
  register(events: DevicePushEvents): Promise<DeviceAddress>;
  /** Makes the address dead, so that nothing sent to it arrives. A later `register` must work,
   * whether this resolved or rejected. */
  unregister(): Promise<void>;
}

/** What a browser half asks of `usePush` while a user is signed in.
 * @example const signIn = async (session: UserPushSession) => (await session.identity()).userId;
 * @experimental Notifications are Labs and can change in any release.
 */
export interface UserPushSession {
  /** Reads the user's ID with a new proof. */
  identity(): Promise<PushClientIdentity>;
  /** Called when the provider refuses the sign-in after `signIn` resolved. */
  onError(error: unknown): void;
  /** Called with each push that arrives. */
  onMessage(push: ReceivedPush): void;
}

/** The browser half of an adapter that declares `targets: "user"`. The provider holds the devices, so
 * the browser signs in to the provider.
 * @example const adapterName = (client: UserPushClient): string => client.adapter;
 * @experimental Notifications are Labs and can change in any release.
 */
export interface UserPushClient extends PushClientBase {
  readonly targets: "user";
  /** The key of the `providers.push` entry, for an application with two entries of this adapter. */
  readonly connection?: string;
  /** Tells the provider's script who the user is. It resolves once the script knows, and does not
   * wait for the provider's servers. */
  signIn(session: UserPushSession): Promise<void>;
  /** Asks for permission where it is missing, and turns this browser's pushes on. */
  subscribe(): Promise<void>;
  /** Turns this browser's pushes off and leaves the user signed in. */
  unsubscribe(): Promise<void>;
  /** Takes the user off this browser. It resolves once the provider has it. */
  signOut(): Promise<void>;
}

/** The browser half of a push adapter, such as `fcmWeb()` returns.
 * @example const holdsDevices = (client: PushClient): boolean => client.targets === "user";
 * @experimental Notifications are Labs and can change in any release.
 */
export type PushClient = DevicePushClient | UserPushClient;
