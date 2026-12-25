import { renderHook } from "./hook-fixture.js";
import { act } from "react";
import { afterEach, expect, it, vi } from "vitest";
import { usePush } from "../../src/react/push-hook.js";
import { pushStore } from "../../src/react/push-record.js";
import { alerts, pushBrowser, pushServer, userClient } from "./push-fixture.js";
import { openAda, openPage } from "./push-page-fixture.js";
import { settled, until } from "./until-fixture.js";

afterEach(() => vi.unstubAllGlobals());

it("takes the registration back when the sign-out cleared the storage", async () => {
  const { browser, server, client, page, become } = await openAda();
  browser.stored.clear();
  await become(null);
  await settled();
  expect([server.reached(), client.log]).toEqual([[], ["register", "unregister"]]);
  expect(page.current().error).toBeNull();
  await page.unmount();
});

it("signs out at the provider when the sign-out cleared the storage", async () => {
  const browser = pushBrowser();
  const server = pushServer();
  const client = userClient();
  const page = await renderHook(() => usePush(alerts, client), {});
  await until(() => expect(client.log).toHaveLength(1));
  browser.stored.clear();
  server.session = "session-visitor";
  await page.render({}, { identityKey: null });
  await until(() => expect(client.log.at(-1)).toBe("sign out"));
  await page.unmount();
});

it("takes the registration back on the next page when the storage was cleared before", async () => {
  const { browser, server, page } = await openAda();
  browser.stored.clear();
  browser.leave();
  await page.unmount();
  server.session = "session-visitor";
  const next = await openPage(server, { identityKey: null });
  await settled();
  expect(server.reached()).toEqual([]);
  await next.page.unmount();
});

it("takes the registration back when the sign-out cleared the storage and started the client anew", async () => {
  const { browser, server, page } = await openAda({ identityKey: undefined });
  browser.stored.clear();
  await page.unmount();
  server.session = "session-visitor";
  const next = await openPage(server, { identityKey: undefined });
  await settled();
  expect([server.reached(), next.page.current().error]).toEqual([[], null]);
  await next.page.unmount();
});

it("turns off without a rejection when nothing can be stored, and says so", async () => {
  const { browser, server, page } = await openAda();
  browser.full = true;
  await act(async () => expect(page.current().disable()).resolves.toBeUndefined());
  expect(server.reached()).toEqual([]);
  expect(page.current()).toMatchObject({ enabled: false, error: { code: "WRITE_NOT_SENT" } });
  browser.full = false;
  await act(async () => page.current().disable());
  expect(page.current().error).toBeNull();
  await page.unmount();
});

it("takes the registration back when nothing can be stored, and says so", async () => {
  const { browser, server, client, page, become } = await openAda();
  browser.full = true;
  await become(null);
  await settled();
  expect([server.reached(), client.log]).toEqual([[], ["register", "unregister"]]);
  expect(page.current().error).toMatchObject({ code: "WRITE_NOT_SENT" });
  await page.unmount();
});

it("registers nobody it could not remember", async () => {
  const browser = pushBrowser();
  const server = pushServer();
  const { client, page } = await openPage(server);
  await settled();
  browser.full = true;
  await act(async () => page.current().enable());
  expect(page.current()).toMatchObject({ enabled: false, error: { code: "WRITE_NOT_SENT" } });
  expect([client.log, server.calls]).toEqual([[], []]);
  await page.unmount();
});

it.each([
  ["cleared", ["session-bea"], null],
  ["full", [], { code: "WRITE_NOT_SENT" }],
  ["without permission", [], null],
])(
  "leaves the user before for the next one (storage or browser %s)",
  async (state, reached, error) => {
    const { browser, server, client, page, become } = await openAda();
    if (state === "cleared") browser.stored.clear();
    else if (state === "full") browser.full = true;
    else browser.permission = "denied";
    await become("bea");
    await settled();
    expect(client.log.slice(0, 2)).toEqual(["register", "unregister"]);
    expect(server.reached()).toEqual(reached);
    const shown = page.current().error;
    if (error === null) expect(shown).toBeNull();
    else expect(shown).toMatchObject(error);
    await page.unmount();
  },
);

it("still follows another tab's change that it wrote over before it heard of it", () => {
  pushBrowser();
  const [first, second] = [pushStore("tabs"), pushStore("tabs")];
  first.write({ holder: "ada" });
  second.follow();
  first.write({ holder: "bea" });
  second.write({ late: "returned" });
  expect(second.follow()).toEqual({
    before: { holder: "ada" },
    now: { holder: "bea", late: "returned" },
  });
  expect(second.follow()).toBeUndefined();
});
