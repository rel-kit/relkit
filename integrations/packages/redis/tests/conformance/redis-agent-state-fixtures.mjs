// Threads, runs and counters the agent-state layout checks share.
import { createOperationId } from "relkit/realtime/operation-id";

export const DAY_MS = 86_400_000;
export const LIMITS = {
  maxSnapshotBytes: 4_194_304,
  maxHistoryPageBytes: 4_194_304,
  maxJournalRecordBytes: 262_144,
  maxJournalBytesPerThread: 16_777_216,
  maxStateBytesPerApplication: 1_073_741_824,
  maxThreadsPerPrincipal: 100,
  maxActiveRunsPerPrincipal: 4,
  maxActiveRunsPerApplication: 100,
  terminalReserveBytes: 32_768,
  terminalReserveRecords: 4,
};

/** Creates a thread, accepts a run on it and claims the run. */
export async function startRun(instance, profile, epoch, thread) {
  const scope = scopeOf(profile, epoch, thread);
  const threadId = `thread-${thread}`;
  await createThread(instance, scope, threadId);
  const accepted = await instance.acceptRun(
    acceptRequest(scope, threadId, `run-${thread}`, LIMITS),
  );
  const claim = await instance.claimRun({
    ...scope,
    threadId,
    runId: accepted.runId,
    workerId: `worker-${thread}`,
    generationId: "generation",
    expiresAt: new Date(Date.now() + 600_000).toISOString(),
  });
  const checkpoint = {
    applicationId: scope.applicationId,
    environment: scope.environment,
    profile,
    providerEpoch: epoch,
    threadId,
    sequence: "0",
  };
  return { instance, scope, threadId, runId: accepted.runId, claim, checkpoint };
}

/** Appends one streamed event to a run. */
export function append(run, index) {
  const value = {
    type: "text-delta",
    text: `delta ${index}`,
    occurredAt: new Date().toISOString(),
  };
  return run.instance.appendJournal({
    ...run.scope,
    threadId: run.threadId,
    runId: run.runId,
    claim: run.claim,
    operationId: createOperationId(),
    semanticDigest: `${run.threadId}-${index}`,
    record: {
      recordId: `${run.threadId}-${index}`,
      runId: run.runId,
      kind: "event",
      publicValue: value,
      encodedBytes: JSON.stringify(value).length,
      createdAt: value.occurredAt,
    },
    limits: LIMITS,
  });
}

export function createThread(instance, scope, threadId) {
  return instance.createThread({
    ...scope,
    operationId: createOperationId(),
    threadId,
    semanticDigest: threadId,
    now: new Date().toISOString(),
    limits: LIMITS,
  });
}

export function acceptRequest(scope, threadId, input, limits) {
  return {
    ...scope,
    operationId: createOperationId(),
    semanticDigest: input,
    threadId,
    owner: {
      generationId: "generation",
      publicFingerprint: "fingerprint",
      protocolVersion: 1,
      schemaVersion: 1,
      providerScope: scope.profile,
    },
    input: { message: input },
    inputDigest: input,
    acceptedAt: new Date().toISOString(),
    receiptExpiresAt: new Date(Date.now() + DAY_MS).toISOString(),
    limits,
  };
}

/** Each thread has its own principal, so only the application's limits apply. */
export function scopeOf(profile, epoch, thread) {
  return {
    applicationId: "relkit-conformance",
    environment: "test",
    profile,
    providerEpoch: epoch,
    agentId: "assistant",
    ownerScope: `owner-${thread}`,
    authorizationGrantId: "grant",
    identityScope: `principal-${thread}`,
    sessionEpoch: "session",
  };
}

/**
 * Counts the scripts Redis has run, from `INFO commandstats`. Commands a script runs are counted
 * under their own names, so a script counts once however many keys it reads.
 */
export async function scriptCalls(client) {
  const info = String(await client.command("INFO", ["commandstats"]));
  let calls = 0;
  for (const match of info.matchAll(/cmdstat_(?:eval|evalsha):calls=(\d+)/gu))
    calls += Number(match[1]);
  return calls;
}
