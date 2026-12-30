/** The email client renders, resolves the sender and hands the adapter a finished message only. */
import { describe, expect, test } from "vitest";
import { createEmailClient } from "../../src/emails/client.ts";
import {
  EmailSenderMissingError,
  EmailOperationUnsupportedError,
} from "../../src/emails/runtime-errors.ts";
import { OUTBOX_PLACEHOLDER_SENDER } from "../../src/emails/client-message.ts";
import { SchemaValidationError } from "../../src/schema/index.ts";
import { defineEmail } from "../../src/emails/define-email.ts";
import { s } from "../../src/schema/index.ts";
import {
  entryBinding,
  input,
  loadTemplate,
  receipt,
  recordingProvider,
} from "./fixtures/clients.ts";

describe("render", () => {
  test("renders HTML with Tailwind inlined, a text part and the subject, and sends nothing", async () => {
    const { messages, provider } = recordingProvider();
    const client = createEmailClient(receipt, entryBinding(provider));
    const rendered = await client.render(input);
    expect(rendered.subject).toBe("Receipt ord_1");
    expect(rendered.html).toContain("Receipt <!-- -->ord_1");
    expect(rendered.html).toContain("font-weight:700");
    expect(rendered.html).not.toContain('class="text-2xl');
    expect(rendered.text).toContain("Total: 42");
    expect(rendered.text).toContain("View order");
    expect(messages).toEqual([]);
  });

  test("rejects an invalid input before anything renders", async () => {
    let loads = 0;
    const { provider } = recordingProvider();
    const client = createEmailClient(
      receipt,
      entryBinding(provider, {}, { loadTemplate: () => (loads++, loadTemplate()) }),
    );
    await expect(client.render({ orderId: 1 })).rejects.toBeInstanceOf(SchemaValidationError);
    expect(loads).toBe(0);
  });
});

describe("send", () => {
  test("passes every option to the adapter as a finished message", async () => {
    const { messages, provider } = recordingProvider();
    const client = createEmailClient(
      receipt,
      entryBinding(
        provider,
        { schedule: true, idempotency: true },
        { emailFrom: "env@example.com" },
      ),
    );
    const bytes = new Uint8Array([1, 2, 3]);
    const result = await client.send({
      to: "ada@example.com",
      input,
      cc: ["cc@example.com"],
      bcc: "bcc@example.com",
      from: "call@example.com",
      replyTo: "reply@example.com",
      headers: { "X-Order": "ord_1" },
      tags: { kind: "receipt" },
      attachments: [{ filename: "a.pdf", bytes, contentType: "application/pdf" }],
      idempotencyKey: "receipt-ord_1",
      scheduledAt: "2027-01-01T09:00:00.000Z",
      provider: { topic: "orders" },
    });
    expect(result).toEqual({ id: "em_1" });
    const [message] = messages;
    expect(message).toMatchObject({
      from: "call@example.com",
      to: ["ada@example.com"],
      cc: ["cc@example.com"],
      bcc: ["bcc@example.com"],
      replyTo: "reply@example.com",
      subject: "Receipt ord_1",
      headers: { "X-Order": "ord_1" },
      tags: { kind: "receipt" },
      idempotencyKey: "receipt-ord_1",
      provider: { topic: "orders" },
    });
    expect(message?.scheduledAt).toEqual(new Date("2027-01-01T09:00:00.000Z"));
    expect(message?.attachments[0]?.bytes).toBe(bytes);
    expect(message?.html).toContain("ord_1");
    expect(Object.keys(message ?? {})).not.toContain("input");
    expect(Object.keys(message ?? {})).not.toContain("template");
  });

  test("resolves the sender from the call, the descriptor, the adapter, then EMAIL_FROM", async () => {
    const withFrom = defineEmail({
      id: "orders.shipped",
      input: s.object({ orderId: s.string(), total: s.number() }),
      subject: "Shipped",
      from: ({ orderId }) => `orders+${orderId}@example.com`,
    });
    const sent = async (descriptor: typeof receipt, from: string | undefined, extra = {}) => {
      const { messages, provider } = recordingProvider();
      const client = createEmailClient(
        descriptor,
        entryBinding(
          provider,
          {},
          { adapterFrom: "adapter@example.com", emailFrom: "env@example.com", ...extra },
        ),
      );
      await client.send({ to: "ada@example.com", input, ...(from === undefined ? {} : { from }) });
      return messages[0]?.from;
    };
    expect(await sent(withFrom as never, "call@example.com")).toBe("call@example.com");
    expect(await sent(withFrom as never, undefined)).toBe("orders+ord_1@example.com");
    expect(await sent(receipt, undefined)).toBe("adapter@example.com");
    expect(await sent(receipt, undefined, { adapterFrom: undefined })).toBe("env@example.com");
  });

  test("fails with a coded error through an entry when no sender resolves", async () => {
    const { messages, provider } = recordingProvider();
    const client = createEmailClient(receipt, entryBinding(provider, {}, { emailFrom: " " }));
    const failure = await client
      .send({ to: "ada@example.com", input })
      .catch((error: unknown) => error);
    expect(failure).toBeInstanceOf(EmailSenderMissingError);
    expect((failure as Error).message).not.toContain("RELKIT_");
    expect((failure as EmailSenderMissingError).failure.fix?.text).toContain("EMAIL_FROM");
    expect(messages).toEqual([]);
  });

  test("the outbox stores a placeholder sender and prints one line naming EMAIL_FROM", async () => {
    const { messages, provider } = recordingProvider();
    const notices: string[] = [];
    const client = createEmailClient(
      receipt,
      entryBinding(
        provider,
        {},
        { outbox: true, capabilities: "all", notice: (line) => notices.push(line) },
      ),
    );
    await client.send({ to: "ada@example.com", input });
    expect(messages[0]?.from).toBe(OUTBOX_PLACEHOLDER_SENDER);
    expect(notices).toHaveLength(1);
    expect(notices[0]).toContain("EMAIL_FROM");
  });

  test("refuses an option the adapter does not declare before any request", async () => {
    const { messages, provider } = recordingProvider();
    const client = createEmailClient(
      receipt,
      entryBinding(provider, {}, { emailFrom: "env@example.com" }),
    );
    const failure = await client
      .send({ to: "ada@example.com", input, scheduledAt: new Date() })
      .catch((error: unknown) => error);
    expect(failure).toBeInstanceOf(EmailOperationUnsupportedError);
    expect((failure as Error).message).toContain("providers.email (resend)");
    expect((failure as Error).message).toContain("scheduledAt");
    expect(messages).toEqual([]);
  });
});
