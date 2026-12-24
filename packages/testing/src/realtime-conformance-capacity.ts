/**
 * Realtime conformance cases of `maxPartitions`: only a partition with an unexpired event or a live
 * lease takes capacity, so a channel with a partition per user does not fill up with users who are
 * gone. A provider drops the others, and an old checkpoint of a dropped partition is still a gap.
 */
import { check, rejects, same } from "./conformance.js";
import {
  instance,
  LIMITS,
  pause,
  READ,
  type Instance,
  type Pair,
} from "./realtime-conformance-support.js";

/** The retention of an event that a case waits out, and the time that is certainly past it. */
const SHORT = { retentionMs: 50 };
const EXPIRED_MS = 250;

/** The same provider on another partition of the case's channel. */
function on({ provider, scope }: Instance, partition: string): Instance {
  return instance(provider, { ...scope, partition });
}

/** Appends one event to each partition in turn. */
async function fill(
  writer: Instance,
  partitions: readonly string[],
  overrides: NonNullable<Parameters<Instance["append"]>[2]>,
): Promise<void> {
  for (const partition of partitions)
    await on(writer, partition).append({ value: partition }, undefined, overrides);
}

/**
 * Builds the capacity case bodies.
 * @param pair - Runs a body against two instances of the provider.
 * @returns Case bodies keyed by case ID.
 */
export function capacityCases(pair: Pair) {
  return {
    "expired-partitions": pair("expired-partitions", async (reader, writer) => {
      const limits = { ...LIMITS, maxPartitions: 3 };
      await fill(writer, ["a", "b", "c"], { ...SHORT, limits });
      await pause(EXPIRED_MS);
      await fill(writer, ["d", "e", "f"], { limits });
      await rejects(
        () => on(reader, "g").append({ value: "g" }, undefined, { limits }),
        "a partition over the limit, with as many live ones",
      );
      const start = await on(reader, "f").provider.readAfter({
        ...on(reader, "f").scope,
        ...READ,
      });
      check(start.checkpoint.sequence !== "0", "the appended events are kept", start);
    }),
    "live-partition-capacity": pair("live-capacity", async (reader, writer) => {
      const limits = { ...LIMITS, maxPartitions: 2 };
      await writer.append({ value: 1 }, undefined, { limits });
      const lease = {
        ...on(writer, "watched").scope,
        leaseId: "lease-1",
        connectionId: "connection-1",
        maxMembers: 100,
        maxConnections: 100,
      };
      await writer.provider.acquirePresence({
        ...lease,
        expiresAt: new Date(Date.now() + 45_000).toISOString(),
      });
      const third = () => on(reader, "third").append({ value: 3 }, undefined, { limits });
      await rejects(third, "a new partition beside a live event and a live lease");
      await writer.append({ value: 2 }, undefined, { limits });
      await writer.provider.releasePresence(lease);
      await third();
    }),
    "dropped-partition-checkpoint": pair("dropped", async (reader, writer) => {
      const read = (after?: Awaited<ReturnType<Instance["append"]>>["checkpoint"]) =>
        reader.provider.readAfter({
          ...reader.scope,
          ...READ,
          ...(after === undefined ? {} : { after }),
        });
      const { checkpoint } = await read();
      await writer.append({ value: "missed" }, undefined, SHORT);
      await pause(EXPIRED_MS);
      await fill(writer, ["b", "c"], {});
      const page = await read(checkpoint);
      check(
        page.gap === "expired" && page.events.length === 0,
        "a checkpoint before the events of a dropped partition is a gap",
        page,
      );
      await writer.append({ value: "next" });
      const next = await read(page.checkpoint);
      const values = next.events.map((event) => (event.payload as { value: string }).value);
      check(same(values, ["next"]), "the checkpoint of the gap reads what follows", next);
      const again = await read(checkpoint);
      check(again.gap === "expired", "the old checkpoint is a gap after a new event too", again);
    }),
    "idle-checkpoint": pair("idle", async (reader, writer) => {
      let { checkpoint } = await reader.provider.readAfter({ ...reader.scope, ...READ });
      for (const round of ["a", "b", "c"]) {
        await fill(writer, [round], SHORT);
        const page = await reader.provider.readAfter({
          ...reader.scope,
          ...READ,
          after: checkpoint,
        });
        check(page.gap === undefined && !page.hasMore, "a quiet partition has no gap", page);
        checkpoint = page.checkpoint;
        await pause(EXPIRED_MS);
      }
      await writer.append({ value: "first" });
      const page = await reader.provider.readAfter({ ...reader.scope, ...READ, after: checkpoint });
      const values = page.events.map((event) => (event.payload as { value: string }).value);
      check(same(values, ["first"]), "its first event is read", page);
    }),
  };
}
