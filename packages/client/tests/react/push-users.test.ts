import { renderHook } from "./hook-fixture.js";
import { act, createElement } from "react";
import { renderToString } from "react-dom/server";
import { afterEach, expect, it, vi } from "vitest";
import { RelkitClientProvider } from "../../src/react/context.js";
import { usePush } from "../../src/react/push-hook.js";
import { alerts, deviceClient, pushBrowser, pushServer, reloaded } from "./push-fixture.js";
import { until } from "./until-fixture.js";

const open = (client = deviceClient(), options = {}) =>
  renderHook(() => usePush(alerts, client), {}, options);

/** Ada's page with pushes on, and what changes the user. */
async function openAda() {
  const browser = pushBrowser();
  const server = pushServer();
  const client = deviceClient();
  const page = await open(client);
  await act(async () => page.current().enable());
  await until(() => expect(page.current().enabled).toBe(true));
  const become = async (user: string | null) => {
    server.session = `session-${user ?? "visitor"}`;
    await page.render({}, { identityKey: user });
  };
  return { browser, server, client, page, become };
}

afterEach(() => vi.unstubAllGlobals());

it("takes the registration back after a sign-out", async () => {
  const { server, client, page, become } = await openAda();
  const before = page.renders.length;
  await become(null);
  await until(() => expect(server.reached()).toEqual([]));
  expect(client.log.slice(0, 2)).toEqual(["register", "unregister"]);
  expect(page.renders.slice(before).some(({ enabled }) => enabled)).toBe(false);
  expect(page.current().error).toBeNull();
  await page.unmount();
});

it("counts a sign-out before the server knows of it, and shows no failure for that", async () => {
  const { server, client, page, become } = await openAda();
  const answer = Promise.withResolvers<void>();
  server.held = answer.promise;
  const before = page.renders.length;
  await become(null);
  await until(() => expect(server.count("unregisterDevice")).toBe(1));
  expect(client.log).toEqual(["register", "unregister"]);
  expect(server.reached()).toEqual(["session-ada"]);
  await act(async () => answer.resolve());
  await until(() => expect(server.reached()).toEqual([]));
  expect(page.renders.slice(before).filter(({ error }) => error !== null)).toEqual([]);
  await page.unmount();
});

it("does not show the refusal of a call that a new session overtook", async () => {
  const { server, page, become } = await openAda();
  const refusal = Promise.withResolvers<void>();
  const held = Promise.withResolvers<void>();
  Object.assign(server, { refusal: refusal.promise, held: held.promise });
  const before = page.renders.length;
  await become(null);
  await until(() => expect(server.count("unregisterDevice")).toBe(1));
  await act(async () => held.resolve());
  await act(async () => refusal.resolve());
  await until(() => expect(server.reached()).toEqual([]));
  expect(page.renders.slice(before).filter(({ error }) => error !== null)).toEqual([]);
  await page.unmount();
});

it("does not show the next user a failure of the one before", async () => {
  const { browser, client, page, become } = await openAda();
  await act(async () => page.current().disable());
  client.failing = true;
  await act(async () => page.current().enable());
  expect(page.current().error).toMatchObject({ code: "PUSH_PROVIDER_FAILED" });
  client.register = () => new Promise(() => undefined);
  await act(async () => browser.online());
  await become("bea");
  expect(page.current().error).toBeNull();
  await page.unmount();
});

it("removes the device although the server still has the session", async () => {
  const { server, page } = await openAda();
  await page.render({}, { identityKey: null });
  await until(() => expect(server.reached()).toEqual([]));
  await page.unmount();
});

it("is off until a user who came back is registered again", async () => {
  const { server, page, become } = await openAda();
  server.failures = { unregisterDevice: 9, registerDevice: 2 };
  await become(null);
  await until(() => expect(page.current().error).not.toBeNull());
  const before = page.renders.length;
  await become("ada");
  await until(() => expect(server.count("registerDevice")).toBe(3));
  await until(() => expect(page.current()).toMatchObject({ enabled: false, error: {} }));
  expect(page.renders[before]!.error).toBeNull();
  await page.unmount();
});

it("does not register a user before the server confirms the session", async () => {
  const { server, page, become } = await openAda();
  await become(null);
  await until(() => expect(server.reached()).toEqual([]));
  const answer = Promise.withResolvers<void>();
  server.held = answer.promise;
  await become("bea");
  await act(async () => undefined);
  expect(server.count("registerDevice")).toBe(1);
  await act(async () => answer.resolve());
  await until(() => expect(server.reached()).toEqual(["session-bea"]));
  await page.unmount();
});

it("makes the address dead when the service cannot remove the device, and removes it later", async () => {
  const { browser, server, client, page, become } = await openAda();
  server.failures.unregisterDevice = 9;
  await become(null);
  await until(() => expect(page.current().error).toMatchObject({ status: 503 }));
  expect(client.log).toContain("unregister");
  expect(server.reached()).toEqual(["session-ada"]);
  await page.unmount();

  server.failures.unregisterDevice = 1;
  const next = await open(reloaded(client), { identityKey: null });
  await until(() => expect(next.current().error).toMatchObject({ status: 503 }));
  await act(async () => browser.online());
  await until(() => expect(server.reached()).toEqual([]));
  expect(next.current().error).toBeNull();
  await next.unmount();
});

it("registers for the next user after it left the one before", async () => {
  const { server, client, page, become } = await openAda();
  const before = page.renders.length;
  await become("bea");
  await until(() => expect(server.reached()).toEqual(["session-bea"]));
  await until(() => expect(page.current().enabled).toBe(true));
  expect(client.log).toEqual(["register", "unregister", "register"]);
  expect(page.renders[before]).toMatchObject({ enabled: false, error: null });
  await page.unmount();
});

it("replaces the device of the user before when it could not be removed", async () => {
  const { server, page, become } = await openAda();
  server.failures.unregisterDevice = 9;
  await become("bea");
  await until(() => expect(page.current().enabled).toBe(true));
  expect(server.reached()).toEqual(["session-bea"]);
  expect(page.current().error).toBeNull();
  await page.unmount();
});

it("takes back a registration that a sign-out overtook", async () => {
  const { server, client, page, become } = await openAda();
  const answer = Promise.withResolvers<void>();
  const { register } = client;
  await act(async () => page.current().disable());
  client.register = async (events) => {
    await answer.promise;
    return register(events);
  };
  await act(async () => void page.current().enable());
  await become(null);
  await act(async () => answer.resolve());
  await until(() => expect(client.log.slice(-2)).toEqual(["register", "unregister"]));
  await until(() => expect(server.count("unregisterDevice")).toBe(2));
  expect(server.count("registerDevice")).toBe(1);
  expect(server.reached()).toEqual([]);
  await page.unmount();
});

it("keeps the device while a page only waits for its session", async () => {
  const { server, client, page } = await openAda();
  await page.unmount();
  const next = await open(reloaded(client), { identityKey: null });
  await until(() => expect(next.renders.length).toBeGreaterThan(1));
  expect(server.count("unregisterDevice")).toBe(0);
  await next.render({}, { identityKey: "ada" });
  await until(() => expect(next.current().enabled).toBe(true));
  expect(server.count("unregisterDevice")).toBe(0);
  await next.unmount();
});

it("removes the device on a page load that finds nobody signed in", async () => {
  const { server, client, page } = await openAda();
  await page.unmount();
  server.session = "session-visitor";
  const next = await open(reloaded(client), { identityKey: null });
  await until(() => expect(server.reached()).toEqual([]));
  await next.unmount();
});

it("asks nobody who is not signed in", async () => {
  const browser = pushBrowser();
  const server = pushServer();
  server.session = "session-visitor";
  const page = await open(deviceClient(), { identityKey: null });
  await until(() => expect(server.calls).toEqual([]));
  await act(async () => page.current().enable());
  await act(async () => page.current().enable());
  await until(() => expect(page.current().error).toMatchObject({ code: "WRITE_NOT_SENT" }));
  expect(browser.asked).toBe(0);
  await page.unmount();
});

it.each(["Notification", "PushManager", "localStorage", "the adapter"])(
  "is unsupported without %s and does nothing",
  async (missing) => {
    const browser = pushBrowser();
    const server = pushServer();
    const client = deviceClient();
    if (missing === "localStorage") vi.stubGlobal(missing, undefined);
    else if (missing === "the adapter") client.supported = false;
    else Reflect.deleteProperty(globalThis, missing);
    const page = await open(client);
    await act(async () => page.current().enable());
    await act(async () => page.current().disable());
    expect(page.current()).toMatchObject({
      permission: "unsupported",
      enabled: false,
      error: null,
    });
    expect([browser.asked, client.log, server.calls]).toEqual([0, [], []]);
    await page.unmount();
  },
);

it("renders on a server as unsupported, also when a browser would allow it", () => {
  pushBrowser().permission = "granted";
  const Probe = () => usePush(alerts, deviceClient()).permission;
  const provider = createElement(RelkitClientProvider, {
    baseUrl: "http://relkit.test",
    children: createElement(Probe),
  });
  expect(renderToString(provider)).toBe("unsupported");
});
