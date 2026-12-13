/** The local outbox stores sent emails, supports every operation, persists and stays bounded. */
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, test } from "vitest";
import { createEmailClient } from "../../src/emails/client.ts";
import type { EmailBinding } from "../../src/emails/client.types.ts";
import type { EmailCapabilities } from "../../src/emails/provider.types.ts";
import { emailOperationFailed } from "../../src/emails/errors.ts";
import { EmailOperationUnsupportedError } from "../../src/emails/runtime-errors.ts";
import {
  createLocalEmailOutbox,
  OUTBOX_LIMIT,
  type LocalEmailOutbox,
} from "../../src/providers-local/emails/outbox.ts";
import { input, loadTemplate, receipt } from "./fixtures/clients.ts";

const to = "ada@example.com";
const later = "2027-01-01T09:00:00.000Z";

function outboxBinding(
  outbox: LocalEmailOutbox,
  entry?: { readonly key: string; readonly capabilities: EmailCapabilities },
): EmailBinding {
  return {
    ...(entry === undefined ? {} : { entry: entry.key }),
    adapter: entry === undefined ? "outbox" : "resend",
    capabilities: entry?.capabilities ?? "all",
    provider: outbox.provider(receipt.id, entry?.key),
    outbox: true,
    loadTemplate,
  };
}

const directories: string[] = [];
afterEach(async () => {
  await Promise.all(
    directories.splice(0).map((path) => rm(path, { recursive: true, force: true })),
  );
});

describe("local outbox", () => {
  test("with no entry, supports every operation and records each email", async () => {
    const outbox = createLocalEmailOutbox();
    const client = createEmailClient(receipt, outboxBinding(outbox));
    const sent = await client.send({ to, input, tags: { kind: "receipt" } });
    const scheduled = await client.send({ to, input, scheduledAt: later, idempotencyKey: "k1" });
    const repeated = await client.send({ to, input, scheduledAt: later, idempotencyKey: "k1" });
    expect(repeated.id).toBe(scheduled.id);
    expect(await client.get(scheduled.id)).toMatchObject({
      status: "scheduled",
      scheduledAt: new Date(later),
    });
    await client.update(scheduled.id, { scheduledAt: "2027-02-01T00:00:00.000Z" });
    await client.cancel(scheduled.id);
    expect(await client.get(scheduled.id)).toMatchObject({ status: "canceled" });
    const batch = await client.sendBatch([
      { to, input },
      { to: "bob@example.com", input },
    ]);
    expect(batch).toHaveLength(2);

    const stored = await outbox.sent();
    expect(stored.map((email) => email.status)).toEqual(["sent", "canceled", "sent", "sent"]);
    expect(stored[0]).toMatchObject({
      id: sent.id,
      email: "orders.receipt",
      entry: null,
      senderNotSet: true,
      to: [to],
      subject: "Receipt ord_1",
      tags: { kind: "receipt" },
    });
    expect(stored[0]?.html).toContain("ord_1");
    expect(stored[1]?.scheduledAt).toBe("2027-02-01T00:00:00.000Z");
  });

  test("refuses to cancel an email that was already sent", async () => {
    const outbox = createLocalEmailOutbox();
    const client = createEmailClient(receipt, outboxBinding(outbox));
    const { id } = await client.send({ to, input });
    const error = await client.cancel(id).catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(emailOperationFailed);
    expect((error as InstanceType<typeof emailOperationFailed>).data).toMatchObject({
      operation: "cancel",
      reason: "provider",
      status: 409,
      retryable: false,
    });
  });

  test("standing in for an entry, holds to that entry's capabilities", async () => {
    const outbox = createLocalEmailOutbox();
    const client = createEmailClient(
      receipt,
      outboxBinding(outbox, { key: "email", capabilities: { status: true } }),
    );
    const { id } = await client.send({ to, input });
    expect(await client.get(id)).toMatchObject({ status: "sent" });
    const error = await client.cancel(id).catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(EmailOperationUnsupportedError);
    expect((await outbox.sent())[0]?.entry).toBe("email");
  });

  test("persists under its root and keeps the newest emails only", async () => {
    const root = await mkdtemp(join(tmpdir(), "relkit-outbox-"));
    directories.push(root);
    const first = createLocalEmailOutbox({ root });
    const client = createEmailClient(receipt, outboxBinding(first));
    const bytes = new Uint8Array([37, 80, 68, 70]);
    await client.send({
      to,
      input,
      attachments: [{ filename: "a.pdf", bytes, contentType: "application/pdf" }],
    });
    const reopened = createLocalEmailOutbox({ root });
    const [stored] = await reopened.sent();
    expect(stored?.attachments).toEqual([
      { filename: "a.pdf", contentType: "application/pdf", size: 4, base64: "JVBERg==" },
    ]);

    const many = createEmailClient(receipt, outboxBinding(reopened));
    await many.sendBatch(Array.from({ length: OUTBOX_LIMIT + 5 }, () => ({ to, input })));
    const kept = await reopened.sent();
    expect(kept).toHaveLength(OUTBOX_LIMIT);
    expect(kept.some((email) => email.id === stored?.id)).toBe(false);
    await reopened.clear();
    expect(await createLocalEmailOutbox({ root }).sent()).toEqual([]);
  });
});
