/**
 * The list form of `dependencies` (design D3) in the engine: each listed name resolves to the
 * descriptor the manifest bound to that stored ID, and the client is built as for the map form, so a
 * call keeps the caller's identity and trace.
 */
import { defineCache } from "../../src/cache/index.js";
import { defineConstants, definePrompt } from "../../src/app/index.js";
import { defineEvent } from "../../src/events/index.js";
import { bindDescriptorIdentity } from "../../src/invocation/index.js";
import { s } from "../../src/schema/index.js";
import { describe, expect, test, vi } from "vitest";
import { DependencyAccessError } from "../../src/engine/dependencies.js";
import { DependencyNotConfiguredError } from "../../src/engine/dependency-errors.js";
import { resolveLists } from "../../src/engine/list-dependencies.js";
import {
  invokeFunction,
  type InvocationRecord,
  type InvocationTarget,
} from "../../src/engine/index.js";
import { entryBinding, receipt, recordingProvider } from "../emails/fixtures/clients.ts";

const amount = s.object({ cents: s.number() });
const charge: InvocationTarget & { readonly kind: "function" } = {
  kind: "function",
  id: "billing.charge",
  input: amount,
  output: amount,
  handler: (input) => ({ cents: (input as { cents: number }).cents + 1 }),
};
const prices = defineCache({ id: "orders.prices", key: s.string(), value: s.number() });
const placed = defineEvent({ id: "orders.placed", version: 1, input: amount });
const limits = defineConstants({ maxItems: 5 });
const greeting = definePrompt("Hello");
for (const [descriptor, id] of [
  [charge, "billing.charge"],
  [prices, "orders.prices"],
  [placed, "orders.placed"],
  [receipt, "orders.receipt"],
  [limits, "orders.limits"],
  [greeting, "orders.greeting"],
] as const)
  bindDescriptorIdentity(descriptor, id);

const place: InvocationTarget = {
  id: "orders.place",
  input: amount,
  output: s.unknown(),
  dependencies: {
    functions: ["billing.charge"],
    cache: ["orders.prices"],
    events: ["orders.placed"],
    emails: ["orders.receipt"],
    constants: ["orders.limits"],
    prompts: ["orders.greeting"],
  } as never,
  handler: async (input, context) => {
    const ctx = context as never as Record<string, Record<string, Record<string, unknown>>>;
    const charged = await (
      ctx.functions!.billing!.charge as unknown as (value: unknown) => Promise<unknown>
    )(input);
    const price = await (
      ctx.cache!.orders!.prices as unknown as { get: (key: string) => Promise<unknown> }
    ).get("a");
    await (
      ctx.events!.orders!.placed as unknown as { publish: (value: unknown) => Promise<unknown> }
    ).publish(input);
    const sent = await (
      ctx.emails!.orders!.receipt as unknown as { send: (value: unknown) => Promise<unknown> }
    ).send({ to: "a@example.com", from: "shop@example.com", input: { orderId: "o1", total: 1 } });
    expect(() => (ctx.functions as Record<string, unknown>).orders).toThrow(DependencyAccessError);
    expect("database" in ctx).toBe(false);
    return {
      charged,
      price,
      sent,
      limits: ctx.constants!.orders!.limits,
      greeting: ctx.prompts!.orders!.greeting,
    };
  },
};

describe("dependency lists in the engine", () => {
  test("names reach the clients the map form builds, keeping identity and trace", async () => {
    const records: InvocationRecord[] = [];
    const published: unknown[] = [];
    const declared: unknown[] = [];
    const { provider } = recordingProvider();
    const result = await invokeFunction(
      place,
      { cents: 1 },
      {
        clients: {
          cache: { "orders.prices": { get: async () => 7, set: async () => undefined } },
          events: {
            "orders.placed": { publish: async (payload: unknown) => void published.push(payload) },
          },
          emails: { "orders.receipt": entryBinding(provider) },
        },
        hooks: {
          context: (() => ({
            constants: { maxItems: 5, other: 1 },
            prompts: { greeting: "Hello" },
          })) as never,
          onInvocationStart: (record) => void records.push(record),
          onDeclaredEdge: (edge) => void declared.push(edge),
        },
      },
    );
    expect(result).toEqual({
      charged: { cents: 2 },
      price: 7,
      sent: { id: "em_1" },
      limits: { maxItems: 5 },
      greeting: "Hello",
    });
    expect(published).toEqual([{ cents: 1 }]);
    const root = records.find((record) => record.functionId === "orders.place");
    const child = records.find((record) => record.functionId === "billing.charge");
    expect(child).toMatchObject({ parentId: root?.id, traceId: root?.traceId });
    expect(declared).toEqual(
      expect.arrayContaining([
        { kind: "calls-function", from: "orders.place", to: "billing.charge" },
        { kind: "uses-cache", from: "orders.place", to: "orders.prices" },
        { kind: "publishes-event", from: "orders.place", to: "orders.placed" },
      ]),
    );
  });

  test("a name nothing is bound to fails as not configured, naming itself", async () => {
    const wrong: InvocationTarget = {
      id: "orders.wrong",
      input: amount,
      output: s.unknown(),
      dependencies: { cache: ["orders.pricez"] } as never,
      handler: (_input, context) =>
        (
          context as never as { cache: { orders: { pricez: { get: (key: string) => unknown } } } }
        ).cache.orders.pricez.get("tea"),
    };
    await expect(invokeFunction(wrong as never, { cents: 1 })).rejects.toMatchObject({
      code: "RELKIT_DEPENDENCY_NOT_CONFIGURED",
      message: expect.stringContaining("cache.orders.pricez"),
    });
    expect(resolveLists({ cache: ["orders.pricez"] }).declarations.cache).toEqual({
      "orders.pricez": { ref: { kind: "cache", id: "orders.pricez" } },
    });
    expect(() => resolveLists({ cache: ["shipping"] })).toThrow(DependencyNotConfiguredError);
  });

  test("a whole service gives what it lists, and its own service every other member", async () => {
    const fn = (
      id: string,
      extra: object = {},
    ): InvocationTarget & { readonly kind: "function" } => ({
      kind: "function",
      id,
      input: amount,
      output: amount,
      handler: (input) => input,
      ...extra,
    });
    const refund = fn("billing.refund");
    const audit = fn("billing.audit");
    const onPaid = fn("billing.onPaid", { invocationMode: "event-only" });
    const billing = {
      kind: "service",
      id: "billing",
      functions: ["billing.refund", "billing.onPaid"],
    };
    for (const [descriptor, id] of [
      [refund, "billing.refund"],
      [audit, "billing.audit"],
      [onPaid, "billing.onPaid"],
      [billing, "billing"],
    ] as const)
      bindDescriptorIdentity(descriptor, id);
    const reach = (dependencies: object, ownerId?: string) =>
      Object.keys(
        (resolveLists(dependencies as Readonly<Record<string, unknown>>, ownerId).declarations
          .functions ?? {}) as object,
      ).sort();
    expect(reach({ functions: ["billing"] }, "orders.place")).toEqual(["billing.refund"]);
    expect(reach({ functions: ["billing"] }, "billing.refund")).toEqual([
      "billing.audit",
      "billing.charge",
    ]);
    expect(() => resolveLists({ functions: ["billing.onPaid"] })).toThrow(
      'Dependency "functions.billing.onPaid"',
    );
    const bad: InvocationTarget = {
      id: "orders.bad",
      input: amount,
      output: s.unknown(),
      dependencies: { constants: ["shipping"] } as never,
      handler: () => null,
    };
    await expect(invokeFunction(bad, { cents: 1 })).rejects.toMatchObject({
      code: "RELKIT_DEPENDENCY_NOT_CONFIGURED",
      message: expect.stringContaining("constants.shipping"),
    });
  });

  test("the map form runs without printing a deprecation", async () => {
    const warn = vi.spyOn(console, "warn");
    const emit = vi.spyOn(process, "emitWarning");
    const mapped: InvocationTarget = {
      id: "orders.mapped",
      input: amount,
      output: amount,
      dependencies: { functions: { charge } } as never,
      handler: (input, context) =>
        (
          context as never as { functions: { charge: (value: unknown) => unknown } }
        ).functions.charge(input),
    };
    expect(await invokeFunction(mapped, { cents: 1 })).toEqual({ cents: 2 });
    expect(warn).not.toHaveBeenCalled();
    expect(emit).not.toHaveBeenCalled();
  });
});
