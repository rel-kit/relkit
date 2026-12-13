/**
 * The email suite passes the local outbox with no case skipped and a recording adapter with no
 * capability, and fails an adapter that ignores the abort signal or declares what it lacks.
 */
import { expect, test } from "bun:test";
import { EmailProviderError, type EmailProvider } from "relkit/emails/provider";
import { createLocalEmailOutbox, memoryOutboxStore, type OutboxStore } from "relkit/emails/runtime";
import { assertConformance, runConformance } from "../../src/conformance.js";
import {
  createEmailsConformanceHarness,
  type DeliveredEmail,
  type EmailFailure,
  type EmailsConformanceOptions,
} from "../../src/emails-conformance.js";

function outboxOptions(): EmailsConformanceOptions {
  const inner = memoryOutboxStore();
  let failure: EmailFailure | undefined;
  const store: OutboxStore = {
    read: () => inner.read(),
    update: (change) => {
      const next = failure;
      failure = undefined;
      if (next === undefined) return inner.update(change);
      return Promise.reject(
        "status" in next
          ? new EmailProviderError("Refused", { status: next.status })
          : new TypeError("fetch failed"),
      );
    },
  };
  const outbox = createLocalEmailOutbox({ store });
  return {
    create: () => outbox.provider("orders.receipt"),
    capabilities: {
      schedule: true,
      update: true,
      cancel: true,
      status: true,
      idempotency: true,
      batch: { max: 1000, attachments: true, schedule: true },
    },
    delivered: async (id) => {
      const email = (await outbox.sent()).find((entry) => entry.id === id);
      if (email === undefined) return undefined;
      return {
        ...email,
        attachments: email.attachments.map((file) => ({
          filename: file.filename,
          contentType: file.contentType,
          bytes: Uint8Array.from(Buffer.from(file.base64, "base64")),
        })),
        ...(email.scheduledAt === undefined ? {} : { scheduledAt: new Date(email.scheduledAt) }),
      } as DeliveredEmail;
    },
    fail: (next) => {
      failure = next;
    },
  };
}

/** An adapter with send only that records what it got, and fails on demand. */
function recordingOptions(ignoreAbort = false): EmailsConformanceOptions {
  const received = new Map<string, DeliveredEmail>();
  let failure: EmailFailure | undefined;
  const provider: EmailProvider<unknown> = {
    send: async (message, context) => {
      if (!ignoreAbort && context.signal.aborted) throw context.signal.reason;
      const next = failure;
      failure = undefined;
      if (next !== undefined)
        throw "status" in next ? new EmailProviderError("No", next) : new TypeError("fetch failed");
      const id = `rec_${received.size + 1}`;
      received.set(id, { ...message });
      return { id };
    },
  };
  return {
    create: () => provider,
    capabilities: {},
    delivered: async (id) => received.get(id),
    fail: (next) => {
      failure = next;
    },
  };
}

test("the local outbox passes every case and skips none", async () => {
  const report = await runConformance(createEmailsConformanceHarness(outboxOptions()));
  assertConformance(report);
  expect(report.results.filter((result) => result.outcome === "skip")).toEqual([]);
});

test("a recording adapter with no capability passes and skips the optional cases", async () => {
  const report = await runConformance(createEmailsConformanceHarness(recordingOptions()));
  assertConformance(report);
  expect(report.results.filter((result) => result.outcome === "skip").map((r) => r.id)).toEqual([
    "schedule",
    "idempotency",
    "status",
    "update",
    "cancel",
    "batch",
  ]);
});

test("an adapter that ignores the abort signal fails", async () => {
  const report = await runConformance(createEmailsConformanceHarness(recordingOptions(true)));
  expect(report.passed).toBe(false);
  expect(report.results.find((result) => result.id === "abort")?.outcome).toBe("fail");
});

test("an adapter whose declared and implemented operations differ fails", async () => {
  const options = recordingOptions();
  const report = await runConformance(
    createEmailsConformanceHarness({ ...options, capabilities: { cancel: true } }),
  );
  const result = report.results.find((entry) => entry.id === "declared-matches-implemented");
  expect(result).toMatchObject({
    outcome: "fail",
    error: "cancel is declared and not implemented",
  });
});
