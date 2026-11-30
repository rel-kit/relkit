/**
 * The replay requirements of the realtime specification, against the gateway: a fresh
 * subscription starts at the live tail, a reconnect within the retention replays in order, and a
 * reconnect to a channel without replay is a gap followed by a new live tail.
 */
import { afterEach, expect, test } from "vitest";
import { accessApplication } from "./realtime-access.fixture.js";

type Application = Awaited<ReturnType<typeof accessApplication>>;
type Frame = { kind: string; [key: string]: unknown };
const opened: Application[] = [];
afterEach(async () => {
  await Promise.all(opened.splice(0).map((application) => application.close()));
});

async function start(options?: Parameters<typeof accessApplication>[0]) {
  const application = await accessApplication(options);
  opened.push(application);
  return application;
}

async function subscribe(application: Application, after?: unknown) {
  const stream = await application.client()["relkit.realtime.subscribe"]({
    channel: "orders.updates",
    params: { id: "one" },
    ...(after === undefined ? {} : { after }),
  });
  return stream[Symbol.asyncIterator]() as AsyncIterator<Frame>;
}

/** Reads frames up to and including the first `caught-up`, without presence frames. */
async function toCaughtUp(iterator: AsyncIterator<Frame>) {
  const frames: Frame[] = [];
  for (;;) {
    const next = await iterator.next();
    if (next.done) throw new Error("the stream ended before caught-up");
    if (next.value.kind === "presence") continue;
    frames.push(next.value);
    if (next.value.kind === "caught-up") return frames;
  }
}

test("a fresh subscription starts at the live tail without replaying history", async () => {
  const application = await start();
  await application.publish(1);
  await application.publish(2);
  const iterator = await subscribe(application);
  expect((await toCaughtUp(iterator)).map((frame) => frame.kind)).toEqual(["caught-up"]);
  await application.publish(3);
  const next = await iterator.next();
  expect(next.value).toMatchObject({ kind: "event", payload: { value: 3 } });
  await iterator.return?.();
});

test("a subscriber that disconnects after an append receives it on reconnect", async () => {
  const application = await start();
  const first = await subscribe(application);
  const [{ checkpoint }] = await toCaughtUp(first);
  await first.return?.();
  const receipts = [await application.publish(1), await application.publish(2)];
  expect(receipts.map((receipt) => receipt.accepted)).toEqual([true, true]);

  const again = await subscribe(application, checkpoint);
  const frames = await toCaughtUp(again);
  expect(frames.map((frame) => [frame.kind, (frame.payload as { value?: number })?.value])).toEqual(
    [
      ["event", 1],
      ["event", 2],
      ["caught-up", undefined],
    ],
  );
  await again.return?.();
});

test("a reconnect to a channel without replay is a gap, then a new live tail", async () => {
  const application = await start({ replay: false });
  const first = await subscribe(application);
  const [{ checkpoint }] = await toCaughtUp(first);
  await first.return?.();
  await application.publish(1);

  const again = await subscribe(application, checkpoint);
  const frames = await toCaughtUp(again);
  expect(frames.map((frame) => frame.kind)).toEqual(["gap", "caught-up"]);
  expect(frames[0]).toMatchObject({ reason: "replay-disabled" });
  await application.publish(2);
  expect((await again.next()).value).toMatchObject({ kind: "event", payload: { value: 2 } });
  await again.return?.();
});
