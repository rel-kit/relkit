// The threads and runs of the agent-state workload: a thread with a finished run holding its
// messages, and the claimed runs the instances write to.
import { randomUUID } from "node:crypto";
import { createOperationId } from "relkit/realtime/operation-id";

export const DAY_MS = 86_400_000;
const TEXT = "x".repeat(300);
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
const OWNER = {
  generationId: "generation-load",
  publicFingerprint: "fingerprint",
  protocolVersion: 1,
  schemaVersion: 1,
};

/**
 * Creates one thread and gives it a finished run holding `messages` messages.
 * @returns After the run is complete.
 */
export async function history(provider, profile, epoch, thread, messages) {
  const scope = scopeOf(profile, epoch, thread);
  const threadId = `thread-${thread}`;
  await provider.createThread({
    ...scope,
    operationId: createOperationId(),
    threadId,
    semanticDigest: threadId,
    now: new Date().toISOString(),
    limits: LIMITS,
  });
  if (messages === 0) return;
  const { runId, claim } = await acceptAndClaim(provider, scope, threadId, `history-${thread}`);
  for (let message = 0; message < messages; message += 1) {
    const createdAt = new Date().toISOString();
    const value = {
      messageId: `message-${thread}-${message}`,
      role: message % 2 === 0 ? "user" : "assistant",
      parts: [{ type: "text", text: TEXT }],
      createdAt,
      runId,
    };
    await provider.appendJournal({
      ...scope,
      threadId,
      runId,
      claim,
      operationId: createOperationId(),
      semanticDigest: value.messageId,
      record: {
        recordId: randomUUID(),
        runId,
        kind: "message",
        publicValue: value,
        encodedBytes: JSON.stringify(value).length,
        createdAt,
      },
      limits: LIMITS,
    });
  }
  const settledAt = new Date().toISOString();
  const terminal = { outcome: "succeeded" };
  await provider.completeRun({
    ...scope,
    operationId: createOperationId(),
    semanticDigest: `${runId}:succeeded`,
    threadId,
    runId,
    claim,
    outcome: "succeeded",
    terminalRecord: {
      recordId: randomUUID(),
      runId,
      kind: "terminal",
      publicValue: terminal,
      encodedBytes: JSON.stringify(terminal).length,
      createdAt: settledAt,
    },
    settledAt,
    receiptExpiresAt: new Date(Date.now() + 30 * DAY_MS).toISOString(),
  });
}

/**
 * Accepts and claims the run that the instances write to on one thread.
 * @returns `{ scope, threadId, runId, claim }`.
 */
export async function startRun(provider, profile, epoch, run, thread) {
  const scope = scopeOf(profile, epoch, thread);
  const threadId = `thread-${thread}`;
  const { runId, claim } = await acceptAndClaim(provider, scope, threadId, `load-${run}`);
  return { scope, threadId, runId, claim };
}

/**
 * Accepts a run and claims it for an hour.
 * @returns The run's id and claim.
 */
export async function acceptAndClaim(provider, scope, threadId, input) {
  const now = new Date().toISOString();
  const accepted = await provider.acceptRun({
    ...scope,
    operationId: createOperationId(),
    semanticDigest: input,
    threadId,
    owner: { ...OWNER, providerScope: scope.profile },
    input: { message: input },
    inputDigest: input,
    acceptedAt: now,
    receiptExpiresAt: new Date(Date.now() + DAY_MS).toISOString(),
    limits: LIMITS,
  });
  const claim = await provider.claimRun({
    ...scope,
    threadId,
    runId: accepted.runId,
    workerId: "load-worker",
    generationId: OWNER.generationId,
    expiresAt: new Date(Date.now() + 3_600_000).toISOString(),
  });
  return { runId: accepted.runId, claim };
}

/**
 * The scope of one thread: each thread has its own owner, as each conversation has its user, so
 * the per-principal limits on threads and active runs do not bound the level.
 * @returns The request scope.
 */
export function scopeOf(profile, epoch, thread) {
  return {
    applicationId: "load",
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
