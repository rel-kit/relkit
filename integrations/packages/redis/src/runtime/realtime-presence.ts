/**
 * Presence on the stream layout: each partition's leases in one hash, every lease's expiry in one
 * sorted set for the connection capacity. A read runs a script that writes nothing.
 */
import type {
  AcquirePresenceLease,
  PresenceSnapshot,
  ReadPresenceRequest,
  ReleasePresenceLease,
  RenewPresenceLease,
} from "relkit/realtime/provider";
import { partitionKey } from "relkit/providers-local";
import { runScript, type RealtimeRedis } from "./realtime-layout.js";
import { LEASE_PATTERN, PRESENCE_SCRIPT, READ_PRESENCE_SCRIPT } from "./realtime-scripts.js";

/** A stored lease. */
interface Lease {
  readonly expiresMs: number;
  readonly order: number;
  readonly opaqueMemberId?: string;
  readonly memberInfo?: unknown;
}

type PresenceChange =
  | { readonly mode: "acquire"; readonly request: AcquirePresenceLease }
  | { readonly mode: "renew"; readonly request: RenewPresenceLease }
  | { readonly mode: "release"; readonly request: ReleasePresenceLease };

/**
 * Reads a partition's presence.
 * @param redis - Provider context. @param request - The read. @returns The snapshot.
 */
export async function readPresence(
  redis: RealtimeRedis,
  request: ReadPresenceRequest,
): Promise<PresenceSnapshot> {
  const key = partitionKey(request);
  const [revision, fields] = await runScript(
    redis,
    READ_PRESENCE_SCRIPT,
    [redis.keys.revision, redis.keys.presence(key)],
    [],
  );
  return snapshot(request, String(revision), active(fields, Date.now()));
}

/**
 * Acquires, renews or releases a lease atomically.
 * @param redis - Provider context. @param change - The change. @returns The snapshot after it.
 */
export async function changePresence(
  redis: RealtimeRedis,
  change: PresenceChange,
): Promise<PresenceSnapshot> {
  const { request } = change;
  const key = partitionKey(request);
  const now = Date.now();
  const expiresAt = "expiresAt" in request ? request.expiresAt : "";
  const lease =
    change.mode === "acquire"
      ? {
          leaseId: change.request.leaseId,
          connectionId: change.request.connectionId,
          ...(change.request.opaqueMemberId === undefined
            ? {}
            : { opaqueMemberId: change.request.opaqueMemberId }),
          ...(change.request.memberInfo === undefined
            ? {}
            : { memberInfo: change.request.memberInfo }),
        }
      : {};
  const reply = await runScript(
    redis,
    PRESENCE_SCRIPT,
    [
      redis.keys.epoch,
      redis.keys.sequence,
      redis.keys.revision,
      redis.keys.partitions,
      redis.keys.meta(key),
      redis.keys.presence(key),
      redis.keys.leases,
    ],
    [
      crypto.randomUUID(),
      now,
      change.mode,
      request.leaseId,
      expiresAt === "" ? 0 : Date.parse(expiresAt),
      expiresAt,
      JSON.stringify(lease),
      "maxConnections" in request ? request.maxConnections : 0,
      key,
    ],
  );
  if (String(reply[0]) === "error") throw new Error(String(reply[1]));
  return snapshot(request, String(reply[1]), active(reply[2], now));
}

/**
 * Decodes the leases that have not expired, in the order they were acquired.
 * @param fields - HGETALL reply. @param now - Clock time. @returns Active leases.
 */
function active(fields: unknown, now: number): Lease[] {
  const list = Array.isArray(fields) ? fields.map(String) : [];
  const leases: Lease[] = [];
  for (let index = 0; index + 1 < list.length; index += 2) {
    const match = LEASE_PATTERN.exec(list[index + 1] ?? "");
    if (match === null) continue;
    const expiresMs = Number(match[1]);
    if (expiresMs <= now) continue;
    const stored = JSON.parse(match[4] ?? "{}") as Omit<Lease, "expiresMs" | "order">;
    leases.push({ ...stored, expiresMs, order: Number(match[3]) });
  }
  return leases.sort((left, right) => left.order - right.order);
}

/**
 * Projects leases into the public snapshot, as the local provider does.
 * @param request - Read scope and member bound. @param revision - Presence revision.
 * @param leases - Active leases. @returns The snapshot.
 */
function snapshot(
  request: ReadPresenceRequest | RenewPresenceLease | ReleasePresenceLease,
  revision: string,
  leases: readonly Lease[],
): PresenceSnapshot {
  const members = new Map<string, unknown>();
  for (const lease of leases)
    if (lease.opaqueMemberId !== undefined && !members.has(lease.opaqueMemberId))
      members.set(lease.opaqueMemberId, lease.memberInfo);
  const base = { connections: leases.length, status: "fresh", revision, scope: "shared" } as const;
  if (members.size === 0) return base;
  const entries = [...members].slice(0, request.maxMembers).map(([id, info]) => ({ id, info }));
  return {
    ...base,
    memberCount: members.size,
    members: entries,
    membersTruncated: members.size > entries.length,
  };
}
