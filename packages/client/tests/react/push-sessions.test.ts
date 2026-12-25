import { renderHook } from "./hook-fixture.js";
import { act } from "react";
import { afterEach, expect, it, vi } from "vitest";
import { usePush } from "../../src/react/push-hook.js";
import { alerts, pushBrowser, pushServer, reloaded, userClient } from "./push-fixture.js";
import { openAda, openPage } from "./push-page-fixture.js";
import { settled, until } from "./until-fixture.js";

/** The page of an application that never says who is signed in. */
const noKey = { identityKey: undefined };

afterEach(() => vi.unstubAllGlobals());

it("registers again when the permission was taken back and is given again", async () => {
  const { browser, server, client, page } = await openAda();
  browser.permission = "denied";
  await act(async () => browser.show());
  await settled();
  expect(page.current()).toMatchObject({ permission: "denied", enabled: false, error: null });
  client.fid = "second";
  browser.permission = "granted";
  server.registering = new Promise(() => undefined);
  await act(async () => browser.show());
  await until(() => expect(client.log).toEqual(["register", "register"]));
  expect(page.current().enabled).toBe(false);
  await page.unmount();
});

it("takes back a registration without permission when the user signs out", async () => {
  const { browser, server, page, become } = await openAda();
  browser.permission = "denied";
  await act(async () => browser.show());
  await become(null);
  await until(() => expect(server.reached()).toEqual([]));
  await page.unmount();
});

it.each([401, 503])("keeps the device when the identity request fails with %i", async (status) => {
  const { server, client, page } = await openAda();
  await page.unmount();
  server.identityFailure = status;
  const next = await openPage(server, { identityKey: null }, reloaded(client));
  await settled();
  expect([server.reached(), client.log]).toEqual([["session-ada"], ["register"]]);
  expect(next.page.current().error).toMatchObject({ code: "WRITE_NOT_SENT" });
  server.identityFailure = undefined;
  await next.become("ada");
  await until(() => expect(next.page.current()).toMatchObject({ enabled: true, error: null }));
  await next.page.unmount();
});

it("turns off although nobody knows who is signed in", async () => {
  const { server, page } = await openAda();
  await page.unmount();
  server.identityFailure = 503;
  const next = await openPage(server, { identityKey: null });
  await act(async () => next.page.current().disable());
  expect([server.reached(), next.page.current().error]).toEqual([[], null]);
  await next.page.unmount();
});

it("leaves the user before when the next one cannot be identified", async () => {
  const { server, client, page, become } = await openAda();
  server.identityFailure = 503;
  await become("bea");
  await settled();
  expect(client.log).toEqual(["register", "unregister"]);
  expect(page.current()).toMatchObject({ enabled: false, error: {} });
  server.identityFailure = undefined;
  await become(null);
  await until(() => expect(server.reached()).toEqual([]));
  await page.unmount();
});

it("signs the user before out when the next one cannot be identified", async () => {
  pushBrowser();
  const server = pushServer();
  const client = userClient();
  const page = await renderHook(() => usePush(alerts, client), {});
  await until(() => expect(client.log).toHaveLength(1));
  Object.assign(server, { identityFailure: 503, session: "session-bea" });
  await page.render({}, { identityKey: "bea" });
  await until(() => expect(client.log.at(-1)).toBe("sign out"));
  await page.unmount();
});

it("does not try a registration again for the user who came meanwhile", async () => {
  const { server, page, become } = await openAda();
  await act(async () => page.current().disable());
  server.registrations.length = 0;
  const answer = Promise.withResolvers<void>();
  Object.assign(server, { registering: answer.promise, failures: { registerDevice: 1 } });
  await act(async () => void page.current().enable());
  await until(() => expect(server.count("registerDevice")).toBe(2));
  await become("bea");
  await settled();
  await act(async () => answer.resolve());
  await until(() => expect(page.current()).toMatchObject({ enabled: true, error: null }));
  expect(server.registrations).toEqual(["session-bea"]);
  await page.unmount();
});

it("removes the device of a user who signed out before the application was updated", async () => {
  const { server, page } = await openAda();
  await page.unmount();
  vi.stubGlobal("__RELKIT_PUBLIC_FINGERPRINT__", "older");
  server.session = "session-visitor";
  const next = await openPage(server, { identityKey: null });
  await settled();
  expect(server.reached()).toEqual([]);
  await next.page.unmount();
});

it("takes the server's word for a sign-out when no key is passed, and tries again", async () => {
  const { browser, server, client, page } = await openAda(noKey);
  await page.unmount();
  Object.assign(server, { session: "session-visitor", failures: { unregisterDevice: 1 } });
  const next = await openPage(server, noKey, reloaded(client));
  await until(() => expect(next.page.current().error).toMatchObject({ status: 503 }));
  expect([server.reached(), client.log]).toEqual([["session-ada"], ["register", "unregister"]]);
  await act(async () => browser.online());
  await until(() => expect(server.reached()).toEqual([]));
  expect(client.log).toEqual(["register", "unregister"]);
  expect(next.page.current()).toMatchObject({ enabled: false, error: null });
  await next.page.unmount();
});

it.each([{ identityFailure: 503 }, { hidesSignedIn: true }])(
  "does nothing without a key until the server says who is signed in (%o)",
  async (answer) => {
    const { server, client, page } = await openAda(noKey);
    await page.unmount();
    Object.assign(server, answer);
    const next = await openPage(server, noKey, reloaded(client));
    await settled();
    expect([server.reached(), client.log]).toEqual([["session-ada"], ["register"]]);
    expect(next.page.current()).toMatchObject({
      enabled: false,
      error: { code: "WRITE_NOT_SENT" },
    });
    await next.page.unmount();
  },
);
