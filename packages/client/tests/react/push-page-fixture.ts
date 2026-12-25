import { renderHook, type HookOptions } from "./hook-fixture.js";
import { act } from "react";
import { expect, vi } from "vitest";
import { usePush } from "../../src/react/push-hook.js";
import { alerts, deviceClient, pushBrowser, pushServer } from "./push-fixture.js";
import { settled, until } from "./until-fixture.js";

type PushServer = ReturnType<typeof pushServer>;

/** Opens a page of the browser, with a provider that sends to devices. */
export async function openPage(
  server: PushServer,
  options: HookOptions = {},
  client = deviceClient(),
) {
  const onMessage = vi.fn();
  const page = await renderHook(() => usePush(alerts, client, { onMessage }), {}, options);
  const become = async (user: string | null) => {
    server.session = `session-${user ?? "visitor"}`;
    await page.render({}, { identityKey: user });
  };
  return { client, page, become, onMessage };
}

/** Ada's page with pushes on, after everything that follows from that is done. */
export async function openAda(options: HookOptions = {}) {
  const browser = pushBrowser();
  const server = pushServer();
  const opened = await openPage(server, options);
  await act(async () => opened.page.current().enable());
  await until(() => expect(opened.page.current().enabled).toBe(true));
  await settled();
  return { browser, server, ...opened };
}

/** Two tabs of Ada, whose pushes are on. */
export async function openTabs() {
  const { browser, server, ...first } = await openAda();
  const second = await openPage(server);
  await until(() => expect(second.client.events).toBeDefined());
  await settled();
  const close = async () => {
    await first.page.unmount();
    await second.page.unmount();
  };
  return { browser, server, first, second, close };
}
