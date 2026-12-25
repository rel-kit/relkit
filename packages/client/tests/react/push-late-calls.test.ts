/** A call for a user that returns in one tab after another tab signed them out or turned pushes off. */
import { renderHook } from "./hook-fixture.js";
import { act } from "react";
import { afterEach, expect, it, vi } from "vitest";
import { usePush } from "../../src/react/push-hook.js";
import { alerts, pushBrowser, pushServer, userClient } from "./push-fixture.js";
import { openPage, openTabs } from "./push-page-fixture.js";
import { settled, until } from "./until-fixture.js";

afterEach(() => vi.unstubAllGlobals());

/** Ada's page, whose provider knows her, beside a tab that still loads with a token of hers. */
async function openLoadingTab() {
  const browser = pushBrowser();
  const server = pushServer();
  const [client, loading] = [userClient(), userClient()];
  const page = await renderHook(() => usePush(alerts, client), {});
  await until(() => expect(client.log).toHaveLength(1));
  await settled();
  const login = Promise.withResolvers<void>();
  loading.signIn = async (session) => {
    await session.identity();
    await login.promise;
    loading.log.push("sign in");
  };
  const tab = await renderHook(() => usePush(alerts, loading), {});
  await until(() => expect(server.count("getPushIdentity")).toBe(2));
  await settled();
  const become = async (user: string | null) => {
    server.session = `session-${user ?? "visitor"}`;
    await page.render({}, { identityKey: user });
    await settled();
  };
  const holder = () => [...browser.stored.values()].join();
  return { browser, server, client, page, loading, tab, login, become, holder };
}

it("signs out again when a sign-in returns after another tab signed the user out", async () => {
  const { page, loading, tab, login, become, holder } = await openLoadingTab();
  await become(null);
  await act(async () => login.resolve());
  await settled();
  expect(loading.log).toEqual(["sign in", "sign out"]);
  expect(holder()).not.toContain("session-ada");
  expect(tab.current().error).toBeNull();
  await tab.unmount();
  await page.unmount();
});

it.each(["before", "after"])(
  "lets the next page load sign out when the tab closes %s its late sign-in ends",
  async (moment) => {
    const { client, page, loading, tab, login, become } = await openLoadingTab();
    await become(null);
    // No other tab is left to finish it.
    await page.unmount();
    loading.failing = "sign out";
    if (moment === "after") {
      await act(async () => login.resolve());
      await settled();
      expect(tab.current().error).toMatchObject({ code: "PUSH_PROVIDER_FAILED" });
    }
    await tab.unmount();
    const next = userClient();
    const loaded = await renderHook(() => usePush(alerts, next), {}, { identityKey: null });
    await settled();
    expect([next.log, client.log.at(-1)]).toEqual([["sign out"], "sign out"]);
    await loaded.unmount();
  },
);

it("gives the browser back to the next user when a late sign-in returns", async () => {
  const { client, page, loading, tab, login, become, holder } = await openLoadingTab();
  await become(null);
  await become("bea");
  const signIns = client.log.length;
  await act(async () => login.resolve());
  await settled();
  expect(loading.log).toEqual(["sign in", "sign out"]);
  expect(holder()).toContain("session-bea");
  // OneSignal's script does nothing when a page signs in the user it already knows.
  expect(client.log.slice(signIns)).toEqual([
    "sign out",
    expect.stringContaining("sign in session-bea"),
  ]);
  expect(page.current().error).toBeNull();
  await tab.unmount();
  await page.unmount();
});

it("goes on in a tab whose late sign-in is signed out while the provider does not answer", async () => {
  const { page, loading, tab, login, become } = await openLoadingTab();
  loading.signOut = () => new Promise(() => {});
  await become(null);
  await become("bea");
  await act(async () => login.resolve());
  await settled();
  await tab.render({}, { identityKey: "bea" });
  await settled();
  expect(loading.log).toEqual(["sign in", "sign in"]);
  await tab.unmount();
  await page.unmount();
});

it("notes a call on its way when the tab closes before it hears of the sign-out", async () => {
  const { browser, page, tab } = await openLoadingTab();
  // Another tab's change, whose event has not arrived yet.
  for (const [key, text] of browser.stored)
    if (text.includes("holder")) browser.stored.set(key, JSON.stringify({ confirmed: false }));
  browser.leave();
  expect([...browser.stored.values()].join()).toContain('"late":"pending"');
  await tab.unmount();
  await page.unmount();
});

/** Two tabs of Ada, one of which registers a new address while the service takes its time. */
async function openRegisteringTab() {
  const tabs = await openTabs();
  const answer = Promise.withResolvers<void>();
  tabs.server.registering = answer.promise;
  const calls = tabs.server.count("registerDevice");
  await act(async () => tabs.second.client.events!.onAddress({ kind: "fid", fid: "second" }));
  await until(() => expect(tabs.server.count("registerDevice")).toBe(calls + 1));
  return { ...tabs, answer };
}

it.each(["turned pushes off", "signed the user out"])(
  "removes the device a late call stored after another tab %s",
  async (step) => {
    const { server, first, second, close, answer } = await openRegisteringTab();
    if (step === "turned pushes off") await act(async () => first.page.current().disable());
    else await first.become(null);
    await settled();
    expect(server.reached()).toEqual([]);
    const removals = server.count("unregisterDevice");
    await settled();
    expect(server.count("unregisterDevice")).toBe(removals);
    await act(async () => answer.resolve());
    await settled();
    expect(server.count("registerDevice")).toBe(3);
    expect(server.reached()).toEqual([]);
    expect(second.page.current()).toMatchObject({ enabled: false, error: null });
    await close();
  },
);

it.each(["before", "after"])(
  "lets the next page load remove a late device when the tab closes %s its call ends",
  async (moment) => {
    const { server, first, second, answer } = await openRegisteringTab();
    await act(async () => first.page.current().disable());
    await settled();
    await first.page.unmount();
    if (moment === "before") {
      await second.page.unmount();
      // The service stored the device, and the answer finds nobody.
      const [, device] = server.calls.filter(([name]) => name === "alerts.registerDevice").at(-1)!;
      const { installationId } = device as { readonly installationId: string };
      server.devices.set(installationId, { user: "session-ada", ...(device as object) } as never);
      server.registering = undefined;
    }
    if (moment === "after") {
      server.failures.unregisterDevice = 1;
      await act(async () => answer.resolve());
      await until(() => expect(second.page.current().error).toMatchObject({ status: 503 }));
      await second.page.unmount();
    }
    server.failures.unregisterDevice = 0;
    const next = await openPage(server);
    await until(() => expect(server.reached()).toEqual([]));
    await next.page.unmount();
  },
);

it("registers the next user again when a late call returns, and removes nobody", async () => {
  const { server, first, close, answer } = await openRegisteringTab();
  await first.become(null);
  server.registering = undefined;
  await first.become("bea");
  await until(() => expect(first.page.current().enabled).toBe(true));
  const removals = server.count("unregisterDevice");
  await act(async () => answer.resolve());
  await settled();
  expect(server.count("unregisterDevice")).toBe(removals);
  expect([server.reached(), first.page.current().enabled]).toEqual([["session-bea"], true]);
  await close();
});
