/**
 * An `aiSdk()` agent served by `relkit/runtime-hono` as the generated server serves it: the engine
 * calls `@relkit/ai-sdk/runtime`'s `invokeAgentFunction` with the run trigger's fields, as
 * `invokeBoundAgent` does, over a local `agent-state` provider. The model is the AI SDK's mock,
 * playing scripted turns that stream text, call a tool that needs approval, or wait to be stopped.
 */
import { aiSdk } from "@relkit/ai-sdk";
import { invokeAgentFunction } from "@relkit/ai-sdk/runtime";
import { MockLanguageModelV4, convertArrayToReadableStream } from "ai/test";
import { defineAgent } from "relkit/agents";
import { defineFunction } from "relkit/functions";
import type { RegistrationPlan } from "relkit/graph";
import { createLocalAgentStateProvider } from "relkit/providers-local";
import type { RuntimeManifest } from "relkit/runtime-hono";
import { z } from "relkit/schema";
import { defineTool } from "relkit/tools";
import {
  trackFixtureProvider,
  trackFixtureRun,
} from "../../../packages/relkit/tests/runtime-hono/fixture-lifetime.js";
import { createAgUiApp } from "../../../packages/relkit/tests/runtime-hono/optional-app-fixture.js";
import { runtimeCohort } from "../../../packages/relkit/tests/runtime-hono/test-cohort.ts";
import { appFetch, createFixtureClient } from "./fixture-client.js";

/** What the server's engine receives for one run of the agent function. */
export interface AgentFunctionRequest {
  readonly input: unknown;
  readonly signal?: AbortSignal;
  readonly trigger?: unknown;
}

/** One scripted model turn: streamed text pieces, tool calls, or a turn that waits to be stopped. */
export type SdkTurn =
  | { readonly text?: readonly string[]; readonly calls?: readonly SdkCall[] }
  | { readonly hold: true };
interface SdkCall {
  readonly id: string;
  readonly name: string;
  readonly input: unknown;
}

const usage = {
  inputTokens: { total: 1, noCache: 1, cacheRead: undefined, cacheWrite: undefined },
  outputTokens: { total: 1, text: 1, reasoning: undefined },
};
const finishReason = { unified: "tool-calls" as const, raw: undefined };

/** The final answer as the output tool call the shared loop declares. */
export const answer = (id: string, text: string): SdkCall => ({
  id,
  name: "relkit_output",
  input: { value: { answer: text } },
});

/** Every input the refund tool ran with, across scenarios. */
export const refunds: unknown[] = [];
const refund = async (input: { readonly id: string }) => {
  refunds.push(input);
  return { refunded: true };
};
const refundOrder = defineFunction({
  id: "orders.refund",
  input: z.object({ id: z.string() }),
  output: z.object({ refunded: z.boolean() }),
  handler: refund,
});
const refundTool = defineTool({
  id: "orders.refund",
  target: refundOrder,
  description: "Refund an order",
  sideEffect: "write",
  approval: "always",
});

/** Defines the agent every scenario serves. */
export function sdkAgent() {
  return defineAgent({
    id: "support.sdk",
    runtime: aiSdk(),
    model: "default",
    input: z.object({ message: z.string() }),
    output: z.object({ answer: z.string() }),
    instructions: "Answer order questions.",
    tools: [refundTool],
    limits: { maxSteps: 4, maxToolCalls: 2, timeoutMs: 20_000 },
    stateProfile: "default",
    client: { authorize: () => true },
    chat: { input: "message", output: "answer" },
    controls: ["stop", "approve"],
  });
}

/**
 * A mock model that plays turns in order, streamed or generated whole, and records every prompt it
 * receives.
 */
export function scriptedSdkModel(turns: SdkTurn[]) {
  return new MockLanguageModelV4({
    doGenerate: async (options) => {
      const turn = turns.shift();
      if (turn === undefined) throw new Error("The scripted model has no turn left.");
      if ("hold" in turn) return await stopped(options.abortSignal);
      const text = (turn.text ?? []).join("");
      return {
        content: [
          ...(text === "" ? [] : [{ type: "text" as const, text }]),
          ...(turn.calls ?? []).map((call) => ({
            type: "tool-call" as const,
            toolCallId: call.id,
            toolName: call.name,
            input: JSON.stringify(call.input),
          })),
        ],
        finishReason,
        usage,
        warnings: [],
      };
    },
    doStream: async (options) => {
      const turn = turns.shift();
      if (turn === undefined) throw new Error("The scripted model has no turn left.");
      if ("hold" in turn) return { stream: held(options.abortSignal) };
      const text = turn.text ?? [];
      return {
        stream: convertArrayToReadableStream([
          { type: "stream-start" as const, warnings: [] },
          ...(text.length === 0 ? [] : [{ type: "text-start" as const, id: "t" }]),
          ...text.map((delta) => ({ type: "text-delta" as const, id: "t", delta })),
          ...(text.length === 0 ? [] : [{ type: "text-end" as const, id: "t" }]),
          ...(turn.calls ?? []).map((call) => ({
            type: "tool-call" as const,
            toolCallId: call.id,
            toolName: call.name,
            input: JSON.stringify(call.input),
          })),
          { type: "finish" as const, finishReason, usage },
        ]),
      };
    },
  });
}

/** Waits until the run's signal stops the turn, then fails as an aborted model call does. */
function stopped(signal: AbortSignal | undefined): Promise<never> {
  return new Promise((_, reject) => {
    if (signal?.aborted) reject(signal.reason);
    signal?.addEventListener("abort", () => reject(signal.reason), { once: true });
  });
}

function held(signal: AbortSignal | undefined) {
  return new ReadableStream({
    start(controller) {
      controller.enqueue({ type: "stream-start" as const, warnings: [] });
      signal?.addEventListener("abort", () => controller.error(signal.reason), { once: true });
    },
  });
}

/**
 * Serves the agent on one generation over the provider rooted at `root`.
 * @param root - Directory of the local `agent-state` provider; a second app on it is a restart.
 * @param model - The scripted model.
 * @param generationId - Owner identity of the runs this app starts.
 * @param invoke - Replaces the agent function, for a scenario no adapter produces on its own.
 * @returns The agent, the application and its RPC client.
 */
export function sdkApp(
  root: string,
  model: MockLanguageModelV4,
  generationId: string,
  invoke?: (request: AgentFunctionRequest) => Promise<unknown>,
) {
  const provider = trackFixtureProvider(createLocalAgentStateProvider(root, { pollingMs: 50 }));
  const agent = sdkAgent();
  const plan = sdkPlan();
  const engine = {
    invoke: async (request: AgentFunctionRequest) => {
      if (invoke !== undefined) return invoke(request);
      const trigger = request.trigger as Record<string, any>;
      return invokeAgentFunction({
        agent,
        input: request.input,
        modelRegistry: { resolveModel: () => ({ id: "mock:model", model }) },
        tools: [refundTool],
        engine: { invoke: async (call) => refund(call.input as { readonly id: string }) },
        invocationId: crypto.randomUUID(),
        ...(request.signal === undefined ? {} : { signal: request.signal }),
        ...(typeof trigger.approval === "function" ? { approval: trigger.approval } : {}),
        ...(Array.isArray(trigger.messages) ? { messages: trigger.messages } : {}),
        ...(trigger.contentSink === undefined ? {} : { contentSink: trigger.contentSink }),
        ...(typeof trigger.threadId === "string" ? { threadId: trigger.threadId } : {}),
      });
    },
  };
  const app = createAgUiApp({
    plan,
    manifest: {
      ...runtimeCohort(plan.graphHash),
      functions: {},
      agents: { [agent.id]: agent },
      middleware: {},
      requestTransforms: {},
    } as RuntimeManifest,
    engine,
    clientIdentity: {
      applicationId: "fixture",
      publicFingerprint: "sha256:public",
      resolve: () => ({ identityScope: "viewer", sessionEpoch: "session" }),
    },
    transportSecurity: { allowedOrigins: ["http://relkit.test"] },
    agentRuntime: {
      track: trackFixtureRun,
      applicationId: "fixture",
      environment: "test",
      generationId,
      publicFingerprint: "sha256:public",
      provider: () => provider,
    },
  });
  const client = createFixtureClient({
    baseUrl: "http://relkit.test",
    headers: {
      origin: "http://relkit.test",
      "x-relkit-identity-scope": "viewer",
      "x-relkit-session-epoch": "session",
    },
    fetch: appFetch(app),
  });
  return { agent, app, client };
}

function sdkPlan(): RegistrationPlan {
  return {
    graphHash: "sha256:agent-ai-sdk",
    functions: [],
    httpTriggers: [],
    queues: [],
    schedules: [],
    eventTriggers: [],
    buckets: [],
    caches: [],
    tools: [],
    channels: [],
    agents: [
      {
        kind: "agent",
        id: "support.sdk",
        source: { file: "agent.ts", line: 1, column: 1 },
        input: {},
        output: {},
        model: "default",
        instructions: "redacted",
        toolIds: ["orders.refund"],
        limits: {},
        generatedFunction: {
          functionId: "relkit.agent.support.sdk.invoke",
          generated: true,
          generatedBy: "agent",
          agentId: "support.sdk",
        },
        profile: "default",
        stateProfile: "default",
        client: "protected",
        chat: { input: "message", output: "answer" },
        controls: ["stop", "approve"],
        runtime: {
          integrationId: "ai-sdk",
          adapterId: "ai-sdk",
          protocolVersion: 1,
          nativeOptions: [],
        },
      },
    ],
    middlewares: [],
  };
}
