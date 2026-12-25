import { renderHook } from "./hook-fixture.js";
import { act } from "react";
import { afterEach, expect, it, vi } from "vitest";
import { usePush } from "../../src/react/push-hook.js";
import { alerts, deviceClient, pushBrowser, pushServer, reloaded } from "./push-fixture.js";
import { until } from "./until-fixture.js";

const open = (client = deviceClient(), options = {}) =>
  renderHook(() => usePush(alerts, client), {}, options);
type Page = Awaited<ReturnType<typeof open>>;
const enable = (page: Page) => act(async () => page.current().enable());

/** A page whose user has turned pushes on. */
async function openEnabled() {
  const browser = pushBrowser();
  const server = pushServer();
  const client = deviceClient();
  const page = await open(client);
  await enable(page);
  await until(() => expect(page.current().enabled).toBe(true));
  return { browser, server, client, page };
}

afterEach(() => vi.unstubAllGlobals());

it("asks for permission only when it is turned on, and once for two clicks", async () => {
  const browser = pushBrowser();
  const server = pushServer();
  const client = deviceClient();
  const page = await open(client, { strict: true });
  await until(() => expect(page.queryClient).toBeDefined());
  expect(page.current()).toMatchObject({ permission: "default", enabled: false, error: null });
  expect([browser.asked, client.log, server.calls]).toEqual([0, [], []]);

  await act(async () => {
    void page.current().enable();
    expect(browser.asked).toBe(1);
    await page.current().enable();
  });
  await until(() => expect(page.current().enabled).toBe(true));
  expect(page.current().permission).toBe("granted");
  expect([browser.asked, client.log, server.count("registerDevice")]).toEqual([1, ["register"], 1]);
  expect([...server.devices.values()]).toMatchObject([
    { adapter: "fake", platform: "web", address: { kind: "fid", fid: "first" }, locale: "en-GB" },
  ]);
  await page.unmount();
});

it("stays off when the user denies", async () => {
  const browser = pushBrowser();
  const server = pushServer();
  browser.answer = "denied";
  const page = await open();
  await enable(page);
  expect(page.current()).toMatchObject({ permission: "denied", enabled: false, error: null });
  expect(server.calls).toEqual([]);
  await page.unmount();
});

it("tries a failed registration once more", async () => {
  pushBrowser();
  const server = pushServer();
  server.failures.registerDevice = 1;
  const page = await open();
  await enable(page);
  await until(() => expect(page.current().enabled).toBe(true));
  expect(server.count("registerDevice")).toBe(2);
  expect(page.current().error).toBeNull();
  await page.unmount();
});

it("reports a registration that failed twice and tries again when the browser is back online", async () => {
  const browser = pushBrowser();
  const server = pushServer();
  server.failures.registerDevice = 2;
  const page = await open();
  await enable(page);
  await until(() => expect(page.current().error).toMatchObject({ status: 503 }));
  await act(async () => browser.show());
  expect(server.count("registerDevice")).toBe(2);
  expect(page.current().enabled).toBe(false);
  await act(async () => browser.online());
  await until(() => expect(page.current()).toMatchObject({ enabled: true, error: null }));
  expect(server.count("registerDevice")).toBe(3);
  await page.unmount();
});

it("registers again on the next page load, with the same installation", async () => {
  const { browser, server, page } = await openEnabled();
  await page.unmount();
  const [before] = server.devices.keys();
  const next = await open();
  await until(() => expect(server.count("registerDevice")).toBe(2));
  await until(() => expect(next.current().enabled).toBe(true));
  expect([...server.devices.keys()]).toEqual([before]);
  expect(browser.asked).toBe(1);
  await next.unmount();
});

it("registers a new address, and the same one only once", async () => {
  const { browser, server, client, page } = await openEnabled();
  await act(async () => client.events!.onAddress({ kind: "fid", fid: "second" }));
  await until(() => expect(server.count("registerDevice")).toBe(2));
  await act(async () => browser.online());
  expect(server.count("registerDevice")).toBe(2);
  expect([...server.devices.values()]).toMatchObject([{ address: { fid: "second" } }]);
  await page.unmount();
});

it("turns off, and stays off on the next page load", async () => {
  const { server, client, page } = await openEnabled();
  await act(async () => page.current().disable());
  expect(page.current()).toMatchObject({ permission: "granted", enabled: false, error: null });
  expect([server.reached(), client.log]).toEqual([[], ["register", "unregister"]]);
  await page.unmount();
  const next = await open(reloaded(client));
  await act(async () => undefined);
  expect(server.count("registerDevice")).toBe(1);
  await next.unmount();
});

it("ends off when it is turned off while the browser still asks", async () => {
  const browser = pushBrowser();
  const server = pushServer();
  const page = await open();
  await act(async () => {
    void page.current().enable();
    await page.current().disable();
  });
  expect(page.current()).toMatchObject({ permission: "granted", enabled: false, error: null });
  expect([browser.asked, server.reached()]).toEqual([1, []]);
  await page.unmount();
});

it("finishes for a component that unmounts in the middle", async () => {
  pushBrowser();
  const server = pushServer();
  const page = await open();
  const enabling = page.current().enable();
  await page.unmount();
  await enabling;
  expect(server.reached()).toEqual(["session-ada"]);
  const next = await open();
  await until(() => expect(next.current().enabled).toBe(true));
  await next.unmount();
});

it("hands a push that arrives while the page is open to each component once", async () => {
  const { client, page } = await openEnabled();
  const onMessage = vi.fn();
  const reader = await renderHook(() => usePush(alerts, client, { onMessage }), {}, { ...page });
  await until(() => expect(reader.current().enabled).toBe(true));
  const push = { title: "Shipped", body: "On its way", url: "/orders/1", data: { order: "1" } };
  await act(async () => client.events!.onMessage(push));
  expect(onMessage.mock.calls).toEqual([[push]]);
  await act(async () => page.current().disable());
  client.events!.onMessage(push);
  expect(onMessage).toHaveBeenCalledTimes(1);
  await reader.unmount();
});

it("reports a provider script that fails", async () => {
  pushBrowser();
  const server = pushServer();
  const client = deviceClient();
  client.failing = true;
  const page = await open(client);
  await enable(page);
  await until(() => expect(page.current().error).toMatchObject({ code: "PUSH_PROVIDER_FAILED" }));
  expect(page.current().enabled).toBe(false);
  expect(server.calls).toEqual([]);
  await page.unmount();
});
