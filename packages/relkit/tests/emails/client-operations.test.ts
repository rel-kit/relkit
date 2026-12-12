/** sendBatch, get, update and cancel follow what the adapter declares. */
import { describe, expect, test } from "vitest";
import { createEmailClient } from "../../src/emails/client.ts";
import {
  EmailBatchRefusedError,
  EmailOperationUnsupportedError,
} from "../../src/emails/runtime-errors.ts";
import { emailSendFailed } from "../../src/emails/errors.ts";
import { EmailProviderError } from "../../src/emails/provider.ts";
import type { EmailCapabilities } from "../../src/emails/provider.types.ts";
import { entryBinding, input, receipt, recordingProvider } from "./fixtures/clients.ts";

const batch = {
  batch: { max: 2, attachments: false, schedule: false },
} as const satisfies EmailCapabilities;
const item = { to: "ada@example.com", input };

describe("sendBatch", () => {
  test("renders every item and returns one result per item in order", async () => {
    const sent: number[] = [];
    const { provider } = recordingProvider({
      sendBatch: async (messages) => {
        sent.push(messages.length);
        return [{ id: "em_1" }, { error: { message: "Invalid recipient", status: 422 } }];
      },
    });
    const client = createEmailClient(
      receipt,
      entryBinding(provider, batch, { emailFrom: "env@example.com" }),
    );
    expect(await client.sendBatch([item, item])).toEqual([
      { id: "em_1" },
      { error: { message: "Invalid recipient", status: 422 } },
    ]);
    expect(sent).toEqual([2]);
  });

  test("refuses a batch over the limit or with an option the batch does not take", async () => {
    const { provider } = recordingProvider({ sendBatch: async () => [] });
    const client = createEmailClient(
      receipt,
      entryBinding(provider, batch, { emailFrom: "env@example.com" }),
    );
    const over = await client.sendBatch([item, item, item]).catch((error: unknown) => error);
    expect(over).toBeInstanceOf(EmailBatchRefusedError);
    expect((over as Error).message).toContain("the limit is 2");
    const file = { filename: "a.pdf", bytes: new Uint8Array(), contentType: "application/pdf" };
    const attached = await client
      .sendBatch([item, { ...item, attachments: [file] }])
      .catch((error: unknown) => error);
    expect((attached as Error).message).toContain("item 1 carries attachments");
  });

  test("a refusal of the whole call maps to emailSendFailed", async () => {
    const { provider } = recordingProvider({
      sendBatch: async () => {
        throw new EmailProviderError("Batch refused", { status: 422 });
      },
    });
    const client = createEmailClient(
      receipt,
      entryBinding(provider, batch, { emailFrom: "env@example.com" }),
    );
    const error = await client.sendBatch([item]).catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(emailSendFailed);
    expect((error as InstanceType<typeof emailSendFailed>).data).toMatchObject({
      reason: "provider",
      status: 422,
    });
  });

  test("fails with RELKIT_EMAIL_OPERATION_UNSUPPORTED when the adapter has no batch", async () => {
    const { provider } = recordingProvider();
    const client = createEmailClient(receipt, entryBinding(provider));
    const error = await client.sendBatch([item]).catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(EmailOperationUnsupportedError);
    expect((error as Error).message).toMatch(/^RELKIT_EMAIL_OPERATION_UNSUPPORTED:/);
  });
});

describe("get, update and cancel", () => {
  test("pass through to the adapter and keep the provider's own status", async () => {
    const calls: unknown[] = [];
    const { provider } = recordingProvider({
      get: async (id) => ({ id, status: "delivered", providerStatus: "delivered_to_inbox" }),
      update: async (id, change) => (calls.push(change.scheduledAt), { id }),
      cancel: async (id) => (calls.push(`cancel ${id}`), { id }),
    });
    const client = createEmailClient(
      receipt,
      entryBinding(provider, { status: true, update: true, cancel: true }),
    );
    expect(await client.get("em_1")).toEqual({
      id: "em_1",
      status: "delivered",
      providerStatus: "delivered_to_inbox",
    });
    expect(await client.update("em_1", { scheduledAt: "2027-01-02T00:00:00.000Z" })).toEqual({
      id: "em_1",
    });
    expect(await client.cancel("em_1")).toEqual({ id: "em_1" });
    expect(calls).toEqual([new Date("2027-01-02T00:00:00.000Z"), "cancel em_1"]);
  });

  test("a status outside the known states reads as unknown", async () => {
    const { provider } = recordingProvider({
      get: async (id) => ({ id, status: "opened" as never, providerStatus: "opened" }),
    });
    const client = createEmailClient(receipt, entryBinding(provider, { status: true }));
    expect(await client.get("em_1")).toMatchObject({ status: "unknown", providerStatus: "opened" });
  });

  test("an operation the adapter lacks fails before any request, naming entry, adapter and operation", async () => {
    let requests = 0;
    const { provider } = recordingProvider({ cancel: async (id) => (requests++, { id }) });
    const client = createEmailClient(receipt, entryBinding(provider, {}));
    for (const [call, name] of [
      [() => client.cancel("em_1"), "cancel"],
      [() => client.get("em_1"), "get"],
      [() => client.update("em_1", { scheduledAt: new Date() }), "update"],
    ] as const) {
      const error = await call().catch((caught: unknown) => caught);
      expect(error).toBeInstanceOf(EmailOperationUnsupportedError);
      expect(error).toMatchObject({ operation: name, entry: "email", adapter: "resend" });
      expect((error as Error).message).toContain("providers.email (resend)");
    }
    expect(requests).toBe(0);
  });
});
