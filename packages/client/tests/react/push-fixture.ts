import { page } from "./browser-fixture.js";
import type {
  DevicePushClient,
  DevicePushEvents,
  UserPushClient,
  UserPushSession,
} from "relkit/notifications/provider";
import { vi } from "vitest";
import type { BrowserPermission } from "../../src/react/push-browser.js";
import { backend, fixtureApi, type Backend, type FixtureRoute } from "./backend-fixture.js";

/** What `registerDevice` gets. */
export interface Device {
  readonly installationId: string;
  readonly adapter: string;
  readonly platform: string;
  readonly address: unknown;
  readonly locale?: string;
}

export const { alerts } = fixtureApi<{
  readonly alerts: {
    readonly registerDevice: FixtureRoute<"mutation", Device, object>;
    readonly unregisterDevice: FixtureRoute<
      "mutation",
      { readonly installationId: string },
      object
    >;
    readonly getPushIdentity: FixtureRoute<"mutation", object, object>;
  };
}>();

/** The notifications service's devices, and what its next calls do. */
interface PushServer extends Backend {
  readonly devices: Map<string, { readonly user: string } & Device>;
  /** How many of the next calls fail, by route. */
  failures: Record<string, number>;
  readonly count: (route: string) => number;
  readonly reached: () => readonly string[];
  /** Whom each accepted registration was for, oldest first. */
  readonly registrations: string[];
  /** While set, a call of `registerDevice` waits for it before it answers. */
  registering?: Promise<void> | undefined;
}

/** Holds the devices as the notifications service does: one per installation, of the session's user. */
export function pushServer(): PushServer {
  const devices: PushServer["devices"] = new Map();
  const server: PushServer = Object.assign(
    backend({
      queries: {},
      mutations: {
        "alerts.registerDevice": async (device: Device) => {
          const user = server.session;
          await server.registering;
          await answer("registerDevice");
          server.registrations.push(user);
          devices.set(device.installationId, { user, ...device });
          return {};
        },
        "alerts.unregisterDevice": async ({ installationId }: Device) => {
          await answer("unregisterDevice");
          devices.delete(installationId);
          return {};
        },
        "alerts.getPushIdentity": async () => {
          await answer("getPushIdentity");
          return { userId: server.session, token: `token-${server.count("getPushIdentity")}` };
        },
      },
    }),
    {
      devices,
      registrations: [],
      failures: {},
      count: (route: string) => server.calls.filter(([name]) => name === `alerts.${route}`).length,
      reached: () => [...devices.values()].map(({ user }) => user),
    },
  );
  const answer = async (route: string): Promise<void> => {
    const left = server.failures[route] ?? 0;
    if (left === 0) return;
    server.failures[route] = left - 1;
    throw new Response(null, { status: 503 });
  };
  return server;
}

/**
 * A browser with web push, whose user has not answered yet and grants when asked. Each page opened
 * in it is a tab. A browser tells every tab but the writer of a change in storage; here the writer
 * hears of it too, which must make no difference.
 */
export function pushBrowser() {
  const stored = new Map<string, string>();
  const window = globalThis as unknown as EventTarget;
  const browser = {
    stored,
    /** While true, nothing more can be stored. */
    full: false,
    permission: "default" as BrowserPermission,
    answer: "granted" as BrowserPermission,
    asked: 0,
    online: () => window.dispatchEvent(new Event("online")),
    leave: () => window.dispatchEvent(new Event("pagehide")),
    show: () => page.dispatchEvent(new Event("visibilitychange")),
  };
  vi.stubGlobal("Notification", {
    get permission() {
      return browser.permission;
    },
    requestPermission: async () => {
      browser.asked += 1;
      if (browser.permission === "default") browser.permission = browser.answer;
      return browser.permission;
    },
  });
  vi.stubGlobal("PushManager", class {});
  vi.stubGlobal("navigator", { language: "en-GB", onLine: true, serviceWorker: {} });
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => stored.get(key) ?? null,
    setItem: (key: string, value: string) => {
      if (browser.full) throw new Error("The quota has been exceeded.");
      if (stored.get(key) === value) return;
      stored.set(key, value);
      setTimeout(() => window.dispatchEvent(Object.assign(new Event("storage"), { key })));
    },
    removeItem: (key: string) => void stored.delete(key),
  });
  return browser;
}

/** What a test sees and sets of either browser half. */
interface Recorded {
  readonly log: string[];
}

interface FakeDeviceClient extends Recorded, Omit<DevicePushClient, "register"> {
  supported: boolean;
  failing: boolean;
  /** The address the browser has now. */
  fid: string;
  events: DevicePushEvents | undefined;
  register: DevicePushClient["register"];
}

/** A browser half whose provider sends to devices. */
export function deviceClient(): FakeDeviceClient {
  const client: FakeDeviceClient = {
    adapter: "fake",
    targets: "device",
    log: [],
    supported: true,
    failing: false,
    fid: "first",
    events: undefined,
    isSupported: () => client.supported,
    register: async (events) => {
      client.log.push("register");
      if (client.failing) throw new Error("The script is blocked.");
      client.events = events;
      return { kind: "fid", fid: client.fid };
    },
    unregister: async () => {
      client.log.push("unregister");
      if (client.failing) throw new Error("The script is blocked.");
    },
  };
  return client;
}

interface FakeUserClient extends Recorded, UserPushClient {
  session: UserPushSession | undefined;
  /** The step that fails, by its line in the log. */
  failing: string | undefined;
}

/** A browser half whose provider holds the devices and asks for permission itself. */
export function userClient(): FakeUserClient {
  const step = (name: string): void => {
    client.log.push(name);
    if (name === client.failing) throw new Error("The script is blocked.");
  };
  const client: FakeUserClient = {
    adapter: "fake",
    targets: "user",
    log: [],
    session: undefined,
    failing: undefined,
    isSupported: () => true,
    signIn: async (session) => {
      const { userId, token } = await session.identity();
      client.session = session;
      step(`sign in ${userId} ${token}`);
    },
    subscribe: async () => {
      step("subscribe");
      await (
        globalThis as unknown as { Notification: { requestPermission(): Promise<void> } }
      ).Notification.requestPermission();
    },
    unsubscribe: async () => step("unsubscribe"),
    signOut: async () => step("sign out"),
  };
  return client;
}

/** The adapter as the next page load makes it: another object, over the same browser. */
export function reloaded<Client extends object>(client: Client): Client {
  return Object.create(client) as Client;
}
