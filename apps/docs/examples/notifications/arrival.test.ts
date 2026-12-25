/** Tests a push that waits, one that is taken back, a broadcast, and a provider that refuses. */
import { afterAll, beforeAll, expect, test } from "bun:test";
import { resolve } from "node:path";
import { createTestPushFake } from "@relkit/testing";
import { createTestApplication, type TestApplication } from "@relkit/testing/better-auth";
import { announceArrival } from "./announce-arrival.function.js";
import { cancelArrival } from "./cancel-arrival.function.js";
import { closeRoad } from "./close-road.function.js";
import { moveDriver } from "./move-driver.function.js";
import config from "./push.config.js";

const projectRoot = resolve(import.meta.dir, "..");
const arrival = { orderId: "ord_1042", buyerId: "ada", minutes: 5 };

// #region app
const app = await createTestApplication(config, {
  projectRoot,
  fakes: "all",
  context: { auth: { getSession: async () => ({ user: { id: "ada" } }) } },
});

const device = {
  installationId: "0b5f7c1e-6a0f-4c39-9a55-3f0c1f0a7a10",
  adapter: "acme-push",
  platform: "web",
  address: { kind: "token", token: "tok_ada" },
};
const register = ({ http }: TestApplication) =>
  http.post("/notifications/devices", { json: device });

beforeAll(() => register(app));
afterAll(() => app.close());
// #endregion app

// #region delayed
test("the inbox has it at once, the push waits a minute", async () => {
  const { runtime, notifications, clock } = app;
  await runtime.invoke(announceArrival, arrival);
  expect(await notifications.inbox("ada")).toMatchObject([
    { notification: "orders.orderArriving", body: "Arrives in 5 minutes.", readAt: null },
  ]);
  await notifications.deliver();
  expect(await notifications.sent()).toEqual([]);

  await clock.advance(60_000);
  await notifications.deliver();
  expect(await notifications.sent()).toMatchObject([
    { userId: "ada", title: "Your order is almost there", url: "/orders/ord_1042" },
  ]);
});
// #endregion delayed

// #region cancel
test("a cancelled arrival is never pushed", async () => {
  const { runtime, notifications, clock } = app;
  const before = await notifications.sent();
  const { notificationId } = await runtime.invoke(announceArrival, arrival);
  await runtime.invoke(cancelArrival, { notificationId });

  await clock.advance(60_000);
  await notifications.deliver();
  expect(await notifications.sent()).toEqual(before);
  const inbox = await notifications.inbox("ada");
  expect(inbox.map(({ id }) => id)).not.toContain(notificationId);
});
// #endregion cancel

// #region broadcast
test("a closed road goes to the depot", async () => {
  await app.runtime.invoke(closeRoad, { road: "Ring Road", depot: "cairo" });
  await app.notifications.deliver();
  expect(await app.notifications.sent()).toContainEqual(
    expect.objectContaining({
      notification: "orders.roadClosed",
      userId: null,
      to: { group: "depot-cairo" },
    }),
  );
});
// #endregion broadcast

test("the provider hears of a new member, and can refuse a push", async () => {
  // #region fake
  const push = createTestPushFake();
  const faked = await createTestApplication(config, {
    projectRoot,
    fakes: "all",
    replace: { providers: { push: { default: push } } },
    // #endregion fake
    context: { auth: { getSession: async () => ({ user: { id: "ada" } }) } },
    // #region fake
  });
  // #endregion fake
  await register(faked);
  // #region fake-calls
  await faked.runtime.invoke(moveDriver, { driverId: "ada", from: "giza", to: "cairo" });
  await faked.notifications.deliver();
  expect(push.calls).toContainEqual(
    expect.objectContaining({ kind: "join", entry: "default", group: "depot-cairo" }),
  );

  push.answer({ status: "refused", scope: "message", reason: "The road has no name." });
  await faked.runtime.invoke(closeRoad, { road: "", depot: "cairo" });
  await faked.notifications.deliver();
  expect(push.calls.at(-1)).toMatchObject({ kind: "send" });
  expect(await faked.notifications.sent()).toEqual([]);
  // #endregion fake-calls
  await faked.close();
});
