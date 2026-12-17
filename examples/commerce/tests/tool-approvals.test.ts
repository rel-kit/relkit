/** Exercises read/write tool approval policies and trusted synchronous/asynchronous decisions, retaining denial and callback failures. */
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
import { lookupOrder } from "../src/services/orders/tools/lookup-order.tool.js";
import { cancelOrder as cancelAlways } from "../src/services/orders/tools/cancel-order.tool.js";
import { cancelOrder, cancelOrderWithApproval } from "./fixtures/cancel-order-with-approval.js";

// The tools name their functions, and a name resolves once the application has started.
const stateRoot = await mkdtemp(resolve(tmpdir(), "relkit-commerce-tools-"));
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

test("never permits a read without a separate approval", async () => {
  expect(lookupOrder.approval).toBe("never");
  await expect(lookupOrder.invoke({ orderId: "order-123" })).resolves.toMatchObject({
    orderId: "order-123",
  });
});

test("on-write and always require a decision before cancelling", async () => {
  for (const tool of [cancelOrder, cancelAlways]) {
    await expect(tool.invoke({ orderId: "order-123" })).rejects.toMatchObject({
      code: "RELKIT_APPROVAL_REQUIRED",
    });
  }
});

test("synchronous approval callbacks accept booleans or decision strings", async () => {
  // #region sync-approvals
  await expect(
    cancelOrder.invoke({ orderId: "order-123" }, { approval: () => true }),
  ).resolves.toEqual({ orderId: "order-123", deleted: true });

  await expect(
    cancelOrder.invoke({ orderId: "order-123" }, { approval: () => "approved" }),
  ).resolves.toEqual({ orderId: "order-123", deleted: true });

  await expect(
    cancelOrder.invoke({ orderId: "order-123" }, { approval: () => false }),
  ).rejects.toMatchObject({ code: "RELKIT_APPROVAL_DENIED" });

  await expect(
    cancelOrder.invoke({ orderId: "order-123" }, { approval: () => "denied" }),
  ).rejects.toMatchObject({ code: "RELKIT_APPROVAL_DENIED" });
  // #endregion sync-approvals
});

test("asynchronous confirmation receives the exact action and fails closed", async () => {
  await expect(
    cancelOrderWithApproval("order-123", async (message) => {
      expect(message).toBe("Cancel order order-123?");
      return true;
    }),
  ).resolves.toEqual({ orderId: "order-123", deleted: true });
  await expect(cancelOrderWithApproval("order-123", async () => false)).rejects.toMatchObject({
    code: "RELKIT_APPROVAL_DENIED",
  });
  await expect(
    cancelOrderWithApproval("order-123", async () => {
      throw new Error("Confirmation unavailable");
    }),
  ).rejects.toThrow("Confirmation unavailable");
});
