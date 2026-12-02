/** Events: a published event reaches its consumer in another service. */
import { expect, test } from "vitest";
import { call, eventually, unique } from "./support.js";

test("an event published by one service is delivered to another", async () => {
  const orderId = unique("order");
  expect((await call("GET", `/notifications/${orderId}`)).body).toEqual({ seen: false });
  expect(await call("POST", "/orders", { orderId })).toMatchObject({
    status: 200,
    body: { accepted: true },
  });
  await eventually(
    async () => (await call("GET", `/notifications/${orderId}`)).body,
    (body) => body.seen === true,
  );
});
