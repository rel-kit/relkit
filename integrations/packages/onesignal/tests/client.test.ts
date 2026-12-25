import type { PushClientIdentity, UserPushSession } from "relkit/notifications/provider";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { oneSignalPage } from "./page-stub.js";

const appId = "d290f1ee-6c54-4b01-90e6-d701748f0851";

/** A page keeps one OneSignal script for good, so each test gets a page of its own. */
const oneSignalWeb = async (options = {}) =>
  (await import("../src/client/index.js")).oneSignalWeb({ appId, ...options });

function session(userId = "ada") {
  let tokens = 0;
  return {
    identity: vi.fn(async (): Promise<PushClientIdentity> => {
      return { userId, token: `${userId}-${(tokens += 1)}` };
    }),
    onError: vi.fn(),
    onMessage: vi.fn(),
  } satisfies UserPushSession;
}

beforeEach(() => vi.resetModules());
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it("signs in with the user's token, then sets the language, and never asks", async () => {
  const page = oneSignalPage();
  const client = await oneSignalWeb({ locale: "ar" });
  expect(page.scripts).toEqual([]);
  const signedIn = client.signIn(session());
  expect(page.scripts).toMatchObject([
    { src: "https://cdn.onesignal.com/sdks/web/v16/OneSignalSDK.page.js", defer: true },
  ]);
  await page.run();
  await signedIn;
  expect(page.log).toEqual([
    ["init", { appId }],
    ["login", "ada", "ada-1"],
    ["setLanguage", "ar"],
  ]);
});

it("signs in with the ID alone when the server signs nothing", async () => {
  const page = oneSignalPage();
  const signedIn = (await oneSignalWeb()).signIn({
    ...session(),
    identity: async () => ({ userId: "ada" }),
  });
  await page.run();
  await signedIn;
  expect(page.log.slice(1)).toEqual([["login", "ada", undefined]]);
});

it("starts the script once for every call, also from a second adapter", async () => {
  const page = oneSignalPage("localhost");
  const client = await oneSignalWeb({ serviceWorkerPath: "/push/OneSignalSDKWorker.js" });
  const signedIn = client.signIn(session());
  await page.run();
  await signedIn;
  page.permission = "granted";
  await (await oneSignalWeb()).subscribe();
  await client.unsubscribe();
  await client.signOut();
  expect(page.scripts).toHaveLength(1);
  expect(page.log).toEqual([
    [
      "init",
      {
        appId,
        allowLocalhostAsSecureOrigin: true,
        serviceWorkerPath: "push/OneSignalSDKWorker.js",
        serviceWorkerParam: { scope: "/push/" },
      },
    ],
    ["login", "ada", "ada-1"],
    ["requestPermission"],
    ["optIn"],
    ["optOut"],
    ["logout"],
  ]);
  const other = await oneSignalWeb({ appId: appId.replace("d290", "0000") });
  await expect(other.signOut()).rejects.toThrow("already uses the OneSignal app");
});

it("does not turn pushes on when the user denies", async () => {
  const page = oneSignalPage();
  const subscribed = (await oneSignalWeb()).subscribe();
  page.permission = "denied";
  await page.run();
  await subscribed;
  expect(page.log.slice(1)).toEqual([["requestPermission"]]);
});

it("answers a refused token with a new one, for the signed-in user only", async () => {
  vi.useFakeTimers({ now: 0 });
  const page = oneSignalPage();
  const client = await oneSignalWeb();
  const ada = session();
  const signedIn = client.signIn(ada);
  await page.run();
  await signedIn;
  page.refuseToken("ada");
  await vi.waitFor(() => expect(page.log.at(-1)).toEqual(["updateUserJwt", "ada", "ada-2"]));

  page.refuseToken("ada");
  await vi.waitFor(() => expect(ada.onError).toHaveBeenCalledTimes(1));
  expect(ada.onError.mock.calls[0]![0]).toMatchObject({ message: /server's identity key/u });
  expect(ada.identity).toHaveBeenCalledTimes(2);

  vi.setSystemTime(600_000);
  page.refuseToken("ada");
  await vi.waitFor(() => expect(page.log.at(-1)).toEqual(["updateUserJwt", "ada", "ada-3"]));

  const bea = session("bea");
  await client.signIn(bea);
  page.refuseToken("ada");
  await client.signOut();
  page.refuseToken("bea");
  expect([ada.identity.mock.calls.length, bea.identity.mock.calls.length]).toEqual([3, 1]);
});

it.each(["the refusal", "the event"])(
  "renews a token refused at the sign-in without a report, with %s first",
  async (first) => {
    vi.useFakeTimers({ now: 0 });
    const page = oneSignalPage();
    const refused = Promise.withResolvers<void>();
    page.login = refused.promise;
    const ada = session();
    const signedIn = (await oneSignalWeb()).signIn(ada);
    await page.run();
    await signedIn;
    if (first === "the event") page.refuseToken("ada");
    refused.reject(new Error("Unauthorized"));
    await vi.advanceTimersByTimeAsync(0);
    if (first === "the refusal") page.refuseToken("ada");
    await vi.advanceTimersByTimeAsync(30_000);
    expect(page.log.at(-1)).toEqual(["updateUserJwt", "ada", "ada-2"]);
    expect(ada.onError).not.toHaveBeenCalled();
    page.refuseToken("ada");
    expect(ada.onError).toHaveBeenCalledTimes(1);
  },
);

it("reports a refused sign-in when the server signs no token to renew it with", async () => {
  vi.useFakeTimers({ now: 0 });
  const page = oneSignalPage();
  const refused = Promise.withResolvers<void>();
  page.login = refused.promise;
  const ada = session();
  ada.identity.mockResolvedValue({ userId: "ada" });
  const signedIn = (await oneSignalWeb()).signIn(ada);
  await page.run();
  await signedIn;
  refused.reject(new Error("Unauthorized"));
  page.refuseToken("ada");
  await vi.advanceTimersByTimeAsync(1_000);
  expect(ada.onError).toHaveBeenCalledTimes(1);
});

it("does not report the refused sign-in of a user who is gone", async () => {
  vi.useFakeTimers({ now: 0 });
  const page = oneSignalPage();
  const refused = Promise.withResolvers<void>();
  page.login = refused.promise;
  const ada = session();
  const client = await oneSignalWeb();
  const signedIn = client.signIn(ada);
  await page.run();
  await signedIn;
  refused.reject(new Error("Unauthorized"));
  await client.signOut();
  await vi.advanceTimersByTimeAsync(30_000);
  expect(ada.onError).not.toHaveBeenCalled();
});

it("reports a sign-in OneSignal refuses and one that has no new token", async () => {
  vi.useFakeTimers({ now: 0 });
  const page = oneSignalPage();
  const refused = Promise.withResolvers<void>();
  page.login = refused.promise;
  const ada = session();
  const signedIn = (await oneSignalWeb()).signIn(ada);
  await page.run();
  await signedIn;
  const refusal = new Error("Unauthorized");
  refused.reject(refusal);
  await vi.advanceTimersByTimeAsync(1_000);
  expect(ada.onError).toHaveBeenCalledWith(refusal);
  ada.identity.mockRejectedValue(refusal);
  page.refuseToken("ada");
  await vi.waitFor(() => expect(ada.onError).toHaveBeenCalledTimes(2));
});

it("loads the script again after a content blocker stopped it", async () => {
  const page = oneSignalPage();
  const client = await oneSignalWeb();
  const blocked = client.signIn(session());
  page.scripts[0]!.onerror!();
  await expect(blocked).rejects.toThrow("did not load");
  const signedIn = client.signIn(session());
  expect(page.scripts).toHaveLength(2);
  await page.run();
  await signedIn;
  expect(page.log.map(([name]) => name)).toEqual(["init", "login"]);
});

it("hands on a push that arrives, with its link and the values that are text", async () => {
  const page = oneSignalPage();
  const client = await oneSignalWeb();
  const ada = session();
  const signedIn = client.signIn(ada);
  await page.run();
  await signedIn;
  page.push({
    title: "Shipped",
    body: "On its way",
    launchURL: "https://shop.example/orders/1",
    additionalData: { order: "1", count: 2 },
  });
  expect(ada.onMessage.mock.calls).toEqual([
    [
      {
        title: "Shipped",
        body: "On its way",
        url: "https://shop.example/orders/1",
        data: { order: "1" },
      },
    ],
  ]);
  await client.signOut();
  page.push({ title: "Late" });
  expect(ada.onMessage).toHaveBeenCalledTimes(1);
});

it("is made on a server, knows a browser it cannot serve, and refuses a wrong app", async () => {
  const client = await oneSignalWeb({ connection: "eu" });
  expect(client).toMatchObject({ adapter: "onesignal", targets: "user", connection: "eu" });
  expect(client.isSupported()).toBe(false);
  oneSignalPage();
  expect(client.isSupported()).toBe(true);
  await expect(oneSignalWeb({ appId: "shop" })).rejects.toThrow("the app's UUID");
});
