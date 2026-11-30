/**
 * The connection origin is checked before a channel is opened: an upgrade from a foreign or an
 * opaque origin, and in production an upgrade without `Origin`, is answered 403 `origin-denied`
 * before the runtime adapter upgrades it. The generated server passes a `trustedService` that is
 * false in production for a request without `Origin` (`build-server-trusted-service.test.ts`).
 */
import { expect, test } from "vitest";
import { FRAMEWORK_RPC_PATH } from "../../src/contracts/index.js";
import { createApp } from "../../src/runtime-hono/index.ts";
import { channelPlan, manifest } from "./fixtures/channel-plan.ts";

function application(trustedService: () => boolean) {
  const plan = channelPlan();
  let upgrades = 0;
  const app = createApp({
    plan,
    manifest: manifest(plan, undefined),
    engine: { invoke: async () => undefined },
    transportSecurity: { allowedOrigins: ["https://app.example"], trustedService },
    upgradeWebSocket: (() => async () => {
      upgrades++;
      return new Response("upgraded");
    }) as never,
  });
  const upgrade = async (headers: Record<string, string>) => {
    const response = await app.fetch(
      new Request(`https://api.example${FRAMEWORK_RPC_PATH}`, {
        headers: { upgrade: "websocket", connection: "Upgrade", ...headers },
      }),
    );
    return { status: response.status, body: await response.text() };
  };
  return { upgrade, upgrades: () => upgrades };
}

test.each([
  ["a foreign origin", { origin: "https://evil.example" }],
  ["an opaque origin", { origin: "null" }],
])("an upgrade from %s is refused with 403 origin-denied", async (_name, headers) => {
  const { upgrade, upgrades } = application(() => true);
  const answer = await upgrade(headers);
  expect(answer.status).toBe(403);
  expect(answer.body).toContain("origin-denied");
  expect(upgrades()).toBe(0);
});

test("in production an upgrade without Origin is refused with 403 origin-denied", async () => {
  const { upgrade, upgrades } = application(() => false);
  const answer = await upgrade({});
  expect(answer.status).toBe(403);
  expect(answer.body).toContain("origin-denied");
  expect(upgrades()).toBe(0);
});

test("an allowed origin, and outside production a service call, reach the upgrade", async () => {
  expect((await application(() => false).upgrade({ origin: "https://app.example" })).status).toBe(
    200,
  );
  expect((await application(() => true).upgrade({})).status).toBe(200);
});
