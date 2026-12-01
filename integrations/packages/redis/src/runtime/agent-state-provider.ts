/**
 * Agent state on Redis, layout version 2: one key per thread (see `agent-state-layout.ts`). Each
 * call runs the shared agent-state operation over a store that loads only the thread and receipts
 * the call names (see `agent-state-store.ts`).
 */
import type {
  AgentStateProvider,
  WaitForControlsRequest,
  WaitForJournalRequest,
} from "relkit/contracts";
import {
  agentScopeKey,
  agentThreadStorageKey,
  createAgentStateProviderFromStore,
} from "relkit/providers-local";
import { createRedisClient, type RedisProtocolClient } from "./client.js";
import { agentStateKeys } from "./agent-state-layout.js";
import { ensureLayout } from "./agent-state-migration.js";
import {
  id,
  include,
  type AgentStateCall,
  type AgentStateStoreContext,
  type EntryRef,
} from "./agent-state-call.js";
import { createCallStore } from "./agent-state-store.js";
import { boundsOf, entriesOf, fieldsOf } from "./agent-state-requests.js";
import { waitForChange } from "./agent-state-wait.js";

export interface RedisAgentStateProviderOptions {
  readonly url: string;
  readonly profile: string;
  readonly connectionTimeoutMs?: number;
}

/** How often a call runs again after a read found an entry it had not loaded. */
const MAX_CALL_ATTEMPTS = 8;

export function createRedisAgentStateProvider(
  options: RedisAgentStateProviderOptions,
): AgentStateProvider & { ready(): Promise<void>; close(): Promise<void> } {
  // Waiting for changes blocks on XREAD, which the HTTP protocol cannot do.
  if (/^https?:\/\//iu.test(options.url))
    throw new TypeError(
      "Redis realtime and agent state need a socket URL (redis:// or rediss://); an HTTP Redis URL only serves caches.",
    );
  const keys = agentStateKeys(options.profile);
  const client = createRedisClient(options);
  let closed = false;
  const connect = async (): Promise<RedisProtocolClient> => {
    if (closed) throw new Error("Redis state provider is closed.");
    if (!client.connected) await client.connect();
    return client;
  };
  let layout: Promise<string> | undefined;
  const ensureEpoch = () => {
    layout ??= connect()
      .then((redis) => ensureLayout(redis, keys))
      .finally(() => {
        layout = undefined;
      });
    return layout;
  };
  const context: AgentStateStoreContext = { keys, connect, ensureEpoch };

  const run = async <Request, Result>(
    request: Request,
    operation: (provider: AgentStateProvider, request: Request) => Promise<Result>,
    extra: readonly EntryRef[] = [],
  ): Promise<Result> => {
    const call: AgentStateCall = {
      entries: new Map([...entriesOf(request), ...extra].map((entry) => [id(entry), entry])),
      fields: fieldsOf(request),
      missed: [],
      committed: false,
      bounds: boundsOf(request),
    };
    for (let attempt = 1; ; attempt += 1) {
      call.missed.length = 0;
      try {
        return await operation(
          createAgentStateProviderFromStore(createCallStore(context, call)),
          request,
        );
      } catch (error) {
        if (call.missed.length === 0 || call.committed || attempt >= MAX_CALL_ATTEMPTS) throw error;
        for (const entry of call.missed) include(call, entry);
      }
    }
  };

  const provider: AgentStateProvider = {
    getEpoch: async () => {
      const meta = await (await connect()).get(keys.meta);
      return meta === null
        ? ensureEpoch()
        : (JSON.parse(meta) as { providerEpoch: string }).providerEpoch;
    },
    createThread: (request) => run(request, (base, value) => base.createThread(value)),
    listThreads: async (request) => {
      const members = await (
        await connect()
      ).command("SMEMBERS", [keys.owner(agentScopeKey(request))]);
      const threads = (Array.isArray(members) ? members : []).map((key): EntryRef => ({
        kind: "threads",
        key: String(key),
      }));
      return run(request, (base, value) => base.listThreads(value), threads);
    },
    loadThread: (request) => run(request, (base, value) => base.loadThread(value)),
    readSnapshotHistory: (request) =>
      run(request, (base, value) => base.readSnapshotHistory(value)),
    acceptRun: (request) => run(request, (base, value) => base.acceptRun(value)),
    lookupRunReceipt: (request) => run(request, (base, value) => base.lookupRunReceipt(value)),
    readJournal: (request) => run(request, (base, value) => base.readJournal(value)),
    waitForJournal: (request) =>
      waitForThread(request, async () => {
        const page = await provider.readJournal({
          ...request,
          limit: 1,
          maxEncodedBytes: 256 * 1024,
        });
        return page.gap !== undefined || page.records.length > 0;
      }),
    claimRun: (request) => run(request, (base, value) => base.claimRun(value)),
    renewRunClaim: (request) => run(request, (base, value) => base.renewRunClaim(value)),
    appendJournal: (request) => run(request, (base, value) => base.appendJournal(value)),
    completeRun: (request) => run(request, (base, value) => base.completeRun(value)),
    suspendRun: (request) => run(request, (base, value) => base.suspendRun(value)),
    interruptOwnedRun: (request) => run(request, (base, value) => base.interruptOwnedRun(value)),
    acceptControl: (request) => run(request, (base, value) => base.acceptControl(value)),
    lookupControlReceipt: (request) =>
      run(request, (base, value) => base.lookupControlReceipt(value)),
    readControls: (request) => run(request, (base, value) => base.readControls(value)),
    waitForControls: (request) =>
      waitForThread(
        request,
        async () => (await provider.readControls({ ...request, limit: 1 })).operationIds.length > 0,
      ),
    claimControl: (request) => run(request, (base, value) => base.claimControl(value)),
    renewControlClaim: (request) => run(request, (base, value) => base.renewControlClaim(value)),
    markControlEffectStarted: (request) =>
      run(request, (base, value) => base.markControlEffectStarted(value)),
    settleControl: (request) => run(request, (base, value) => base.settleControl(value)),
    recoverAbandonedControl: (request) =>
      run(request, (base, value) => base.recoverAbandonedControl(value)),
    admitContinuation: (request) => run(request, (base, value) => base.admitContinuation(value)),
    lookupContinuationReceipt: (request) =>
      run(request, (base, value) => base.lookupContinuationReceipt(value)),
  };

  /** Waits for a change of one thread, rechecking after each notification. */
  const waitForThread = async (
    request: WaitForJournalRequest | WaitForControlsRequest,
    recheck: () => Promise<boolean>,
  ): Promise<void> => {
    const stream = keys.notify(agentThreadStorageKey(request, request.threadId));
    await waitForChange(options, stream, recheck, request.deadlineMs, request.signal);
  };

  return Object.freeze({
    ...provider,
    ready: async () => {
      if (!(await (await connect()).ping())) throw new Error("Redis state readiness failed.");
      await provider.getEpoch();
    },
    close: async () => {
      closed = true;
      client.close();
    },
  });
}
