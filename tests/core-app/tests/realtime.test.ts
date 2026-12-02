/** Realtime: a subscriber over HTTP receives an event a function publishes. */
import { expect, test } from "vitest";
import { httpClient } from "./rpc.js";
import { call, unique } from "./support.js";

test("a published event reaches a subscriber", async () => {
  const client = await httpClient();
  const stream = await client["relkit.realtime.subscribe"]({
    channel: "announcements.feed",
    params: {},
  });
  const iterator = stream[Symbol.asyncIterator]();
  expect((await iterator.next()).value.kind).toBe("caught-up");
  const message = unique("message");
  await call("POST", "/announcements", { message });
  expect(await iterator.next()).toMatchObject({
    value: { kind: "event", event: "posted", payload: { message } },
  });
  await iterator.return?.();
});
