/**
 * The notification hooks over the client registry that `relkit check` writes for an application, not
 * over types a test builds: each hook takes its routes, and what the service answers keeps its types.
 */
import { expect, test } from "bun:test";
import { mkdir, realpath, symlink, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { copyProject, registerCommandCleanup } from "../fixtures/cli/commands-core-fixture.ts";
import { cli, typecheck } from "./imported-service-fixture.ts";
import { APPLICATION_FILES, routes } from "./notifications-server-app.ts";

registerCommandCleanup();

const ROUTES = {
  "inbox/route.ts": `import { defineRoutes } from "relkit/routes";

export const routes = defineRoutes({
  GET: { target: "alerts.listInbox", client: { operation: "query" } },
});
`,
  "preferences/route.ts": routes('GET: "alerts.getPreferences"'),
  "preference/route.ts": routes('POST: "alerts.setPreference"'),
  "archive/route.ts": routes('POST: "alerts.archive"'),
  "devices/route.ts": routes('POST: "alerts.registerDevice"'),
  "devices/[installationId]/route.ts": routes('DELETE: "alerts.unregisterDevice"'),
};

const HOOKS = `import { api } from "@relkit/client";
import { useNotificationPreferences, useNotifications, usePush } from "@relkit/client/react";
import type { DevicePushClient } from "relkit/notifications/provider";

export function useAll(firebase: DevicePushClient) {
  const inbox = useNotifications(api.alerts);
  const title: string | undefined = inbox.items[0]?.title;
  // @ts-expect-error A row has no such field.
  void inbox.items[0]?.titel;
  void inbox.archive("item-1");
  const { notifications, set } = useNotificationPreferences(api.alerts);
  const push = usePush(api.alerts, firebase);
  void push.enable();
  // @ts-expect-error The service has no such route.
  usePush(api.orders, firebase);
  return [title, notifications, set, push.enabled];
}
`;

test("the three hooks take the routes of a registry that relkit check wrote", async () => {
  const root = await copyProject("tests/compiler/fixtures/notifications");
  const files = Object.entries(ROUTES).map(([path, text]) => [`src/routes/${path}`, text] as const);
  for (const [path, text] of [...Object.entries(APPLICATION_FILES), ...files]) {
    await mkdir(dirname(join(root, path)), { recursive: true });
    await writeFile(join(root, path), text);
  }
  // The application's sign-in imports Better Auth, which the copy does not link.
  const library = "packages/better-auth/node_modules/better-auth";
  await symlink(await realpath(library), join(root, "node_modules/better-auth"), "dir");
  const written = await cli(root, "check");
  expect(written.code, written.output).toBe(0);
  // A client of its own, for it reads nothing of the application but the registry.
  const web = join(root, "web");
  await mkdir(web);
  await writeFile(join(web, "hooks.ts"), HOOKS);

  const checked = await typecheck(web, "../.relkit/generated/client-registry.d.ts", "hooks.ts");
  expect(checked.code, checked.output).toBe(0);
}, 180_000);
