import { renderHook } from "./hook-fixture.js";
import { act } from "react";
import { afterEach, expect, it, vi } from "vitest";
import { usePush } from "../../src/react/push-hook.js";
import { alerts, pushBrowser, pushServer, userClient } from "./push-fixture.js";
import { openAda, openPage, openTabs } from "./push-page-fixture.js";
import { settled, until } from "./until-fixture.js";

afterEach(() => vi.unstubAllGlobals());

it("shows in one tab what another turned on or off, and hands it the pushes", async () => {
  pushBrowser();
  const server = pushServer();
  const [first, second] = [await openPage(server), await openPage(server)];
  await act(async () => first.page.current().enable());
  await until(() => expect(second.page.current().enabled).toBe(true));
  await until(() => expect(second.client.events).toBeDefined());
  await act(async () => second.client.events!.onMessage({ title: "Shipped", data: {} }));
  expect(second.onMessage).toHaveBeenCalledTimes(1);
  await act(async () => first.page.current().disable());
  await until(() => expect(second.page.current().enabled).toBe(false));
  expect([server.reached(), second.page.current().error]).toEqual([[], null]);
  await first.page.unmount();
  await second.page.unmount();
});

it("registers again when a tab turns on what another turned off", async () => {
  const { server, first, second, close } = await openTabs();
  await act(async () => first.page.current().disable());
  first.client.fid = "second";
  second.client.fid = "second";
  await act(async () => second.page.current().disable());
  await act(async () => second.page.current().enable());
  await settled();
  expect([...server.devices.values()]).toMatchObject([{ address: { fid: "second" } }]);
  expect(second.page.current()).toMatchObject({ enabled: true, error: null });
  await close();
});

it("asks for a new address after another tab signed the user out", async () => {
  const { server, first, second, close } = await openTabs();
  await first.become(null);
  await until(() => expect(server.reached()).toEqual([]));
  await second.become(null);
  second.client.fid = "second";
  await second.become("bea");
  await until(() => expect(second.page.current().enabled).toBe(true));
  expect([...server.devices.values()]).toMatchObject([
    { user: "session-bea", address: { fid: "second" } },
  ]);
  await close();
});

it("leaves the next user alone in a tab that knows only of the sign-out", async () => {
  const { browser, server, first, second, close } = await openTabs();
  await first.become(null);
  await until(() => expect(server.reached()).toEqual([]));
  await second.become("bea");
  await until(() => expect(second.page.current().enabled).toBe(true));
  await settled();
  const before = [...first.client.log];
  await act(async () => browser.online());
  await settled();
  expect(first.client.log).toEqual(before);
  expect(server.reached()).toEqual(["session-bea"]);
  expect(second.page.current().enabled).toBe(true);
  await close();
});

it("leaves the next user alone in a tab that learns of the sign-out late", async () => {
  const { server, first, second, close } = await openTabs();
  await second.become("bea");
  await until(() => expect(second.page.current().enabled).toBe(true));
  await settled();
  const before = [...first.client.log];
  await first.page.render({}, { identityKey: null });
  await settled();
  expect(first.client.log).toEqual(before);
  expect(server.reached()).toEqual(["session-bea"]);
  await close();
});

it("signs in at the provider again after another tab signed the user out", async () => {
  pushBrowser();
  const server = pushServer();
  const [one, two] = [userClient(), userClient()];
  const first = await renderHook(() => usePush(alerts, one), {});
  const second = await renderHook(() => usePush(alerts, two), {});
  await until(() => expect([one.log, two.log].flat()).toHaveLength(2));
  await settled();
  server.session = "session-visitor";
  await first.render({}, { identityKey: null });
  await settled();
  await second.render({}, { identityKey: null });
  await settled();
  server.session = "session-ada";
  await second.render({}, { identityKey: "ada" });
  await settled();
  expect(two.log.map((step) => step.replace(/ token-.*/u, ""))).toEqual([
    "sign in session-ada",
    "sign out",
    "sign in session-ada",
  ]);
  await first.unmount();
  await second.unmount();
});

it("keeps two applications on one page apart", async () => {
  const { client, page } = await openAda();
  const other = await openPage(pushServer(), { baseUrl: "http://other.test" }, client);
  await settled();
  expect(other.page.current().enabled).toBe(false);
  await act(async () => other.page.current().disable());
  expect(page.current().enabled).toBe(true);
  await other.page.unmount();
  await page.unmount();
});
