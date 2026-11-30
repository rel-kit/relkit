/**
 * The access requirements of the realtime specification, against the gateway: a guard that
 * cannot answer denies, a channel ID or a checkpoint is not access, access withdrawn on an open
 * subscription ends it with its presence lease, and a checkpoint of another session is a gap.
 */
import { afterEach, expect, test } from "vitest";
import { accessApplication } from "./realtime-access.fixture.js";

type Application = Awaited<ReturnType<typeof accessApplication>>;
const opened: Application[] = [];
afterEach(async () => {
  await Promise.all(opened.splice(0).map((application) => application.close()));
});

async function start(options?: Parameters<typeof accessApplication>[0]) {
  const application = await accessApplication(options);
  opened.push(application);
  return application;
}

async function subscribe(application: Application, input: Record<string, unknown> = {}) {
  const stream = await application
    .client(String(input.session ?? "one"))
    ["relkit.realtime.subscribe"]({ channel: "orders.updates", params: { id: "one" }, ...input });
  return stream[Symbol.asyncIterator]();
}

/** Reads frames until one of `kind` arrives. */
async function until(iterator: AsyncIterator<{ kind: string }>, kind: string) {
  for (;;) {
    const next = await iterator.next();
    if (next.done) throw new Error(`the stream ended before a ${kind} frame`);
    if (next.value.kind === kind) return next.value as Record<string, unknown>;
  }
}

test.each([
  ["throws", () => Promise.reject(new Error("policy store offline"))],
  ["returns a malformed result", () => "true"],
  [
    "finds no session",
    (trusted: unknown) => (trusted as { session?: unknown }).session !== undefined,
  ],
])("a guard that %s denies the subscription before any frame", async (_name, answer) => {
  const application = await start({ trusted: () => ({}) });
  await application.publish(1);
  application.guard.answer = answer;
  const iterator = await subscribe(application);
  await expect(iterator.next()).rejects.toMatchObject({ code: "NOT_FOUND" });
  expect(await application.connections()).toBe(0);
});

test(
  "a guard that does not answer in time denies the subscription",
  { timeout: 20_000 },
  async () => {
    const application = await start();
    application.guard.answer = () => new Promise(() => undefined);
    const iterator = await subscribe(application);
    await expect(iterator.next()).rejects.toMatchObject({ code: "NOT_FOUND" });
  },
);

test("a backend-only channel is refused to a client", async () => {
  const application = await start({ exposure: "internal" });
  const iterator = await subscribe(application);
  await expect(iterator.next()).rejects.toMatchObject({ code: "NOT_FOUND" });
  expect(application.guard.calls).toBe(0);
});

test("a known channel ID with valid parameters and a checkpoint is not access", async () => {
  const application = await start();
  const first = await subscribe(application);
  const { checkpoint } = await until(first, "caught-up");
  await first.return?.();
  application.guard.answer = () => false;
  const again = await subscribe(application, { after: checkpoint });
  await expect(again.next()).rejects.toMatchObject({ code: "NOT_FOUND" });
});

test("the guard runs again before each event, and withdrawn access ends the subscription", async () => {
  const application = await start();
  const iterator = await subscribe(application);
  await until(iterator, "caught-up");
  expect(await application.connections()).toBe(1);

  const before = application.guard.calls;
  await application.publish(1);
  expect(await until(iterator, "event")).toMatchObject({ payload: { value: 1 } });
  expect(application.guard.calls).toBeGreaterThan(before);

  application.guard.answer = () => false;
  await application.publish(2);
  // A frame authorized before the change may still arrive; no later event does.
  const later: unknown[] = [];
  const ending = await (async () => {
    for (;;) {
      const next = await iterator.next().catch((error: { code?: string }) => error.code);
      if (typeof next === "string" || next === undefined) return next;
      if (next.done) return "ended";
      if (next.value.kind === "event") later.push(next.value);
    }
  })();
  expect(ending).toBe("NOT_FOUND");
  expect(later).toEqual([]);
  await expect.poll(() => application.connections(), { timeout: 5_000 }).toBe(0);
});

test("a checkpoint issued to another session is refused with a typed gap", async () => {
  const application = await start();
  const first = await subscribe(application, { session: "one" });
  const { checkpoint } = await until(first, "caught-up");
  await first.return?.();
  await application.publish(1);

  const other = await subscribe(application, { session: "two", after: checkpoint });
  expect(await until(other, "gap")).toMatchObject({ reason: "session" });
  const next = await until(other, "caught-up");
  expect(next).toMatchObject({ checkpoint: { sessionEpoch: "two" } });
  await other.return?.();
});
