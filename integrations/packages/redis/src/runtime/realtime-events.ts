/**
 * Appends, replay reads and receipt lookups on the stream layout. The checkpoints, gaps and byte
 * counts are those of the local provider, so both pass the same conformance cases.
 */
import type {
  AppendChannelEvent,
  AppendReceiptLookup,
  ChannelEventPage,
  LookupAppendReceipt,
  ReadChannelEvents,
  TriggerReceipt,
} from "relkit/realtime/provider";
import {
  checkpoint,
  encodedBytes,
  LocalRealtimeError,
  partitionKey,
  scopeGap,
  type LocalRealtimeState,
} from "relkit/providers-local";
import {
  decodeEntry,
  readEpoch,
  runScript,
  type DecodedEvent,
  type RealtimeRedis,
  type StreamEntry,
} from "./realtime-layout.js";
import { appendAndRetire } from "./realtime-partitions.js";
import { APPEND_SCRIPT, READ_SCRIPT } from "./realtime-scripts.js";

const DEFAULT_RETENTION_MS = 300_000;
const RECEIPT_MS = 86_400_000;

/** A stored receipt: the digest it answers for, its expiry and the receipt. */
interface ReceiptRecord {
  readonly semanticDigest: string;
  readonly expiresAt: string;
  readonly receipt: TriggerReceipt;
}

/**
 * Appends one event atomically, or answers a repeated operation ID with its first receipt.
 * @param redis - Provider context. @param request - The append. @returns Its receipt.
 */
export async function appendEvent(
  redis: RealtimeRedis,
  request: AppendChannelEvent,
): Promise<TriggerReceipt> {
  const now = Date.parse(request.occurredAt);
  const key = partitionKey(request);
  const expiresAt = new Date(now + (request.retentionMs ?? DEFAULT_RETENTION_MS)).toISOString();
  const nonce = crypto.randomUUID();
  const mark = (name: string) => `\u0001${name}${nonce}\u0001`;
  const marked = { providerEpoch: mark("E"), sequence: mark("S") };
  const base = { ...request, providerEpoch: "", sequence: "", historyStart: "", expiresAt };
  const baseBytes = encodedBytes({
    kind: "event",
    event: request.event,
    payload: request.payload,
    checkpoint: base,
  });
  const receipt: TriggerReceipt = {
    accepted: true,
    ...(request.operationId === undefined ? {} : { operationId: request.operationId }),
    eventId: `${marked.providerEpoch}:${marked.sequence}`,
    checkpoint: { ...base, ...marked, historyStart: mark("H") },
    profile: request.profile,
    providerEpoch: marked.providerEpoch,
    duplicate: false,
  };
  const receiptExpiresAt = request.receiptExpiresAt ?? new Date(now + RECEIPT_MS).toISOString();
  const keyed = request.operationId !== undefined;
  const keys = [
    redis.keys.epoch,
    redis.keys.sequence,
    redis.keys.revision,
    redis.keys.bytes,
    redis.keys.partitions,
    redis.keys.events(key),
    redis.keys.meta(key),
    redis.keys.receipt(request.operationId ?? "none"),
    redis.keys.expiry,
    redis.keys.removed,
  ];
  const values = [
    crypto.randomUUID(),
    now,
    key,
    request.limits.maxPartitions,
    request.maxEvents ?? Number.MAX_SAFE_INTEGER,
    baseBytes,
    request.limits.maxEventBytes,
    request.limits.maxRetainedBytes,
    Date.parse(expiresAt),
    JSON.stringify({
      event: request.event,
      payload: request.payload,
      createdAt: request.occurredAt,
      expiresAt,
    }),
    keyed ? "1" : "0",
    unmark(JSON.stringify(receipt), nonce),
    `{"semanticDigest":${JSON.stringify(request.semanticDigest ?? "")},"expiresAt":${JSON.stringify(receiptExpiresAt)},"receipt":`,
    Math.max(1, Date.parse(receiptExpiresAt) - now),
  ];
  const [status, first, message] = await appendAndRetire(redis, now, () =>
    runScript(redis, APPEND_SCRIPT, keys, values),
  );
  if (status === "error") throw new LocalRealtimeError(String(first), String(message));
  if (status === "duplicate") {
    const prior = JSON.parse(String(first)) as ReceiptRecord;
    if (prior.semanticDigest !== request.semanticDigest)
      throw new LocalRealtimeError("IDEMPOTENCY_CONFLICT", "Operation ID content conflicts.");
    return { ...prior.receipt, duplicate: true };
  }
  return JSON.parse(String(first)) as TriggerReceipt;
}

/**
 * Turns the escaped markers `JSON.stringify` wrote back into raw control characters. JSON text
 * never holds a raw control character, and the nonce keeps a payload from spelling a marker, so
 * the script replaces the markers without touching the payload.
 * @param json - Template. @param nonce - This append's nonce. @returns The template.
 */
function unmark(json: string, nonce: string): string {
  return json.replaceAll(/\\u0001([ESH])([0-9a-f-]{36})\\u0001/gu, (text, name: string, found) =>
    found === nonce ? `\u0001${name}\u0001` : text,
  );
}

/**
 * Reads the events after a checkpoint, or the gap that stops replay.
 * @param redis - Provider context. @param request - The read. @returns One page.
 */
export async function readEvents(
  redis: RealtimeRedis,
  request: ReadChannelEvents,
): Promise<ChannelEventPage> {
  const now = Date.now();
  const key = partitionKey(request);
  const reply = await runScript(
    redis,
    READ_SCRIPT,
    [
      redis.keys.epoch,
      redis.keys.sequence,
      redis.keys.events(key),
      redis.keys.meta(key),
      redis.keys.removed,
    ],
    [crypto.randomUUID(), now, request.after?.sequence ?? "", request.limit],
  );
  const [epoch, sequenceText, startText, newestEntry, pageEntries, live] = reply;
  const state = { providerEpoch: String(epoch) } as LocalRealtimeState;
  const sequence = Number(sequenceText);
  const newest = entry(newestEntry);
  const last = newest !== undefined && newest.expiresMs > now ? newest : undefined;
  const historyStart = Number(startText);
  const tail = last?.sequence ?? sequence;
  const expiresAt = last?.expiresAt ?? new Date(now + DEFAULT_RETENTION_MS).toISOString();
  const at = (position: number) => checkpoint(request, state, position, historyStart, expiresAt);
  if (request.after === undefined) return { events: [], checkpoint: at(tail), hasMore: false };
  const after = Number(request.after.sequence);
  const gap =
    (Date.parse(request.after.expiresAt) <= now
      ? ("expired" as const)
      : scopeGap(request, request.after, state.providerEpoch)) ??
    (after > tail
      ? ("future" as const)
      : after < historyStart - 1
        ? ("expired" as const)
        : undefined);
  if (gap !== undefined) return { events: [], checkpoint: at(tail), hasMore: false, gap };
  let bytes = 0;
  const selected = (pageEntries as StreamEntry[])
    .map(decodeEntry)
    .filter((event) => event.expiresMs > now)
    .slice(0, request.limit)
    .filter((event) => {
      if (bytes + event.encodedBytes > request.maxEncodedBytes) return false;
      bytes += event.encodedBytes;
      return true;
    });
  // With nothing retained the reader has missed nothing, so it moves on with the shared sequence: a
  // checkpoint that stayed behind would become a gap once another partition is dropped.
  const position = selected.at(-1)?.sequence ?? (Number(live) === 0 ? tail : after);
  return {
    events: selected.map((event) => ({
      sequence: event.sequence,
      eventId: `${state.providerEpoch}:${event.sequence}`,
      event: event.event,
      payload: event.payload,
      encodedBytes: event.encodedBytes,
      createdAt: event.createdAt,
      expiresAt: event.expiresAt,
      checkpoint: at(event.sequence),
    })),
    checkpoint: at(position),
    hasMore: tail > position,
  };
}

/** Decodes an optional entry. @param value - Reply item. @returns The event, if any. */
function entry(value: unknown): DecodedEvent | undefined {
  return Array.isArray(value) ? decodeEntry(value as unknown as StreamEntry) : undefined;
}

/**
 * Looks up the receipt of an earlier append within its window.
 * @param redis - Provider context. @param request - The lookup. @returns What is known.
 */
export async function lookupReceipt(
  redis: RealtimeRedis,
  request: LookupAppendReceipt,
): Promise<AppendReceiptLookup> {
  const now = Date.parse(request.now);
  const issued = operationIdTimestamp(request.operationId);
  if (issued < now - request.receiptWindowMs)
    return {
      status: "expired",
      expiredAt: new Date(issued + request.receiptWindowMs).toISOString(),
    };
  const providerEpoch = await readEpoch(redis);
  if (request.providerEpoch !== providerEpoch)
    return { status: "state-lost", previousEpoch: request.providerEpoch };
  const stored = await (await redis.connect()).get(redis.keys.receipt(request.operationId));
  if (stored === null) return { status: "not-found", providerEpoch };
  const found = JSON.parse(stored) as ReceiptRecord;
  if (found.semanticDigest !== request.semanticDigest)
    throw new LocalRealtimeError("IDEMPOTENCY_CONFLICT", "Operation ID content conflicts.");
  return Date.parse(found.expiresAt) <= now
    ? { status: "expired", expiredAt: found.expiresAt }
    : { status: "found", receipt: found.receipt };
}

/** Reads the millisecond timestamp of a UUIDv7. @param id - Operation ID. @returns Its time. */
function operationIdTimestamp(id: string): number {
  return Number.parseInt(id.replaceAll("-", "").slice(0, 12), 16);
}
