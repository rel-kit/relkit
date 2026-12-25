import { renderHook } from "./hook-fixture.js";
import { act } from "react";
import { afterEach, expect, it, vi } from "vitest";
import { usePush } from "../../src/react/push-hook.js";
import { alerts, pushBrowser, pushServer, reloaded, userClient } from "./push-fixture.js";
import { until } from "./until-fixture.js";

async function open() {
  const browser = pushBrowser();
  const server = pushServer();
  const client = userClient();
  const page = await renderHook(() => usePush(alerts, client), {});
  await until(() => expect(client.log).toEqual(["sign in session-ada token-1"]));
  const become = async (user: string | null) => {
    server.session = `session-${user ?? "visitor"}`;
    await page.render({}, { identityKey: user });
  };
  return { browser, server, client, page, become };
}

afterEach(() => vi.unstubAllGlobals());

it("signs in when the page loads, and subscribes only when it is turned on", async () => {
  const { browser, client, page } = await open();
  expect(page.current().enabled).toBe(false);
  expect(browser.asked).toBe(0);
  await act(async () => page.current().enable());
  expect(client.log).toEqual(["sign in session-ada token-1", "subscribe"]);
  expect(page.current()).toMatchObject({ permission: "granted", enabled: true, error: null });
  await act(async () => page.current().disable());
  expect(client.log.at(-1)).toBe("unsubscribe");
  expect(page.current().enabled).toBe(false);
  await page.unmount();
});

it("does not ask before the sign-in, and not at all when that fails", async () => {
  const browser = pushBrowser();
  const server = pushServer();
  server.failures.getPushIdentity = 2;
  const client = userClient();
  const page = await renderHook(() => usePush(alerts, client), {});
  await until(() => expect(page.current().error).toMatchObject({ status: 503 }));
  await act(async () => page.current().enable());
  expect([browser.asked, client.log]).toEqual([0, []]);
  await act(async () => page.current().enable());
  expect(client.log).toEqual(["sign in session-ada token-3", "subscribe"]);
  expect(page.current()).toMatchObject({ enabled: true, error: null });
  await page.unmount();
});

it("signs the user out, and the next one in", async () => {
  const { client, page, become } = await open();
  await act(async () => page.current().enable());
  await become("bea");
  await until(() => expect(page.current().enabled).toBe(true));
  expect(client.log.slice(2)).toEqual(["sign out", "sign in session-bea token-2"]);
  await become(null);
  await until(() => expect(client.log.at(-1)).toBe("sign out"));
  expect(page.current().enabled).toBe(false);
  await page.unmount();
});

it("does not show the next user as on before their sign-in", async () => {
  const { server, page, become } = await open();
  await act(async () => page.current().enable());
  server.failures.getPushIdentity = 9;
  const before = page.renders.length;
  await become("bea");
  await until(() => expect(page.current().error).toMatchObject({ status: 503 }));
  expect(page.renders.slice(before).some(({ enabled }) => enabled)).toBe(false);
  await page.unmount();
});

it("keeps a user who came back before their sign-out ended", async () => {
  const { browser, client, page, become } = await open();
  await act(async () => page.current().enable());
  const ended = Promise.withResolvers<void>();
  client.signOut = () => ended.promise;
  await become(null);
  await become("ada");
  await until(() => expect(client.log.at(-1)).toBe("sign in session-ada token-2"));
  await act(async () => ended.resolve());
  await act(async () => browser.online());
  expect(page.current()).toMatchObject({ enabled: true, error: null });
  await page.unmount();
});

it("signs out again on the next page load when the provider's script failed", async () => {
  const { browser, client, page, become } = await open();
  client.failing = "sign out";
  await become(null);
  await until(() => expect(page.current().error).toMatchObject({ code: "PUSH_PROVIDER_FAILED" }));
  await page.unmount();
  client.failing = undefined;
  const signOuts = client.log.filter((step) => step === "sign out").length;
  const second = reloaded(client);
  const next = await renderHook(() => usePush(alerts, second), {}, { identityKey: null });
  await until(() => expect(client.log).toHaveLength(signOuts + 2));
  await until(() => expect([...browser.stored.values()].join()).not.toContain("session-ada"));
  await next.unmount();
});

it("reports a sign-in the provider refuses later, and signs in again when online", async () => {
  const { browser, client, page } = await open();
  await act(async () => page.current().enable());
  await act(async () => client.session!.onError(new Error("The token is not valid.")));
  expect(page.current()).toMatchObject({
    enabled: false,
    error: { code: "PUSH_PROVIDER_FAILED", message: "The token is not valid." },
  });
  await act(async () => browser.online());
  await until(() => expect(page.current()).toMatchObject({ enabled: true, error: null }));
  await page.unmount();
});

it("stays on when the provider's script cannot turn it off", async () => {
  const { client, page } = await open();
  await act(async () => page.current().enable());
  client.failing = "unsubscribe";
  await act(async () => page.current().disable());
  expect(page.current()).toMatchObject({ enabled: true, error: { code: "PUSH_PROVIDER_FAILED" } });
  await page.unmount();
});
