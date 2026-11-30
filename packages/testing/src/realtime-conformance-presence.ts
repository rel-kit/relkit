/**
 * Realtime conformance cases for presence leases: a lease that is not renewed leaves the count
 * when it expires, two connections of one member count once as a member, and a read changes
 * nothing.
 */
import type { PresenceLeaseRequest, PresenceSnapshot } from "relkit/realtime/provider";
import { check } from "./conformance.js";
import { pause, type Instance, type Pair } from "./realtime-conformance-support.js";

function lease(owner: Instance, id: string, expiresInMs: number, member?: string) {
  return {
    ...owner.scope,
    leaseId: `lease-${id}`,
    connectionId: `connection-${id}`,
    expiresAt: new Date(Date.now() + expiresInMs).toISOString(),
    maxMembers: 100,
    maxConnections: 100,
    ...(member === undefined ? {} : { opaqueMemberId: member, memberInfo: { name: member } }),
  } satisfies PresenceLeaseRequest;
}

function count(snapshot: PresenceSnapshot) {
  return {
    connections: snapshot.connections,
    members: "memberCount" in snapshot ? snapshot.memberCount : undefined,
  };
}

/**
 * Builds the presence case bodies.
 * @param pair - Runs a body against two instances of the provider.
 * @returns Case bodies keyed by case ID.
 */
export function presenceCases(pair: Pair) {
  const read = (owner: Instance) =>
    owner.provider.readPresence({ ...owner.scope, maxMembers: 100 });
  return {
    "presence-expiry": pair("expiry", async (reader, writer) => {
      await writer.provider.acquirePresence(lease(writer, "crashed", 300));
      check((await read(reader)).connections === 1, "the lease counts while it is valid");
      await pause(600);
      const after = await read(reader);
      check(after.connections === 0, "a lease that is not renewed leaves at its expiry", after);
    }),
    "presence-one-member": pair("member", async (reader, writer) => {
      await writer.provider.acquirePresence(lease(writer, "tab-1", 45_000, "member-ada"));
      await reader.provider.acquirePresence(lease(reader, "tab-2", 45_000, "member-ada"));
      const seen = count(await read(reader));
      check(
        seen.connections === 2 && seen.members === 1,
        "two connections of one member are one member",
        seen,
      );
    }),
    "presence-read-only": pair("read", async (reader, writer) => {
      const empty = count(await read(reader));
      const again = count(await read(reader));
      check(empty.connections === 0 && again.connections === 0, "a read joins nothing", again);
      await writer.provider.acquirePresence(lease(writer, "short", 400));
      await pause(150);
      const during = [count(await read(reader)), count(await read(reader))];
      check(
        during.every((seen) => seen.connections === 1),
        "repeated reads leave the count unchanged",
        during,
      );
      await pause(500);
      const after = count(await read(reader));
      check(after.connections === 0, "a read does not renew a lease", after);
    }),
  };
}
