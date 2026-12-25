/**
 * `usePush` in a React tree against a built server, whose sessions and stale-session refusals no stub
 * reproduces: a browser registers, changes its user and signs out. The push provider's script is a
 * stand-in, since no provider may be called.
 */
import { afterAll, beforeAll, expect, test } from "bun:test";
import type * as Browser from "../../packages/client/tests/react/browser-fixture.ts";
import type {
  DevicePushRoutes,
  UserPushRoutes,
} from "../../packages/client/src/react/push.types.ts";
import type { UserPushSession } from "../../packages/relkit/src/notifications/push-client.types.ts";
import { browserNetwork, type BrowserNetwork } from "./browser-network.ts";
import { DIALECTS } from "./imported-service-dialects.ts";
import { PUSH_CONFIG } from "./notifications-push-adapters.ts";
import { PUSH_FILES } from "./notifications-push-app.ts";
import { eventually } from "./notifications-push-stub.ts";
import { routes } from "./notifications-server-app.ts";
import { notificationsServer, type NotificationsServer } from "./notifications-server-fixture.ts";

const [sqlite] = DIALECTS;
const FILES = {
  ...PUSH_FILES,
  // Without a key the entry signs nothing, so no call reaches the adapter's provider.
  "relkit.config.ts": PUSH_CONFIG.replace("herald()", "herald({ identityKey: false })"),
  "src/routes/devices/route.ts": routes('POST: "alerts.registerDevice"'),
  "src/routes/devices/[installationId]/route.ts": routes('DELETE: "alerts.unregisterDevice"'),
  "src/routes/identity/route.ts": routes('POST: "alerts.getPushIdentity"'),
};

let server: NotificationsServer;
let network: BrowserNetwork;
let browser: typeof Browser;

/** The browser's part of web push, with permission given. */
const stored = new Map<string, string>();
const page = {
  Notification: { permission: "granted", requestPermission: async () => "granted" },
  PushManager: class {},
  navigator: { language: "ar-EG", serviceWorker: {} },
  localStorage: {
    getItem: (key: string) => stored.get(key) ?? null,
    setItem: (key: string, value: string) => stored.set(key, value),
    removeItem: (key: string) => stored.delete(key),
  },
};
const before = new Map<string, PropertyDescriptor | undefined>();

beforeAll(async () => {
  server = await notificationsServer(sqlite!, { files: FILES });
  for (const [name, value] of Object.entries(page)) {
    before.set(name, Object.getOwnPropertyDescriptor(globalThis, name));
    Object.defineProperty(globalThis, name, { configurable: true, value });
  }
  browser = await import("../../packages/client/tests/react/browser-fixture.ts");
  network = browserNetwork(server.origin);
  // React works on its own here, for a real server decides when something changes.
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: false });
}, 300_000);
afterAll(async () => {
  network?.restore();
  browser?.leaveBrowser();
  for (const [name, descriptor] of before)
    if (descriptor === undefined) Reflect.deleteProperty(globalThis, name);
    else Object.defineProperty(globalThis, name, descriptor);
  await server?.stop();
});

async function open(user: string) {
  const { renderHook } = await import("../../packages/client/tests/react/hook-fixture.ts");
  const { usePush } = await import("../../packages/client/src/react/push-hook.ts");
  const { api } = await import("../../packages/client/src/api.ts");
  const { alerts } = api as unknown as { readonly alerts: DevicePushRoutes & UserPushRoutes };
  const signedIn: string[] = [];
  const beacon = {
    adapter: "beacon",
    targets: "device",
    isSupported: () => true,
    register: async () => ({ kind: "token", token: "browser-1" }) as const,
    unregister: async () => undefined,
  } as const;
  const herald = {
    adapter: "herald",
    targets: "user",
    connection: "users",
    isSupported: () => true,
    signIn: async (session: UserPushSession) => {
      signedIn.push((await session.identity()).userId);
    },
    subscribe: async () => undefined,
    unsubscribe: async () => undefined,
    signOut: async () => void signedIn.push("nobody"),
  } as const;
  network.signIn(user);
  const tree = await renderHook(
    () => ({ devices: usePush(alerts, beacon), users: usePush(alerts, herald) }),
    {},
    { baseUrl: server.origin, identityKey: user },
  );
  const become = async (next: string | null) => {
    network.signIn(next);
    await tree.render({}, { identityKey: next });
  };
  return { tree, signedIn, become };
}

const devices = async () =>
  (await server.query("select user_id, address, locale from alerts_devices")) as unknown[];

test("the identity document says whether anybody is signed in", async () => {
  const signedIn = async (user: string | null) => {
    const answer = await server.request<{ readonly signedIn?: boolean }>(
      user,
      "GET",
      "/_relkit/v1/client/identity",
    );
    return answer.body.signedIn;
  };
  expect([await signedIn("ada"), await signedIn(null)]).toEqual([true, false]);
});

test("a browser registers, follows the next user and is taken back after a sign-out", async () => {
  const { tree, signedIn, become } = await open("ada");
  expect(await devices()).toEqual([]);
  await tree.current().devices.enable();
  await eventually(
    () => tree.current().devices,
    ({ enabled }) => enabled,
  );
  const device = { address: "browser-1", locale: "ar-EG" };
  expect(await devices()).toEqual([{ user_id: "ada", ...device }]);

  await become("bea");
  await eventually(
    () => tree.current().devices,
    ({ enabled }) => enabled,
  );
  expect(await devices()).toEqual([{ user_id: "bea", ...device }]);
  await eventually(
    () => signedIn,
    ({ length }) => length === 3,
  );

  const held = () => [...stored.values()].filter((record) => record.includes('"holder"')).length;
  expect(held()).toBe(2);
  await become(null);
  await eventually(devices, ({ length }) => length === 0);
  await eventually(
    () => signedIn,
    ({ length }) => length === 4,
  );
  expect(signedIn).toEqual(["ada", "nobody", "bea", "nobody"]);
  expect(tree.renders.flatMap(({ devices, users }) => [devices.error, users.error])).toEqual(
    tree.renders.flatMap(() => [null, null]),
  );
  // The device's row is gone before the page has the response, and the page reads `localStorage` and
  // `Notification` when it comes, which `afterAll` takes away.
  await eventually(held, (count) => count === 0);
  await tree.unmount();
}, 60_000);
