/** Creating a profile's epoch on layout version 2, moving state of layout version 1 first. */
import type { LocalAgentState } from "relkit/providers-local";
import type { RedisProtocolClient } from "./client.js";
import {
  ownerActiveField,
  ownerThreadsField,
  RECEIPT_KINDS,
  threadCounts,
  type AgentStateKeys,
} from "./agent-state-layout.js";

/**
 * Creates the profile's epoch, first moving state of layout version 1 when it exists. One instance
 * moves it under a lock; the others wait for `meta`. The move writes absolute values, so an
 * instance that stops halfway leaves `meta` absent and the next one moves it again.
 * @param client - Connected client. @param keys - Profile keys. @param lockMs - Lock lifetime.
 * @returns The provider epoch.
 */
export async function ensureLayout(
  client: RedisProtocolClient,
  keys: AgentStateKeys,
  lockMs = 60_000,
): Promise<string> {
  const deadline = Date.now() + lockMs * 2;
  while (Date.now() < deadline) {
    const meta = await client.get(keys.meta);
    if (meta !== null) return (JSON.parse(meta) as { providerEpoch: string }).providerEpoch;
    const owner = crypto.randomUUID();
    const locked = await client.command("SET", [keys.migration, owner, "NX", "PX", String(lockMs)]);
    if (locked === null || locked === undefined) {
      await new Promise((resolve) => setTimeout(resolve, 50));
      continue;
    }
    try {
      const legacy = await client.get(keys.legacy);
      const epoch =
        legacy === null
          ? crypto.randomUUID()
          : await migrateLegacy(client, keys, JSON.parse(legacy) as LocalAgentState);
      await client.command("SET", [keys.meta, JSON.stringify({ providerEpoch: epoch }), "NX"]);
      if (legacy !== null) await client.command("DEL", [keys.legacy, keys.legacyNotifications]);
    } finally {
      if ((await client.get(keys.migration)) === owner)
        await client.command("DEL", [keys.migration]);
    }
  }
  throw new Error("Redis agent state initialization timed out.");
}

/**
 * Writes every thread and live receipt of a version-1 value as version-2 keys.
 * @returns The epoch of the moved state.
 */
async function migrateLegacy(
  client: RedisProtocolClient,
  keys: AgentStateKeys,
  state: LocalAgentState,
): Promise<string> {
  const counts = new Map<string, number>();
  const add = (field: string, value: number) => counts.set(field, (counts.get(field) ?? 0) + value);
  const writes: Promise<unknown>[] = [];
  for (const [threadKey, thread] of Object.entries(state.threads)) {
    const raw = JSON.stringify(thread);
    const measured = threadCounts(thread, raw);
    writes.push(client.command("SET", [keys.entry("threads", threadKey), raw]));
    writes.push(client.command("SADD", [keys.owner(thread.scopeKey), threadKey]));
    add("active", measured.active);
    add("pending", measured.pending);
    add("bytes", measured.bytes);
    add(ownerActiveField(thread.scopeKey), measured.active);
    add(ownerThreadsField(thread.scopeKey), 1);
  }
  const now = Date.now();
  for (const kind of RECEIPT_KINDS)
    for (const [operationKey, receipt] of Object.entries(state[kind])) {
      const expiresAt = "expiresAt" in receipt ? Date.parse(receipt.expiresAt) : 0;
      if (expiresAt !== 0 && expiresAt <= now) continue;
      const args = [keys.entry(kind, operationKey), JSON.stringify(receipt)];
      writes.push(
        client.command("SET", expiresAt === 0 ? args : [...args, "PXAT", String(expiresAt)]),
      );
    }
  await Promise.all(writes);
  await client.command("DEL", [keys.counts]);
  const fields = [...counts].flatMap(([field, value]) => [field, String(value)]);
  if (fields.length > 0) await client.command("HSET", [keys.counts, ...fields]);
  return state.providerEpoch;
}
