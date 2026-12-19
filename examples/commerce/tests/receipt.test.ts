/** Sends the order receipt with its invoice attached and reads it back from the test outbox. */
import { afterAll, expect, test } from "bun:test";
import { resolve } from "node:path";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import {
  createTestAgentStateProvider,
  createTestBucketFake,
  createTestCacheFake,
  createTestRealtimeProvider,
} from "@relkit/testing";
import { createTestApplication } from "@relkit/testing/better-auth";
import config from "../relkit.config.js";
import { sendReceipt } from "../src/services/orders/functions/send-receipt.function.js";

const stateRoot = await mkdtemp(resolve(tmpdir(), "relkit-commerce-receipt-"));
const application = await createTestApplication(config, {
  projectRoot: resolve(import.meta.dir, ".."),
  env: {
    DATABASE_PATH: resolve(stateRoot, "commerce.sqlite"),
    // The payments import needs its secrets; these tests never charge or receive a webhook.
    MOYASAR_SECRET_KEY: "sk_test",
    MOYASAR_WEBHOOK_SECRET: "whsec_test",
  },
  bindingValues: { INNGEST_BASE_URL: "http://127.0.0.1:8288" },
  replace: {
    storage: {
      assets: createTestBucketFake({ bucketId: "assets" }),
      receipts: createTestBucketFake({ bucketId: "receipts" }),
    },
    cache: {
      requests: createTestCacheFake({ cacheId: "requests" }),
      timeline: createTestCacheFake({ cacheId: "timeline" }),
      default: createTestRealtimeProvider(resolve(stateRoot, "realtime")),
      agents: createTestAgentStateProvider(resolve(stateRoot, "agent-state")),
    },
  },
});

afterAll(async () => {
  await application.close();
  await rm(stateRoot, { recursive: true, force: true });
});

test("the receipt goes to the outbox with the invoice PDF attached", async () => {
  const { receiptId } = await application.runtime.invoke(sendReceipt, {
    orderId: "ord_1042",
    customerName: "Ada",
    customerEmail: "ada@example.com",
    lines: [
      { description: "Notebook", quantity: 2, unitPriceCents: 2_500 },
      { description: "Fountain pen", quantity: 1, unitPriceCents: 7_500 },
    ],
  });

  const sent = await application.emails.sent();
  expect(sent).toHaveLength(1);
  const [receipt] = sent;
  expect(receipt).toMatchObject({
    id: receiptId,
    email: "orders.receipt",
    from: "Acme Shop <shop@acme.dev>",
    to: ["ada@example.com"],
    subject: "Your receipt for order ord_1042",
    status: "sent",
  });
  expect(receipt?.text).toContain("We received $125.00 for order ord_1042");

  expect(receipt?.attachments).toHaveLength(1);
  const [invoice] = receipt?.attachments ?? [];
  expect(invoice).toMatchObject({
    filename: "invoice-ord_1042.pdf",
    contentType: "application/pdf",
  });
  const bytes = Buffer.from(invoice?.base64 ?? "", "base64");
  expect(bytes.length).toBe(invoice?.size ?? -1);
  expect(bytes.subarray(0, 5).toString("latin1")).toBe("%PDF-");
}, 60_000);
