/**
 * The email conformance suite: what every email adapter does with a message, a failure and an
 * aborted call, and what each optional operation does when the adapter declares it.
 */
import type { EmailProvider } from "relkit/emails/provider";
import { conformanceHarness, SKIPPED } from "./conformance.js";
import type { ConformanceHarness } from "./conformance.types.js";
import type {
  EmailsConformanceCaseId,
  EmailsConformanceOptions,
} from "./emails-conformance.types.js";
import {
  BINARY,
  check,
  compare,
  context,
  message,
  providerFailure,
  received,
  rejection,
} from "./emails-conformance-cases.js";

export type * from "./emails-conformance.types.js";

const LATER = new Date("2030-01-01T09:00:00.000Z");
const LATEST = new Date("2030-01-02T09:00:00.000Z");

/**
 * The cases, in run order, with what each one checks.
 * @experimental Emails are Labs and can change in any release.
 */
export const EMAILS_CONFORMANCE_CASES = Object.freeze([
  {
    id: "declared-matches-implemented",
    description: "each declared operation is implemented, and only those",
  },
  { id: "send-body", description: "send delivers both parts and every option of send" },
  { id: "attachments", description: "attachments arrive byte for byte with their names" },
  {
    id: "provider-failure",
    description: "a 429 and a 422 reject with EmailProviderError and the status",
  },
  {
    id: "network-failure",
    description: "a dropped connection rejects with an error that is not EmailProviderError",
  },
  { id: "abort", description: "a call whose signal is aborted rejects" },
  { id: "schedule", description: "scheduledAt arrives when the adapter declares schedule" },
  {
    id: "idempotency",
    description: "the idempotency key arrives when the adapter declares idempotency",
  },
  { id: "status", description: "get reports a known state when the adapter declares status" },
  { id: "update", description: "update moves a scheduled email when the adapter declares update" },
  {
    id: "cancel",
    description: "cancel cancels a scheduled email when the adapter declares cancel",
  },
  {
    id: "batch",
    description: "sendBatch answers each item in order when the adapter declares batch",
  },
] as const satisfies readonly { id: EmailsConformanceCaseId; description: string }[]);

/**
 * Builds the email suite for one adapter. Run it with `runConformance` and `assertConformance`.
 * @param options - The provider factory, its capabilities, the stub's decoder and failure switch.
 * @returns The harness; a case for a capability the adapter does not declare is skipped.
 * @example
 * ```ts
 * import { assertConformance, runConformance } from "@relkit/testing/conformance";
 * import {
 *   createEmailsConformanceHarness,
 *   type EmailsConformanceOptions,
 * } from "@relkit/testing/emails-conformance";
 *
 * // An adapter's test calls this with its provider and its stub.
 * export async function checkAdapter(options: EmailsConformanceOptions) {
 *   assertConformance(await runConformance(createEmailsConformanceHarness(options)));
 * }
 * ```
 * @experimental Emails are Labs and can change in any release.
 */
export function createEmailsConformanceHarness(
  options: EmailsConformanceOptions,
): ConformanceHarness<EmailsConformanceCaseId> {
  const declared = options.capabilities;
  const provider = (): EmailProvider<unknown> => options.create();
  const scheduled = async (adapter: EmailProvider<unknown>) =>
    (await adapter.send(message({ scheduledAt: LATER }), context())).id;
  return conformanceHarness("emails", EMAILS_CONFORMANCE_CASES, {
    "declared-matches-implemented": async () => {
      const adapter = provider();
      const pairs = [
        ["sendBatch", declared.batch !== undefined],
        ["get", declared.status === true],
        ["update", declared.update === true],
        ["cancel", declared.cancel === true],
      ] as const;
      for (const [operation, isDeclared] of pairs)
        check(
          (typeof adapter[operation] === "function") === isDeclared,
          isDeclared
            ? `${operation} is declared and not implemented`
            : `${operation} is implemented and not declared`,
        );
    },
    "send-body": async () => {
      const sent = message();
      const { id } = await provider().send(sent, context());
      compare(options, sent, await received(options, id));
    },
    attachments: async () => {
      const attachments = [
        { filename: "invoice.pdf", bytes: BINARY, contentType: "application/pdf" },
        {
          filename: "notes.txt",
          bytes: new TextEncoder().encode("é ✓"),
          contentType: "text/plain",
        },
      ];
      const { id } = await provider().send(message({ attachments }), context());
      const got = (await received(options, id)).attachments;
      check(got.length === 2, "both attachments arrive");
      attachments.forEach((file, index) => {
        const arrived = got[index]!;
        check(arrived.filename === file.filename, `${file.filename} keeps its name`);
        check(
          arrived.bytes.length === file.bytes.length &&
            arrived.bytes.every((byte, at) => byte === file.bytes[at]),
          `${file.filename} arrives byte for byte`,
        );
        if (options.drops?.includes("contentType") !== true)
          check(arrived.contentType === file.contentType, `${file.filename} keeps its type`);
      });
    },
    "provider-failure": async () => {
      await providerFailure(options, 429);
      await providerFailure(options, 422);
    },
    "network-failure": async () => {
      options.fail({ network: true });
      const error = await rejection(
        () => provider().send(message(), context()),
        "a dropped connection",
      );
      check(
        (error as { name?: unknown } | undefined)?.name !== "EmailProviderError",
        "a dropped connection is not an answer from the provider",
      );
    },
    abort: async () => {
      const controller = new AbortController();
      controller.abort(new Error("aborted by the conformance suite"));
      await rejection(
        () => provider().send(message(), context(controller.signal)),
        "an aborted send",
      );
    },
    schedule: async () => {
      if (declared.schedule !== true) return SKIPPED;
      const { id } = await provider().send(message({ scheduledAt: LATER }), context());
      const at = (await received(options, id)).scheduledAt;
      check(at?.getTime() === LATER.getTime(), "scheduledAt arrives as given");
    },
    idempotency: async () => {
      if (declared.idempotency !== true) return SKIPPED;
      const { id } = await provider().send(
        message({ idempotencyKey: "order-1-receipt" }),
        context(),
      );
      check((await received(options, id)).idempotencyKey === "order-1-receipt", "the key arrives");
    },
    status: async () => {
      if (declared.status !== true) return SKIPPED;
      const adapter = provider();
      const { id } = await adapter.send(message(), context());
      const status = await adapter.get!(id, context());
      check(status.id === id, "get answers for the id asked");
      check(typeof status.providerStatus === "string", "get keeps the provider's word");
    },
    update: async () => {
      if (declared.update !== true) return SKIPPED;
      const adapter = provider();
      const id = await scheduled(adapter);
      check(
        (await adapter.update!(id, { scheduledAt: LATEST }, context())).id === id,
        "update answers the id",
      );
      if (declared.status === true)
        check(
          (await adapter.get!(id, context())).scheduledAt?.getTime() === LATEST.getTime(),
          "get shows the new time",
        );
    },
    cancel: async () => {
      if (declared.cancel !== true) return SKIPPED;
      const adapter = provider();
      const id = await scheduled(adapter);
      check((await adapter.cancel!(id, context())).id === id, "cancel answers the id");
      if (declared.status === true)
        check((await adapter.get!(id, context())).status === "canceled", "get shows canceled");
    },
    batch: async () => {
      if (declared.batch === undefined) return SKIPPED;
      const items = [message({ subject: "One" }), message({ subject: "Two" })];
      const results = await provider().sendBatch!(items, context());
      check(results.length === 2, "one result per item");
      for (const [index, result] of results.entries()) {
        check("id" in result, `item ${index} is sent`);
        check(
          (await received(options, result.id)).subject === items[index]!.subject,
          `item ${index} keeps its order`,
        );
      }
    },
  });
}
