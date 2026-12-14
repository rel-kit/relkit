/**
 * An in-process application with one protected channel whose guard a test can change while a
 * subscription is open. The session comes from the request's `x-relkit-session-epoch`, so a test
 * acts as two sessions of one viewer by sending two values.
 */
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createProviderRealtimeDispatcher } from "relkit/host";
import { createLocalRealtimeProvider } from "relkit/providers-local";
import { defineChannel } from "relkit/realtime";
import type { RealtimeProvider } from "relkit/realtime/provider";
import { createApp } from "relkit/runtime-hono";
import { s as z } from "relkit/schema";
import {
  channelPlan,
  manifest,
} from "../../../packages/relkit/tests/runtime-hono/fixtures/channel-plan.ts";
import { appFetch, createFixtureClient } from "./fixture-client.js";

/** What the guard sees and answers; a test replaces `answer` to change access. */
export interface AccessGuard {
  answer: (trusted: unknown) => unknown;
  calls: number;
}

/** Options of one fixture application. */
export interface AccessOptions {
  readonly exposure?: "protected" | "internal";
  readonly replay?: boolean;
  readonly trusted?: () => unknown;
  /** Member presence derived from the trusted context instead of a connection count. */
  readonly members?: boolean;
  /** Replaces provider operations, for example to answer with a limit. */
  readonly wrap?: (provider: RealtimeProvider) => RealtimeProvider;
  /** The channel's one event key; `changed` when not given. */
  readonly eventKey?: string;
}

/**
 * Starts the application on a fresh local provider.
 * @param options - Exposure, replay and the trusted context the guard receives.
 * @returns The guard, a client per session, a publisher, a presence read and cleanup.
 */
export async function accessApplication(options: AccessOptions = {}) {
  const root = await mkdtemp(join(tmpdir(), "relkit-realtime-access-"));
  const local = createLocalRealtimeProvider(root, { pollingMs: 50 });
  const provider = options.wrap?.(local) ?? local;
  const guard: AccessGuard = { answer: () => true, calls: 0 };
  const channel = defineChannel({
    id: "orders.updates",
    params: z.object({ id: z.string() }),
    events: { [options.eventKey ?? "changed"]: z.object({ value: z.number() }) },
    client: {
      authorize: (_params, trusted) => {
        guard.calls++;
        return guard.answer(trusted) as boolean;
      },
    },
    presence: options.members
      ? {
          member: z.object({ name: z.string() }),
          resolve: async () => ({ name: "Ada" }),
          maxMembers: 10,
        }
      : "count",
    ...(options.replay === false ? {} : { replay: { retentionMs: 300_000, maxEvents: 100 } }),
  });
  const plan = channelPlan();
  const node = plan.channels![0]!;
  const channels = [
    {
      ...node,
      client: options.exposure ?? "protected",
      ...(options.replay === false ? { replay: undefined } : {}),
    },
  ];
  const app = createApp({
    plan: { ...plan, channels },
    manifest: manifest(plan, channel),
    engine: { invoke: async () => undefined },
    clientIdentity: {
      applicationId: "fixture",
      publicFingerprint: "sha256:public",
      resolve: ({ request }) => ({
        identityScope: "viewer",
        sessionEpoch: request.headers.get("x-relkit-session-epoch") ?? "none",
      }),
    },
    realtime: {
      applicationId: "fixture",
      environment: "test",
      provider: () => provider,
      ...(options.trusted === undefined ? {} : { trustedContext: options.trusted }),
    },
  });
  const dispatcher = createProviderRealtimeDispatcher({
    applicationId: "fixture",
    environment: "test",
    generationId: "generation-a",
    publicFingerprint: "sha256:public",
    provider: () => provider,
  });
  const { presence: _presence, ...published } = channel;
  return {
    guard,
    channel,
    /** A client of the viewer in one session. */
    client: (session = "one") =>
      createFixtureClient({
        baseUrl: "http://relkit.test",
        headers: { "x-relkit-identity-scope": "viewer", "x-relkit-session-epoch": session },
        fetch: appFetch(app),
      }),
    publish: (value: number) =>
      dispatcher.trigger({
        channel: published,
        params: { id: "one" },
        event: options.eventKey ?? "changed",
        payload: { value },
      }),
    presence: () => dispatcher.getPresence({ channel: channel as never, params: { id: "one" } }),
    connections: async () =>
      (await dispatcher.getPresence({ channel: channel as never, params: { id: "one" } }))
        .connections,
    close: () => rm(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 }),
  };
}
