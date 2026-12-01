/**
 * The agent-state store of one provider call on layout version 2 (see `agent-state-layout.ts`).
 *
 * The shared agent-state operations change a whole `LocalAgentState`. This store gives them a
 * partial one: the threads and receipts the call names, read in one step, with the counts of the
 * threads it did not load under `AGENT_STATE_UNLOADED`. An update writes back only the entries it
 * changed, and commits only if the keys it read are unchanged and the counts it read still allow
 * it; otherwise it reads again and retries for five seconds, as layout version 1 did. A count with
 * a limit the request carries (the application's active runs, say) is checked in the commit as
 * "the stored count plus this update's increase stays within the limit", so admissions conflict
 * only when they would together exceed it. Updates of different threads never retry against
 * each other.
 *
 * An operation that reads an entry the call did not load stops with `MissingEntry`: inside an
 * update the store loads it and runs the change again; in a read, the provider runs the call again
 * with the entry loaded, provided nothing was committed yet.
 */
import type { AgentStateStore } from "relkit/providers-local";
import { LOAD_SCRIPT, type EntryKind } from "./agent-state-layout.js";
import { commit } from "./agent-state-commit.js";
import { partialState } from "./agent-state-partial.js";
import {
  MissingEntry,
  id,
  include,
  type AgentStateCall,
  type AgentStateStoreContext,
  type EntryRef,
  type Snapshot,
} from "./agent-state-call.js";

const UPDATE_DEADLINE_MS = 5_000;

/**
 * Creates the store of one provider call.
 * @param context - Keys, connection and epoch of the provider.
 * @param call - Entries to load and the call's progress.
 * @returns A store the shared operations accept.
 */
export function createCallStore(
  context: AgentStateStoreContext,
  call: AgentStateCall,
): AgentStateStore {
  return {
    read: async () => {
      const snapshot = await load(context, call);
      return partialState(snapshot, call, undefined).state;
    },
    update: async (change) => {
      const deadline = Date.now() + UPDATE_DEADLINE_MS;
      while (Date.now() < deadline) {
        const snapshot = await load(context, call);
        const reads = new Set<string>();
        const { state, base } = partialState(snapshot, call, reads);
        let result: ReturnType<typeof change>;
        try {
          result = change(state);
        } catch (error) {
          if (!(error instanceof MissingEntry)) throw error;
          include(call, error.entry);
          continue;
        }
        const [next, value] = result;
        if (next === state) return value;
        if (await commit(context, snapshot, base, next, reads, call.bounds)) {
          call.committed = true;
          return value;
        }
        await new Promise((resolve) => setTimeout(resolve, 2 + Math.random() * 8));
      }
      throw new Error("Redis RelKit state update timed out.");
    },
  };
}

/**
 * Reads the epoch, the call's entries and its fields of `counts` in one script. When the epoch is absent (a
 * new profile, or Redis lost the state) it is created first, so threads of a lost epoch are refused
 * with `PROVIDER_STATE_LOST` rather than read as missing.
 */
async function load(context: AgentStateStoreContext, call: AgentStateCall): Promise<Snapshot> {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const refs = [...call.entries.values()] as (EntryRef & { kind: EntryKind })[];
    const fields = [...call.fields];
    const client = await context.connect();
    const reply = await client.command("EVAL", [
      LOAD_SCRIPT,
      String(refs.length + 2),
      context.keys.meta,
      ...refs.map((ref) => context.keys.entry(ref.kind, ref.key)),
      context.keys.counts,
      ...fields,
    ]);
    if (!Array.isArray(reply) || reply.length !== refs.length + 2)
      throw new Error("Redis agent state load returned an invalid reply.");
    const meta: unknown = reply[0];
    if (meta === null || meta === undefined) {
      await context.ensureEpoch();
      continue;
    }
    const raw = new Map<string, string | null>();
    refs.forEach((ref, index) => {
      const value: unknown = reply[index + 1];
      raw.set(id(ref), value === null || value === undefined ? null : String(value));
    });
    const values: unknown = reply[refs.length + 1];
    const counts = new Map<string, number>();
    fields.forEach((field, index) => {
      const value: unknown = Array.isArray(values) ? values[index] : undefined;
      counts.set(field, value === null || value === undefined ? 0 : Number(value));
    });
    const epoch = (JSON.parse(String(meta)) as { providerEpoch: string }).providerEpoch;
    return { epoch, raw, counts };
  }
  throw new Error("Redis agent state initialization failed.");
}
