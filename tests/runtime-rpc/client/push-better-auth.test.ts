/**
 * `usePush` below the provider of `@relkit/better-auth`, which mounts everything under it anew with
 * each session, so nothing a component holds outlives a sign-out.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { BetterAuthRelkitClientProvider } from "../../../packages/better-auth/src/react.ts";
import { usePush } from "../../../packages/client/src/react/push-hook.ts";
import { authPage } from "../../../packages/client/tests/react/auth-fixture.ts";
import { renderHook } from "../../../packages/client/tests/react/hook-fixture.ts";
import {
  alerts,
  deviceClient,
  pushServer,
  userClient,
} from "../../../packages/client/tests/react/push-fixture.ts";
import { openAda, openPage } from "../../../packages/client/tests/react/push-page-fixture.ts";
import { settled, until } from "../../../packages/client/tests/react/until-fixture.ts";

// The provider's package would load the built client, whose context is not that of the source.
vi.mock("@relkit/client/react", () => import("../../../packages/client/src/react/index.ts"));

afterEach(() => vi.unstubAllGlobals());

/** Ada's page with pushes on, and her sign-out as the server sees it. */
async function openSignedIn() {
  const auth = authPage(BetterAuthRelkitClientProvider, "ada");
  const opened = await openAda({ provider: auth.provider });
  const signOut = () => {
    opened.server.session = "session-visitor";
  };
  return { ...opened, auth, signOut };
}

describe.each([true, false])("a sign-out, with a pending session between: %s", (hasPending) => {
  const leave = async (auth: ReturnType<typeof authPage>) => {
    if (hasPending) await auth.pend();
    await auth.become(null);
  };

  it.each(["before", "after"])("that clears the storage %s the client changes", async (order) => {
    const { browser, server, client, page, auth, signOut } = await openSignedIn();
    signOut();
    if (order === "before") browser.stored.clear();
    await leave(auth);
    if (order === "after") browser.stored.clear();
    await settled();
    expect([server.reached(), client.log]).toEqual([[], ["register", "unregister"]]);
    expect(page.current()).toMatchObject({ enabled: false, error: null });
    await page.unmount();
  });

  it("whose removal fails is shown and tried again", async () => {
    const { browser, server, client, page, auth, signOut } = await openSignedIn();
    signOut();
    server.failures.unregisterDevice = 100;
    await leave(auth);
    await until(() => expect(page.current().error).toMatchObject({ status: 503 }));
    expect(client.log).toEqual(["register", "unregister"]);
    server.failures.unregisterDevice = 0;
    browser.online();
    await until(() => expect(server.reached()).toEqual([]));
    await until(() => expect(page.current().error).toBeNull());
    await page.unmount();
  });

  it("removes the address although nobody can say who is signed in", async () => {
    const { server, client, page, auth, signOut } = await openSignedIn();
    signOut();
    server.identityFailure = 503;
    await leave(auth);
    await settled();
    expect(client.log).toEqual(["register", "unregister"]);
    expect(page.current().error).not.toBeNull();
    await page.unmount();
  });
});

it("ends a removal that is still running before it registers the next user", async () => {
  const { server, client, page, auth } = await openSignedIn();
  const removal = Promise.withResolvers<void>();
  const { unregister } = client;
  client.unregister = async () => {
    await removal.promise;
    await unregister();
  };
  server.session = "session-visitor";
  await auth.pend();
  server.session = "session-bea";
  await auth.become("bea");
  await settled();
  expect(client.log).toEqual(["register"]);
  removal.resolve();
  await until(() => expect(page.current()).toMatchObject({ enabled: true, error: null }));
  expect(client.log).toEqual(["register", "unregister", "register"]);
  expect(server.reached()).toEqual(["session-bea"]);
  await page.unmount();
});

it("does not touch the pushes while the session of a page load is pending", async () => {
  const { server, client, page } = await openSignedIn();
  await page.unmount();
  const next = authPage(BetterAuthRelkitClientProvider, "ada");
  await next.pend();
  const fresh = deviceClient();
  const loaded = await openPage(server, { provider: next.provider }, fresh);
  await settled();
  expect([server.reached(), fresh.log]).toEqual([["session-ada"], []]);
  await next.become("ada");
  await until(() => expect(loaded.page.current().enabled).toBe(true));
  expect([client.log, fresh.log]).toEqual([["register"], ["register"]]);
  await loaded.page.unmount();
});

it("signs out at the provider of a user target", async () => {
  const { browser, page: first } = await openSignedIn();
  await first.unmount();
  browser.stored.clear();
  const server = pushServer();
  const auth = authPage(BetterAuthRelkitClientProvider, "ada");
  const client = userClient();
  const page = await renderHook(() => usePush(alerts, client), {}, { provider: auth.provider });
  await until(() => expect(client.log).toHaveLength(1));
  await settled();
  server.session = "session-visitor";
  browser.stored.clear();
  await auth.pend();
  await auth.become(null);
  await until(() => expect(client.log.at(-1)).toBe("sign out"));
  await page.unmount();
});
