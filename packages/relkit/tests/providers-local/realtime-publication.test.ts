/**
 * Publication requirements against the local provider: the confirmation of an append, a
 * publication repeated with its idempotency key, a key reused for other content, and that RelKit
 * never retries a publication itself.
 */
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, expect, test } from "vitest";
import { createLocalRealtimeProvider } from "../../src/providers-local/index.ts";
import {
  createOperationId,
  createProviderRealtimeDispatcher,
  defineChannel,
  type ChannelDescriptorData,
  type RealtimeProvider,
} from "../../src/realtime/internal.js";
import { s } from "../../src/schema/index.js";

const roots: string[] = [];
afterEach(async () => {
  await Promise.all(roots.splice(0).map((root) => rm(root, { recursive: true, force: true })));
});

const channel = defineChannel({
  id: "orders.updates",
  params: s.object({ id: s.string() }),
  events: { changed: s.object({ value: s.number() }) },
  replay: { retentionMs: 300_000, maxEvents: 100 },
}) as unknown as ChannelDescriptorData;

async function setup(
  wrap: (provider: RealtimeProvider) => RealtimeProvider = (p) => p,
  limits?: { readonly maxRetainedBytes: number },
) {
  const root = await mkdtemp(join(tmpdir(), "relkit-publication-"));
  roots.push(root);
  const provider = createLocalRealtimeProvider(root, { pollingMs: 50 });
  const dispatcher = createProviderRealtimeDispatcher({
    applicationId: "app",
    environment: "test",
    generationId: "generation-a",
    publicFingerprint: "sha256:public",
    provider: () => wrap(provider),
    ...(limits === undefined ? {} : { limits }),
  });
  const publish = (
    value: number,
    idempotencyKey?: ReturnType<typeof createOperationId>,
    id = "one",
  ) =>
    dispatcher.trigger({
      channel,
      params: { id },
      event: "changed",
      payload: { value },
      ...(idempotencyKey === undefined ? {} : { options: { idempotencyKey } }),
    });
  /** Every retained event of the partition, read from before the first append. */
  const retained = async (after: Awaited<ReturnType<typeof publish>>["checkpoint"]) =>
    (
      await provider.readAfter({
        ...after,
        after: { ...after, sequence: "0" },
        limit: 100,
        maxEncodedBytes: 1_048_576,
      })
    ).events.map((event) => event.payload);
  return { provider, publish, retained };
}

test("the confirmation names the event, its checkpoint, the profile and the epoch", async () => {
  const { provider, publish } = await setup();
  const receipt = await publish(1);
  expect(receipt).toMatchObject({
    accepted: true,
    duplicate: false,
    profile: "default",
    providerEpoch: await provider.getEpoch(),
    checkpoint: { channelId: "orders.updates", profile: "default" },
  });
  expect(receipt.eventId).toEqual(expect.any(String));
  expect(receipt.checkpoint.providerEpoch).toBe(receipt.providerEpoch);
});

test("a publication repeated with its key returns the first confirmation as a duplicate", async () => {
  const { publish, retained } = await setup();
  const key = createOperationId();
  const first = await publish(1, key);
  const second = await publish(1, key);
  expect(second).toMatchObject({ duplicate: true, eventId: first.eventId });
  expect(second.checkpoint).toEqual(first.checkpoint);
  expect(await retained(first.checkpoint)).toEqual([{ value: 1 }]);
});

test("a key reused for other content fails and appends nothing", async () => {
  const { publish, retained } = await setup();
  const key = createOperationId();
  const first = await publish(1, key);
  await expect(publish(2, key)).rejects.toThrow();
  expect(await retained(first.checkpoint)).toEqual([{ value: 1 }]);
});

test("RelKit never retries a publication whose append failed", async () => {
  let appends = 0;
  const { publish } = await setup((provider) => ({
    ...provider,
    append: async (...args) => {
      appends++;
      if (appends === 1) throw new Error("the response was lost");
      return await provider.append(...args);
    },
  }));
  await expect(publish(1, createOperationId())).rejects.toThrow("the response was lost");
  await expect(publish(2)).resolves.toMatchObject({ accepted: true });
  expect(appends).toBe(2);
});

test("a full retention refuses the append with the overload code and keeps other partitions", async () => {
  const { publish, retained } = await setup(undefined, { maxRetainedBytes: 4_096 });
  const kept = await publish(1);
  let refused: unknown;
  for (let value = 2; value < 200 && refused === undefined; value++)
    await Promise.resolve(publish(value, undefined, "two")).catch(
      (error: unknown) => (refused = error),
    );
  expect(refused).toMatchObject({ code: "REALTIME_PROVIDER_OVERLOADED" });
  expect(await retained(kept.checkpoint)).toEqual([{ value: 1 }]);
});
