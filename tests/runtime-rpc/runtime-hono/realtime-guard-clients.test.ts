/**
 * A channel guard that declares `dependencies` (design D9): it reads the database through a client
 * bound to the running application on connect and again before every frame, calls a function as
 * `system`, and a failed client call denies access as any failure of the guard does. The server wraps
 * every request in the application's handle, as the generated server does. Runs on Node and on Bun.
 */
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, expect, test } from "vitest";
import { createRuntimeHandle, runWithRelkit } from "relkit/engine";
import { createProviderRealtimeDispatcher } from "relkit/host";
import { createLocalRealtimeProvider } from "relkit/providers-local";
import { defineChannel } from "relkit/realtime";
import { createApp } from "relkit/runtime-hono";
import { s as z } from "relkit/schema";
import {
  channelPlan,
  manifest,
} from "../../../packages/relkit/tests/runtime-hono/fixtures/channel-plan.ts";
import { appFetch, createFixtureClient } from "./fixture-client.js";

// Before `relkit check` writes the registry every name is accepted; the clients are read untyped.
type Clients = {
  readonly database: { readonly orders: { readonly count: () => Promise<number> } };
  readonly functions: {
    readonly orders: { readonly isMember: (input: object) => Promise<boolean> };
  };
  readonly auth: { readonly getSession: () => Promise<object | null> };
};

const cleanups: (() => Promise<void>)[] = [];
afterEach(async () => {
  await Promise.all(cleanups.splice(0).map((cleanup) => cleanup()));
});

/** Starts one application whose guard counts orders and asks a function. */
async function start(count: () => Promise<number>) {
  const root = await mkdtemp(join(tmpdir(), "relkit-realtime-guard-clients-"));
  cleanups.push(() => rm(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 }));
  const provider = createLocalRealtimeProvider(root, { pollingMs: 50 });
  const reads = { database: 0, sessions: [] as (object | null)[], calls: [] as unknown[] };
  const handle = createRuntimeHandle({
    services: {},
    invoke: async (functionId, input, call) => {
      reads.calls.push({ functionId, input, principal: call?.principal });
      return true;
    },
    database: {
      orders: { count: async () => (reads.database++, count()) },
    },
  });
  const channel = defineChannel({
    id: "orders.updates",
    params: z.object({ id: z.string() }),
    events: { changed: z.object({ value: z.number() }) },
    dependencies: { databases: ["database"], functions: ["orders.isMember"] },
    client: {
      authorize: async ({ id }, context) => {
        const clients = context as unknown as Clients;
        reads.sessions.push(await clients.auth.getSession());
        const member = await clients.functions.orders.isMember({ id });
        return member && (await clients.database.orders.count()) > 0;
      },
    },
    replay: { retentionMs: 300_000, maxEvents: 100 },
  });
  const plan = channelPlan();
  const app = createApp({
    plan,
    manifest: manifest(plan, channel),
    engine: { invoke: async () => undefined },
    clientIdentity: {
      applicationId: "fixture",
      publicFingerprint: "sha256:public",
      resolve: () => ({ identityScope: "viewer", sessionEpoch: "one" }),
    },
    realtime: { applicationId: "fixture", environment: "test", provider: () => provider },
  });
  const local = appFetch(app);
  const client = createFixtureClient({
    baseUrl: "http://relkit.test",
    headers: { "x-relkit-identity-scope": "viewer", "x-relkit-session-epoch": "one" },
    fetch: Object.assign(
      (input: string | URL | Request, init?: RequestInit) =>
        runWithRelkit(handle, () => local(input, init)),
      { preconnect: local.preconnect },
    ),
  });
  const dispatcher = createProviderRealtimeDispatcher({
    applicationId: "fixture",
    environment: "test",
    generationId: "generation-a",
    publicFingerprint: "sha256:public",
    provider: () => provider,
  });
  const publish = (value: number) =>
    dispatcher.trigger({ channel, params: { id: "one" }, event: "changed", payload: { value } });
  const subscribe = async () =>
    (await client["relkit.realtime.subscribe"]({ channel: channel.id, params: { id: "one" } }))[
      Symbol.asyncIterator
    ]();
  return { reads, publish, subscribe };
}

/** Reads frames until one of `kind` arrives. */
async function until(iterator: AsyncIterator<{ kind: string }>, kind: string) {
  for (;;) {
    const next = await iterator.next();
    if (next.done) throw new Error(`the stream ended before a ${kind} frame`);
    if (next.value.kind === kind) return next.value as Record<string, unknown>;
  }
}

test("a guard that reads the database runs on connect and before every frame", async () => {
  const application = await start(async () => 3);
  const iterator = await application.subscribe();
  await until(iterator, "caught-up");
  const onConnect = application.reads.database;
  expect(onConnect).toBeGreaterThan(0);

  await application.publish(1);
  expect(await until(iterator, "event")).toMatchObject({ payload: { value: 1 } });
  expect(application.reads.database).toBeGreaterThan(onConnect);
  await iterator.return?.();
});

test("declared clients call as system, and the guard gets a session lookup", async () => {
  const application = await start(async () => 1);
  const iterator = await application.subscribe();
  await until(iterator, "caught-up");
  await iterator.return?.();
  expect(application.reads.calls[0]).toEqual({
    functionId: "orders.isMember",
    input: { id: "one" },
    principal: undefined,
  });
  // The application has no auth runtime, so there is never a session.
  expect(application.reads.sessions[0]).toBeNull();
});

test("a failing client call denies access", async () => {
  const application = await start(() => Promise.reject(new Error("database offline")));
  const iterator = await application.subscribe();
  await expect(iterator.next()).rejects.toMatchObject({ code: "NOT_FOUND" });
  expect(application.reads.database).toBeGreaterThan(0);
});
