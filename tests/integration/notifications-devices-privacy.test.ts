/**
 * What RelKit records of a device (Labs, design D10), read from everything `relkit dev` gives the
 * inspector and from what it prints: never its address, whether the device is stored, refused or
 * hit by a failure of the database, whose driver quotes the statement with its values.
 */
import { afterAll, beforeAll, expect, test } from "bun:test";
import { DIALECTS } from "./imported-service-dialects.ts";
import { PUSH_CONFIG } from "./notifications-push-adapters.ts";
import { recordedWith } from "./notifications-recorded.ts";
import { routes } from "./notifications-server-app.ts";
import {
  notificationsDevServer,
  type NotificationsServer,
} from "./notifications-server-fixture.ts";

const ADDRESS = "address-of-the-browser";
const FILES = {
  // The most RelKit records: this mode keeps what a function receives and returns.
  "relkit.config.ts": PUSH_CONFIG.replace(
    "  providers:",
    `  inspector: { enabled: true },
  telemetry: { redaction: { mode: "development-redacted", maxBytes: 65_536 } },
  providers:`,
  ),
  "src/routes/devices/route.ts": routes('POST: "alerts.registerDevice"'),
};

let server: NotificationsServer;
beforeAll(async () => {
  // `relkit dev` sends no push, so it starts without the keys of the entries.
  const env = { BEACON_KEY: "", HERALD_KEY: "" };
  server = await notificationsDevServer(DIALECTS[0]!, { files: FILES, env });
}, 300_000);
afterAll(() => server?.stop());

const register = async (given: object = {}) => {
  const answer = await server.request("ada", "POST", "/devices", {
    installationId: crypto.randomUUID(),
    adapter: "beacon",
    platform: "web",
    address: { kind: "token", token: ADDRESS },
    ...given,
  });
  expect(JSON.stringify(answer.body)).not.toContain(ADDRESS);
  return answer.status;
};

test("no record, no line and no answer holds the address of a device", async () => {
  expect(await register()).toBe(200);
  expect(await register({ adapter: "fcm" })).toBe(409);
  expect(await register({ platform: ADDRESS })).toBe(422);
  expect(await register({ address: { kind: "token", token: ADDRESS.repeat(500) } })).toBe(422);
  expect(await register()).toBe(200);
  await server.query(`create trigger refuse_devices before insert on alerts_devices
    begin select raise(abort, 'Duplicate entry ${ADDRESS}'); end`);
  expect(await register()).toBe(500);

  const text = await recordedWith(
    server,
    "alerts.registerDevice",
    "deviceNotAccepted",
    "The device could not be stored",
  );
  expect(text).not.toContain(ADDRESS);
}, 60_000);
