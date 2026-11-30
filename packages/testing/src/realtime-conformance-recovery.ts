/**
 * Realtime conformance cases where the provider decides whether replay continues: a checkpoint of
 * another session, of an earlier epoch or past its retention is a gap, and an event appended while
 * a subscriber moves from replay to the live tail is read exactly once.
 */
import type { ChannelEventPage } from "relkit/realtime/provider";
import { check, same } from "./conformance.js";
import { pause, READ, type Instance, type Pair } from "./realtime-conformance-support.js";

/** A page that refuses its checkpoint: a typed gap, no events, a checkpoint in the reader's scope. */
function isGap(page: ChannelEventPage, sessionEpoch: string): boolean {
  return (
    page.gap !== undefined &&
    page.events.length === 0 &&
    page.checkpoint.sessionEpoch === sessionEpoch
  );
}

/** Payload values of a page. */
function values(page: ChannelEventPage): unknown[] {
  return page.events.map((event) => (event.payload as { value: unknown }).value);
}

/**
 * Builds the recovery case bodies.
 * @param pair - Runs a body against two instances of the provider.
 * @returns Case bodies keyed by case ID.
 */
export function recoveryCases(pair: Pair) {
  return {
    "foreign-session-checkpoint": pair("session", async (reader: Instance, writer: Instance) => {
      const initial = await reader.provider.readAfter({ ...reader.scope, ...READ });
      await writer.append({ value: "private" });
      const other = { ...reader.scope, sessionEpoch: "another-session" };
      const page = await reader.provider.readAfter({
        ...other,
        ...READ,
        after: initial.checkpoint,
      });
      check(isGap(page, "another-session"), "a checkpoint of another session is a gap", page);
    }),
    "provider-reset-checkpoint": pair("reset", async (reader, writer) => {
      const initial = await reader.provider.readAfter({ ...reader.scope, ...READ });
      await writer.append({ value: "after-reset" });
      const earlier = { ...initial.checkpoint, providerEpoch: "an-earlier-epoch" };
      const page = await reader.provider.readAfter({ ...reader.scope, ...READ, after: earlier });
      check(
        isGap(page, reader.scope.sessionEpoch),
        "a checkpoint of an earlier epoch is a gap",
        page,
      );
    }),
    "expired-retention": pair("retention", async (reader, writer) => {
      const initial = await reader.provider.readAfter({ ...reader.scope, ...READ });
      await writer.append({ value: "short" }, undefined, { retentionMs: 50 });
      await pause(250);
      await writer.append({ value: "kept" });
      const page = await reader.provider.readAfter({
        ...reader.scope,
        ...READ,
        after: initial.checkpoint,
      });
      check(
        isGap(page, reader.scope.sessionEpoch),
        "a checkpoint before an expired event is a gap, not a partial replay",
        page,
      );
    }),
    "replay-handoff": pair("handoff", async (reader, writer) => {
      const initial = await reader.provider.readAfter({ ...reader.scope, ...READ });
      await writer.append({ value: 1 });
      const replay = await reader.provider.readAfter({
        ...reader.scope,
        ...READ,
        after: initial.checkpoint,
      });
      // Appended after the replay page and before the reader attaches to the live tail.
      await writer.append({ value: 2 });
      const started = Date.now();
      await reader.provider.waitAfter({
        ...reader.scope,
        after: replay.checkpoint,
        deadlineMs: started + 5_000,
        signal: new AbortController().signal,
      });
      check(Date.now() - started < 4_500, "the wait returns at once for an event already there");
      const live = await reader.provider.readAfter({
        ...reader.scope,
        ...READ,
        after: replay.checkpoint,
      });
      const tail = await reader.provider.readAfter({
        ...reader.scope,
        ...READ,
        after: live.checkpoint,
      });
      const seen = [...values(replay), ...values(live), ...values(tail)];
      check(same(seen, [1, 2]), "each event is read exactly once across the handoff", seen);
    }),
  };
}
