/** The server binds each email to its selected entry, or to the outbox in development. */
import { describe, expect, test } from "vitest";
import { createEmailBindings } from "../../src/emails/server-bindings.ts";
import { createEmailClient } from "../../src/emails/client.ts";
import { loadTemplate, receipt, input } from "./fixtures/clients.ts";

const entry = (
  profile: string,
  adapterId: string,
  capabilities: object,
  connection: object = {},
) => ({
  kind: "provider",
  capability: "email",
  profile,
  adapter: { adapterId, behavior: { capabilities }, connection },
});
const email = (id: string, profile?: string) => ({
  kind: "email",
  id,
  ...(profile === undefined ? {} : { profile }),
});
const templates = { "orders.receipt": loadTemplate, "orders.plain": loadTemplate };

describe("createEmailBindings", () => {
  test("selects the named entry, else default, else the only email entry", () => {
    const resolveProvider = () => ({ send: async () => ({ id: "x" }) });
    const two = createEmailBindings({
      graph: {
        nodes: [
          entry("default", "resend", {}),
          entry("bulk", "ses", { cancel: true }),
          email("orders.receipt"),
          email("orders.plain", "bulk"),
        ],
      },
      templates,
      resolveProvider,
      useOutbox: false,
    });
    expect(two.bindings["orders.receipt"]).toMatchObject({
      entry: "default",
      adapter: "resend",
      outbox: false,
    });
    expect(two.bindings["orders.plain"]).toMatchObject({
      entry: "bulk",
      adapter: "ses",
      capabilities: { cancel: true },
    });
    const only = createEmailBindings({
      graph: {
        nodes: [
          entry("email", "resend", {}, { from: "a@example.com", timeout: 5000 }),
          email("orders.receipt"),
        ],
      },
      templates,
      resolveProvider,
      useOutbox: false,
    });
    expect(only.bindings["orders.receipt"]).toMatchObject({
      entry: "email",
      adapterFrom: "a@example.com",
      timeoutMs: 5000,
    });
    expect(only.outbox).toBeUndefined();
  });

  test("with no entry, or in development, the outbox serves and the entry is never resolved", async () => {
    let resolved = 0;
    const resolveProvider = () => (resolved++, { send: async () => ({ id: "x" }) });
    const none = createEmailBindings({
      graph: { nodes: [email("orders.receipt")] },
      templates,
      resolveProvider,
      useOutbox: false,
    });
    expect(none.bindings["orders.receipt"]).toMatchObject({
      adapter: "local-outbox",
      capabilities: "all",
      outbox: true,
    });
    const dev = createEmailBindings({
      graph: { nodes: [entry("email", "ses", { status: true }), email("orders.receipt")] },
      templates,
      resolveProvider,
      useOutbox: true,
    });
    const binding = dev.bindings["orders.receipt"]!;
    expect(binding).toMatchObject({
      entry: "email",
      adapter: "ses",
      capabilities: { status: true },
      outbox: true,
    });
    const client = createEmailClient(receipt, binding);
    const { id } = await client.send({ to: "ada@example.com", input });
    expect((await dev.outbox?.sent())?.map((stored) => stored.id)).toEqual([id]);
    await expect(client.cancel(id)).rejects.toMatchObject({
      code: "RELKIT_EMAIL_OPERATION_UNSUPPORTED",
    });
    expect(resolved).toBe(0);
  });

  test("through an entry, the provider is resolved on the first call", async () => {
    const sent: string[] = [];
    const bound = createEmailBindings({
      graph: { nodes: [entry("email", "resend", {}), email("orders.receipt")] },
      templates,
      resolveProvider: () => ({
        send: async (message: { subject: string }) => (sent.push(message.subject), { id: "em_1" }),
      }),
      useOutbox: false,
      emailFrom: "env@example.com",
    });
    const client = createEmailClient(receipt, bound.bindings["orders.receipt"]!);
    expect(await client.send({ to: "ada@example.com", input })).toEqual({ id: "em_1" });
    expect(sent).toEqual(["Receipt ord_1"]);
  });
});
