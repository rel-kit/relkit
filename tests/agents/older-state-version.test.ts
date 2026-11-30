/**
 * A run stored under an earlier agent state schema version stays readable and cannot be continued,
 * on both `agent-state` providers: the local provider always, Redis in a Docker container with
 * RELKIT_TEST_DOCKER=1 or at REDIS_URL. The provider stores the run's owner versions and messages;
 * the server's compatibility check reads them back and refuses the continuation.
 */
import { spawnSync } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, expect, test } from "bun:test";
import type { AgentRequestScope, AgentStateLimits, AgentStateProvider } from "relkit/agents";
import { AGENT_STATE_SCHEMA_VERSION, AGENT_STREAM_VERSION } from "relkit/contracts";
import { createLocalAgentStateProvider } from "relkit/providers-local";
import { createOperationId } from "relkit/realtime";
import { createRedisAgentStateProvider } from "../../integrations/packages/redis/src/runtime/index.ts";
import {
  assertAgentRunWritable,
  clientAgentSnapshot,
} from "../../packages/relkit/src/runtime-hono/agent-compatibility.ts";

const limits: AgentStateLimits = {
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
const OLDER_SCHEMA = AGENT_STATE_SCHEMA_VERSION - 1;

/** Stores one waiting run with a user message under the given state schema version. */
async function storeWaitingRun(provider: AgentStateProvider, profile: string, schema: number) {
  const scope: AgentRequestScope = {
    applicationId: "older-state",
    environment: "test",
    profile,
    providerEpoch: await provider.getEpoch(),
    agentId: "assistant",
    ownerScope: "owner",
    authorizationGrantId: "grant",
    identityScope: "principal",
    sessionEpoch: "session",
  };
  const now = new Date().toISOString();
  const later = new Date(Date.now() + 86_400_000).toISOString();
  const threadId = `thread-schema-${schema}`;
  await provider.createThread({
    ...scope,
    operationId: createOperationId(),
    threadId,
    semanticDigest: `thread-${schema}`,
    now,
    limits,
  });
  const owner = {
    generationId: "generation-a",
    publicFingerprint: "fingerprint",
    protocolVersion: AGENT_STREAM_VERSION,
    schemaVersion: schema,
    providerScope: profile,
  };
  const run = await provider.acceptRun({
    ...scope,
    operationId: createOperationId(),
    semanticDigest: `run-${schema}`,
    threadId,
    owner,
    input: { message: "Cancel order 7" },
    inputDigest: "input",
    acceptedAt: now,
    receiptExpiresAt: later,
    limits,
  });
  const claim = await provider.claimRun({
    ...scope,
    threadId,
    runId: run.runId,
    workerId: "worker",
    generationId: owner.generationId,
    expiresAt: later,
  });
  const message = {
    messageId: "message-1",
    role: "user",
    parts: [{ partId: "part-1", kind: "text", text: "Cancel order 7", state: "complete" }],
    createdAt: now,
  };
  await provider.appendJournal({
    ...scope,
    threadId,
    runId: run.runId,
    claim,
    operationId: createOperationId(),
    semanticDigest: `message-${schema}`,
    record: {
      recordId: "record-1",
      runId: run.runId,
      kind: "message",
      publicValue: message,
      encodedBytes: 100,
      createdAt: now,
    },
    limits,
  });
  await provider.suspendRun({
    ...scope,
    operationId: createOperationId(),
    threadId,
    runId: run.runId,
    claim,
    waiting: {
      runId: run.runId,
      response: { type: "boolean" },
      requests: [{ node: "approve", response: { type: "boolean" } }],
    },
    suspendedAt: now,
  });
  return provider.loadThread({ ...scope, threadId, maxEncodedBytes: limits.maxSnapshotBytes });
}

/** Runs the case on one provider: an older run is read-only, a current one resumes. */
async function expectOlderRunReadOnly(provider: AgentStateProvider, profile: string) {
  const older = await storeWaitingRun(provider, profile, OLDER_SCHEMA);
  expect(older.currentRuns[0]?.owner.schemaVersion).toBe(OLDER_SCHEMA);
  const read = clientAgentSnapshot(older);
  expect(read.currentMessages.map((message) => message.messageId)).toEqual(["message-1"]);
  expect(read.compatibility).toMatchObject({ access: "read-only", schemaVersion: OLDER_SCHEMA });
  expect(read.waiting).toBeUndefined();
  expect(() => assertAgentRunWritable(older, older.waiting?.runId)).toThrow(
    expect.objectContaining({ code: "AGENT_RUN_READ_ONLY" }),
  );

  const current = await storeWaitingRun(provider, profile, AGENT_STATE_SCHEMA_VERSION);
  expect(clientAgentSnapshot(current).compatibility).toMatchObject({
    access: "read-write",
    resumableCheckpoint: true,
  });
  expect(() => assertAgentRunWritable(current, current.waiting?.runId)).not.toThrow();
}

test("local agent state: a run of an older state version is readable and read-only", async () => {
  const root = await mkdtemp(join(tmpdir(), "relkit-older-state-"));
  try {
    await expectOlderRunReadOnly(createLocalAgentStateProvider(root), "default");
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

const IMAGE =
  "redis:7.4.2-alpine@sha256:02419de7eddf55aa5bcf49efb74e88fa8d931b4d77c07eff8a6b2144472b6952";
const docker = process.env.RELKIT_TEST_DOCKER === "1";
const external = process.env.REDIS_URL;
let container = "";
let url = external ?? "";

beforeAll(async () => {
  if (!docker || external !== undefined) return;
  container = run("docker", ["run", "--detach", "--rm", "-p", "127.0.0.1::6379", IMAGE]);
  url = `redis://127.0.0.1:${run("docker", ["port", container, "6379/tcp"]).split(":").at(-1)}`;
  for (let attempt = 0; attempt < 60; attempt += 1) {
    if (run("docker", ["exec", container, "redis-cli", "ping"], false) === "PONG") return;
    await Bun.sleep(250);
  }
  throw new Error("Redis did not start");
}, 120_000);

afterAll(() => {
  if (container !== "") spawnSync("docker", ["stop", container]);
});

(docker || external !== undefined ? test : test.skip)(
  "Redis agent state: a run of an older state version is readable and read-only",
  async () => {
    const profile = `older-state-${crypto.randomUUID()}`;
    const provider = createRedisAgentStateProvider({ url, profile });
    await provider.ready();
    try {
      await expectOlderRunReadOnly(provider, profile);
    } finally {
      await provider.close();
    }
  },
  60_000,
);

/** Runs one command and returns its trimmed output; throws on failure when `strict`. */
function run(executable: string, args: readonly string[], strict = true): string {
  const result = spawnSync(executable, [...args], { encoding: "utf8" });
  if (strict && result.status !== 0) throw new Error(`${executable} ${args[0]}: ${result.stderr}`);
  return result.stdout.trim();
}
