/**
 * An event key that is not camelCase keeps working (design D25): a listener of a channel whose
 * event is keyed `"status.changed"` still receives that event under the same key.
 */
import { afterEach, expect, test } from "vitest";
import { accessApplication } from "./realtime-access.fixture.js";

type Application = Awaited<ReturnType<typeof accessApplication>>;
type Frame = { kind: string; [key: string]: unknown };
const opened: Application[] = [];
afterEach(async () => {
  await Promise.all(opened.splice(0).map((application) => application.close()));
});

test('a listener of "status.changed" still receives it', async () => {
  const application = await accessApplication({ eventKey: "status.changed" });
  opened.push(application);
  const stream = await application.client()["relkit.realtime.subscribe"]({
    channel: "orders.updates",
    params: { id: "one" },
  });
  const iterator = stream[Symbol.asyncIterator]() as AsyncIterator<Frame>;
  for (;;) {
    const next = await iterator.next();
    if (next.done) throw new Error("the stream ended before caught-up");
    if (next.value.kind === "caught-up") break;
  }
  expect((await application.publish(7)).accepted).toBe(true);
  for (;;) {
    const next = await iterator.next();
    if (next.done) throw new Error("the stream ended before the event");
    if (next.value.kind !== "event") continue;
    expect(next.value).toMatchObject({ event: "status.changed", payload: { value: 7 } });
    break;
  }
  await iterator.return?.();
});
